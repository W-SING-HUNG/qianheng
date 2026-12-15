/**
 * 轻量文本差异：基于 LCS 的词/字符级 diff。
 * - 中文按单字切分，英文/数字按词切分，空白与标点独立成 token；
 * - 文本过长（> 1500 字或 token 矩阵过大）时退化为「整段删除 + 整段新增」的前后对照，避免卡顿。
 */

export type DiffSegmentType = 'same' | 'del' | 'add';

export interface DiffSegment {
  type: DiffSegmentType;
  text: string;
}

export interface DiffResult {
  degraded: boolean;
  segments: DiffSegment[];
}

const MAX_CHARS = 1500;
const MAX_CELLS = 1_200_000;

const TOKEN_RE = /[\u3400-\u9fff\uf900-\ufaff]|[A-Za-z0-9]+|\s+|[^\s]/g;

export function tokenize(input: string): string[] {
  return input.match(TOKEN_RE) || [];
}

function pushSeg(out: DiffSegment[], type: DiffSegmentType, text: string): void {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && last.type === type) {
    last.text += text;
  } else {
    out.push({ type, text });
  }
}

/**
 * 计算 before → after 的差异片段。
 * del 表示仅存在于 before（被删除/改写掉），add 表示仅存在于 after（新增/改写后）。
 */
export function diffSegments(beforeRaw: string, afterRaw: string): DiffResult {
  const before = beforeRaw ?? '';
  const after = afterRaw ?? '';

  if (before === after) {
    return { degraded: false, segments: before ? [{ type: 'same', text: before }] : [] };
  }

  const fallback = (): DiffResult => {
    const segments: DiffSegment[] = [];
    pushSeg(segments, 'del', before);
    pushSeg(segments, 'add', after);
    return { degraded: true, segments };
  };

  if (before.length + after.length > MAX_CHARS) return fallback();

  const a = tokenize(before);
  const b = tokenize(after);
  const n = a.length;
  const m = b.length;

  if (n === 0 || m === 0) return fallback();
  if (n * m > MAX_CELLS) return fallback();

  // 滚动数组求 LCS 长度表（保留完整方向信息用 Uint8Array 记录来源：1=上, 2=左, 3=斜）
  const width = m + 1;
  const dirs = new Uint8Array((n + 1) * width);
  let prev = new Uint32Array(width);
  let curr = new Uint32Array(width);

  for (let i = 1; i <= n; i++) {
    const ai = a[i - 1];
    const rowBase = i * width;
    for (let j = 1; j <= m; j++) {
      if (ai === b[j - 1]) {
        curr[j] = prev[j - 1] + 1;
        dirs[rowBase + j] = 3;
      } else if (prev[j] >= curr[j - 1]) {
        curr[j] = prev[j];
        dirs[rowBase + j] = 1;
      } else {
        curr[j] = curr[j - 1];
        dirs[rowBase + j] = 2;
      }
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
    curr.fill(0);
  }

  // 回溯
  const rev: DiffSegment[] = [];
  const revPush = (type: DiffSegmentType, text: string) => {
    if (!text) return;
    const last = rev[rev.length - 1];
    if (last && last.type === type) last.text = text + last.text;
    else rev.push({ type, text });
  };

  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const d = i > 0 && j > 0 ? dirs[i * width + j] : i > 0 ? 1 : 2;
    if (d === 3) {
      revPush('same', a[i - 1]);
      i -= 1;
      j -= 1;
    } else if (d === 1) {
      revPush('del', a[i - 1]);
      i -= 1;
    } else {
      revPush('add', b[j - 1]);
      j -= 1;
    }
  }

  const segments = rev.reverse();
  return { degraded: false, segments };
}

/** 判断两段文本是否实质不同（忽略首尾空白） */
export function isTextChanged(a?: string | null, b?: string | null): boolean {
  return (a ?? '').trim() !== (b ?? '').trim();
}
