import { describe, expect, it } from 'vitest';
import { analyzeContract } from '../../server/engine/analyze';
import { compareReviews } from '../../server/engine/compare';
import { quickCheck } from '../../server/engine/quick';
import { segmentClauses } from '../../server/engine/segment';
import { detectContractType } from '../../server/engine/detect';
import { ALL_MISSING, ALL_RULES } from '../../server/engine/rules/index';
import { SAMPLES, getSample, listSamples } from '../../server/data/samples';
import { buildLibrarySeeds } from '../../server/data/library';

const sample = (id: string) => {
  const s = getSample(id);
  if (!s) throw new Error(`missing sample ${id}`);
  return s;
};

function analyzeSample(id: string) {
  const s = sample(id);
  return analyzeContract({ text: s.text, contractType: s.contractType });
}

describe('引擎：内容资产完整性', () => {
  it('规则与缺失条款达到规格数量，ID 唯一', () => {
    expect(ALL_RULES.length).toBeGreaterThanOrEqual(68);
    expect(ALL_MISSING.length).toBeGreaterThanOrEqual(28);
    expect(new Set(ALL_RULES.map((r) => r.id)).size).toBe(ALL_RULES.length);
    expect(new Set(ALL_MISSING.map((r) => r.id)).size).toBe(ALL_MISSING.length);
    for (const r of ALL_RULES) {
      expect(r.patterns.length).toBeGreaterThan(0);
      expect(r.legalBasis.length).toBeGreaterThan(0);
      expect(r.explanation.length).toBeGreaterThan(8);
      expect(r.revisedText.length).toBeGreaterThan(10);
      expect(['high', 'medium', 'low']).toContain(r.severity);
    }
  });

  it('示例合同 5 份、条款库不少于 40 条且 slug 唯一', () => {
    expect(SAMPLES.length).toBe(5);
    expect(listSamples().map((s) => s.id)).toEqual([
      'rent-shares',
      'labor-probation',
      'freelance-design',
      'prepaid-fitness',
      'rent-revised',
    ]);
    const lib = buildLibrarySeeds();
    expect(lib.length).toBeGreaterThanOrEqual(40);
    expect(new Set(lib.map((i) => i.slug)).size).toBe(lib.length);
    for (const item of lib) {
      expect(item.legalBasis.length).toBeGreaterThan(0);
      expect(item.riskyClause.length).toBeGreaterThan(8);
      expect(item.saferClause.length).toBeGreaterThan(10);
    }
  });
});

describe('引擎：条款切分与类型识别', () => {
  it('支持第X条、一、二、、数字编号与无编号段落四种格式', () => {
    const a = segmentClauses('房屋租赁合同\n第一条【租期】租期一年。\n第二条【押金】押金一个月。');
    expect(a.filter((c) => /^第.+条$/.test(c.ref)).length).toBeGreaterThanOrEqual(2);

    const b = segmentClauses('服务协议\n一、服务内容\n乙方提供设计服务。\n二、付款\n验收后支付尾款。');
    expect(b.filter((c) => /^[一二三四五六七八九十]+、$/.test(c.ref)).length).toBe(2);

    const c = segmentClauses('合作协议\n1. 甲方委托乙方开发小程序。\n2. 验收后 7 日内付款。');
    expect(c.filter((c) => /^\d+\.$/.test(c.ref)).length).toBe(2);

    const d = segmentClauses('本协议由双方本着平等自愿原则订立。\n\n乙方应按期交付成果。\n\n甲方应在验收后付款。');
    expect(d.length).toBeGreaterThanOrEqual(2);
    expect(d.every((x) => x.text.trim().length > 0)).toBe(true);
  });

  it('自动识别 5 份示例的合同类型', () => {
    for (const id of ['rent-shares', 'rent-revised']) {
      const det = detectContractType(sample(id).text);
      expect(det.type).toBe('rent');
      expect(det.confidence).toBeGreaterThan(0.5);
    }
    expect(detectContractType(sample('labor-probation').text).type).toBe('labor');
    expect(detectContractType(sample('freelance-design').text).type).toBe('freelance');
    expect(detectContractType(sample('prepaid-fitness').text).type).toBe('prepaid');
    expect(detectContractType('双方应本着诚实信用原则履行本合同。').type).toBe('general');
  });
});

