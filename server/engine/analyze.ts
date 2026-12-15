import {
  CONTRACT_TYPE_META,
  GRADE_LABEL,
  type CategoryStat,
  type ContractType,
  type Grade,
  type KeyTerm,
  type Severity,
} from '../../shared/types';
import type {
  AnalysisResult,
  AnalyzeInput,
  RawFinding,
  RawMissingClause,
  RiskRule,
} from './types';
import { detectContractType } from './detect';
import { normalizeText, segmentClauses, type Clause } from './segment';
import { ALL_MISSING, ALL_RULES, RULE_VERSION } from './rules/index';

export const ENGINE_STATEMENT =
  '本报告由签衡规则引擎依据规则版本 2026.12（核验基准日 2026-12-14）生成，逐项列明风险条款、法律依据、修订建议与协商要点。';

const FINDING_WEIGHT: Record<Severity, number> = { high: 10, medium: 5, low: 2 };
const MISSING_WEIGHT: Record<Severity, number> = { high: 5, medium: 3, low: 1 };
const SEVERITY_RANK: Record<Severity, number> = { high: 0, medium: 1, low: 2 };

interface Sentence {
  start: number;
  end: number;
  text: string;
}

function splitSentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '。' || ch === '！' || ch === '？' || ch === '；' || ch === '\n') {
      let end = i + 1;
      while (end < text.length && /[”’」』）)]/.test(text[end])) end++;
      out.push({ start, end, text: text.slice(start, end) });
      start = end;
      i = end - 1;
    }
  }
  if (start < text.length) out.push({ start, end: text.length, text: text.slice(start) });
  return out;
}

function safeTest(re: RegExp, text: string): boolean {
  const flags = re.flags.replace(/g/g, '').replace(/y/g, '');
  return new RegExp(re.source, flags).test(text);
}

function extractQuote(clauseText: string, matchStart: number, matchEnd: number, sentences: Sentence[]): string {
  let si = sentences.findIndex((s) => matchStart >= s.start && matchStart < s.end);
  if (si < 0) si = sentences.findIndex((s) => matchEnd > s.start && matchStart < s.end);
  if (si < 0) {
    const raw = clauseText.slice(matchStart, matchEnd).trim();
    return raw;
  }
  let s = sentences[si];
  let qStart = s.start;
  let qEnd = s.end;

  // 过短（< 8 字）向相邻句扩展
  let guard = 0;
  while (clauseText.slice(qStart, qEnd).trim().length < 8 && guard < 6) {
    guard++;
    if (si + 1 < sentences.length) {
      si++;
      qEnd = sentences[si].end;
    } else if (si > 0) {
      si--;
      qStart = sentences[si].start;
    } else {
      break;
    }
  }

  // 过长（> 180 字）围绕命中位置截取
  if (qEnd - qStart > 180) {
    let wStart = Math.max(qStart, matchStart - 70);
    let wEnd = Math.min(qEnd, matchEnd + 70);
    if (wEnd - wStart > 180) {
      wStart = Math.max(qStart, matchEnd - 180);
      wEnd = Math.min(qEnd, wStart + 180);
    }
    qStart = wStart;
    qEnd = wEnd;
  }

  let quote = clauseText.slice(qStart, qEnd);
  // 去除首尾空白并保持偏移正确
  const lead = quote.length - quote.trimStart().length;
  quote = quote.trim();
  if (!quote) return clauseText.slice(matchStart, matchEnd).trim();
  return quote;
}

interface RuleHit {
  rule: RiskRule;
  weight: number;
  clause: Clause;
  quote: string;
  matchStart: number;
}

function matchRule(rule: RiskRule, clauses: Clause[]): RuleHit | null {
  let best: RuleHit | null = null;
  for (const clause of clauses) {
    if (!clause.text) continue;
    const sentences = splitSentences(clause.text);
    for (const p of rule.patterns) {
      const flags = p.re.flags.includes('g') ? p.re.flags : `${p.re.flags}g`;
      const re = new RegExp(p.re.source, flags);
      const weight = p.weight ?? FINDING_WEIGHT[rule.severity];
      let m: RegExpExecArray | null;
      while ((m = re.exec(clause.text)) !== null) {
        if (m[0].length === 0) {
          re.lastIndex += 1;
          continue;
        }
        const mStart = m.index;
        const mEnd = m.index + m[0].length;
        // 否定/豁免：同一句内命中 negativePatterns 则跳过
        const sent = sentences.find((s) => mStart >= s.start && mStart < s.end);
        if (rule.negativePatterns && sent) {
          if (rule.negativePatterns.some((np) => safeTest(np, sent.text))) continue;
        }
        if (!best || weight > best.weight) {
          const quote = extractQuote(clause.text, mStart, mEnd, sentences);
          best = { rule, weight, clause, quote, matchStart: mStart };
        }
        // 同权重保留最早命中；继续扫描以寻找更高权重
      }
    }
  }
  return best;
}

