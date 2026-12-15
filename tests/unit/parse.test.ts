import { describe, expect, it } from 'vitest';
import {
  decodePlainText,
  detectFormat,
  extractDocxText,
  extractPdfText,
  normalizeText,
  parseFile,
} from '../../server/platform/parse';
import { ApiError } from '../../server/platform/errors';
import { makeMinimalDocx, makeMinimalPdf } from './helpers';

async function expectApiError(promise: Promise<unknown>, status: number, code: string) {
  try {
    await promise;
    throw new Error('expected ApiError but resolved');
  } catch (err) {
    expect(err).toBeInstanceOf(ApiError);
    const apiErr = err as ApiError;
    expect(apiErr.status).toBe(status);
    expect(apiErr.code).toBe(code);
    expect(apiErr.message.length).toBeGreaterThan(0);
  }
}

describe('parse: 纯文本', () => {
  it('UTF-8 解码：去 BOM、统一换行、压缩多余空行', () => {
    const buf = Buffer.from('\uFEFF第一行\r\n第二行\r\n\r\n\r\n\r\n第三行   \r\n', 'utf8');
    const text = decodePlainText(buf);
    expect(text).toBe('第一行\n第二行\n\n第三行');
  });

  it('GBK 编码回退到 GB18030', () => {
    // 「房屋租赁合同」的 GBK 字节
    const gbk = Buffer.from([0xb7, 0xbf, 0xce, 0xdd, 0xd7, 0xe2, 0xc1, 0xde, 0xba, 0xcf, 0xcd, 0xac]);
    expect(decodePlainText(gbk)).toBe('房屋租赁合同');
  });

  it('normalizeText 清理行尾空白与空字符', () => {
    expect(normalizeText('a\u0000b  \n\n\n\nc\t')).toBe('ab\n\nc');
  });

  it('parseFile 解析 TXT 与 MD', async () => {
    const txt = await parseFile(Buffer.from('这是一份测试合同文本。', 'utf8'), '合同.TXT', 'text/plain');
    expect(txt.format).toBe('txt');
    expect(txt.text).toBe('这是一份测试合同文本。');
    expect(txt.charCount).toBe(txt.text.length);

    const md = await parseFile(Buffer.from('# 标题\n\n正文内容', 'utf8'), 'note.md');
    expect(md.format).toBe('md');
    expect(md.text).toContain('正文内容');
  });
});

describe('parse: 类型判断与错误', () => {
  it('detectFormat 支持扩展名与 mimetype', () => {
    expect(detectFormat('a.pdf')).toBe('pdf');
    expect(detectFormat('a.DOCX')).toBe('docx');
    expect(detectFormat('a.txt')).toBe('txt');
    expect(detectFormat('a.markdown')).toBe('md');
    expect(detectFormat('noext', 'application/pdf')).toBe('pdf');
    expect(detectFormat('noext', 'text/plain; charset=utf-8')).toBe('txt');
    expect(detectFormat('a.exe', 'application/octet-stream')).toBeNull();
  });

  it('不支持的类型返回 415 UNSUPPORTED_FILE', async () => {
    await expectApiError(parseFile(Buffer.from('abc'), 'virus.exe', 'application/octet-stream'), 415, 'UNSUPPORTED_FILE');
  });
});

describe('parse: PDF', () => {
  it('提取最小 PDF 中的文字', async () => {
    const text = await extractPdfText(makeMinimalPdf('Hello QianHeng Contract'));
    expect(text).toContain('Hello QianHeng Contract');
  });

  it('扫描件 / 无文字 PDF 返回 422 PDF_NO_TEXT', async () => {
    await expectApiError(extractPdfText(makeMinimalPdf('')), 422, 'PDF_NO_TEXT');
  });

  it('损坏的 PDF 返回 422 PDF_INVALID', async () => {
    await expectApiError(extractPdfText(Buffer.from('this is not a pdf')), 422, 'PDF_INVALID');
  });

  it('空 PDF 返回 422 PDF_INVALID', async () => {
    await expectApiError(extractPdfText(Buffer.alloc(0)), 422, 'PDF_INVALID');
  });
});

describe('parse: DOCX', () => {
  it('提取最小 DOCX 段落文本', async () => {
    const buf = makeMinimalDocx(['房屋租赁合同', '第一条 押金不予退还。']);
    const parsed = await parseFile(buf, 'contract.docx');
    expect(parsed.format).toBe('docx');
    expect(parsed.text).toContain('房屋租赁合同');
    expect(parsed.text).toContain('第一条 押金不予退还。');
  });

  it('损坏的 DOCX 返回 422 DOCX_INVALID', async () => {
    await expectApiError(extractDocxText(Buffer.from('garbage docx')), 422, 'DOCX_INVALID');
  });
});
