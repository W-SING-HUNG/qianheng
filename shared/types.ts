/**
 * 签衡 QianHeng — 前后端共享类型与常量
 * 所有 API 响应均以本文件中的类型为准（见 docs/architecture/api-contract.md）。
 */

export type ContractType = 'rent' | 'labor' | 'freelance' | 'prepaid' | 'general';
export type Severity = 'high' | 'medium' | 'low';
export type FindingStatus = 'open' | 'negotiating' | 'resolved' | 'accepted';
export type Grade = 'A' | 'B' | 'C' | 'D';
export type Plan = 'free' | 'pro' | 'team';
export type SourceType = 'paste' | 'upload' | 'sample' | 'demo';

export const CONTRACT_TYPES: ContractType[] = ['rent', 'labor', 'freelance', 'prepaid', 'general'];

export interface ContractTypeMeta {
  id: ContractType;
  label: string;
  shortLabel: string;
  audience: string;
  description: string;
  roleLabel: string;
}

export const CONTRACT_TYPE_META: Record<ContractType, ContractTypeMeta> = {
  rent: {
    id: 'rent',
    label: '房屋租赁合同',
    shortLabel: '租房',
    audience: '租客视角',
    description: '押金、维修、提前退租、涨租、二房东与安全责任',
    roleLabel: '租客',
  },
  labor: {
    id: 'labor',
    label: '劳动合同',
    shortLabel: '劳动',
    audience: '员工视角',
    description: '试用期、社保、加班费、竞业限制、调岗降薪与解除补偿',
    roleLabel: '员工',
  },
  freelance: {
    id: 'freelance',
    label: '自由职业 / 服务外包合同',
    shortLabel: '外包',
    audience: '服务提供方（乙方）视角',
    description: '付款节点、验收与改稿、知识产权、任意解除与背靠背条款',
    roleLabel: '服务提供方（乙方）',
  },
  prepaid: {
    id: 'prepaid',
    label: '培训 / 健身预付式合同',
    shortLabel: '预付',
    audience: '消费者视角',
    description: '七日退款、霸王条款、转卡、退费折算、自动续费与闭店风险',
    roleLabel: '学员 / 消费者',
  },
  general: {
    id: 'general',
    label: '通用合同',
    shortLabel: '通用',
    audience: '个人签约方视角',
    description: '格式条款、违约金、定金、管辖、免责与隐私条款',
    roleLabel: '个人签约方',
  },
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  high: '高风险',
  medium: '中风险',
  low: '提示',
};

export const GRADE_LABEL: Record<Grade, string> = {
  A: '低风险',
  B: '中低风险',
  C: '中高风险',
  D: '高风险',
};

export const FINDING_STATUS_LABEL: Record<FindingStatus, string> = {
  open: '待处理',
  negotiating: '协商中',
  resolved: '已解决',
  accepted: '接受风险',
};

export const FINDING_STATUSES: FindingStatus[] = ['open', 'negotiating', 'resolved', 'accepted'];

export interface LegalBasis {
  law: string;
  article: string;
  gist: string;
  effective?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  plan: Plan;
  createdAt: string;
}

export interface AuthResponse {
  user: User;
}

