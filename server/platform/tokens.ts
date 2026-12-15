/**
 * 打印专用签名 token：HMAC-SHA256。
 * token = base64url(`${reviewId}.${userId}.${exp}`) + '.' + base64url(hmac)
 * exp 为毫秒时间戳。
 */
import crypto from 'node:crypto';

export const PRINT_TOKEN_TTL_MS = 10 * 60 * 1000;

export interface PrintTokenPayload {
  reviewId: string;
  userId: string;
  exp: number;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createPrintToken(
  secret: string,
  reviewId: string,
  userId: string,
  ttlMs: number = PRINT_TOKEN_TTL_MS,
): { token: string; expiresAt: string } {
  const exp = Date.now() + ttlMs;
  const payload = `${reviewId}.${userId}.${exp}`;
  const token = `${b64url(payload)}.${sign(secret, payload)}`;
  return { token, expiresAt: new Date(exp).toISOString() };
}

export function verifyPrintToken(secret: string, token: string | undefined | null, reviewId?: string): PrintTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  let payload: string;
  try {
    payload = Buffer.from(encoded, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const expectedSig = sign(secret, payload);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const fields = payload.split('.');
  if (fields.length !== 3) return null;
  const [rid, uid, expRaw] = fields;
  const exp = Number(expRaw);
  if (!rid || !uid || !Number.isFinite(exp)) return null;
  if (exp <= Date.now()) return null;
  if (reviewId && rid !== reviewId) return null;
  return { reviewId: rid, userId: uid, exp };
}
