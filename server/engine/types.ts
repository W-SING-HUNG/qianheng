import type {
  ClauseDiff,
  Comparison,
  ContractType,
  FindingDelta,
  Grade,
  KeyTerm,
  LegalBasis,
  MissingDelta,
  QuickCheckResponse,
  ReviewStats,
  Severity,
  CategoryStat,
} from '../../shared/types';

/** 规则模式：re 为匹配表达式；weight 可覆盖命中权重（默认按严重度） */
export interface RulePattern {
  re: RegExp;
  weight?: number;
}

/** 单条风险规则（面向个人/弱势方视角） */
export interface RiskRule {
  id: string;
  /** 适用的合同类型；'all' 表示所有类型（通用规则） */
  contractTypes: ContractType[] | 'all';
  category: string;
  severity: Severity;
  title: string;
  /** 命中任一模式即视为命中；同一规则只输出一次（取最高权重命中） */
  patterns: RulePattern[];
  /** 命中这些模式时豁免（例如明确约定由房东负责维修） */
  negativePatterns?: RegExp[];
  explanation: string;
  consequence: string;
  legalBasis: LegalBasis[];
  suggestion: string;
  revisedText: string;
  negotiationPoint: string;
  /** 预计风险敞口（元），按规则库标准测算，用于风险排序 */
  estimatedLoss: number;
  /** 可覆盖默认扣分权重 */
  weight?: number;
  /** 可选：覆盖默认置信度（0–1） */
  confidence?: number;
  /** 规则来源/版本说明（可选） */
  note?: string;
}

/** 缺失条款规则：presentPatterns 全部未命中时输出 */
export interface MissingRule {
  id: string;
  contractTypes: ContractType[];
  category: string;
  severity: Severity;
  title: string;
  /** 任一模式命中即认为合同已包含该类保护（可多个模式满足其一） */
  presentPatterns: RegExp[];
  why: string;
  legalBasis: LegalBasis[];
  suggestedText: string;
  /** 可选：仅当合同文本命中该正则时才检查此缺失项（如竞业限制补偿仅在出现竞业限制时检查） */
  onlyIfPresent?: RegExp;
}

export interface RawFinding {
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
}

export interface RawMissingClause {
  ruleId: string;
  severity: Severity;
  title: string;
  why: string;
  legalBasis: LegalBasis[];
  suggestedText: string;
}

export interface AnalysisMeta {
  ruleVersion: string;
  detectedType: ContractType;
  detectionConfidence: number;
  detectionReason: string;
  roleLabel: string;
  perspective: string;
  stats: ReviewStats;
  categories: CategoryStat[];
  engine: 'rules';
  statement: string;
}

export interface AnalysisResult {
  detectedType: ContractType;
  detectionConfidence: number;
  detectionReason: string;
  score: number;
  grade: Grade;
  summary: string;
  keyTerms: KeyTerm[];
  findings: RawFinding[];
  missingClauses: RawMissingClause[];
  meta: AnalysisMeta;
}

export interface AnalyzeInput {
  text: string;
  contractType?: ContractType | 'auto';
  role?: string;
}

export interface CompareSide {
  id: string;
  title: string;
  version: number;
  score: number;
  grade: Grade;
  findings: Array<Pick<RawFinding, 'ruleId' | 'severity' | 'category' | 'title' | 'clauseRef' | 'quote' | 'explanation' | 'suggestion' | 'revisedText' | 'negotiationPoint' | 'legalBasis' | 'estimatedLoss'>>;
  missingClauses: Array<Pick<RawMissingClause, 'ruleId' | 'title' | 'severity' | 'why' | 'legalBasis' | 'suggestedText'>>;
  /** 可选：按条款 ref 对齐的条款文本，用于生成 clauseDiffs */
  clauses?: Array<{ ref: string; text: string }>;
}

export type { Comparison, ClauseDiff, FindingDelta, MissingDelta, QuickCheckResponse };
