/**
 * 签衡 QianHeng — Express 5 应用装配（全部 API 路由 + 静态托管 + 错误处理）。
 */
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type {
  ContractType,
  FeedbackRequest,
  NegotiationChannel,
  NegotiationTone,
  PlatformMeta,
  ShareInfo,
  SourceType,
  User,
} from '../shared/types';
import { CONTRACT_TYPES, CONTRACT_TYPE_META, FINDING_STATUSES } from '../shared/types';
import { openDb, PROJECT_ROOT, getSetting, setSetting, type DB } from './platform/db';
import { seedLibrary } from './seed';
import { LIBRARY_UPDATED_AT } from './data/library';
import { getSample, listSamples } from './data/samples';
import { analyzeContract } from './engine/analyze';
import { quickCheck } from './engine/quick';
import { getLegalRefCount, getRuleCount, RULE_VERSION } from './engine/rules/index';
import {
  ApiError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  tooLarge,
  unauthorized,
} from './platform/errors';
import {
  clearSessionCookie,
  createRateLimiters,
  createSession,
  destroySessionByToken,
  getUserRowById,
  hashPassword,
  newId,
  optionalAuth,
  originGuard,
  randomToken,
  rateLimit,
  readSessionToken,
  requireAuth,
  setSessionCookie,
  toPublicUser,
  verifyPassword,
  type UserRow,
} from './platform/security';
import {
  buildReviewDetail,
  cleanupDemoUsers,
  computeComparison,
  countLibrary,
  createReviewRecord,
  deleteUserAccount,
  getLibraryItemBySlug,
  getOwnedReviewRow,
  getPublicShareReport,
  getReviewDetailForUser,
  getReviewRow,
  listAllReviewDetails,
  listLibrary,
  listReviewSummaries,
  loadFindings,
  setShareEnabled,
  softDeleteReview,
  updateFindingStatus,
  updateMissingAccepted,
  updateReview,
} from './platform/repo';
import { parseFile } from './platform/parse';
import { generateNegotiation } from './platform/negotiation';
import { createPrintToken, verifyPrintToken } from './platform/tokens';
import { renderReviewPdf } from './platform/pdf';

export interface CreateAppOptions {
  dbPath?: string;
  publicBaseUrl?: string;
  quiet?: boolean;
  secret?: string;
}

const APP_NAME = '签衡 QianHeng';
const APP_VERSION = '1.0.0';
const TAGLINE = '签约前先看清每一处风险 · 合同风险体检与协商助手';
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

// ---------------- Zod 校验 ----------------

const emailField = z.string().trim().toLowerCase().email('邮箱格式不正确').max(120, '邮箱最长 120 个字符');

const registerSchema = z.object({
  email: emailField,
  name: z.string().trim().min(1, '请输入昵称').max(30, '昵称最长 30 个字'),
  password: z
    .string()
    .min(8, '密码至少 8 位')
    .max(72, '密码最长 72 位')
    .regex(/[A-Za-z]/, '密码需包含字母')
    .regex(/\d/, '密码需包含数字'),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, '请输入邮箱').max(120, '邮箱最长 120 个字符'),
  password: z.string().min(1, '请输入密码').max(72, '密码最长 72 位'),
});

const profileSchema = z.object({
  name: z.string().trim().min(1, '请输入昵称').max(30, '昵称最长 30 个字'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, '请输入当前密码').max(72),
  newPassword: z
    .string()
    .min(8, '新密码至少 8 位')
    .max(72, '新密码最长 72 位')
    .regex(/[A-Za-z]/, '新密码需包含字母')
    .regex(/\d/, '新密码需包含数字'),
});

const reviewTextSchema = z.object({
  title: z.string().trim().max(60, '标题最长 60 个字').optional().nullable(),
  contractType: z.string().max(20).optional().nullable(),
  role: z.string().max(60, '角色说明最长 60 个字').optional().nullable(),
  text: z.string().optional(),
  parentId: z.string().optional().nullable(),
  sourceType: z.string().optional().nullable(),
  sampleId: z.string().optional().nullable(),
});

