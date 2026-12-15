/**
 * 文件解析：PDF / DOCX / TXT / MD（全部在内存中完成）。
 * 可独立单测。
 */
import { ApiError, unprocessable, unsupportedMedia } from './errors';

export type ParsedFormat = 'pdf' | 'docx' | 'txt' | 'md';

export interface ParsedFile {
  text: string;
  format: ParsedFormat;
  charCount: number;
}

const MIME_TO_FORMAT: Record<string, ParsedFormat> = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/msword': 'docx',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/md': 'md',
};

const EXT_TO_FORMAT: Record<string, ParsedFormat> = {
  pdf: 'pdf',
  docx: 'docx',
  txt: 'txt',
  md: 'md',
  markdown: 'md',
};

/** 解析资源上限：防止超大页数 PDF / 高压缩比 DOCX 拖垮单进程服务 */
export const PDF_MAX_PAGES = 80;
export const PDF_PARSE_TIMEOUT_MS = 12_000;
export const DOCX_MAX_ENTRIES = 2_000;
export const DOCX_MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string, code: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(unprocessable(message, code)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer)) as Promise<T>;
}

export function detectFormat(filename?: string, mimetype?: string): ParsedFormat | null {
  const name = (filename || '').toLowerCase().trim();
  const dot = name.lastIndexOf('.');
  if (dot >= 0) {
    const ext = name.slice(dot + 1);
    if (EXT_TO_FORMAT[ext]) return EXT_TO_FORMAT[ext];
  }
  const mime = (mimetype || '').toLowerCase().split(';')[0].trim();
  if (mime && MIME_TO_FORMAT[mime]) return MIME_TO_FORMAT[mime];
  return null;
}

/** 通用文本清理：统一换行、去 BOM/空字符、去行尾空白、压缩多余空行 */
export function normalizeText(input: string): string {
  let text = input.replace(/^\uFEFF/, '');
  text = text.replace(/\r\n?/g, '\n');
  text = text.replace(/\u0000/g, '');
  text = text.replace(/[\u200B-\u200D\uFEFF]/g, '');
  const lines = text.split('\n').map((line) => line.replace(/[ \t\u00A0]+$/g, ''));
  text = lines.join('\n');
  text = text.replace(/\n{3,}/g, '\n\n');
  return text.trim();
}

/** 纯文本解码：优先严格 UTF-8，失败则尝试 GB18030（GBK 超集） */
export function decodePlainText(buffer: Buffer): string {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return normalizeText(buffer.subarray(3).toString('utf8'));
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    try {
      return normalizeText(new TextDecoder('utf-16le').decode(buffer.subarray(2)));
    } catch {
      // fallthrough
    }
  }
  try {
    const utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    return normalizeText(utf8);
  } catch {
    // 非合法 UTF-8，尝试 GB18030
  }
  try {
    const gb = new TextDecoder('gb18030', { fatal: false }).decode(buffer);
    return normalizeText(gb);
  } catch {
    return normalizeText(buffer.toString('utf8'));
  }
}

interface PdfTextItemLike {
  str?: string;
  hasEOL?: boolean;
}

