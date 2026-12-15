/**
 * PDF 导出：playwright-core 启动本机 Chrome / Chromium 无头打印打印专用页面。
 * 任何失败统一抛出 503 PDF_UNAVAILABLE。
 */
import fs from 'node:fs';
import { chromium } from 'playwright-core';
import { ApiError } from './errors';

const CHROME_CANDIDATES: string[] = [
  process.env.CHROME_PATH || '',
  process.env.CHROMIUM_PATH || '',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

export interface RenderPdfOptions {
  baseUrl: string;
  reviewId: string;
  token: string;
  timeoutMs?: number;
}

function unavailable(): ApiError {
  return new ApiError(
    503,
    'PDF_UNAVAILABLE',
    'PDF 导出服务暂不可用，请使用浏览器打印（Ctrl/Cmd+P）保存为 PDF，或稍后重试。',
  );
}

export async function renderReviewPdf(options: RenderPdfOptions): Promise<Buffer> {
  const overallTimeout = options.timeoutMs ?? 25000;
  const deadline = Date.now() + overallTimeout;
  const remaining = (min = 1000) => Math.max(min, deadline - Date.now());

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  try {
    // 1) 优先使用本机已安装的 Chrome（channel）
    try {
      browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: Math.min(8000, remaining()) });
    } catch {
      browser = null;
    }

    // 2) 回退到常见可执行文件路径
    if (!browser) {
      for (const executablePath of CHROME_CANDIDATES) {
        try {
          if (!fs.existsSync(executablePath)) continue;
          browser = await chromium.launch({ executablePath, headless: true, timeout: Math.min(8000, remaining()) });
          break;
        } catch {
          browser = null;
        }
      }
    }

    if (!browser) throw unavailable();

    const context = await browser.newContext({ viewport: { width: 1200, height: 1600 } });
    const page = await context.newPage();
    page.setDefaultTimeout(remaining());

    const base = options.baseUrl.replace(/\/+$/, '');
    const url = `${base}/print/review/${encodeURIComponent(options.reviewId)}?token=${encodeURIComponent(options.token)}`;

    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: remaining() });
    if (response && response.status() >= 400) {
      throw new Error(`print page returned ${response.status()}`);
    }

    await page.waitForSelector('[data-print-ready="true"]', { state: 'attached', timeout: remaining() });

    if (Date.now() >= deadline) throw new Error('pdf export timeout');

    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '12mm', right: '10mm', bottom: '12mm', left: '10mm' },
      preferCSSPageSize: false,
    });
    return Buffer.from(pdf);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw unavailable();
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch {
        // ignore
      }
    }
  }
}
