/**
 * 条款切分：将合同原文切分为带编号/偏移的条款数组。
 * 切分优先级：第X条 → 一、 → 1. → 无编号段落（无换行时按句切分，单段 ≤500 字）。
 */

export interface Clause {
  index: number;
  ref: string;
  heading: string;
  text: string;
  start: number;
  end: number;
}

/** 统一换行符并去除 BOM；quote 校验也基于该标准化文本 */
export function normalizeText(text: string): string {
  return (text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

const ARTICLE_RE = /^[ \t\u3000]*(第[一二三四五六七八九十百零〇\d]+条)(?:[ \t\u3000]*[、.．:：]?[ \t\u3000]*)(.*)$/;
const CN_NUM_RE = /^[ \t\u3000]*([一二三四五六七八九十]+)、/;
const DIGIT_RE = /^[ \t\u3000]*(\d{1,3})[.、．)）](?!\d)/;

interface LineInfo {
  lineStart: number;
  lineEnd: number;
  content: string;
}

function getLines(text: string): LineInfo[] {
  const lines: LineInfo[] = [];
  let pos = 0;
  for (const raw of text.split('\n')) {
    lines.push({ lineStart: pos, lineEnd: pos + raw.length, content: raw });
    pos += raw.length + 1;
  }
  return lines;
}

interface Heading {
  pos: number;
  ref: string;
  heading: string;
  lineEnd: number;
}

function collectArticleHeadings(lines: LineInfo[]): Heading[] {
  const out: Heading[] = [];
  for (const ln of lines) {
    const m = ARTICLE_RE.exec(ln.content);
    if (!m) continue;
    const rest = m[2].trim();
    let heading = '';
    const bracket = /^[【\[]([^】\]]+)[】\]]/.exec(rest);
    if (bracket) heading = bracket[1].trim();
    else heading = rest.replace(/^[【\[]|[】\]]$/g, '').trim().slice(0, 24);
    out.push({ pos: ln.lineStart, ref: m[1], heading: heading || m[1], lineEnd: ln.lineEnd });
  }
  return out;
}

function collectCnHeadings(lines: LineInfo[]): Heading[] {
  const out: Heading[] = [];
  for (const ln of lines) {
    const m = CN_NUM_RE.exec(ln.content);
    if (!m) continue;
    const rest = ln.content.slice(m[0].length).trim();
    out.push({ pos: ln.lineStart, ref: `${m[1]}、`, heading: rest.slice(0, 24) || `${m[1]}、`, lineEnd: ln.lineEnd });
  }
  return out;
}

function collectDigitHeadings(lines: LineInfo[]): Heading[] {
  const out: Heading[] = [];
  for (const ln of lines) {
    const m = DIGIT_RE.exec(ln.content);
    if (!m) continue;
    const rest = ln.content.slice(m[0].length).trim();
    out.push({ pos: ln.lineStart, ref: `${m[1]}.`, heading: rest.slice(0, 24) || `${m[1]}.`, lineEnd: ln.lineEnd });
  }
  return out;
}

function buildByHeadings(norm: string, headings: Heading[], firstRefIsHead: boolean): Clause[] {
  const clauses: Clause[] = [];
  const trimmedStart = norm.search(/\S/);
  if (trimmedStart < 0) return [];
  const trimmedEnd = norm.length - (norm.length - norm.trimEnd().length);

  // 首部
  const firstPos = headings[0].pos;
  if (firstPos > trimmedStart) {
    const raw = norm.slice(trimmedStart, firstPos);
    const text = raw.trim();
    if (text) {
      const start = trimmedStart + raw.indexOf(text);
      clauses.push({ index: 0, ref: '首部', heading: '合同首部', text, start, end: start + text.length });
    }
  } else if (firstRefIsHead && firstPos === trimmedStart) {
    // 无首部，直接以条款开始
  }

  for (let i = 0; i < headings.length; i++) {
    const h = headings[i];
    const nextPos = i + 1 < headings.length ? headings[i + 1].pos : trimmedEnd;
    const raw = norm.slice(h.pos, nextPos);
    const text = raw.trim();
    if (!text) continue;
    const start = h.pos + raw.indexOf(text);
    clauses.push({
      index: clauses.length,
      ref: h.ref,
      heading: h.heading,
      text,
      start,
      end: start + text.length,
    });
  }
  return clauses;
}

