import type { Grade, Severity } from '../../shared/types';

const pad = (n: number) => String(n).padStart(2, '0');

export function formatDate(input: string | Date, withTime = false): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '—';
  const base = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  return withTime ? `${base} ${pad(d.getHours())}:${pad(d.getMinutes())}` : base;
}

export function formatDateTimeCN(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function relativeTime(input: string | Date): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  const diff = Date.now() - d.getTime();
  if (Number.isNaN(diff)) return '—';
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} 天前`;
  return formatDate(d);
}

export function formatMoney(n: number): string {
  if (!Number.isFinite(n)) return '¥0';
  return `¥${Math.round(n).toLocaleString('zh-CN')}`;
}

export function formatCompactMoney(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '¥0';
  if (n >= 10000) {
    const w = n / 10000;
    return `¥${w >= 10 ? Math.round(w) : w.toFixed(1).replace(/\.0$/, '')} 万`;
  }
  return `¥${Math.round(n).toLocaleString('zh-CN')}`;
}

export function formatChars(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)} 万字`;
  return `${n.toLocaleString('zh-CN')} 字`;
}

export function gradeColor(grade: Grade): string {
  switch (grade) {
    case 'A':
      return 'var(--jade)';
    case 'B':
      return '#4d7f6d';
    case 'C':
      return 'var(--amber)';
    case 'D':
      return 'var(--danger)';
  }
}

export function gradeBg(grade: Grade): string {
  switch (grade) {
    case 'A':
      return 'var(--jade-soft)';
    case 'B':
      return '#e6f0eb';
    case 'C':
      return 'var(--amber-soft)';
    case 'D':
      return 'var(--danger-soft)';
  }
}

export function severityColor(s: Severity): string {
  switch (s) {
    case 'high':
      return 'var(--danger)';
    case 'medium':
      return 'var(--amber)';
    case 'low':
      return 'var(--blue)';
  }
}

export function severityOrder(s: Severity): number {
  return s === 'high' ? 0 : s === 'medium' ? 1 : 2;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function greetingByHour(): string {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
}