const updateReviewSchema = z.object({
  title: z.string().trim().min(1, '标题长度需为 1–60 个字').max(60, '标题最长 60 个字').optional(),
  shareEnabled: z.boolean().optional(),
});

const updateFindingSchema = z.object({
  status: z.enum(['open', 'negotiating', 'resolved', 'accepted']).optional(),
});

const updateMissingSchema = z.object({
  accepted: z.boolean().optional(),
});

const negotiationSchema = z.object({
  findingIds: z.array(z.string()).optional(),
  tone: z.enum(['friendly', 'firm', 'formal']).optional(),
  channel: z.enum(['wechat', 'email']).optional(),
});

const shareSchema = z.object({
  enabled: z.boolean(),
});

const deleteAccountSchema = z.object({
  confirm: z.literal('DELETE'),
});

const feedbackSchema = z.object({
  category: z.enum(['bug', 'idea', 'content', 'other']),
  content: z.string().trim().min(5, '反馈内容至少 5 个字').max(1000, '反馈内容最多 1000 字'),
  email: z.union([z.literal(''), emailField]).optional(),
});

const waitlistSchema = z.object({
  email: emailField,
  plan: z.enum(['pro', 'team']),
  note: z.string().trim().max(200, '备注最长 200 字').optional(),
});

const quickCheckSchema = z.object({
  text: z.string().optional(),
});

function parseBody<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    const first = details[0]?.message;
    throw badRequest(first ? `请求参数不正确：${first}` : '请求参数不正确，请检查填写内容', 'VALIDATION_ERROR', details);
  }
  return result.data;
}

function fieldString(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  return undefined;
}

function ensureSecret(db: DB, provided?: string): string {
  if (provided && provided.trim()) return provided.trim();
  if (process.env.QIANHENG_SECRET && process.env.QIANHENG_SECRET.trim()) return process.env.QIANHENG_SECRET.trim();
  const stored = getSetting(db, 'print_secret');
  if (stored) return stored;
  const generated = randomToken(32);
  setSetting(db, 'print_secret', generated);
  return generated;
}

function isUniqueConstraintError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return typeof code === 'string' && code.startsWith('SQLITE_CONSTRAINT');
}

