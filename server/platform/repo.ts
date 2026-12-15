/**
 * 体检业务仓储层：review / findings / missing / versions / comparison / share / library。
 */
import type {
  CategoryStat,
  Comparison,
  ContractType,
  Finding,
  FindingStatus,
  Grade,
  KeyTerm,
  LegalBasis,
  LibraryItem,
  MissingClause,
  ReviewDetail,
  ReviewMeta,
  ReviewStats,
  ReviewSummary,
  ShareFinding,
  ShareReport,
  SourceType,
  User,
} from '../../shared/types';
import {
  CONTRACT_TYPES,
  CONTRACT_TYPE_META,
  FINDING_STATUSES,
  SEVERITY_LABEL,
} from '../../shared/types';
import type { DB } from './db';
import { parseJson } from './db';
import { badRequest, notFound, tooLarge } from './errors';
import { newId, randomToken } from './security';
import { analyzeContract } from '../engine/analyze';
import { compareReviews } from '../engine/compare';
import { segmentClauses } from '../engine/segment';
import { RULE_VERSION } from '../engine/rules/index';
import type { CompareSide } from '../engine/types';

export const DEFAULT_STATEMENT =
  '本报告由签衡规则引擎依据规则版本 2026.12（核验基准日 2026-12-14）生成，逐项列明风险条款、法律依据、修订建议与协商要点。';

const SEV_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

export interface ReviewRow {
  id: string;
  user_id: string;
  root_id: string;
  parent_id: string | null;
  version: number;
  title: string;
  contract_type: ContractType;
  role: string;
  source_type: SourceType;
  original_text: string;
  char_count: number;
  score: number;
  grade: Grade;
  summary: string;
  key_terms: string;
  meta: string;
  share_enabled: number;
  share_token: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface FindingRow {
  id: string;
  review_id: string;
  rule_id: string;
  severity: 'high' | 'medium' | 'low';
  category: string;
  title: string;
  clause_ref: string;
  clause_index: number;
  quote: string;
  explanation: string;
  consequence: string;
  legal_basis: string;
  suggestion: string;
  revised_text: string;
  negotiation_point: string;
  confidence: number;
  estimated_loss: number;
  status: FindingStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface MissingRow {
  id: string;
  review_id: string;
  rule_id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  why: string;
  legal_basis: string;
  suggested_text: string;
  accepted: number;
  sort_order: number;
}

interface LibraryRow {
  id: string;
  slug: string;
  contract_type: ContractType;
  category: string;
  title: string;
  risky_clause: string;
  why_risky: string;
  legal_basis: string;
  safer_clause: string;
  negotiation_tip: string;
  tags: string;
  sort_order: number;
  updated_at: string;
}

function cmpRuleId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sortFindings<T extends { severity: string; estimatedLoss: number; ruleId: string }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      (SEV_RANK[a.severity] ?? 9) - (SEV_RANK[b.severity] ?? 9) ||
      b.estimatedLoss - a.estimatedLoss ||
      cmpRuleId(a.ruleId, b.ruleId),
  );
}

export function sortMissing<T extends { severity: string; ruleId: string }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => (SEV_RANK[a.severity] ?? 9) - (SEV_RANK[b.severity] ?? 9) || cmpRuleId(a.ruleId, b.ruleId),
  );
}