/** 无编号：按空行分段；若只有一段再按单换行；仍只有一段则按句子切分（≤500 字） */
function buildUnnumbered(norm: string, trimmedStart: number, trimmedEnd: number): Clause[] {
  const body = norm.slice(trimmedStart, trimmedEnd);
  let ranges: Array<{ start: number; end: number }> = [];

  // 按空行分段
  const blankRe = /\n[ \t\u3000]*\n+/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = blankRe.exec(body)) !== null) {
    ranges.push({ start: last, end: m.index });
    last = m.index + m[0].length;
  }
  ranges.push({ start: last, end: body.length });
  ranges = ranges.filter((r) => body.slice(r.start, r.end).trim().length > 0);

  if (ranges.length <= 1) {
    // 按单换行分段
    const lineRanges: Array<{ start: number; end: number }> = [];
    let p = 0;
    for (const line of body.split('\n')) {
      lineRanges.push({ start: p, end: p + line.length });
      p += line.length + 1;
    }
    const nonEmpty = lineRanges.filter((r) => body.slice(r.start, r.end).trim().length > 0);
    if (nonEmpty.length > 1) ranges = nonEmpty;
  }

  if (ranges.length <= 1) {
    // 无换行长文：按中文句号/分号切分为不超过 500 字的段
    const sentenceRe = /[^。；;！？!?]+[。；;！？!?]?/g;
    const chunks: Array<{ start: number; end: number }> = [];
    let curStart = -1;
    let curEnd = -1;
    let sm: RegExpExecArray | null;
    while ((sm = sentenceRe.exec(body)) !== null) {
      const sStart = sm.index;
      const sEnd = sm.index + sm[0].length;
      if (sm[0].trim().length === 0) continue;
      if (curStart < 0) {
        curStart = sStart;
        curEnd = sEnd;
      } else if (sEnd - curStart > 500) {
        chunks.push({ start: curStart, end: curEnd });
        curStart = sStart;
        curEnd = sEnd;
      } else {
        curEnd = sEnd;
      }
    }
    if (curStart >= 0) chunks.push({ start: curStart, end: curEnd });
    if (chunks.length > 0) ranges = chunks;
  }

  const clauses: Clause[] = [];
  for (const r of ranges) {
    const raw = body.slice(r.start, r.end);
    const text = raw.trim();
    if (!text) continue;
    const start = trimmedStart + r.start + raw.indexOf(text);
    clauses.push({
      index: clauses.length,
      ref: `第 ${clauses.length + 1} 段`,
      heading: '',
      text,
      start,
      end: start + text.length,
    });
  }
  return clauses;
}

export function segmentClauses(text: string): Clause[] {
  const norm = normalizeText(text);
  if (!norm.trim()) return [];
  const lines = getLines(norm);

  const articleHeadings = collectArticleHeadings(lines);
  if (articleHeadings.length > 0) {
    return buildByHeadings(norm, articleHeadings, true);
  }
  const cnHeadings = collectCnHeadings(lines);
  if (cnHeadings.length > 0) {
    return buildByHeadings(norm, cnHeadings, true);
  }
  const digitHeadings = collectDigitHeadings(lines);
  if (digitHeadings.length > 0) {
    return buildByHeadings(norm, digitHeadings, true);
  }

  const trimmedStart = norm.search(/\S/);
  const trimmedEnd = norm.trimEnd().length;
  return buildUnnumbered(norm, trimmedStart, trimmedEnd);
}
