/**
 * 鉴权与安全工具：scrypt 密码哈希、会话、Cookie 解析、同源校验、内存限流。
 */
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { DB } from './db';
import { ApiError, tooManyRequests, unauthorized } from './errors';
import type { Plan, User } from '../../shared/types';

export const SESSION_COOKIE = 'qh_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthContext {
  user: User;
  isDemo: boolean;
  tokenHash: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

// ---------------- 密码 ----------------

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  try {
    const expected = Buffer.from(expectedHex, 'hex');
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(password, salt, expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// ---------------- Token / 会话 ----------------

export function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(9).toString('hex')}`;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    if (!key) continue;
    let value = part.slice(idx + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
}

export function readSessionToken(req: Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[SESSION_COOKIE] || null;
}

function cookieSecure(): boolean {
  return process.env.COOKIE_SECURE === '1';
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_MS,
    secure: cookieSecure(),
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: cookieSecure(),
  });
}

export function createSession(db: DB, userId: string): { token: string; tokenHash: string; expiresAt: string } {
  const token = randomToken(32);
  const tokenHash = sha256Hex(token);
  const now = Date.now();
  const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    tokenHash,
    userId,
    new Date(now).toISOString(),
    expiresAt,
  );
  return { token, tokenHash, expiresAt };
}

export function destroySessionByToken(db: DB, token: string | null): void {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(token));
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  plan: Plan;
  is_demo: number;
  created_at: string;
  last_seen_at: string | null;
}

export function toPublicUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    plan: row.plan,
    createdAt: row.created_at,
  };
}

export function getUserRowById(db: DB, id: string): UserRow | undefined {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRow | undefined;
}

/** 从请求 Cookie 解析登录态；无效返回 null */
export function resolveAuth(db: DB, req: Request): AuthContext | null {
  const token = readSessionToken(req);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const session = db.prepare('SELECT * FROM sessions WHERE token_hash = ?').get(tokenHash) as
    | { token_hash: string; user_id: string; expires_at: string }
    | undefined;
  if (!session) return null;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  const userRow = getUserRowById(db, session.user_id);
  if (!userRow) return null;
  return {
    user: toPublicUser(userRow),
    isDemo: !!userRow.is_demo,
    tokenHash,
  };
}

/** 中间件：要求登录 */
export function requireAuth(db: DB) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const auth = resolveAuth(db, req);
    if (!auth) {
      next(unauthorized('请先登录', 'UNAUTHENTICATED'));
      return;
    }
    req.auth = auth;
    // 记录最近活跃时间（用于清理过期体验账号）
    try {
      db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), auth.user.id);
    } catch {
      // ignore
    }
    next();
  };
}

/** 中间件：可选登录（解析但不强制） */
export function optionalAuth(db: DB) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const auth = resolveAuth(db, req);
    if (auth) req.auth = auth;
    next();
  };
}

// ---------------- 同源校验 ----------------

export function originGuard(req: Request, _res: Response, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }
  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    next(new ApiError(403, 'ORIGIN_MISMATCH', '请求来源校验失败'));
    return;
  }
  const host = (req.headers.host || '').toLowerCase();
  if (!host || originHost !== host) {
    next(new ApiError(403, 'ORIGIN_MISMATCH', '请求来源校验失败'));
    return;
  }
  next();
}

// ---------------- 内存限流 ----------------

interface Bucket {
  count: number;
  resetAt: number;
}

export class RateLimiter {
  private hits = new Map<string, Bucket>();
  private lastSweep = Date.now();

  constructor(
    private readonly windowMs: number,
    private readonly max: number,
  ) {}

  /** 返回 { allowed, retryAfterSec } */
  consume(key: string): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    if (now - this.lastSweep > 60_000) this.sweep(now);
    let bucket = this.hits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + this.windowMs };
      this.hits.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > this.max) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
    }
    return { allowed: true, retryAfterSec: 0 };
  }

  private sweep(now: number): void {
    this.lastSweep = now;
    for (const [key, bucket] of this.hits) {
      if (bucket.resetAt <= now) this.hits.delete(key);
    }
  }
}

export function clientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.replace(/^::ffff:/, '');
}

export function rateLimit(limiter: RateLimiter, bucket: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${bucket}:${clientIp(req)}`;
    const result = limiter.consume(key);
    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSec));
      const err = tooManyRequests('操作过于频繁，请稍后再试', result.retryAfterSec);
      res.status(429).json(err.toJSON());
      return;
    }
    next();
  };
}

export interface RateLimiters {
  auth: RateLimiter;
  quickCheck: RateLimiter;
  reviewsCreate: RateLimiter;
  export: RateLimiter;
  feedback: RateLimiter;
}

export function createRateLimiters(): RateLimiters {
  const MIN = 60_000;
  return {
    auth: new RateLimiter(15 * MIN, 30),
    quickCheck: new RateLimiter(1 * MIN, 20),
    reviewsCreate: new RateLimiter(15 * MIN, 60),
    export: new RateLimiter(15 * MIN, 10),
    feedback: new RateLimiter(15 * MIN, 30),
  };
}
