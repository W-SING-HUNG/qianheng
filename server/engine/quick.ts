import type { QuickCheckMatch, QuickCheckResponse, Severity } from '../../shared/types';
import { normalizeText } from './segment';
import { detectContractType } from './detect';
import { ALL_RULES } from './rules/index';
import { ENGINE_STATEMENT } from './analyze';

const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

function safeTest(re: RegExp, text: string): boolean {
  const flags = re.flags.replace(/g/g, '').replace(/y/g, '');
  return new RegExp(re.source, flags).test(text);
}

function sentenceAt(text: string, pos: number): string {
  let start = pos;
  while (start > 0 && !'。！？；\n'.includes(text[start - 1])) start--;
  let end = pos;
  while (end < text.length && !'。！？；\n'.includes(text[end])) end++;
  if (end < text.length) end++;
  return text.slice(start, end);
}

function ruleMatchesText(rule: (typeof ALL_RULES)[number], text: string): boolean {
  for (const p of rule.patterns) {
    const flags = p.re.flags.includes('g') ? p.re.flags : `${p.re.flags}g`;
    const re = new RegExp(p.re.source, flags);
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) {
        re.lastIndex += 1;
        continue;
      }
      if (rule.negativePatterns) {
        const sent = sentenceAt(text, m.index);
        if (rule.negativePatterns.some((np) => safeTest(np, sent))) continue;
      }
      return true;
    }
  }
  return false;
}

export function quickCheck(text: string): QuickCheckResponse {
  const norm = normalizeText(text ?? '').slice(0, 800);
  // 先判断片段更像哪类合同：若特征明显，只匹配该类型规则 + 通用规则，避免跨类型误报
  // （例如租房押金条款被劳动合同的「押金」规则命中）。特征不足时回退到全量规则。
  const detection = detectContractType(norm);
  const candidates =
    detection.type === 'general'
      ? ALL_RULES
      : ALL_RULES.filter(
          (r) => r.contractTypes === 'all' || r.contractTypes.includes(detection.type),
        );
  const matched: Array<{ rule: (typeof ALL_RULES)[number]; order: number }> = [];
  candidates.forEach((rule, order) => {
    if (ruleMatchesText(rule, norm)) matched.push({ rule, order });
  });

  matched.sort((a, b) => {
    const sr = SEVERITY_RANK[a.rule.severity] - SEVERITY_RANK[b.rule.severity];
    if (sr !== 0) return sr;
    return a.order - b.order;
  });

  const top = matched.slice(0, 4);
  const matches: QuickCheckMatch[] = top.map(({ rule }) => ({
    ruleId: rule.id,
    title: rule.title,
    severity: rule.severity,
    category: rule.category,
    explanation: rule.explanation,
    suggestion: rule.suggestion,
    legalBasis: rule.legalBasis,
  }));

  const high = matches.filter((m) => m.severity === 'high').length;
  const medium = matches.filter((m) => m.severity === 'medium').length;
  const low = matches.filter((m) => m.severity === 'low').length;
  const level: Severity | 'none' = high > 0 ? 'high' : medium > 0 ? 'medium' : low > 0 ? 'low' : 'none';

  let summary: string;
  if (matches.length === 0) {
    summary = '这段文字暂未命中已知高风险条款，但仍建议对整份合同做一次完整体检。';
  } else {
    const parts: string[] = [];
    if (high > 0) parts.push(`${high} 处高风险`);
    if (medium > 0) parts.push(`${medium} 处中风险`);
    if (low > 0) parts.push(`${low} 处提示`);
    summary = `发现 ${parts.join('、')}，建议重点核对。`;
  }

  return {
    count: matches.length,
    level,
    summary,
    matches,
    statement: ENGINE_STATEMENT,
  };
}