export interface Finding {
  id: string;
  reviewId: string;
  ruleId: string;
  severity: Severity;
  category: string;
  title: string;
  clauseRef: string;
  clauseIndex: number;
  quote: string;
  explanation: string;
  consequence: string;
  legalBasis: LegalBasis[];
  suggestion: string;
  revisedText: string;
  negotiationPoint: string;
  confidence: number;
  estimatedLoss: number;
  status: FindingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface MissingClause {
  id: string;
  reviewId: string;
  ruleId: string;
  severity: Severity;
  title: string;
  why: string;
  legalBasis: LegalBasis[];
  suggestedText: string;
  accepted: boolean;
}

export interface KeyTerm {
  label: string;
  value: string;
  note?: string;
  risk?: Severity | null;
}

export interface CategoryStat {
  category: string;
  count: number;
  high: number;
  medium: number;
  low: number;
}

export interface ReviewStats {
  clauseCount: number;
  high: number;
  medium: number;
  low: number;
  missing: number;
  resolved: number;
  open: number;
  accepted: number;
  negotiating: number;
  estimatedExposure: number;
}

export interface ReviewMeta {
  ruleVersion: string;
  detectedType: ContractType;
  detectionConfidence: number;
  detectionReason: string;
  roleLabel: string;
  perspective: string;
  stats: ReviewStats;
  categories: CategoryStat[];
  engine: 'rules' | 'hybrid';
  statement: string;
}

export interface ReviewSummary {
  id: string;
  rootId: string;
  parentId: string | null;
  version: number;
  title: string;
  contractType: ContractType;
  contractTypeLabel: string;
  role: string;
  sourceType: SourceType;
  score: number;
  grade: Grade;
  summary: string;
  charCount: number;
  findingCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  missingCount: number;
  openCount: number;
  resolvedCount: number;
  estimatedExposure: number;
  shareEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VersionRef {
  id: string;
  version: number;
  score: number;
  grade: Grade;
  createdAt: string;
  title: string;
}

export interface FindingLite {
  ruleId: string;
  severity: Severity;
  category: string;
  title: string;
  clauseRef: string;
  quote: string;
  explanation: string;
  suggestion: string;
  revisedText: string;
  negotiationPoint: string;
  legalBasis: LegalBasis[];
  estimatedLoss: number;
}

export interface FindingDelta {
  ruleId: string;
  title: string;
  severity: Severity;
  category: string;
  changeType: 'resolved' | 'persisting' | 'added';
  before: FindingLite | null;
  after: FindingLite | null;
  changeNote: string;
}

export interface MissingDelta {
  ruleId: string;
  title: string;
  severity: Severity;
  changeType: 'resolved' | 'persisting' | 'added';
  before: MissingClause | null;
  after: MissingClause | null;
}

export interface ClauseDiff {
  clauseRef: string;
  status: 'unchanged' | 'modified' | 'added' | 'removed';
  before: string;
  after: string;
}

export interface Comparison {
  baseReviewId: string;
  targetReviewId: string;
  baseVersion: number;
  targetVersion: number;
  baseTitle: string;
  targetTitle: string;
  scoreBefore: number;
  scoreAfter: number;
  scoreDelta: number;
  gradeBefore: Grade;
  gradeAfter: Grade;
  resolved: FindingDelta[];
  persisting: FindingDelta[];
  added: FindingDelta[];
  missingResolved: MissingDelta[];
  missingPersisting: MissingDelta[];
  missingAdded: MissingDelta[];
  clauseDiffs: ClauseDiff[];
  summary: string;
  generatedAt: string;
}

export interface ReviewDetail extends ReviewSummary {
  originalText: string;
  keyTerms: KeyTerm[];
  meta: ReviewMeta;
  findings: Finding[];
  missingClauses: MissingClause[];
  versions: VersionRef[];
  comparison: Comparison | null;
  shareToken: string | null;
}

export interface ReviewListResponse {
  reviews: ReviewSummary[];
}

export interface ReviewCreateResponse {
  review: ReviewDetail;
  comparison: Comparison | null;
}

export interface UpdateFindingRequest {
  status?: FindingStatus;
}

export interface UpdateMissingRequest {
  accepted?: boolean;
}

export interface UpdateReviewRequest {
  title?: string;
  shareEnabled?: boolean;
}

export interface ShareInfo {
  enabled: boolean;
  token: string | null;
  path: string | null;
  url: string | null;
}

export interface ShareFinding {
  severity: Severity;
  category: string;
  title: string;
  explanation: string;
  suggestion: string;
  legalBasis: LegalBasis[];
}

export interface ShareReport {
  token: string;
  contractType: ContractType;
  contractTypeLabel: string;
  audience: string;
  score: number;
  grade: Grade;
  summary: string;
  createdAt: string;
  stats: {
    high: number;
    medium: number;
    low: number;
    missing: number;
    clauseCount: number;
  };
  topFindings: ShareFinding[];
  categories: CategoryStat[];
  ruleVersion: string;
  statement: string;
}

export type NegotiationTone = 'friendly' | 'firm' | 'formal';
export type NegotiationChannel = 'wechat' | 'email';

export interface NegotiationRequest {
  findingIds?: string[];
  tone?: NegotiationTone;
  channel?: NegotiationChannel;
}

export interface NegotiationResponse {
  text: string;
  tone: NegotiationTone;
  channel: NegotiationChannel;
  includedRuleIds: string[];
  generatedAt: string;
}

export interface QuickCheckRequest {
  text: string;
}

export interface QuickCheckMatch {
  ruleId: string;
  title: string;
  severity: Severity;
  category: string;
  explanation: string;
  suggestion: string;
  legalBasis: LegalBasis[];
}

export interface QuickCheckResponse {
  count: number;
  level: Severity | 'none';
  summary: string;
  matches: QuickCheckMatch[];
  statement: string;
}

export interface LibraryItem {
  id: string;
  slug: string;
  contractType: ContractType;
  category: string;
  title: string;
  riskyClause: string;
  whyRisky: string;
  legalBasis: LegalBasis[];
  saferClause: string;
  negotiationTip: string;
  tags: string[];
  updatedAt: string;
}

export interface SampleMeta {
  id: string;
  title: string;
  contractType: ContractType;
  contractTypeLabel: string;
  description: string;
  highlights: string[];
  charCount: number;
  roleLabel: string;
}

export interface SampleDetail extends SampleMeta {
  text: string;
}

export interface SamplePreviewRisk {
  severity: Severity;
  category: string;
  clauseRef: string;
  title: string;
  quote: string;
  explanation: string;
  legal: Array<{ law: string; article: string; effective?: string }>;
  revised: string;
  talk: string;
}

/** 示例合同真实分析节选（落地页示例报告预览用，由引擎实时生成） */
export interface SamplePreview {
  id: string;
  tab: string;
  title: string;
  role: string;
  score: number;
  grade: Grade;
  high: number;
  medium: number;
  low: number;
  missing: number;
  summary: string;
  risks: SamplePreviewRisk[];
}

export interface PlatformStats {
  ruleCount: number;
  legalRefCount: number;
  libraryCount: number;
  contractTypeCount: number;
  ruleVersion: string;
  updatedAt: string;
}

export interface PlatformMeta {
  name: string;
  tagline: string;
  stats: PlatformStats;
  samples: SampleMeta[];
  contractTypes: ContractTypeMeta[];
  updatedAt: string;
}

export interface FeedbackRequest {
  category: 'bug' | 'idea' | 'content' | 'other';
  content: string;
  email?: string;
}

export interface WaitlistRequest {
  email: string;
  plan: 'pro' | 'team';
  note?: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthResponse {
  ok: boolean;
  name: string;
  version: string;
  time: string;
}