export function createApp(options: CreateAppOptions = {}) {
  const db = openDb(options.dbPath);
  try {
    seedLibrary(db);
  } catch (err) {
    console.error('[qianheng] seedLibrary failed:', (err as Error)?.message || err);
  }
  const secret = ensureSecret(db, options.secret);
  const quiet = options.quiet ?? process.env.NODE_ENV === 'test';
  const limiters = createRateLimiters();

  try {
    cleanupDemoUsers(db, 7);
  } catch {
    // ignore cleanup failures
  }
  // 运行期间每小时清理一次超过 7 天未使用的体验账号（unref 不阻止进程退出）
  const demoCleanupTimer = setInterval(() => {
    try {
      cleanupDemoUsers(db, 7);
    } catch {
      // ignore cleanup failures
    }
  }, 60 * 60 * 1000);
  demoCleanupTimer.unref?.();

  const app = express();
  app.disable('x-powered-by');
  app.locals.db = db;
  app.locals.secret = secret;
  app.locals.close = () => {
    clearInterval(demoCleanupTimer);
    try {
      db.close();
    } catch {
      // ignore
    }
  };

  // 请求日志：只打印方法/路径/状态/耗时（不含 query、Cookie、正文）
  app.use((req: Request, res: Response, next: NextFunction) => {
    const started = process.hrtime.bigint();
    res.on('finish', () => {
      if (quiet) return;
      const ms = Number(process.hrtime.bigint() - started) / 1e6;
      console.log(`[qianheng] ${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(1)}ms`);
    });
    next();
  });

  // 基础安全响应头；/api 响应禁止缓存（合同数据属于敏感内容）
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  // 同源校验（/api 下所有非 GET/HEAD 请求）
  app.use('/api', originGuard);

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20, fieldSize: 64 * 1024 },
  });

  const authRequired = requireAuth(db);

  // ================= 公开接口 =================

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, name: APP_NAME, version: APP_VERSION, time: new Date().toISOString() });
  });

  app.get('/api/meta', (_req, res) => {
    const meta: PlatformMeta = {
      name: APP_NAME,
      tagline: TAGLINE,
      stats: {
        ruleCount: getRuleCount(),
        legalRefCount: getLegalRefCount(),
        libraryCount: countLibrary(db),
        contractTypeCount: CONTRACT_TYPES.length,
        ruleVersion: RULE_VERSION,
        updatedAt: LIBRARY_UPDATED_AT,
      },
      samples: listSamples(),
      contractTypes: CONTRACT_TYPES.map((id) => CONTRACT_TYPE_META[id]),
      updatedAt: LIBRARY_UPDATED_AT,
    };
    res.json(meta);
  });

  app.get('/api/samples', (_req, res) => {
    res.json({ samples: listSamples() });
  });

  // 示例合同真实分析节选（落地页示例报告预览；只读、无状态、由规则引擎实时生成）
  app.get('/api/samples/:id/preview', (req, res) => {
    const id = String(req.params.id);
    const sample = getSample(id);
    if (!sample) throw notFound('示例合同不存在');
    const analysis = analyzeContract({ text: sample.text, contractType: sample.contractType });
    const tabMap: Record<string, string> = {
      rent: '租房',
      labor: '劳动',
      freelance: '自由职业',
      prepaid: '预付式',
      general: '通用',
    };
    const preview = {
      id: sample.id,
      tab: tabMap[sample.contractType] || sample.contractTypeLabel,
      title: sample.title,
      role: `${CONTRACT_TYPE_META[sample.contractType].roleLabel}视角`,
      score: analysis.score,
      grade: analysis.grade,
      high: analysis.meta.stats.high,
      medium: analysis.meta.stats.medium,
      low: analysis.meta.stats.low,
      missing: analysis.meta.stats.missing,
      summary: analysis.summary,
      risks: [...analysis.findings]
        .sort((a, b) => {
          const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
          const r = (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3);
          return r !== 0 ? r : b.estimatedLoss - a.estimatedLoss;
        })
        .slice(0, 2)
        .map((f) => ({
        severity: f.severity,
        category: f.category,
        clauseRef: f.clauseRef,
        title: f.title,
        quote: f.quote,
        explanation: f.explanation,
        legal: f.legalBasis.map((b) => ({ law: b.law, article: b.article, effective: b.effective })),
        revised: f.revisedText,
        talk: f.negotiationPoint,
      })),
    };
    res.json({ preview });
  });

  app.get('/api/samples/:id', (req, res) => {
    const id = String(req.params.id);
    const sample = getSample(id);
    if (!sample) throw notFound('示例合同不存在');
    res.json({ sample });
  });

  app.post('/api/quick-check', rateLimit(limiters.quickCheck, 'quick-check'), (req, res) => {
    const body = parseBody(quickCheckSchema, req.body);
    const raw = typeof body.text === 'string' ? body.text : '';
    const text = raw.trim();
    if (!text) throw badRequest('请输入需要检测的合同文字', 'VALIDATION_ERROR');
    if (text.length > 800) throw badRequest('检测文字最多 800 字，请精简后重试', 'VALIDATION_ERROR');
    res.json(quickCheck(text));
  });

  app.get('/api/library', (req, res) => {
    const rawType = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    if (rawType && !(CONTRACT_TYPES as string[]).includes(rawType)) {
      throw badRequest('合同类型筛选值不正确');
    }
    const rawQ = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQ.length > 60) throw badRequest('搜索关键词最长 60 个字');
    res.json({ items: listLibrary(db, rawType || undefined, rawQ || undefined) });
  });

  app.get('/api/library/:slug', (req, res) => {
    res.json({ item: getLibraryItemBySlug(db, String(req.params.slug)) });
  });

  app.get('/api/public/reports/:token', (req, res) => {
    res.json({ report: getPublicShareReport(db, String(req.params.token)) });
  });

  // 打印专用（签名 token，无需 Cookie）
  app.get('/api/print/reviews/:id', (req, res) => {
    const id = String(req.params.id);
    const token = typeof req.query.token === 'string' ? req.query.token : undefined;
    const payload = verifyPrintToken(secret, token, id);
    if (!payload) throw unauthorized('打印链接无效或已过期，请返回报告页重新导出', 'INVALID_TOKEN');
    const row = getReviewRow(db, id);
    if (!row || row.deleted_at || row.user_id !== payload.userId) throw notFound('体检记录不存在或已被删除');
    res.json(buildReviewDetail(db, row));
  });

  // ================= 账号接口 =================

  app.post('/api/auth/register', rateLimit(limiters.auth, 'auth'), (req, res) => {
    const body = parseBody(registerSchema, req.body);
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(body.email) as { id: string } | undefined;
    if (existing) throw conflict('该邮箱已注册，请直接登录', 'EMAIL_TAKEN');

    const id = newId('usr');
    const now = new Date().toISOString();
    const passwordHash = hashPassword(body.password);
    try {
      db.prepare(
        'INSERT INTO users (id, email, name, password_hash, plan, is_demo, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?)',
      ).run(id, body.email, body.name, passwordHash, 'free', now, now);
    } catch (err) {
      if (isUniqueConstraintError(err)) throw conflict('该邮箱已注册，请直接登录', 'EMAIL_TAKEN');
      throw err;
    }
    const session = createSession(db, id);
    setSessionCookie(res, session.token);
    const row = getUserRowById(db, id) as UserRow;
    res.status(201).json({ user: toPublicUser(row) });
  });

  app.post('/api/auth/login', rateLimit(limiters.auth, 'auth'), (req, res) => {
    const body = parseBody(loginSchema, req.body);
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(body.email) as UserRow | undefined;
    if (!row || !verifyPassword(body.password, row.password_hash)) {
      throw unauthorized('邮箱或密码不正确', 'INVALID_CREDENTIALS');
    }
    const session = createSession(db, row.id);
    setSessionCookie(res, session.token);
    db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').run(new Date().toISOString(), row.id);
    res.json({ user: toPublicUser(row) });
  });

  app.post('/api/auth/demo', rateLimit(limiters.auth, 'auth'), (_req, res) => {
    const id = newId('usr');
    const now = new Date().toISOString();
    const email = `visitor-${randomToken(4)}@demo.qianheng.local`;
    db.prepare(
      'INSERT INTO users (id, email, name, password_hash, plan, is_demo, created_at, last_seen_at) VALUES (?, ?, ?, NULL, ?, 1, ?, ?)',
    ).run(id, email, '体验用户', 'pro', now, now);

    const makeDemo = (sampleId: string, title: string, contractType: ContractType, parentId: string | null = null) => {
      const sample = getSample(sampleId);
      if (!sample) return null;
      try {
        const { row } = createReviewRecord(db, id, {
          text: sample.text,
          title,
          contractType,
          parentId,
          sourceType: 'demo',
        });
        return row;
      } catch (err) {
        console.error('[qianheng] demo review creation failed:', (err as Error)?.message || err);
        return null;
      }
    };

    const v1 = makeDemo('rent-shares', '合租一居室租赁合同', 'rent', null);
    if (v1) makeDemo('rent-revised', '合租一居室租赁合同（修订版）', 'rent', v1.id);
    makeDemo('freelance-design', '品牌设计服务合同', 'freelance', null);

    const session = createSession(db, id);
    setSessionCookie(res, session.token);
    const row = getUserRowById(db, id) as UserRow;
    res.json({ user: toPublicUser(row) });
  });

  app.post('/api/auth/logout', (req, res) => {
    destroySessionByToken(db, readSessionToken(req));
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  // 会话探测：未登录也返回 200 { user: null }，避免公开页面在控制台产生 401 噪音
  app.get('/api/auth/session', optionalAuth(db), (req, res) => {
    res.json({ user: req.auth?.user ?? null });
  });

  app.get('/api/auth/me', authRequired, (req, res) => {
    res.json({ user: req.auth!.user });
  });

  app.patch('/api/auth/profile', authRequired, (req, res) => {
    const body = parseBody(profileSchema, req.body);
    db.prepare('UPDATE users SET name = ?, last_seen_at = ? WHERE id = ?').run(
      body.name,
      new Date().toISOString(),
      req.auth!.user.id,
    );
    const row = getUserRowById(db, req.auth!.user.id);
    if (!row) throw unauthorized('请先登录', 'UNAUTHENTICATED');
    res.json({ user: toPublicUser(row) });
  });

  app.post('/api/auth/change-password', authRequired, (req, res) => {
    if (req.auth!.isDemo) throw forbidden('体验账号不支持修改密码，请注册正式账号使用', 'DEMO_ACCOUNT');
    const body = parseBody(changePasswordSchema, req.body);
    const row = getUserRowById(db, req.auth!.user.id);
    if (!row) throw unauthorized('请先登录', 'UNAUTHENTICATED');
    if (!verifyPassword(body.currentPassword, row.password_hash)) {
      throw badRequest('当前密码不正确', 'INVALID_PASSWORD');
    }
    const newHash = hashPassword(body.newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, row.id);
    // 使其他会话失效，保留当前会话
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').run(row.id, req.auth!.tokenHash);
    res.json({ ok: true });
  });

  // ================= 体检接口 =================

  app.get('/api/reviews', authRequired, (req, res) => {
    res.json({ reviews: listReviewSummaries(db, req.auth!.user.id) });
  });

  app.post(
    '/api/reviews',
    rateLimit(limiters.reviewsCreate, 'reviews-create'),
    authRequired,
    upload.single('file'),
    async (req, res) => {
      const userId = req.auth!.user.id;
      const contentType = String(req.headers['content-type'] || '').toLowerCase();

      if (contentType.startsWith('multipart/form-data')) {
        if (!req.file) throw badRequest('请选择要上传的合同文件', 'FILE_REQUIRED');
        const parsed = await parseFile(req.file.buffer, req.file.originalname, req.file.mimetype);
        const body = (req.body || {}) as Record<string, unknown>;
        const { row } = createReviewRecord(db, userId, {
          text: parsed.text,
          title: fieldString(body.title) ?? null,
          contractType: fieldString(body.contractType) ?? null,
          role: fieldString(body.role) ?? null,
          parentId: fieldString(body.parentId) ?? null,
          sourceType: 'upload',
        });
        const review = buildReviewDetail(db, row);
        res.status(201).json({ review, comparison: review.comparison });
        return;
      }

      const body = parseBody(reviewTextSchema, req.body);
      const sourceType: SourceType =
        body.sourceType === 'sample' || (body.sampleId !== undefined && body.sampleId !== null && body.sampleId !== '')
          ? 'sample'
          : 'paste';
      const { row } = createReviewRecord(db, userId, {
        text: body.text ?? '',
        title: body.title ?? null,
        contractType: body.contractType ?? null,
        role: body.role ?? null,
        parentId: body.parentId ?? null,
        sourceType,
      });
      const review = buildReviewDetail(db, row);
      res.status(201).json({ review, comparison: review.comparison });
    },
  );

  app.get('/api/reviews/:id', authRequired, (req, res) => {
    res.json(getReviewDetailForUser(db, req.auth!.user.id, String(req.params.id)));
  });

  app.patch('/api/reviews/:id', authRequired, (req, res) => {
    const body = parseBody(updateReviewSchema, req.body);
    res.json(updateReview(db, req.auth!.user.id, String(req.params.id), body));
  });

  app.delete('/api/reviews/:id', authRequired, (req, res) => {
    softDeleteReview(db, req.auth!.user.id, String(req.params.id));
    res.json({ ok: true });
  });

  app.patch('/api/reviews/:reviewId/findings/:findingId', authRequired, (req, res) => {
    const body = parseBody(updateFindingSchema, req.body);
    if (body.status !== undefined && !(FINDING_STATUSES as string[]).includes(body.status)) {
      throw badRequest('风险状态取值不正确');
    }
    const finding = updateFindingStatus(
      db,
      req.auth!.user.id,
      String(req.params.reviewId),
      String(req.params.findingId),
      body.status,
    );
    res.json({ finding });
  });

  app.patch('/api/reviews/:reviewId/missing/:missingId', authRequired, (req, res) => {
    const body = parseBody(updateMissingSchema, req.body);
    const missing = updateMissingAccepted(
      db,
      req.auth!.user.id,
      String(req.params.reviewId),
      String(req.params.missingId),
      body.accepted,
    );
    res.json({ missing });
  });

  app.post('/api/reviews/:id/negotiation', authRequired, (req, res) => {
    const userId = req.auth!.user.id;
    const reviewId = String(req.params.id);
    const row = getOwnedReviewRow(db, userId, reviewId);
    if (!row) throw notFound('体检记录不存在或已被删除');
    const body = parseBody(negotiationSchema, req.body);
    const all = loadFindings(db, row.id);

    let selected = all;
    if (Array.isArray(body.findingIds) && body.findingIds.length > 0) {
      const byId = new Map(all.map((f) => [f.id, f]));
      const seen = new Set<string>();
      const picked = [];
      for (const fid of body.findingIds) {
        if (seen.has(fid)) continue;
        const f = byId.get(fid);
        if (f) {
          seen.add(fid);
          picked.push(f);
        }
      }
      selected = picked.length > 0 ? picked : all;
    } else {
      const pending = all.filter((f) => f.status !== 'resolved' && f.status !== 'accepted');
      selected = pending.length > 0 ? pending : all;
    }

    const tone: NegotiationTone = body.tone ?? 'friendly';
    const channel: NegotiationChannel = body.channel ?? 'wechat';
    const response = generateNegotiation({ title: row.title, findings: selected, tone, channel });
    res.json(response);
  });

  app.get('/api/reviews/:id/compare', authRequired, (req, res) => {
    const row = getOwnedReviewRow(db, req.auth!.user.id, String(req.params.id));
    if (!row) throw notFound('体检记录不存在或已被删除');
    res.json({ comparison: computeComparison(db, row) });
  });

  app.post('/api/reviews/:id/share', authRequired, (req, res) => {
    const body = parseBody(shareSchema, req.body);
    const info = setShareEnabled(db, req.auth!.user.id, String(req.params.id), body.enabled);
    const sharePath = info.token ? `/s/${info.token}` : null;
    let url: string | null = null;
    if (sharePath) {
      const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : '';
      const host = req.headers.host || '';
      const base = originHeader || (host ? `${req.protocol}://${host}` : '');
      url = base ? `${base.replace(/\/+$/, '')}${sharePath}` : sharePath;
    }
    const payload: ShareInfo = { enabled: info.enabled, token: info.token, path: sharePath, url };
    res.json(payload);
  });

  app.post('/api/reviews/:id/print-token', authRequired, (req, res) => {
    const row = getOwnedReviewRow(db, req.auth!.user.id, String(req.params.id));
    if (!row) throw notFound('体检记录不存在或已被删除');
    res.json(createPrintToken(secret, row.id, req.auth!.user.id));
  });

  app.get('/api/reviews/:id/export.pdf', rateLimit(limiters.export, 'export'), authRequired, async (req, res) => {
    const userId = req.auth!.user.id;
    const row = getOwnedReviewRow(db, userId, String(req.params.id));
    if (!row) throw notFound('体检记录不存在或已被删除');
    const { token } = createPrintToken(secret, row.id, userId);
    const port = Number(process.env.PORT) || 8787;
    const baseUrl = options.publicBaseUrl || `http://127.0.0.1:${port}`;
    const pdf = await renderReviewPdf({ baseUrl, reviewId: row.id, token, timeoutMs: 25000 });
    const shortId = row.id.replace(/^rev_/, '').slice(0, 8);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="qianheng-report-${shortId}.pdf"`);
    res.setHeader('Content-Length', String(pdf.length));
    res.setHeader('Cache-Control', 'no-store');
    res.end(pdf);
  });

  // ================= 账户数据与反馈 =================

  app.get('/api/account/export', rateLimit(limiters.export, 'export'), authRequired, (req, res) => {
    const userId = req.auth!.user.id;
    const row = getUserRowById(db, userId);
    const user: User = row ? toPublicUser(row) : req.auth!.user;
    const payload = {
      exportedAt: new Date().toISOString(),
      user,
      reviews: listAllReviewDetails(db, userId),
    };
    res.setHeader('Content-Disposition', 'attachment; filename="qianheng-data-export.json"');
    res.setHeader('Cache-Control', 'no-store');
    res.json(payload);
  });

  app.delete('/api/account', authRequired, (req, res) => {
    if (req.auth!.isDemo) throw forbidden('体验账号不支持删除账号，会话到期后将自动清理', 'DEMO_ACCOUNT');
    const result = deleteAccountSchema.safeParse(req.body ?? {});
    if (!result.success) {
      throw badRequest('请输入 DELETE 以确认删除账号', 'VALIDATION_ERROR');
    }
    deleteUserAccount(db, req.auth!.user.id);
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.post('/api/feedback', rateLimit(limiters.feedback, 'feedback'), optionalAuth(db), (req, res) => {
    const body = parseBody(feedbackSchema, req.body);
    const payload: FeedbackRequest = {
      category: body.category,
      content: body.content,
      email: body.email ? body.email : undefined,
    };
    db.prepare('INSERT INTO feedback (id, user_id, category, content, email, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      newId('fb'),
      req.auth?.user.id ?? null,
      payload.category,
      payload.content,
      payload.email ?? null,
      new Date().toISOString(),
    );
    res.json({ ok: true });
  });

  app.post('/api/waitlist', rateLimit(limiters.feedback, 'waitlist'), (req, res) => {
    const body = parseBody(waitlistSchema, req.body);
    db.prepare(
      'INSERT INTO waitlist (id, email, plan, note, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING',
    ).run(newId('wl'), body.email, body.plan, body.note ?? null, new Date().toISOString());
    res.json({ ok: true });
  });

  // ================= API 404 =================

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: '接口不存在' } });
  });

  // ================= 静态资源与 SPA 回退 =================

  const distDir = path.join(PROJECT_ROOT, 'dist');
  const indexHtml = path.join(distDir, 'index.html');
  if (fs.existsSync(indexHtml)) {
    const CSP = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "frame-ancestors 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (req.path.startsWith('/assets/')) {
        next();
        return;
      }
      res.setHeader('Content-Security-Policy', CSP);
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(indexHtml);
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        name: APP_NAME,
        status: 'ok',
        message: '后端服务运行中；开发模式请访问 Vite 前端地址（默认 http://localhost:5173）。',
      });
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: '请求的内容不存在' } });
  });

  // ================= 统一错误处理 =================

  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      try {
        res.end();
      } catch {
        // ignore
      }
      return;
    }

    if (err instanceof ApiError) {
      const retryAfter = (err as ApiError & { retryAfterSec?: number }).retryAfterSec;
      if (typeof retryAfter === 'number' && retryAfter > 0) res.setHeader('Retry-After', String(retryAfter));
      res.status(err.status).json(err.toJSON());
      return;
    }

    const anyErr = err as { code?: string; name?: string; type?: string; status?: number; message?: string } | null;
    const code = anyErr?.code || '';
    const type = anyErr?.type || '';
    const name = anyErr?.name || '';

    if (code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: '文件过大，单个文件最大支持 8MB' } });
      return;
    }
    if (name === 'MulterError') {
      res.status(400).json({ error: { code: 'UPLOAD_ERROR', message: '文件上传失败，请检查文件后重试' } });
      return;
    }
    if (type === 'entity.too.large' || anyErr?.status === 413) {
      res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: '请求内容过大' } });
      return;
    }
    if (type === 'entity.parse.failed' || (err instanceof SyntaxError && anyErr?.status === 400)) {
      res.status(400).json({ error: { code: 'INVALID_JSON', message: '请求体不是有效的 JSON' } });
      return;
    }
    if (type === 'charset.unsupported' || type === 'encoding.unsupported') {
      res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: '不支持的请求编码' } });
      return;
    }

    console.error(`[qianheng] unhandled error on ${req.method} ${req.path}:`, anyErr?.message || String(err));
    res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: '服务暂时不可用，请稍后重试' } });
  });

  return app;
}

export default createApp;