function rowToFinding(row: FindingRow): Finding {
  return {
    id: row.id,
    reviewId: row.review_id,
    ruleId: row.rule_id,
    severity: row.severity,
    category: row.category,
    title: row.title,
    clauseRef: row.clause_ref,
    clauseIndex: row.clause_index,
    quote: row.quote,
    explanation: row.explanation,
    consequence: row.consequence,
    legalBasis: parseJson<LegalBasis[]>(row.legal_basis, []),
    suggestion: row.suggestion,
    revisedText: row.revised_text,
    negotiationPoint: row.negotiation_point,
    confidence: row.confidence,
    estimatedLoss: row.estimated_loss,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToMissing(row: MissingRow): MissingClause {
  return {
    id: row.id,
    reviewId: row.review_id,
    ruleId: row.rule_id,
    severity: row.severity,
    title: row.title,
    why: row.why,
    legalBasis: parseJson<LegalBasis[]>(row.legal_basis, []),
    suggestedText: row.suggested_text,
    accepted: !!row.accepted,
  };
}

export function loadFindings(db: DB, reviewId: string): Finding[] {
  const rows = db.prepare('SELECT * FROM findings WHERE review_id = ? ORDER BY sort_order ASC').all(reviewId) as FindingRow[];
  return sortFindings(rows.map(rowToFinding));
}

export function loadMissing(db: DB, reviewId: string): MissingClause[] {
  const rows = db.prepare('SELECT * FROM missing_clauses WHERE review_id = ? ORDER BY sort_order ASC').all(reviewId) as MissingRow[];
  return sortMissing(rows.map(rowToMissing));
}

export function getReviewRow(db: DB, id: string): ReviewRow | undefined {
  return db.prepare('SELECT * FROM reviews WHERE id = ?').get(id) as ReviewRow | undefined;
}

export function getOwnedReviewRow(db: DB, userId: string, id: string): ReviewRow | undefined {
  return db.prepare('SELECT * FROM reviews WHERE id = ? AND user_id = ? AND deleted_at IS NULL').get(id, userId) as
    | ReviewRow
    | undefined;
}

function requireOwnedReview(db: DB, userId: string, id: string): ReviewRow {
  const row = getOwnedReviewRow(db, userId, id);
  if (!row) throw notFound('体检记录不存在或已被删除');
  return row;
}

function computeExposure(findings: Finding[]): number {
  const raw = findings
    .filter((f) => f.severity === 'high' || f.severity === 'medium')
    .reduce((sum, f) => sum + (Number(f.estimatedLoss) || 0), 0);
  return Math.min(500000, Math.round(raw / 100) * 100);
}

function computeStats(findings: Finding[], missing: MissingClause[], clauseCount: number): ReviewStats {
  const stats: ReviewStats = {
    clauseCount,
    high: 0,
    medium: 0,
    low: 0,
    missing: missing.length,
    resolved: 0,
    open: 0,
    accepted: 0,
    negotiating: 0,
    estimatedExposure: computeExposure(findings),
  };
  for (const f of findings) {
    if (f.severity === 'high') stats.high += 1;
    else if (f.severity === 'medium') stats.medium += 1;
    else stats.low += 1;
    if (f.status === 'resolved') stats.resolved += 1;
    else if (f.status === 'open') stats.open += 1;
    else if (f.status === 'accepted') stats.accepted += 1;
    else if (f.status === 'negotiating') stats.negotiating += 1;
  }
  return stats;
}

function buildSummary(row: ReviewRow, findings: Finding[], missing: MissingClause[]): ReviewSummary {
  const stats = computeStats(findings, missing, row.char_count);
  const meta = CONTRACT_TYPE_META[row.contract_type] ?? CONTRACT_TYPE_META.general;
  return {
    id: row.id,
    rootId: row.root_id,
    parentId: row.parent_id ?? null,
    version: row.version,
    title: row.title,
    contractType: row.contract_type,
    contractTypeLabel: meta.label,
    role: row.role || '',
    sourceType: row.source_type,
    score: row.score,
    grade: row.grade,
    summary: row.summary,
    charCount: row.char_count,
    findingCount: findings.length,
    highCount: stats.high,
    mediumCount: stats.medium,
    lowCount: stats.low,
    missingCount: missing.length,
    openCount: stats.open,
    resolvedCount: stats.resolved,
    estimatedExposure: stats.estimatedExposure,
    shareEnabled: !!row.share_enabled,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildMeta(row: ReviewRow, findings: Finding[], missing: MissingClause[]): ReviewMeta {
  const stored = parseJson<Partial<ReviewMeta>>(row.meta, {});
  const ct = row.contract_type;
  const typeMeta = CONTRACT_TYPE_META[ct] ?? CONTRACT_TYPE_META.general;
  const roleLabel = stored.roleLabel || typeMeta.roleLabel;
  const clauseCount = stored.stats?.clauseCount ?? 0;
  const stats = computeStats(findings, missing, clauseCount);
  const categories: CategoryStat[] = Array.isArray(stored.categories) ? stored.categories : [];
  return {
    ruleVersion: stored.ruleVersion || RULE_VERSION,
    detectedType: stored.detectedType || ct,
    detectionConfidence: typeof stored.detectionConfidence === 'number' ? stored.detectionConfidence : 1,
    detectionReason: stored.detectionReason || '',
    roleLabel,
    perspective: stored.perspective || `个人方视角（${roleLabel}）`,
    stats,
    categories,
    engine: stored.engine || 'rules',
    statement: stored.statement || (stored as { disclaimer?: string }).disclaimer || DEFAULT_STATEMENT,
  };
}

function loadVersions(db: DB, row: ReviewRow) {
  const rows = db
    .prepare(
      'SELECT id, version, score, grade, created_at, title FROM reviews WHERE root_id = ? AND user_id = ? AND deleted_at IS NULL ORDER BY version ASC, created_at ASC',
    )
    .all(row.root_id, row.user_id) as Array<{
    id: string;
    version: number;
    score: number;
    grade: Grade;
    created_at: string;
    title: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    version: r.version,
    score: r.score,
    grade: r.grade,
    createdAt: r.created_at,
    title: r.title,
  }));
}

function sideFromRow(db: DB, row: ReviewRow): CompareSide {
  const findings = loadFindings(db, row.id);
  const missing = loadMissing(db, row.id);
  let clauses: Array<{ ref: string; text: string }> = [];
  try {
    const segs = segmentClauses(row.original_text);
    clauses = segs.map((c) => ({ ref: c.ref, text: c.text }));
  } catch {
    clauses = [];
  }
  return {
    id: row.id,
    title: row.title,
    version: row.version,
    score: row.score,
    grade: row.grade,
    findings: findings.map((f) => ({
      ruleId: f.ruleId,
      severity: f.severity,
      category: f.category,
      title: f.title,
      clauseRef: f.clauseRef,
      quote: f.quote,
      explanation: f.explanation,
      suggestion: f.suggestion,
      revisedText: f.revisedText,
      negotiationPoint: f.negotiationPoint,
      legalBasis: f.legalBasis,
      estimatedLoss: f.estimatedLoss,
    })),
    missingClauses: missing.map((m) => ({
      ruleId: m.ruleId,
      title: m.title,
      severity: m.severity,
      why: m.why,
      legalBasis: m.legalBasis,
      suggestedText: m.suggestedText,
    })),
    clauses,
  };
}

/** 计算「父版本 → 本版本」的对比；根版本或父版本不存在时返回 null */
export function computeComparison(db: DB, row: ReviewRow): Comparison | null {
  if (!row.parent_id) return null;
  const parent = getReviewRow(db, row.parent_id);
  if (!parent || parent.deleted_at) return null;
  const base = sideFromRow(db, parent);
  const target = sideFromRow(db, row);
  return compareReviews(base, target);
}

export function buildReviewDetail(db: DB, row: ReviewRow): ReviewDetail {
  const findings = loadFindings(db, row.id);
  const missing = loadMissing(db, row.id);
  const summary = buildSummary(row, findings, missing);
  const meta = buildMeta(row, findings, missing);
  return {
    ...summary,
    originalText: row.original_text,
    keyTerms: parseJson<KeyTerm[]>(row.key_terms, []),
    meta,
    findings,
    missingClauses: missing,
    versions: loadVersions(db, row),
    comparison: computeComparison(db, row),
    shareToken: row.share_token ?? null,
  };
}

export function listReviewSummaries(db: DB, userId: string): ReviewSummary[] {
  const rows = db
    .prepare('SELECT * FROM reviews WHERE user_id = ? AND deleted_at IS NULL ORDER BY updated_at DESC, created_at DESC')
    .all(userId) as ReviewRow[];
  return rows.map((row) => buildSummary(row, loadFindings(db, row.id), loadMissing(db, row.id)));
}

export interface CreateReviewInput {
  text: string;
  title?: string | null;
  contractType?: string | null;
  role?: string | null;
  parentId?: string | null;
  sourceType: SourceType;
}

function defaultTitle(contractType: ContractType, date = new Date()): string {
  const short = (CONTRACT_TYPE_META[contractType] ?? CONTRACT_TYPE_META.general).shortLabel;
  return `${short}合同 · ${date.getMonth() + 1}月${date.getDate()}日体检`;
}

export function validateContractText(text: string): void {
  const trimmed = text.trim();
  if (!trimmed) throw badRequest('合同内容不能为空', 'TEXT_EMPTY');
  if (trimmed.length < 5) throw badRequest('合同内容过短，至少需要 5 个字', 'TEXT_TOO_SHORT');
  if (text.length > 60000) throw tooLarge('合同内容过长，最多支持 60,000 字', 'TEXT_TOO_LONG');
}

export function normalizeContractType(input: string | null | undefined): 'auto' | ContractType {
  if (input === undefined || input === null || input === '' || input === 'auto') return 'auto';
  if ((CONTRACT_TYPES as string[]).includes(input)) return input as ContractType;
  throw badRequest('合同类型不正确');
}

export function createReviewRecord(db: DB, userId: string, input: CreateReviewInput): { row: ReviewRow } {
  const text = input.text;
  validateContractText(text);

  const contractType = normalizeContractType(input.contractType);
  let role = '';
  if (input.role !== undefined && input.role !== null) {
    if (typeof input.role !== 'string') throw badRequest('角色参数不正确');
    role = input.role.trim();
    if (role.length > 60) throw badRequest('角色说明最长 60 个字');
  }

  let title = '';
  if (input.title !== undefined && input.title !== null && String(input.title).trim() !== '') {
    title = String(input.title).trim();
    if (title.length > 60) throw badRequest('标题最长 60 个字');
  }

  const id = newId('rev');
  let rootId: string;
  let parentId: string | null = null;
  let version = 1;
  if (input.parentId && String(input.parentId).trim()) {
    const parent = getOwnedReviewRow(db, userId, String(input.parentId).trim());
    if (!parent) throw notFound('原合同版本不存在或已被删除');
    parentId = parent.id;
    rootId = parent.root_id;
    // 始终基于同一合同链的最新版本号递增，避免从旧版本（如 V1）发起修订时产生重复的 V2
    const latest = db
      .prepare('SELECT MAX(version) AS maxVersion FROM reviews WHERE root_id = ? AND user_id = ? AND deleted_at IS NULL')
      .get(rootId, userId) as { maxVersion: number | null } | undefined;
    version = Math.max(parent.version, latest?.maxVersion ?? 0) + 1;
  } else {
    rootId = id;
  }

  const analysis = analyzeContract({
    text,
    contractType: contractType === 'auto' ? 'auto' : contractType,
    role: role || undefined,
  });

  const detectedType = analysis.detectedType;
  if (!title) title = defaultTitle(detectedType);

  const now = new Date().toISOString();

  const insertReview = db.prepare(`
    INSERT INTO reviews
      (id, user_id, root_id, parent_id, version, title, contract_type, role, source_type, original_text, char_count,
       score, grade, summary, key_terms, meta, share_enabled, share_token, deleted_at, created_at, updated_at)
    VALUES
      (@id, @userId, @rootId, @parentId, @version, @title, @contractType, @role, @sourceType, @originalText, @charCount,
       @score, @grade, @summary, @keyTerms, @meta, 0, NULL, NULL, @now, @now)
  `);

  const insertFinding = db.prepare(`
    INSERT INTO findings
      (id, review_id, rule_id, severity, category, title, clause_ref, clause_index, quote, explanation, consequence,
       legal_basis, suggestion, revised_text, negotiation_point, confidence, estimated_loss, status, sort_order, created_at, updated_at)
    VALUES
      (@id, @reviewId, @ruleId, @severity, @category, @title, @clauseRef, @clauseIndex, @quote, @explanation, @consequence,
       @legalBasis, @suggestion, @revisedText, @negotiationPoint, @confidence, @estimatedLoss, 'open', @sortOrder, @now, @now)
  `);

  const insertMissing = db.prepare(`
    INSERT INTO missing_clauses
      (id, review_id, rule_id, severity, title, why, legal_basis, suggested_text, accepted, sort_order)
    VALUES
      (@id, @reviewId, @ruleId, @severity, @title, @why, @legalBasis, @suggestedText, 0, @sortOrder)
  `);

  const tx = db.transaction(() => {
    insertReview.run({
      id,
      userId,
      rootId,
      parentId,
      version,
      title,
      contractType: detectedType,
      role,
      sourceType: input.sourceType,
      originalText: text,
      charCount: text.length,
      score: analysis.score,
      grade: analysis.grade,
      summary: analysis.summary,
      keyTerms: JSON.stringify(analysis.keyTerms ?? []),
      meta: JSON.stringify(analysis.meta ?? {}),
      now,
    });

    (analysis.findings ?? []).forEach((f, index) => {
      insertFinding.run({
        id: newId('fnd'),
        reviewId: id,
        ruleId: f.ruleId,
        severity: f.severity,
        category: f.category,
        title: f.title,
        clauseRef: f.clauseRef,
        clauseIndex: f.clauseIndex,
        quote: f.quote,
        explanation: f.explanation,
        consequence: f.consequence,
        legalBasis: JSON.stringify(f.legalBasis ?? []),
        suggestion: f.suggestion,
        revisedText: f.revisedText,
        negotiationPoint: f.negotiationPoint,
        confidence: f.confidence,
        estimatedLoss: f.estimatedLoss,
        sortOrder: index,
        now,
      });
    });

    (analysis.missingClauses ?? []).forEach((m, index) => {
      insertMissing.run({
        id: newId('mis'),
        reviewId: id,
        ruleId: m.ruleId,
        severity: m.severity,
        title: m.title,
        why: m.why,
        legalBasis: JSON.stringify(m.legalBasis ?? []),
        suggestedText: m.suggestedText,
        sortOrder: index,
      });
    });
  });
  tx();

  const row = getReviewRow(db, id);
  if (!row) throw new Error('review insert failed');
  return { row };
}

export function getReviewDetailForUser(db: DB, userId: string, id: string): ReviewDetail {
  const row = requireOwnedReview(db, userId, id);
  return buildReviewDetail(db, row);
}

export function updateReview(
  db: DB,
  userId: string,
  id: string,
  input: { title?: string; shareEnabled?: boolean },
): ReviewDetail {
  const row = requireOwnedReview(db, userId, id);
  const now = new Date().toISOString();
  let title = row.title;
  if (input.title !== undefined) {
    if (typeof input.title !== 'string') throw badRequest('标题格式不正确');
    title = input.title.trim();
    if (title.length < 1 || title.length > 60) throw badRequest('标题长度需为 1–60 个字');
  }
  let shareEnabled = row.share_enabled;
  let shareToken = row.share_token;
  if (input.shareEnabled !== undefined) {
    if (typeof input.shareEnabled !== 'boolean') throw badRequest('分享开关参数不正确');
    shareEnabled = input.shareEnabled ? 1 : 0;
    if (input.shareEnabled && !shareToken) {
      shareToken = newShareToken();
    }
  }
  db.prepare('UPDATE reviews SET title = ?, share_enabled = ?, share_token = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    title,
    shareEnabled,
    shareToken,
    now,
    id,
    userId,
  );
  const updated = getReviewRow(db, id);
  if (!updated) throw notFound('体检记录不存在或已被删除');
  return buildReviewDetail(db, updated);
}

export function newShareToken(): string {
  // 16 字节随机 hex（32 字符）
  return randomToken(16);
}

export function setShareEnabled(
  db: DB,
  userId: string,
  id: string,
  enabled: boolean,
): { enabled: boolean; token: string | null } {
  const row = requireOwnedReview(db, userId, id);
  const now = new Date().toISOString();
  let token = row.share_token;
  if (enabled && !token) token = newShareToken();
  db.prepare('UPDATE reviews SET share_enabled = ?, share_token = ?, updated_at = ? WHERE id = ? AND user_id = ?').run(
    enabled ? 1 : 0,
    token,
    now,
    id,
    userId,
  );
  return { enabled, token: enabled ? token : null };
}

export function softDeleteReview(db: DB, userId: string, id: string): void {
  const row = requireOwnedReview(db, userId, id);
  const now = new Date().toISOString();
  db.prepare('UPDATE reviews SET deleted_at = ?, share_enabled = 0, updated_at = ? WHERE root_id = ? AND user_id = ? AND deleted_at IS NULL').run(
    now,
    now,
    row.root_id,
    userId,
  );
}

export function updateFindingStatus(
  db: DB,
  userId: string,
  reviewId: string,
  findingId: string,
  status: FindingStatus | undefined,
): Finding {
  const review = requireOwnedReview(db, userId, reviewId);
  const row = db.prepare('SELECT * FROM findings WHERE id = ? AND review_id = ?').get(findingId, reviewId) as FindingRow | undefined;
  if (!row) throw notFound('风险项不存在');
  if (status !== undefined) {
    if (!FINDING_STATUSES.includes(status)) throw badRequest('风险状态取值不正确');
    const now = new Date().toISOString();
    db.prepare('UPDATE findings SET status = ?, updated_at = ? WHERE id = ? AND review_id = ?').run(status, now, findingId, reviewId);
    db.prepare('UPDATE reviews SET updated_at = ? WHERE id = ?').run(now, review.id);
    const updated = db.prepare('SELECT * FROM findings WHERE id = ?').get(findingId) as FindingRow;
    return rowToFinding(updated);
  }
  return rowToFinding(row);
}

export function updateMissingAccepted(
  db: DB,
  userId: string,
  reviewId: string,
  missingId: string,
  accepted: boolean | undefined,
): MissingClause {
  const review = requireOwnedReview(db, userId, reviewId);
  const row = db.prepare('SELECT * FROM missing_clauses WHERE id = ? AND review_id = ?').get(missingId, reviewId) as
    | MissingRow
    | undefined;
  if (!row) throw notFound('缺失条款项不存在');
  if (accepted !== undefined) {
    if (typeof accepted !== 'boolean') throw badRequest('参数 accepted 需为布尔值');
    db.prepare('UPDATE missing_clauses SET accepted = ? WHERE id = ? AND review_id = ?').run(accepted ? 1 : 0, missingId, reviewId);
    db.prepare('UPDATE reviews SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), review.id);
    const updated = db.prepare('SELECT * FROM missing_clauses WHERE id = ?').get(missingId) as MissingRow;
    return rowToMissing(updated);
  }
  return rowToMissing(row);
}

/** 公开分享报告：严格脱敏，不返回原文/标题/引用/金额 */
export function getPublicShareReport(db: DB, token: string): ShareReport {
  if (!token) throw notFound('分享链接不存在或已关闭');
  const row = db.prepare('SELECT * FROM reviews WHERE share_token = ? AND share_enabled = 1 AND deleted_at IS NULL').get(token) as
    | ReviewRow
    | undefined;
  if (!row) throw notFound('分享链接不存在或已关闭');
  const findings = loadFindings(db, row.id);
  const missing = loadMissing(db, row.id);
  const summary = buildSummary(row, findings, missing);
  const meta = buildMeta(row, findings, missing);
  const typeMeta = CONTRACT_TYPE_META[row.contract_type] ?? CONTRACT_TYPE_META.general;
  const topFindings: ShareFinding[] = findings.slice(0, 5).map((f) => ({
    severity: f.severity,
    category: f.category,
    title: f.title,
    explanation: f.explanation,
    suggestion: f.suggestion,
    legalBasis: f.legalBasis,
  }));
  return {
    token,
    contractType: row.contract_type,
    contractTypeLabel: typeMeta.label,
    audience: typeMeta.audience,
    score: row.score,
    grade: row.grade,
    summary: row.summary,
    createdAt: row.created_at,
    stats: {
      high: summary.highCount,
      medium: summary.mediumCount,
      low: summary.lowCount,
      missing: summary.missingCount,
      clauseCount: meta.stats.clauseCount,
    },
    topFindings,
    categories: meta.categories,
    ruleVersion: meta.ruleVersion,
    statement: meta.statement,
  };
}

// ---------------- 条款库 ----------------

function rowToLibraryItem(row: LibraryRow): LibraryItem {
  return {
    id: row.id,
    slug: row.slug,
    contractType: row.contract_type,
    category: row.category,
    title: row.title,
    riskyClause: row.risky_clause,
    whyRisky: row.why_risky,
    legalBasis: parseJson<LegalBasis[]>(row.legal_basis, []),
    saferClause: row.safer_clause,
    negotiationTip: row.negotiation_tip,
    tags: parseJson<string[]>(row.tags, []),
    updatedAt: row.updated_at,
  };
}

export function listLibrary(db: DB, type?: string | null, q?: string | null): LibraryItem[] {
  let rows: LibraryRow[];
  if (type) {
    rows = db.prepare('SELECT * FROM library_items WHERE contract_type = ? ORDER BY sort_order ASC, slug ASC').all(type) as LibraryRow[];
  } else {
    rows = db.prepare('SELECT * FROM library_items ORDER BY sort_order ASC, slug ASC').all() as LibraryRow[];
  }
  const items = rows.map(rowToLibraryItem);
  const query = (q || '').trim().toLowerCase();
  if (!query) return items;
  return items.filter((item) => {
    const haystack = [item.title, item.riskyClause, item.whyRisky, item.category, ...item.tags].join('\n').toLowerCase();
    return haystack.includes(query);
  });
}

export function getLibraryItemBySlug(db: DB, slug: string): LibraryItem {
  const row = db.prepare('SELECT * FROM library_items WHERE slug = ?').get(slug) as LibraryRow | undefined;
  if (!row) throw notFound('条款不存在');
  return rowToLibraryItem(row);
}

export function countLibrary(db: DB): number {
  const row = db.prepare('SELECT COUNT(*) AS c FROM library_items').get() as { c: number };
  return row?.c ?? 0;
}

// ---------------- 账户 ----------------

export function listAllReviewDetails(db: DB, userId: string): ReviewDetail[] {
  const rows = db
    .prepare('SELECT * FROM reviews WHERE user_id = ? AND deleted_at IS NULL ORDER BY created_at ASC, version ASC')
    .all(userId) as ReviewRow[];
  return rows.map((row) => buildReviewDetail(db, row));
}

export function deleteUserAccount(db: DB, userId: string): void {
  const tx = db.transaction(() => {
    // 反馈记录保留用于产品改进，但解除与已删除账户的关联，避免悬空引用
    db.prepare('UPDATE feedback SET user_id = NULL, email = NULL WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  });
  tx();
}

export function cleanupDemoUsers(db: DB, maxAgeDays = 7): number {
  const cutoff = new Date(Date.now() - maxAgeDays * 24 * 60 * 60 * 1000).toISOString();
  const result = db
    .prepare("DELETE FROM users WHERE is_demo = 1 AND COALESCE(last_seen_at, created_at) < ?")
    .run(cutoff);
  return result.changes;
}

export { SEVERITY_LABEL };
export type { User };
