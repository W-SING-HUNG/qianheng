/**
 * 最终验收截图：用本机 Chrome 截取关键页面，输出到 docs/qa/screenshots/。
 * 用法：先启动服务（npm start），再运行 node scripts/screenshot.mjs [baseUrl]
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = process.argv[2] || 'http://127.0.0.1:8787';
const outDir = 'docs/qa/screenshots';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
const watch = (page, tag) => {
  page.on('pageerror', (e) => errors.push(`[pageerror:${tag}] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console:${tag}] ${m.text()}`);
  });
};
const shot = async (page, name, opts = {}) => {
  await page.waitForTimeout(opts.wait ?? 500);
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: opts.full ?? false });
  console.log('saved', `${name}.png`);
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' });
const page = await ctx.newPage();
watch(page, 'desktop');

// ---------- 公开站 ----------
await page.goto(base + '/', { waitUntil: 'networkidle' });
await shot(page, '01-landing-hero');
await page.locator('#quick-check').scrollIntoViewIfNeeded();
await page.getByRole('button', { name: /快速检测/ }).click();
await page.waitForTimeout(900);
await page.locator('#quick-check').scrollIntoViewIfNeeded();
await shot(page, '02-landing-quickcheck');
await page.locator('#sample').scrollIntoViewIfNeeded();
await page.waitForTimeout(900);
await shot(page, '03-landing-sample');
await page.locator('#pricing').scrollIntoViewIfNeeded();
await shot(page, '04-landing-pricing');

await page.goto(base + '/pricing', { waitUntil: 'networkidle' });
await shot(page, '05-pricing');
await page.goto(base + '/library', { waitUntil: 'networkidle' });
await shot(page, '06-library');
const firstLib = page.locator('a[href^="/library/"]').first();
await firstLib.click();
await page.waitForTimeout(900);
await shot(page, '07-library-detail');
await page.goto(base + '/legal/privacy', { waitUntil: 'networkidle' });
await shot(page, '08-legal-privacy');
await page.goto(base + '/login', { waitUntil: 'networkidle' });
await shot(page, '09-login');

// ---------- 体验账号 ----------
await page.getByRole('button', { name: /体验账号/ }).first().click();
await page.waitForURL('**/app', { timeout: 30000 });
await page.waitForTimeout(1100);
await shot(page, '10-dashboard');

await page.goto(base + '/app/new', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
await shot(page, '11-wizard');
await page.locator('[role="tab"]', { hasText: '使用示例' }).first().click();
await page.waitForTimeout(700);
await shot(page, '12-wizard-samples');

await page.goto(base + '/app/settings', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
await shot(page, '13-settings');

await page.goto(base + '/app', { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
await page.locator('a[href^="/app/reviews/"]', { hasText: '修订版' }).first().click();
await page.waitForURL('**/app/reviews/**');
await page.waitForTimeout(1100);
const v2Url = page.url();
const rid = v2Url.match(/reviews\/([^?]+)/)[1];
await shot(page, '14-report-top');

await page.locator('.rp-tabs button', { hasText: '风险清单' }).first().click();
await page.waitForTimeout(500);
const firstRisk = page.locator('.rp-risk').first();
if (!(await firstRisk.evaluate((el) => el.classList.contains('is-expanded')))) {
  await firstRisk.locator('.rp-risk-head').click();
}
await page.waitForTimeout(500);
await page.locator('.rp-risk').first().scrollIntoViewIfNeeded();
await page.evaluate(() => window.scrollBy(0, -140));
await shot(page, '15-report-risk-card');

await page.locator('.rp-tabs button', { hasText: '版本对比' }).first().click();
await page.waitForTimeout(800);
await page.evaluate(() => window.scrollTo(0, 420));
await shot(page, '16-report-compare');
await page.evaluate(() => window.scrollTo(0, 1000));
await shot(page, '17-report-compare-list');

await page.locator('.rp-tabs button', { hasText: '协商助手' }).first().click();
await page.waitForTimeout(1400);
await page.evaluate(() => window.scrollTo(0, 430));
await shot(page, '18-report-negotiation');

// 分享
await page.goto(v2Url, { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.getByRole('button', { name: /^分享/ }).first().click();
await page.waitForTimeout(500);
const modal = page.locator('.modal');
const sw = modal.getByRole('switch');
if ((await sw.getAttribute('aria-checked')) !== 'true') {
  await sw.click();
  await page.waitForTimeout(900);
}
await shot(page, '19-share-modal');
const shareUrl = await modal.locator('input[aria-label="分享链接"]').inputValue();
const pub = await ctx.newPage();
watch(pub, 'share');
await pub.goto(shareUrl, { waitUntil: 'networkidle' });
await pub.waitForTimeout(900);
await shot(pub, '20-share-card', { full: true });
await pub.close();
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// 打印页
const pt = await page.evaluate(async (id) => {
  const r = await fetch(`/api/reviews/${id}/print-token`, { method: 'POST', credentials: 'same-origin' });
  return r.json();
}, rid);
await page.goto(`${base}/print/review/${rid}?token=${encodeURIComponent(pt.token)}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(900);
await shot(page, '21-print-report');

// ---------- 移动端（同一登录态） ----------
const mp = await ctx.newPage();
watch(mp, 'mobile');
await mp.setViewportSize({ width: 390, height: 844 });
await mp.goto(base + '/', { waitUntil: 'networkidle' });
await shot(mp, '22-mobile-landing');
await mp.goto(base + '/app', { waitUntil: 'networkidle' });
await mp.waitForTimeout(800);
await shot(mp, '23-mobile-dashboard');
await mp.goto(v2Url, { waitUntil: 'networkidle' });
await mp.waitForTimeout(900);
await shot(mp, '24-mobile-report');
await mp.goto(base + '/app/new', { waitUntil: 'networkidle' });
await mp.waitForTimeout(600);
await shot(mp, '25-mobile-wizard');

await browser.close();
if (errors.length) {
  console.error('CONSOLE/PAGE ERRORS:', errors);
  process.exitCode = 1;
} else {
  console.log('OK: 无控制台/页面错误');
}
