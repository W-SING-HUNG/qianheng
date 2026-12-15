/**
 * 协商话术确定性生成（中文）。
 * - 3 种口吻（friendly / firm / formal）× 2 种渠道（wechat / email）
 * - 输出正式、可追溯的协商文本
 */
import type {
  Finding,
  LegalBasis,
  NegotiationChannel,
  NegotiationResponse,
  NegotiationTone,
  Severity,
} from '../../shared/types';
import { SEVERITY_LABEL } from '../../shared/types';

const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十'];

export interface NegotiationInput {
  title: string;
  findings: Finding[];
  tone: NegotiationTone;
  channel: NegotiationChannel;
}

export function truncateQuote(quote: string, max = 60): string {
  const s = (quote || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  return `${s.slice(0, max - 1)}…`;
}

function formatLawName(law: string): string {
  const trimmed = (law || '').trim();
  if (!trimmed) return '';
  return trimmed.startsWith('《') ? trimmed : `《${trimmed}》`;
}

function basisText(basis: LegalBasis[] | undefined): { cite: string; gist: string } {
  const list = Array.isArray(basis) ? basis.filter((b) => b && (b.law || b.article)) : [];
  if (list.length === 0) {
    return { cite: '相关公开法律法规', gist: '相关条款可能影响双方权利义务的公平性' };
  }
  const cite = list
    .slice(0, 2)
    .map((b) => `${formatLawName(b.law)}${b.article || ''}`.trim())
    .join('、');
  const gist = list[0].gist || '相关条款对双方权利义务有重要影响';
  return { cite, gist };
}

function sevLabel(severity: Severity): string {
  return SEVERITY_LABEL[severity] || '风险';
}

function itemLines(f: Finding, index: number, tone: NegotiationTone): string[] {
  const quote = truncateQuote(f.quote, 60);
  const label = sevLabel(f.severity);
  const suggestion = (f.suggestion || '').trim();
  const revised = (f.revisedText || '').trim();
  const title = (f.title || '').trim();

  if (tone === 'friendly') {
    const head = `${index + 1}. ${title}（${label}）`;
    const l2 = `原条款为：「${quote}」`;
    const tail = revised
      ? `建议：${suggestion} 建议表述：「${revised}」`
      : `建议：${suggestion}`;
    return [head, l2, tail];
  }

  if (tone === 'firm') {
    const head = `${index + 1}. ${title}（${label}）`;
    const l2 = `现条款：「${quote}」`;
    const l3 = `修改要求：${suggestion}`;
    const l4 = revised ? `建议表述：「${revised}」` : `请在正式签署前完成上述调整。`;
    return [head, l2, l3, l4];
  }

  // formal
  const num = CN_NUMS[index] || String(index + 1);
  const head = `${num}、${title}（${label}）`;
  const l2 = `原条款：「${quote}」`;
  const basis = basisText(f.legalBasis);
  const l3 = `依据：${basis.cite}相关规定，${basis.gist}。`;
  const l4 = revised
    ? `修改建议：${suggestion}建议修订为：「${revised}」`
    : `修改建议：${suggestion}`;
  return [head, l2, l3, l4];
}

function introText(tone: NegotiationTone, title: string, channel: NegotiationChannel): string[] {
  if (channel === 'wechat') {
    if (tone === 'friendly') {
      return [`您好，关于《${title}》，经逐条审阅，有以下几处条款希望与您沟通确认：`];
    }
    if (tone === 'firm') {
      return [`您好，关于《${title}》，以下条款需在签署前调整，请予确认：`];
    }
    return [`您好，就《${title}》相关条款，现将需要协商的事项列明如下，供您参考：`];
  }

  // email
  const subject = `主题：关于《${title}》若干条款的协商建议`;
  if (tone === 'friendly') {
    return [subject, '', '您好：', `感谢您提供《${title}》。经逐条审阅，有以下几处条款希望与您沟通确认：`];
  }
  if (tone === 'firm') {
    return [subject, '', '您好：', `就《${title}》，我方对以下条款存在明确异议，请在正式签署前予以调整：`];
  }
  return [subject, '', '您好：', `就《${title}》的签署事宜，经审阅合同文本，现就以下条款提出书面协商意见：`];
}

function closingText(tone: NegotiationTone, channel: NegotiationChannel): string[] {
  if (channel === 'wechat') {
    if (tone === 'friendly') return ['请您抽空审阅，如方便可约定时间进一步沟通，谢谢。'];
    if (tone === 'firm') return ['以上几点请在正式签署前调整并书面确认，谢谢配合。'];
    return ['请贵方对上述事项予以书面回复，谢谢。'];
  }
  // email
  if (tone === 'friendly') {
    return ['以上为我的初步意见，期待与您进一步沟通，感谢您的理解与支持。', '', '此致', '敬礼', '', '【您的姓名】', '【联系方式】', '【日期】'];
  }
  if (tone === 'firm') {
    return ['请贵方于正式签署前对上述条款作出调整并书面确认。', '', '此致', '敬礼', '', '【您的姓名】', '【联系方式】', '【日期】'];
  }
  return ['请贵方审阅上述意见，并就是否调整予以书面答复。', '', '此致', '敬礼', '', '【您的姓名】', '【联系方式】', '【日期】'];
}

export function generateNegotiation(input: NegotiationInput): NegotiationResponse {
  const tone: NegotiationTone = input.tone || 'friendly';
  const channel: NegotiationChannel = input.channel || 'wechat';
  const title = (input.title || '合同').trim();
  const findings = input.findings || [];

  const parts: string[] = [];
  parts.push(...introText(tone, title, channel));
  parts.push('');

  if (findings.length === 0) {
    parts.push('当前未发现需特别协商的风险条款，建议逐条核对合同内容后签署。');
  } else {
    findings.forEach((f, i) => {
      parts.push(itemLines(f, i, tone).join('\n'));
      if (i < findings.length - 1) parts.push('');
    });
  }

  parts.push('');
  parts.push(...closingText(tone, channel));

  const text = parts.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  return {
    text,
    tone,
    channel,
    includedRuleIds: findings.map((f) => f.ruleId),
    generatedAt: new Date().toISOString(),
  };
}