describe('引擎：示例合同分析', () => {
  const expectations: Array<{ id: string; type: string; minFindings: number; must: string[]; maxScore: number; minScore: number }> = [
    { id: 'rent-shares', type: 'rent', minFindings: 12, must: ['R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'R12'], maxScore: 45, minScore: 5 },
    { id: 'labor-probation', type: 'labor', minFindings: 14, must: ['L01', 'L02', 'L03', 'L04', 'L05', 'L10', 'L11'], maxScore: 45, minScore: 5 },
    { id: 'freelance-design', type: 'freelance', minFindings: 12, must: ['F01', 'F02', 'F03', 'F04', 'F05', 'F13'], maxScore: 45, minScore: 5 },
    { id: 'prepaid-fitness', type: 'prepaid', minFindings: 12, must: ['P01', 'P02', 'P03', 'P04', 'P05', 'P09'], maxScore: 45, minScore: 5 },
  ];

  for (const exp of expectations) {
    it(`${exp.id}：命中核心规则、分数为 D、所有引用均为原文子串`, () => {
      const text = sample(exp.id).text;
      const r = analyzeContract({ text, contractType: 'auto' });
      expect(r.detectedType).toBe(exp.type);
      expect(r.findings.length).toBeGreaterThanOrEqual(exp.minFindings);
      expect(r.missingClauses.length).toBeGreaterThanOrEqual(4);
      const ids = new Set(r.findings.map((f) => f.ruleId));
      for (const id of exp.must) expect(ids.has(id), `missing rule ${id}`).toBe(true);
      expect(r.score).toBeGreaterThanOrEqual(exp.minScore);
      expect(r.score).toBeLessThanOrEqual(exp.maxScore);
      expect(r.grade).toBe('D');
      expect(r.summary).toContain('风险');
      expect(r.keyTerms.length).toBeGreaterThanOrEqual(5);
      for (const f of r.findings) {
        expect(text.includes(f.quote), `${f.ruleId} quote not substring: ${f.quote.slice(0, 40)}`).toBe(true);
        expect(f.quote.length).toBeGreaterThanOrEqual(4);
        expect(f.legalBasis.length).toBeGreaterThan(0);
        expect(f.clauseRef.length).toBeGreaterThan(0);
      }
      // 同一规则只出现一次
      expect(new Set(r.findings.map((f) => f.ruleId)).size).toBe(r.findings.length);
      // 统计一致
      expect(r.meta.stats.high).toBe(r.findings.filter((f) => f.severity === 'high').length);
      expect(r.meta.stats.medium).toBe(r.findings.filter((f) => f.severity === 'medium').length);
      expect(r.meta.stats.missing).toBe(r.missingClauses.length);
      expect(r.meta.stats.clauseCount).toBeGreaterThan(8);
    });
  }

  it('rent-revised：修订后分数显著提升至 B 级，保留少量风险', () => {
    const r = analyzeSample('rent-revised');
    expect(r.grade).toBe('B');
    expect(r.score).toBeGreaterThanOrEqual(70);
    expect(r.findings.length).toBeLessThanOrEqual(5);
    const ids = new Set(r.findings.map((f) => f.ruleId));
    expect(ids.has('R10')).toBe(true);
    expect(ids.has('R09')).toBe(true);
    expect(ids.has('R16')).toBe(true);
    expect(ids.has('R01')).toBe(false);
    expect(ids.has('R02')).toBe(false);
    expect(ids.has('R05')).toBe(false);
  });

  it('显式指定合同类型时覆盖自动识别，并在原因中记录自动识别结果', () => {
    const r = analyzeContract({ text: sample('rent-shares').text, contractType: 'freelance' });
    expect(r.detectedType).toBe('freelance');
    expect(r.meta.detectedType).toBe('freelance');
    expect(r.meta.detectionReason).toContain('自动识别结果');
    expect(r.meta.detectionReason).toContain('房屋租赁合同');
    expect(r.findings.every((f) => f.ruleId.startsWith('F') || /^G/.test(f.ruleId))).toBe(true);
  });
});

describe('引擎：版本对比', () => {
  it('rent-shares → rent-revised：已解决 ≥4、新增 ≥1、分数上升、有条款级差异', () => {
    const a = sample('rent-shares');
    const b = sample('rent-revised');
    const ra = analyzeContract({ text: a.text, contractType: 'rent' });
    const rb = analyzeContract({ text: b.text, contractType: 'rent' });
    const c = compareReviews(
      {
        id: 'v1',
        title: 'V1',
        version: 1,
        score: ra.score,
        grade: ra.grade,
        findings: ra.findings,
        missingClauses: ra.missingClauses,
        clauses: segmentClauses(a.text).map((x) => ({ ref: x.ref, text: x.text })),
      },
      {
        id: 'v2',
        title: 'V2',
        version: 2,
        score: rb.score,
        grade: rb.grade,
        findings: rb.findings,
        missingClauses: rb.missingClauses,
        clauses: segmentClauses(b.text).map((x) => ({ ref: x.ref, text: x.text })),
      },
    );
    expect(c.resolved.length).toBeGreaterThanOrEqual(4);
    expect(c.added.length).toBeGreaterThanOrEqual(1);
    expect(c.persisting.map((x) => x.ruleId).sort()).toEqual(['R09', 'R10']);
    expect(c.added.map((x) => x.ruleId)).toContain('R16');
    expect(c.scoreDelta).toBe(rb.score - ra.score);
    expect(c.scoreDelta).toBeGreaterThan(20);
    expect(c.missingResolved.length).toBeGreaterThanOrEqual(4);
    expect(c.clauseDiffs.length).toBeGreaterThan(5);
    expect(c.clauseDiffs.some((d) => d.status === 'modified')).toBe(true);
    expect(c.summary).toContain('已解决');
    expect(c.generatedAt).toBeTruthy();
  });
});

describe('引擎：误伤与豁免', () => {
  const hit = (text: string, ruleId: string) => {
    const r = analyzeContract({ text, contractType: 'auto' });
    return r.findings.some((f) => f.ruleId === ruleId);
  };

  it('正常维修条款不命中「维修全转嫁」', () => {
    const text = '第七条【维修责任】房屋主体结构、门窗、水电管线及原有家电的自然老化损坏由甲方负责维修；乙方负责日常使用中的易耗品更换。';
    expect(hit(text, 'R05')).toBe(false);
  });

  it('明确不适用竞业限制的条款不命中竞业风险', () => {
    const text = '第五条【竞业限制】双方确认，乙方不属于高级管理人员、高级技术人员或其他负有保密义务的人员，本合同不适用竞业限制条款。';
    expect(hit(text, 'L05')).toBe(false);
  });

  it('合法约定七日无理由退款不命中预付式霸王条款', () => {
    const text = '第三条【七日退款】乙方自付款之日起七日内，未体验相同课程或服务的，可无理由申请退还预付款本金；甲方应在收到申请后七日内原路退还。';
    expect(hit(text, 'P01')).toBe(false);
    expect(hit(text, 'P02')).toBe(false);
  });

  it('房东已出示产权证明并保证转租授权的条款不命中权属风险', () => {
    const text = '第十条【权属与转租授权】甲方应于签约时向乙方出示不动产权属证书及本人身份证明，并保证转租已取得原出租人书面同意。';
    expect(hit(text, 'R12')).toBe(false);
  });

  it('无风险合同得分高、等级 A，并给出正向摘要', () => {
    const text = [
      '第一条【租赁期限】租赁期限自2027年1月1日起至2027年12月31日止，共计1年。',
      '第二条【租金与支付】月租金为人民币4000元，押一付三，乙方支付至甲方名下对公监管账户，甲方收款后开具收款收据。',
      '第三条【押金】押金为人民币4000元。甲方应于退租交接完成之日起3个工作日内无息退还押金，仅可扣除乙方欠付租金、水电费及乙方原因造成的实际损失并出示票据；自然损耗不扣押金。',
      '第四条【提前退租】乙方提前退租的，应提前30日书面通知甲方，并支付相当于一个月租金的违约金；押金在扣除应付费用后退还剩余部分。',
      '第五条【维修责任】房屋主体结构、门窗、水电管线及原有家电的自然老化损坏由甲方负责维修；乙方负责日常使用中的易耗品更换。',
      '第六条【房屋进入】甲方因维修或检查需进入房屋的，应提前24小时通知乙方并征得同意，紧急情况除外。',
      '第七条【续租】租赁期满前30日，双方可协商续租，续租租金由双方协商确定。',
      '第八条【争议解决】因本合同发生的争议，双方协商不成的，可向房屋所在地人民法院提起诉讼。',
    ].join('\n');
    const r = analyzeContract({ text, contractType: 'rent' });
    expect(r.findings.length).toBe(0);
    expect(r.score).toBeGreaterThanOrEqual(85);
    expect(r.grade).toBe('A');
    expect(r.summary).toContain('0 项风险条款');
  });
});

describe('引擎：条款快检', () => {
  it('租房押金片段只命中租房/通用规则，不误报劳动合同规则', () => {
    const res = quickCheck('租赁期内，乙方不得以任何理由提前退租，否则押金不予退还，并需支付两个月租金作为违约金。');
    expect(res.count).toBeGreaterThanOrEqual(1);
    expect(res.count).toBeLessThanOrEqual(4);
    expect(res.level).toBe('high');
    const ids = res.matches.map((m) => m.ruleId);
    expect(ids).toContain('R02');
    expect(ids.some((id) => id.startsWith('L'))).toBe(false);
    for (const m of res.matches) {
      expect(m.legalBasis.length).toBeGreaterThan(0);
      expect(m.suggestion.length).toBeGreaterThan(5);
    }
  });

  it('劳动竞业片段命中竞业风险', () => {
    const res = quickCheck('乙方离职后3年内不得在全国范围内从事同类业务，甲方无需支付任何竞业限制补偿。');
    expect(res.count).toBeGreaterThanOrEqual(1);
    expect(res.matches.some((m) => m.ruleId === 'L05')).toBe(true);
  });

  it('预付式片段命中概不退款风险', () => {
    const res = quickCheck('本课程包一经售出，概不退款，亦不得转让或退卡。');
    expect(res.matches.some((m) => m.ruleId === 'P01')).toBe(true);
  });

  it('正常文本不命中风险', () => {
    const res = quickCheck('双方应本着诚实信用原则履行本合同，未尽事宜由双方协商解决。');
    expect(res.count).toBe(0);
    expect(res.level).toBe('none');
    expect(res.summary).toContain('暂未命中');
  });

  it('最多返回 4 条，按严重度排序', () => {
    const res = quickCheck(sample('rent-shares').text.slice(0, 800));
    expect(res.count).toBeLessThanOrEqual(4);
    const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < res.matches.length; i++) {
      expect(rank[res.matches[i - 1].severity]).toBeLessThanOrEqual(rank[res.matches[i].severity]);
    }
  });
});