function comparePriority(a: RawFinding, b: RawFinding, orderA: number, orderB: number): number {
  const sr = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
  if (sr !== 0) return sr;
  if (b.estimatedLoss !== a.estimatedLoss) return b.estimatedLoss - a.estimatedLoss;
  return orderA - orderB;
}

function computeScore(raw: number): number {
  if (raw <= 0) return 100;
  return Math.max(15, 100 - Math.round(100 * (1 - Math.exp(-raw / 85))));
}

function gradeOf(score: number): Grade {
  if (score >= 85) return 'A';
  if (score >= 70) return 'B';
  if (score >= 50) return 'C';
  return 'D';
}

/* ------------------------------ 关键条款抽取 ------------------------------ */

function clip(s: string, max = 28): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

function pad2(n: string): string {
  return n.padStart(2, '0');
}

function extractCourt(text: string): string | null {
  const m = /(?:向|由|提交)([^。；\n，；]{0,18}?(?:人民法院|法院|仲裁委员会))/.exec(text);
  if (m) return m[1].trim();
  const m2 = /([^。；\n，；]{0,12}?(?:人民法院|法院|仲裁委员会))(?:管辖|提起诉讼|起诉|仲裁)?/.exec(text);
  return m2 ? m2[1].trim() : null;
}

function extractRentTerms(text: string): KeyTerm[] {
  const terms: KeyTerm[] = [];
  const rent = /月租金(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元/.exec(text);
  terms.push({
    label: '月租金',
    value: rent ? `人民币 ${rent[1]} 元/月` : '合同未明确',
    risk: rent ? null : 'high',
  });

  const dep = /押金(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元/.exec(text);
  terms.push({
    label: '押金',
    value: dep ? `人民币 ${dep[1]} 元` : '合同未明确',
    risk: dep ? null : 'medium',
  });

  const period = /自\s*(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日起至\s*(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日止/.exec(text);
  if (period) {
    const years = Number(period[4]) - Number(period[1]);
    terms.push({
      label: '租期',
      value: `${period[1]}-${pad2(period[2])}-${pad2(period[3])} 至 ${period[4]}-${pad2(period[5])}-${pad2(period[6])}`,
      note: years > 20 ? '超过 20 年部分依法无效' : undefined,
      risk: years > 20 ? 'high' : null,
    });
  } else {
    terms.push({ label: '租期', value: '合同未明确', risk: 'medium' });
  }

  const pay = /押[一二三四五六]付[一二三四五六]|月付|季付|半年付|年付/.exec(text);
  terms.push({
    label: '支付方式',
    value: pay ? pay[0] : '合同未明确',
    risk: pay ? null : 'low',
  });

  const early = /相当于?\s*(一个月|两个月|三个月|\d+\s*个月)\s*租金/.exec(text);
  if (/提前退租/.test(text)) {
    const val = early ? `${early[1].replace(/\s+/g, '')}租金` : '已约定违约金';
    terms.push({
      label: '提前退租违约金',
      value: val,
      risk: early && /(?:两|二|三|2|3|\d)\s*个月/.test(early[1]) ? 'high' : 'low',
    });
  } else {
    terms.push({ label: '提前退租违约金', value: '合同未明确', risk: 'medium' });
  }

  if (/由甲方(?:负责|承担)[^。；\n]{0,15}维修/.test(text)) {
    terms.push({ label: '维修责任', value: '甲方负责维修', risk: null });
  } else if (/一切维修[^。；\n]{0,12}(?:由乙方|由承租人)|维修[^。；\n]{0,18}由乙方[^。；\n]{0,8}(?:负责|承担)/.test(text)) {
    terms.push({ label: '维修责任', value: '乙方自行负责', risk: 'high' });
  } else {
    terms.push({ label: '维修责任', value: '合同未明确', risk: 'medium' });
  }

  if (/续租/.test(text)) {
    if (/续租[^。；\n]{0,30}由甲方[^。；\n]{0,8}决定/.test(text)) {
      terms.push({ label: '续租', value: '由甲方单方决定', risk: 'medium' });
    } else if (/优先承租/.test(text)) {
      terms.push({ label: '续租', value: '同等条件优先承租', risk: null });
    } else {
      terms.push({ label: '续租', value: '已约定续租', risk: 'low' });
    }
  } else {
    terms.push({ label: '续租', value: '合同未明确', risk: 'medium' });
  }

  const court = extractCourt(text);
  terms.push({
    label: '争议管辖',
    value: court ? clip(court) : '合同未明确',
    risk: court ? (/甲方|出租人|本店|机构|经营者/.test(court) ? 'high' : 'low') : 'medium',
  });

  return terms;
}

function extractLaborTerms(text: string): KeyTerm[] {
  const terms: KeyTerm[] = [];
  const termM = /(?:期限|合同期限)\s*(\d+|[一二三])\s*年/.exec(text);
  const years = termM ? Number(termM[1]) || ({ 一: 1, 二: 2, 三: 3 } as Record<string, number>)[termM[1]] || 0 : 0;
  terms.push({ label: '合同期限', value: termM ? `${termM[1]} 年` : '合同未明确', risk: termM ? null : 'medium' });

  const trialM = /试用期\s*(\d+|[一二三四五六])\s*个月/.exec(text);
  const trialMonths = trialM ? Number(trialM[1]) || ({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 } as Record<string, number>)[trialM[1]] || 0 : 0;
  let trialRisk: Severity | null = null;
  if (trialMonths > 0) {
    if (years > 0 && years < 1) trialRisk = 'high';
    else if (years >= 1 && years < 3 && trialMonths > 2) trialRisk = 'high';
    else if (years >= 3 && trialMonths > 6) trialRisk = 'high';
    else if (trialMonths > 6) trialRisk = 'high';
  }
  terms.push({ label: '试用期', value: trialM ? `${trialM[1]} 个月` : '未约定', risk: trialRisk });

  const salaryM = /转正后月工资(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元/.exec(text) ?? /月工资(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元/.exec(text);
  terms.push({ label: '月工资', value: salaryM ? `人民币 ${salaryM[1]} 元` : '合同未明确', risk: salaryM ? null : 'high' });

  const trialSalaryM = /试用期月工资(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元(?:（([^）]{0,30})）)?/.exec(text);
  const trialPct = /试用期[^。；\n]{0,45}?([5-7]\d)\s*%/.exec(text);
  terms.push({
    label: '试用期工资',
    value: trialSalaryM ? clip(`人民币 ${trialSalaryM[1]} 元${trialPct ? `（${trialPct[1]}%）` : ''}`) : '合同未明确',
    risk: trialSalaryM ? (trialPct ? 'high' : null) : 'high',
  });

  if (/不为乙方缴纳社会保险|不缴纳社保|自愿放弃社保|放弃[^。；\n]{0,6}社保|转正后[^。；\n]{0,8}补缴/.test(text)) {
    terms.push({ label: '社会保险', value: '未依法缴纳', risk: 'high' });
  } else if (/依法[^。；\n]{0,12}缴纳[^。；\n]{0,8}社会保险|缴纳五险|办理社会保险登记/.test(text)) {
    terms.push({ label: '社会保险', value: '依法缴纳', risk: null });
  } else {
    terms.push({ label: '社会保险', value: '合同未明确', risk: 'medium' });
  }

  if (/单休|每周工作\s*(?:6|六)\s*天/.test(text)) {
    terms.push({ label: '工作时间', value: '单休，存在超时工作', risk: 'high' });
  } else if (/标准工时|双休|每日工作[^。；\n]{0,10}8\s*小时/.test(text)) {
    terms.push({ label: '工作时间', value: '标准工时', risk: null });
  } else {
    terms.push({ label: '工作时间', value: '合同未明确', risk: 'medium' });
  }

  if (/不适用竞业限制|不约定竞业限制/.test(text)) {
    terms.push({ label: '竞业限制', value: '不适用', risk: null });
  } else if (/竞业限制|离职后[^。；\n]{0,15}(?:不得|禁止)[^。；\n]{0,20}(?:同类|同行业)/.test(text)) {
    const jy = /竞业限制[^。；\n]{0,25}?(\d+|[一二三四五])\s*年/.exec(text) ?? /离职后\s*(\d+|[一二三四五])\s*年内?/.exec(text);
    const noComp = /竞业限制(?:期间|期限内)?[^。；\n]{0,25}(?:无需|不支付|不予支付|无)[^。；\n]{0,8}(?:经济)?补偿/.test(text);
    const jyYears = jy ? Number(jy[1]) || ({ 一: 1, 二: 2, 三: 3, 四: 4, 五: 5 } as Record<string, number>)[jy[1]] || 0 : 0;
    terms.push({
      label: '竞业限制',
      value: clip(jy ? `${jy[1]} 年${noComp ? '，无补偿' : ''}` : noComp ? '无补偿' : '已约定'),
      risk: jyYears > 2 || noComp ? 'high' : 'medium',
    });
  } else {
    terms.push({ label: '竞业限制', value: '合同未明确', risk: 'low' });
  }

  if (/放弃[^。；\n]{0,15}经济补偿|无需支付经济补偿|不支付经济补偿/.test(text)) {
    terms.push({ label: '经济补偿', value: '约定放弃或不支付', risk: 'high' });
  } else if (/经济补偿/.test(text)) {
    terms.push({ label: '经济补偿', value: '按法律规定', risk: null });
  } else {
    terms.push({ label: '经济补偿', value: '合同未明确', risk: 'medium' });
  }

  return terms;
}

function extractFreelanceTerms(text: string): KeyTerm[] {
  const terms: KeyTerm[] = [];
  const amountM = /合同总价(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元/.exec(text);
  terms.push({ label: '合同金额', value: amountM ? `人民币 ${amountM[1]} 元` : '合同未明确', risk: amountM ? null : 'high' });

  if (/(?:无需|无须|不)(?:支付|预付)(?:任何)?预付款|无预付款|无首付款/.test(text)) {
    terms.push({ label: '付款节点', value: '验收后一次性付款', risk: 'high' });
  } else if (/首付款|预付款/.test(text)) {
    const p = /(?:首付款|预付款)[^。；\n]{0,20}?(\d+\s*%)/.exec(text);
    terms.push({ label: '付款节点', value: p ? `含预付款 ${p[1]}` : '已约定预付款', risk: null });
  } else {
    terms.push({ label: '付款节点', value: '合同未明确', risk: 'high' });
  }

  const deliverM = /(?:交付周期|交付时间|工期)[^。；\n]{0,15}?(\d+\s*(?:个工作日|日|天|周))/.exec(text);
  terms.push({ label: '交付周期', value: deliverM ? deliverM[1] : '合同未明确', risk: deliverM ? null : 'medium' });

  if (/修改(?:次数|轮次)?不限|(?:无偿|免费)修改(?:直至|直到|至)[^。；\n]{0,8}满意/.test(text)) {
    terms.push({ label: '修改轮次', value: '不限次数', risk: 'high' });
  } else {
    const modM = /修改(?:轮次|次数)[^。；\n]{0,12}/.exec(text);
    terms.push({ label: '修改轮次', value: modM ? clip(modM[0]) : '合同未明确', risk: modM ? null : 'medium' });
  }

  if (/知识产权[^。；\n]{0,45}归甲方|全部知识产权[^。；\n]{0,30}归甲方/.test(text)) {
    terms.push({ label: '知识产权', value: '全部归甲方', risk: 'high' });
  } else if (/归乙方|属于乙方/.test(text)) {
    terms.push({ label: '知识产权', value: '归乙方', risk: null });
  } else {
    terms.push({ label: '知识产权', value: '合同未明确', risk: 'medium' });
  }

  if (/以甲方(?:验收)?满意为准|直至甲方满意/.test(text)) {
    terms.push({ label: '验收标准', value: '以甲方满意为准', risk: 'high' });
  } else {
    const accM = /验收(?:标准|期限)[^。；\n]{0,15}/.exec(text);
    terms.push({ label: '验收标准', value: accM ? clip(accM[0]) : '合同未明确', risk: accM ? null : 'medium' });
  }

  const penaltyM = /每逾期一日[^。；\n]{0,25}/.exec(text);
  if (penaltyM) {
    const pct = /([\d.]+\s*%)/.exec(penaltyM[0]);
    terms.push({
      label: '违约金',
      value: clip(`乙方逾期每日 ${pct ? pct[1] : '按约定'}`),
      risk: 'high',
    });
  } else if (/逾期付款[^。；\n]{0,20}(?:无需|不支付|不承担)[^。；\n]{0,10}(?:利息|违约金)/.test(text)) {
    terms.push({ label: '违约金', value: '逾期付款无违约金', risk: 'medium' });
  } else {
    terms.push({ label: '违约金', value: '合同未明确', risk: 'medium' });
  }

  const court = extractCourt(text);
  terms.push({
    label: '争议管辖',
    value: court ? clip(court) : '合同未明确',
    risk: court ? (/甲方|委托方|本店|机构/.test(court) ? 'high' : 'low') : 'medium',
  });

  return terms;
}

function extractPrepaidTerms(text: string): KeyTerm[] {
  const terms: KeyTerm[] = [];
  const amountM = /合同总金额(?:为)?(?:人民币)?\s*([\d,，.]+)\s*元/.exec(text);
  terms.push({ label: '合同金额', value: amountM ? `人民币 ${amountM[1]} 元` : '合同未明确', risk: amountM ? null : 'high' });

  const lessonM = /私教课程\s*(\d+)\s*节/.exec(text);
  terms.push({
    label: '课时/期限',
    value: lessonM ? `${lessonM[1]} 节私教课` : /年卡/.test(text) ? '年卡' : '合同未明确',
    risk: lessonM || /年卡|课时/.test(text) ? null : 'medium',
  });

  if (/概不退款|一经售出[^。；\n]{0,8}不退|不得以任何理由[^。；\n]{0,8}退还/.test(text)) {
    terms.push({ label: '退款规则', value: '概不退款', risk: 'high' });
  } else if (/(?:七|7)\s*(?:日|天)内[^。；\n]{0,20}扣除/.test(text)) {
    terms.push({ label: '退款规则', value: '7 日内退款扣手续费', risk: 'high' });
  } else if (/退还预付款|退费规则/.test(text)) {
    terms.push({ label: '退款规则', value: '按约定退还', risk: null });
  } else {
    terms.push({ label: '退款规则', value: '合同未明确', risk: 'high' });
  }

  if (/转卡[^。；\n]{0,25}(?:经|须经|征得)[^。；\n]{0,8}同意|转卡[^。；\n]{0,15}手续费/.test(text)) {
    terms.push({ label: '转卡规则', value: '须同意并收手续费', risk: 'high' });
  } else if (/不得转让|仅限本人使用/.test(text)) {
    terms.push({ label: '转卡规则', value: '不得转让', risk: 'medium' });
  } else {
    terms.push({ label: '转卡规则', value: '合同未明确', risk: 'low' });
  }

  const validM = /有效期为\s*([^。；\n]{0,16})/.exec(text);
  if (validM) {
    const expiring = /作废/.test(text);
    terms.push({
      label: '有效期',
      value: clip(`${validM[1]}${expiring ? '，期满作废' : ''}`),
      risk: expiring ? 'high' : null,
    });
  } else {
    terms.push({ label: '有效期', value: '合同未明确', risk: 'medium' });
  }

  if (/自动续费|自动扣(?:款|划|费)|自动展期/.test(text)) {
    terms.push({ label: '自动续费', value: '到期自动续费', risk: 'high' });
  } else {
    terms.push({ label: '自动续费', value: '无', risk: null });
  }

  if (/加收[^。；\n]{0,20}手续费|退费[^。；\n]{0,10}手续费/.test(text)) {
    const feeMatches = Array.from(text.matchAll(/(\d+)\s*%\s*的?(退费|转卡)手续费/g));
    const refundPct = feeMatches.find((x) => x[2] === '退费')?.[1];
    const transferPct = feeMatches.find((x) => x[2] === '转卡')?.[1];
    const parts: string[] = [];
    if (refundPct) parts.push(`退费 ${refundPct}%`);
    if (transferPct) parts.push(`转卡 ${transferPct}%`);
    terms.push({
      label: '退费/转卡手续费',
      value: clip(parts.length ? parts.join('，') : '约定收取手续费'),
      risk: 'high',
    });
  } else {
    terms.push({ label: '退费/转卡手续费', value: '无', risk: null });
  }

  const court = extractCourt(text);
  terms.push({
    label: '争议管辖',
    value: court ? clip(court) : '合同未明确',
    risk: court ? (/甲方|本店|机构|经营者/.test(court) ? 'high' : 'low') : 'medium',
  });

  return terms;
}

function extractGeneralTerms(text: string): KeyTerm[] {
  const terms: KeyTerm[] = [];
  const periodM = /(?:期限|租期)[^。；\n]{0,10}?(\d+|[一二三四五六七八九十]+)\s*(年|个月)/.exec(text);
  terms.push({ label: '合同期限', value: periodM ? `${periodM[1]} ${periodM[2]}` : '合同未明确', risk: periodM ? null : 'low' });

  const amountM = /(?:人民币|价款|金额|总价)[^。；\n]{0,8}?([\d,，.]+)\s*元/.exec(text);
  terms.push({ label: '合同金额', value: amountM ? `人民币 ${amountM[1]} 元` : '合同未明确', risk: amountM ? null : 'medium' });

  const penaltyM = /违约金[^。；\n]{0,25}/.exec(text);
  terms.push({ label: '违约金', value: penaltyM ? clip(penaltyM[0]) : '合同未明确', risk: penaltyM ? null : 'low' });

  const depositM = /定金[^。；\n]{0,20}/.exec(text);
  terms.push({ label: '定金', value: depositM ? clip(depositM[0]) : '无', risk: depositM ? 'medium' : null });

  const court = extractCourt(text);
  terms.push({ label: '争议解决', value: court ? clip(court) : '合同未明确', risk: court ? null : 'medium' });

  const notice = /(?:通知|送达)[^。；\n]{0,15}(?:地址|方式|视为送达)/.test(text);
  terms.push({ label: '通知送达', value: notice ? '已约定' : '合同未明确', risk: notice ? null : 'low' });

  return terms;
}

function extractKeyTerms(type: ContractType, text: string): KeyTerm[] {
  switch (type) {
    case 'rent':
      return extractRentTerms(text);
    case 'labor':
      return extractLaborTerms(text);
    case 'freelance':
      return extractFreelanceTerms(text);
    case 'prepaid':
      return extractPrepaidTerms(text);
    default:
      return extractGeneralTerms(text);
  }
}

/* ------------------------------ 主分析入口 ------------------------------ */

export function analyzeContract(input: AnalyzeInput): AnalysisResult {
  const norm = normalizeText(input.text ?? '');
  const clauses = segmentClauses(norm);
  const detection = detectContractType(norm, clauses);

  const explicit = input.contractType && input.contractType !== 'auto' ? input.contractType : null;
  const finalType: ContractType = explicit ?? detection.type;
  const detectionConfidence = detection.confidence;
  const detectionReason = explicit
    ? `按指定类型「${CONTRACT_TYPE_META[explicit].label}」分析；自动识别结果：${detection.reason}`
    : detection.reason;

  // 规则匹配
  const applicableRules = ALL_RULES.filter(
    (r) => r.contractTypes === 'all' || r.contractTypes.includes(finalType),
  );
  const ruleOrder = new Map<string, number>();
  ALL_RULES.forEach((r, i) => ruleOrder.set(r.id, i));

  const hits: RuleHit[] = [];
  for (const rule of applicableRules) {
    const hit = matchRule(rule, clauses);
    if (hit) hits.push(hit);
  }

  // 按条款顺序 + 规则顺序排序，生成 findings
  hits.sort((a, b) => {
    if (a.clause.index !== b.clause.index) return a.clause.index - b.clause.index;
    return (ruleOrder.get(a.rule.id) ?? 0) - (ruleOrder.get(b.rule.id) ?? 0);
  });

  const findings: RawFinding[] = hits.map((h) => ({
    ruleId: h.rule.id,
    severity: h.rule.severity,
    category: h.rule.category,
    title: h.rule.title,
    clauseRef: h.clause.ref,
    clauseIndex: h.clause.index,
    quote: h.quote,
    explanation: h.rule.explanation,
    consequence: h.rule.consequence,
    legalBasis: h.rule.legalBasis,
    suggestion: h.rule.suggestion,
    revisedText: h.rule.revisedText,
    negotiationPoint: h.rule.negotiationPoint,
    confidence: h.rule.confidence ?? 0.9,
    estimatedLoss: h.rule.estimatedLoss,
  }));

  // 缺失条款检查
  const missingRules = ALL_MISSING.filter(
    (m) => m.contractTypes.includes(finalType) && (!m.onlyIfPresent || safeTest(m.onlyIfPresent, norm)),
  );
  const missingClauses: RawMissingClause[] = [];
  for (const m of missingRules) {
    const present = m.presentPatterns.some((p) => safeTest(p, norm));
    if (!present) {
      missingClauses.push({
        ruleId: m.id,
        severity: m.severity,
        title: m.title,
        why: m.why,
        legalBasis: m.legalBasis,
        suggestedText: m.suggestedText,
      });
    }
  }

  // 计分
  let raw = 0;
  for (const h of hits) raw += h.rule.weight ?? FINDING_WEIGHT[h.rule.severity];
  for (const m of missingClauses) raw += MISSING_WEIGHT[m.severity];
  const score = computeScore(raw);
  const grade = gradeOf(score);

  // 统计
  let high = 0;
  let medium = 0;
  let low = 0;
  let exposure = 0;
  const catMap = new Map<string, CategoryStat>();
  for (const f of findings) {
    if (f.severity === 'high') high++;
    else if (f.severity === 'medium') medium++;
    else low++;
    if (f.severity !== 'low') exposure += f.estimatedLoss;
    let c = catMap.get(f.category);
    if (!c) {
      c = { category: f.category, count: 0, high: 0, medium: 0, low: 0 };
      catMap.set(f.category, c);
    }
    c.count++;
    c[f.severity]++;
  }
  const categories = Array.from(catMap.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    if (b.high !== a.high) return b.high - a.high;
    return 0;
  });
  const estimatedExposure = Math.round(Math.min(500000, exposure) / 100) * 100;

  // 摘要
  const gradeText = `${grade}（${GRADE_LABEL[grade]}）`;
  let summary: string;
  if (findings.length === 0 && missingClauses.length === 0) {
    summary = `合同整体风险等级为 ${gradeText}，未命中已知高风险条款，也未发现明显缺失条款。仍建议逐条阅读全文，确认权利义务与自身实际情况相符。`;
  } else {
    const missingPart = missingClauses.length ? `，另有 ${missingClauses.length} 项条款缺失` : '';
    const s1 = `合同整体风险等级为 ${gradeText}，共识别 ${findings.length} 项风险条款（高风险 ${high} 项、中风险 ${medium} 项、提示 ${low} 项）${missingPart}。`;
    const ranked = findings
      .map((f, i) => ({ f, order: ruleOrder.get(f.ruleId) ?? i }))
      .sort((a, b) => comparePriority(a.f, b.f, a.order, b.order))
      .slice(0, 2)
      .map((x) => `「${x.f.title}」`);
    let s2: string;
    if (ranked.length > 0) s2 = `建议优先处理${ranked.join('与')}。`;
    else s2 = '虽未命中风险条款，但存在缺失条款，建议补充完善后再签署。';
    summary = s1 + s2;
  }

  const keyTerms = extractKeyTerms(finalType, norm);
  const roleLabel = CONTRACT_TYPE_META[finalType].roleLabel;
  const stats = {
    clauseCount: clauses.length,
    high,
    medium,
    low,
    missing: missingClauses.length,
    resolved: 0,
    open: 0,
    accepted: 0,
    negotiating: 0,
    estimatedExposure,
  };

  return {
    detectedType: finalType,
    detectionConfidence,
    detectionReason,
    score,
    grade,
    summary,
    keyTerms,
    findings,
    missingClauses,
    meta: {
      ruleVersion: RULE_VERSION,
      detectedType: finalType,
      detectionConfidence,
      detectionReason,
      roleLabel,
      perspective: `个人方视角（${roleLabel}）`,
      stats,
      categories,
      engine: 'rules',
      statement: ENGINE_STATEMENT,
    },
  };
}
