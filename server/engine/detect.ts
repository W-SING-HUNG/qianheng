/**
 * 合同类型识别：基于类型特征词命中数评分，返回最高分类型。
 */
import type { ContractType } from '../../shared/types';
import type { Clause } from './segment';

export interface ContractDetection {
  type: ContractType;
  confidence: number;
  reason: string;
}

const KEYWORDS: Record<Exclude<ContractType, 'general'>, string[]> = {
  rent: [
    '房屋', '租赁', '出租', '承租', '租金', '押金', '房东', '租客', '物业', '水电',
    '转租', '退租', '维修', '租期', '承租人', '出租人', '续租', '收房',
  ],
  labor: [
    '劳动', '用人单位', '员工', '工资', '试用期', '社保', '岗位', '考勤', '加班',
    '竞业', '经济补偿', '劳动合同', '社会保险', '劳动者', '工作时间', '解除', '年终奖',
  ],
  freelance: [
    '委托', '服务', '设计', '开发', '文案', '创作', '交付', '验收', '修改',
    '知识产权', '源文件', '尾款', '乙方', '服务费', '成果', '著作权', '承揽', '定作',
  ],
  prepaid: [
    '课程', '培训', '课时', '学费', '会员', '健身', '私教', '预付', '储值',
    '年卡', '退费', '转卡', '机构', '学员', '教练', '会籍', '退款', '赠课',
  ],
};

const TYPE_LABEL: Record<ContractType, string> = {
  rent: '房屋租赁合同',
  labor: '劳动合同',
  freelance: '自由职业/服务外包合同',
  prepaid: '预付式消费合同',
  general: '通用合同',
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function detectContractType(text: string, clauses?: Clause[]): ContractDetection {
  const source = (text && text.trim()) || (clauses ?? []).map((c) => c.text).join('\n');
  const scores: Record<Exclude<ContractType, 'general'>, { score: number; hits: string[] }> = {
    rent: { score: 0, hits: [] },
    labor: { score: 0, hits: [] },
    freelance: { score: 0, hits: [] },
    prepaid: { score: 0, hits: [] },
  };

  for (const t of Object.keys(scores) as Array<Exclude<ContractType, 'general'>>) {
    for (const kw of KEYWORDS[t]) {
      if (source.includes(kw)) {
        scores[t].score += 1;
        scores[t].hits.push(kw);
      }
    }
  }

  let bestType: ContractType = 'general';
  let bestScore = 0;
  let total = 0;
  let bestHits: string[] = [];
  for (const t of ['rent', 'labor', 'freelance', 'prepaid'] as Array<Exclude<ContractType, 'general'>>) {
    const s = scores[t].score;
    total += s;
    if (s > bestScore) {
      bestScore = s;
      bestType = t;
      bestHits = scores[t].hits;
    }
  }

  if (bestScore < 2) {
    return {
      type: 'general',
      confidence: total === 0 ? 0.35 : clamp(bestScore / total, 0.35, 0.5),
      reason: '未发现明显的合同类型特征词，按通用合同处理',
    };
  }

  const confidence = clamp(bestScore / Math.max(1, total), 0.35, 0.98);
  return {
    type: bestType,
    confidence: Math.round(confidence * 100) / 100,
    reason: `识别为${TYPE_LABEL[bestType]}，命中关键词：${bestHits.slice(0, 4).join('、')}`,
  };
}