/** 提取 PDF 文字（pdfjs-dist legacy build，Node 环境无 worker） */
export async function extractPdfText(buffer: Buffer): Promise<string> {
  if (!buffer || buffer.length === 0) {
    throw unprocessable('PDF 文件为空，无法读取', 'PDF_INVALID');
  }
  let pdfjs: typeof import('pdfjs-dist/legacy/build/pdf.mjs');
  try {
    pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  } catch {
    throw new ApiError(503, 'PDF_PARSE_UNAVAILABLE', 'PDF 解析组件暂不可用，请粘贴合同文字后重试');
  }

  let loadingTask: ReturnType<typeof pdfjs.getDocument>;
  let doc: Awaited<typeof loadingTask.promise>;
  try {
    loadingTask = pdfjs.getDocument({
      data: new Uint8Array(buffer),
      useSystemFonts: true,
      disableFontFace: true,
      isEvalSupported: false,
      verbosity: 0,
    } as Parameters<typeof pdfjs.getDocument>[0]);
    doc = await loadingTask.promise;
  } catch (err: unknown) {
    const name = (err as { name?: string } | null)?.name || '';
    const code = (err as { code?: number } | null)?.code;
    if (name === 'PasswordException' || code === 1 || code === 2) {
      throw unprocessable('PDF 已加密，请先解除密码保护后再上传', 'PDF_ENCRYPTED');
    }
    throw unprocessable('PDF 文件已损坏或无法读取，请检查文件后重试', 'PDF_INVALID');
  }

  try {
    const pages: string[] = [];
    const numPages = doc.numPages || 0;
    if (numPages > PDF_MAX_PAGES) {
      throw unprocessable(`PDF 页数过多（共 ${numPages} 页，最多支持 ${PDF_MAX_PAGES} 页），请拆分后上传或直接粘贴合同文字`, 'PDF_TOO_LONG');
    }
    const extractAll = async (): Promise<string> => {
      for (let pageNo = 1; pageNo <= numPages; pageNo += 1) {
        const page = await doc.getPage(pageNo);
        const content = await page.getTextContent();
        const items = (content.items || []) as PdfTextItemLike[];
        let pageText = '';
        for (const item of items) {
          if (typeof item.str !== 'string') continue;
          pageText += item.str;
          if (item.hasEOL) pageText += '\n';
        }
        pages.push(pageText);
        if (pages.join('').length > 200_000) {
          throw unprocessable('PDF 文字内容过长，请精简后上传或粘贴需要体检的部分', 'PDF_TOO_LONG');
        }
      }
      return normalizeText(pages.join('\n'));
    };
    const text = await withTimeout(
      extractAll(),
      PDF_PARSE_TIMEOUT_MS,
      'PDF 解析超时，请压缩或拆分文件后重试，或直接粘贴合同文字',
      'PDF_TIMEOUT',
    );
    if (!text || text.replace(/\s+/g, '').length === 0) {
      throw unprocessable('未能从 PDF 中提取到文字，可能是扫描件；请粘贴合同文字后重试', 'PDF_NO_TEXT');
    }
    return text;
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    throw unprocessable('PDF 文字提取失败，请检查文件或粘贴合同文字后重试', 'PDF_INVALID');
  } finally {
    try {
      const destroyable = doc as unknown as { destroy?: () => Promise<void> } | undefined;
      if (destroyable && typeof destroyable.destroy === 'function') {
        await destroyable.destroy();
      } else {
        await loadingTask.destroy();
      }
    } catch {
      // ignore
    }
  }
}

/** 提取 DOCX 文字（mammoth） */
export async function extractDocxText(buffer: Buffer): Promise<string> {
  if (!buffer || buffer.length === 0) {
    throw unprocessable('Word 文档为空，无法读取', 'DOCX_INVALID');
  }
  let mammoth: typeof import('mammoth');
  try {
    mammoth = await import('mammoth');
  } catch {
    throw new ApiError(503, 'DOCX_PARSE_UNAVAILABLE', 'DOCX 解析组件暂不可用，请粘贴合同文字后重试');
  }
  // 先检查 ZIP 容器：限制条目数与解压后总大小，防止高压缩比 DOCX 耗尽内存
  try {
    const JSZipMod = await import('jszip');
    const JSZip = (JSZipMod as unknown as { default?: typeof import('jszip') }).default ?? JSZipMod;
    const zip = await JSZip.loadAsync(buffer);
    const files = Object.values(zip.files);
    if (files.length > DOCX_MAX_ENTRIES) {
      throw unprocessable('Word 文档结构过于复杂，请精简后重试', 'DOCX_TOO_LARGE');
    }
    let totalUncompressed = 0;
    for (const entry of files) {
      const size = Number((entry as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize || 0);
      totalUncompressed += size;
      if (totalUncompressed > DOCX_MAX_UNCOMPRESSED_BYTES) {
        throw unprocessable('Word 文档解压后体积过大，请精简或拆分后重试', 'DOCX_TOO_LARGE');
      }
    }
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    throw unprocessable('Word 文档无法读取，请确认文件未损坏后重试', 'DOCX_INVALID');
  }
  try {
    const mod = (mammoth as unknown as { default?: typeof import('mammoth') }).default ?? mammoth;
    const result = await withTimeout(
      mod.extractRawText({ buffer }),
      12_000,
      'Word 文档解析超时，请精简后重试或直接粘贴合同文字',
      'DOCX_TIMEOUT',
    );
    return normalizeText(result.value || '');
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;
    throw unprocessable('Word 文档无法读取，请确认文件未损坏后重试', 'DOCX_INVALID');
  }
}

/** 解析上传文件（根据扩展名 + mimetype 判断） */
export async function parseFile(buffer: Buffer, filename?: string, mimetype?: string): Promise<ParsedFile> {
  const format = detectFormat(filename, mimetype);
  if (!format) {
    throw unsupportedMedia('仅支持 PDF、DOCX、TXT、MD 格式的文件');
  }
  let text: string;
  if (format === 'pdf') {
    text = await extractPdfText(buffer);
  } else if (format === 'docx') {
    text = await extractDocxText(buffer);
  } else {
    text = decodePlainText(buffer);
  }
  return { text, format, charCount: text.length };
}
