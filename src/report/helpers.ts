import type {
  Finding,
  FindingStatus,
  Grade,
  MissingClause,
  NegotiationChannel,
  NegotiationTone,
} from '../../shared/types';
import { GRADE_LABEL } from '../../shared/types';
import { api } from '../lib/api';

export const RULE_VERSION_FALLBACK = '2026.12';
export const VERIFY_BASE_DATE = '2026-12-14';
export const EXPOSURE_NOTE = '按规则库标准测算';

export const TONE_LABEL: Record<NegotiationTone, string> = {
  friendly: '温和沟通',
  firm: '坚定协商',
  formal: '正式书面',
};

export const CHANNEL_LABEL: Record<NegotiationChannel, string> = {
  wechat: '微信消息',
  email: '电子邮件',
};

export interface DerivedStats {
  total: number;
  high: number;
  medium: number;
  low: number;
  open: number;
  negotiating: number;
  resolved: number;
  accepted: number;
  /** 已处理 = 已解决 + 接受风险 */
  handled: number;
  missing: number;
  missingAccepted: number;
  exposure: number;
}

/** 根据本地 findings / missingClauses 实时重算统计，保证状态变更后顶部进度条与计数同步 */
export function deriveStats(
  findings: Finding[],
  missing: MissingClause[],
  exposureFallback?: number,
): DerivedStats {
  let high = 0;
  let medium = 0;
  let low = 0;
  let open = 0;
  let negotiating = 0;
  let resolved = 0;
  let accepted = 0;
  let computedExposure = 0;

  for (const f of findings) {
    if (f.severity === 'high') high += 1;
    else if (f.severity === 'medium') medium += 1;
    else low += 1;

    switch (f.status) {
      case 'negotiating':
        negotiating += 1;
        break;
      case 'resolved':
        resolved += 1;
        break;
      case 'accepted':
        accepted += 1;
        break;
      default:
        open += 1;
    }

    if (f.severity !== 'low') {
      computedExposure += Number.isFinite(f.estimatedLoss) ? f.estimatedLoss : 0;
    }
  }

  const fallback =
    typeof exposureFallback === 'number' && Number.isFinite(exposureFallback) && exposureFallback > 0
      ? exposureFallback
      : 0;
  const exposure = fallback > 0 ? fallback : Math.round(Math.min(500000, computedExposure) / 100) * 100;
  const missingAccepted = missing.filter((m) => m.accepted).length;

  return {
    total: findings.length,
    high,
    medium,
    low,
    open,
    negotiating,
    resolved,
    accepted,
    handled: resolved + accepted,
    missing: missing.length,
    missingAccepted,
    exposure,
  };
}

export interface SealInfo {
  text: string;
  tone: 'cinnabar' | 'jade';
}

/** 按等级返回方章文案；无任何风险项时省略方章 */
export function sealFor(grade: Grade, findingCount: number): SealInfo | null {
  if (findingCount === 0) return null;
  return {
    text: GRADE_LABEL[grade] || '已体检',
    tone: grade === 'A' || grade === 'B' ? 'jade' : 'cinnabar',
  };
}

export function shortReportId(id: string): string {
  const clean = (id || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return clean ? `QH-${clean.slice(0, 8)}` : 'QH-REPORT';
}

/** 申请 10 分钟有效的打印 token 并打开独立打印页 */
export async function openPrintPage(reviewId: string): Promise<void> {
  const res = await api.createPrintToken(reviewId);
  const url = `/print/review/${encodeURIComponent(reviewId)}?token=${encodeURIComponent(res.token)}`;
  let win: Window | null = null;
  try {
    // 先打开空白页并立即切断 opener，再把目标地址写入，避免打印页拿到 window.opener
    win = window.open('about:blank', '_blank');
    if (win) {
      try {
        win.opener = null;
      } catch {
        // ignore
      }
      win.location.assign(url);
    }
  } catch {
    win = null;
  }
  if (!win) {
    window.location.assign(url);
  }
}

/** 前端生成文本文件并触发下载（TXT 话术等） */
export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob(['\ufeff' + content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** 清理下载文件名中的非法字符（保留中文与常见符号） */
export function safeFilePart(name: string): string {
  return (name || '合同')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48) || '合同';
}

export const STATUS_TONE: Record<FindingStatus, string> = {
  open: 'open',
  negotiating: 'negotiating',
  resolved: 'resolved',
  accepted: 'accepted',
};
