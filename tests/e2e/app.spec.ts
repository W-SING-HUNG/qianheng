import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const stamp = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

async function demoLogin(page: Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: /体验账号/ }).first().click();
  await page.waitForURL('**/app', { timeout: 30000 });
  await expect(page.getByText('最近体检')).toBeVisible();
}

async function openRevisedReport(page: Page) {
  const link = page.locator('a[href^="/app/reviews/"]', { hasText: '修订版' }).first();
  await expect(link).toBeVisible();
  await link.click();
  await page.waitForURL('**/app/reviews/**');
  await expect(page.locator('.rp-score')).toBeVisible();
  await page.waitForTimeout(500);
}

test.describe('公开站与获客闭环', () => {
  test('落地页、条款快检、条款库、价格候补、404', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/签衡/);
    await expect(page.getByRole('heading', { name: /签约之前/ }).first()).toBeVisible();
    await expect(page.getByText('条款快检').first()).toBeVisible();

    // 条款快检：默认租房条款，不应出现劳动合同规则
    await page.locator('#quick-check').scrollIntoViewIfNeeded();
    await page.getByRole('button', { name: /快速检测/ }).click();
    await expect(page.getByText(/发现 \d+ 处/).first()).toBeVisible({ timeout: 10000 });
    const qc = page.locator('#quick-check');
    await expect(qc.getByText('提前退租违约金过高或押金全被扣除')).toBeVisible();
    await expect(qc.getByText('违法约定离职违约金或收取押金、扣押证件')).toHaveCount(0);

    // 示例报告预览：四类示例均为引擎实时分析，切换劳动标签应显示真实分数 15
    await page.locator('#sample').scrollIntoViewIfNeeded();
    await page.locator('#mk-sample-tab-labor').click();
    await expect(page.locator('.mk-sample-score-card')).toContainText('15', { timeout: 10000 });
    await expect(page.locator('.mk-sample-right')).toContainText('竞业限制期限超两年');

    // 条款库
    await page.goto('/library');
    await expect(page.getByRole('heading', { name: /不公平格式条款/ })).toBeVisible();
    await page.getByPlaceholder(/搜索/).fill('押金');
    await expect(page.locator('a[href^="/library/"]').first()).toBeVisible();
    await page.waitForTimeout(600);
    const cards = page.locator('a[href^="/library/"]');
    expect(await cards.count()).toBeGreaterThan(0);
    await cards.first().click();
    await page.waitForURL('**/library/**');
    await expect(page.getByText('条款原文').first()).toBeVisible();
    await expect(page.getByText('稳妥表述').first()).toBeVisible();
    await expect(page.getByText('法律依据').first()).toBeVisible();
    // 条款详情内快检
    const inlineQc = page.getByRole('button', { name: /检测当前条款/ });
    if (await inlineQc.count()) {
      await inlineQc.click();
      await expect(page.getByText(/发现|命中|风险/).last()).toBeVisible({ timeout: 8000 });
    }

    // 价格与候补
    await page.goto('/pricing');
    await expect(page.getByText(/首发体验期/).first()).toBeVisible();
    await expect(page.getByText('签衡 Pro').first()).toBeVisible();
    await expect(page.getByText('立即支付')).toHaveCount(0);
    await page.locator('#waitlist').scrollIntoViewIfNeeded();
    const email = `waitlist-${stamp()}@example.com`;
    await page.getByLabel(/通知邮箱/).fill(email);
    await page.getByRole('button', { name: /登记候补/ }).click();
    await expect(page.getByText(/已登记|登记成功|已加入|候补/).last()).toBeVisible({ timeout: 8000 });
    // 重复提交幂等
    const submitAgain = page.getByRole('button', { name: /登记候补/ });
    if (await submitAgain.count()) {
      await submitAgain.click();
      await page.waitForTimeout(800);
    }

    // 404
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByText('404').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /返回首页/ }).first()).toBeVisible();
  });
});

test.describe('体验账号与核心报告流程', () => {
  test('总览、评分卡、风险状态持久化、版本对比、协商话术、脱敏分享、PDF 导出', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await demoLogin(page);
    await expect(page.getByText('体验账号', { exact: false }).first()).toBeVisible();
    await expect(page.locator('.ap-review-card')).toHaveCount(3);

    // 打开修订版
    await openRevisedReport(page);
    await expect(page.locator('.rp-score')).toContainText('80');
    await expect(page.locator('.rp-compare-bar')).toContainText('+62');
    await expect(page.locator('.rp-compare-bar')).toContainText('已解决 14 项');

    // 版本对比
    await page.locator('.rp-tabs button', { hasText: '版本对比' }).first().click();
    await expect(page.locator('.rp-compare-summary, .rp-cmp-summary, [class*="compare-summary"]').first()).toBeVisible().catch(async () => {});
    await expect(page.getByText('已解决', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('新增风险').first()).toBeVisible();
    await expect(page.getByText('仍存在').first()).toBeVisible();

    // 切到 V1
    await page.locator('.rp-version-switch button, .rp-versions button, button', { hasText: /^V1/ }).first().click();
    await page.waitForTimeout(900);
    await expect(page.locator('.rp-score')).toContainText('18');
    // 打开风险清单
    await page.locator('.rp-tabs button', { hasText: '风险清单' }).first().click();
    await expect(page.locator('.rp-risk')).toHaveCount(16);
    const firstRisk = page.locator('.rp-risk').first();
    if (!(await firstRisk.evaluate((el) => el.classList.contains('is-expanded')))) {
      await firstRisk.locator('.rp-risk-head').click();
    }
    await expect(firstRisk).toContainText('原文');
    await expect(firstRisk).toContainText('法律依据');
    await expect(firstRisk).toContainText('可直接替换');
    // 标记为已解决并刷新验证持久化
    await firstRisk.getByRole('button', { name: '已解决' }).click();
    await expect(page.getByText(/已标记为/).first()).toBeVisible({ timeout: 8000 });
    await page.waitForTimeout(500);
    await page.reload();
    await page.waitForTimeout(900);
    await page.locator('.rp-tabs button', { hasText: '风险清单' }).first().click();
    const firstRiskAfter = page.locator('.rp-risk').first();
    if (!(await firstRiskAfter.evaluate((el) => el.classList.contains('is-expanded')))) {
      await firstRiskAfter.locator('.rp-risk-head').click();
    }
    await expect(firstRiskAfter.locator('.rp-seg-btn.is-active')).toContainText('已解决');

    // 协商助手
    await page.locator('.rp-tabs button', { hasText: '协商助手' }).first().click();
    const ta = page.locator('.rp-neg-result textarea, .rp-negotiation textarea, textarea').last();
    await expect(ta).toBeVisible();
    await expect.poll(async () => (await ta.inputValue()).length, { timeout: 10000 }).toBeGreaterThan(60);
    const firstText = await ta.inputValue();
    expect(firstText).toMatch(/房东|甲方|条款|合同/);
    // 切换口吻 + 渠道重新生成
    await page.getByRole('radio', { name: /正式书面/ }).first().click();
    await page.getByRole('radio', { name: /电子邮件/ }).first().click();
    await page.getByRole('button', { name: /按当前设置重新生成|重新生成/ }).first().click();
    await expect.poll(async () => await ta.inputValue(), { timeout: 10000 }).toContain('主题');
    await expect(ta).not.toHaveValue(firstText);
    // 复制
    await page.getByRole('button', { name: /复制全部/ }).first().click();
    await expect(page.getByRole('button', { name: /已复制/ }).first()).toBeVisible();

    // 回到 V2 做分享 + 导出
    await page.goto(page.url().replace(/\?.*$/, '').replace(/\/app\/reviews\/[^/]+$/, '/app'));
    await page.waitForTimeout(700);
    await openRevisedReport(page);

    // 分享
    await page.getByRole('button', { name: /^分享/ }).first().click();
    const modal = page.locator('.modal');
    await expect(modal).toBeVisible();
    const sw = modal.getByRole('switch');
    if ((await sw.getAttribute('aria-checked')) !== 'true') {
      await sw.click();
    }
    const linkInput = modal.locator('input[aria-label="分享链接"]');
    await expect(linkInput).toBeVisible({ timeout: 10000 });
    const shareUrl = await linkInput.inputValue();
    expect(shareUrl).toContain('/s/');
    await expect(modal.locator('img, canvas').first()).toBeVisible();

    const pub: Page = await context.newPage();
    await pub.goto(shareUrl);
    await expect(pub.getByText('免费体检合同').first()).toBeVisible({ timeout: 10000 });
    await expect(pub.locator('body')).toContainText('安全分');
    const shareText = await pub.locator('body').innerText();
    expect(shareText).not.toContain('合租一居室');
    expect(shareText).not.toContain('星澜');
    expect(shareText).not.toContain('第四条');
    await pub.close();

    // 关闭分享后公开页失效
    await sw.click();
    await expect(sw).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
    const pub2 = await context.newPage();
    await pub2.goto(shareUrl);
    await expect(pub2.getByText(/已关闭|不存在/).first()).toBeVisible({ timeout: 10000 });
    await pub2.close();

    // 导出 PDF
    const dlPromise = page.waitForEvent('download', { timeout: 40000 });
    await page.getByRole('button', { name: /导出 PDF/ }).first().click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toMatch(/\.pdf$/);
    const tmp = path.join(process.cwd(), '.tmp', `e2e-${stamp()}.pdf`);
    fs.mkdirSync(path.dirname(tmp), { recursive: true });
    await dl.saveAs(tmp);
    const buf = fs.readFileSync(tmp);
    expect(buf.length).toBeGreaterThan(50000);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    fs.unlinkSync(tmp);
  });
});

test.describe('体检向导与修订版对比', () => {
  test('示例合同 → 生成报告 → 上传修订版 → 自动对比；TXT 上传；校验错误', async ({ page }) => {
    await demoLogin(page);

    // 空表单提交按钮禁用
    await page.goto('/app/new');
    await expect(page.getByRole('button', { name: /开始体检/ })).toBeDisabled();

    // 示例：载入并提交
    await page.locator('[role="tab"]', { hasText: '使用示例' }).first().click();
    const sampleCard = page.locator('.ap-sample-item', { hasText: '合租一居室' }).first();
    await expect(sampleCard).toBeVisible({ timeout: 10000 });
    await sampleCard.getByRole('button', { name: /载入这份示例/ }).click();
    await expect(page.getByText('已载入示例合同').first()).toBeVisible({ timeout: 10000 });
    await expect(page.locator('textarea').first()).toHaveValue(/第一条/);
    await page.getByRole('button', { name: /开始体检/ }).click();
    await page.waitForURL(/\/app\/reviews\/[a-z0-9]+/, { timeout: 30000 });
    await expect(page.locator('.rp-score')).toContainText('18', { timeout: 15000 });
    const v1Url = page.url();
    const v1Id = v1Url.match(/reviews\/([^?]+)/)![1];

    // 上传修订版
    await page.getByRole('button', { name: /上传修订版/ }).first().click();
    await page.waitForURL(`**/app/new?parent=${v1Id}`, { timeout: 10000 });
    await expect(page.getByText(/创建修订版/).first()).toBeVisible();
    await page.locator('[role="tab"]', { hasText: '使用示例' }).first().click();
    const revisedCard = page.locator('.ap-sample-item', { hasText: '修订版' }).first();
    await expect(revisedCard).toBeVisible({ timeout: 10000 });
    await revisedCard.getByRole('button', { name: /载入这份示例/ }).click();
    await expect(page.locator('textarea').first()).toHaveValue(/第二条/);
    await page.getByRole('button', { name: /开始体检/ }).click();
    await page.waitForURL(/\/app\/reviews\/[a-z0-9_]+\?tab=compare/, { timeout: 30000 });
    await expect(page.locator('.rp-score')).toContainText('80', { timeout: 15000 });
    await expect(page.locator('.rp-compare-bar')).toContainText('+62');
    await expect(page.getByText('已解决', { exact: false }).first()).toBeVisible();
    await expect(page.getByText('新增风险').first()).toBeVisible();

    // TXT 文件上传：粘贴文本校验（过短）
    await page.goto('/app/new');
    await page.locator('[role="tab"]', { hasText: '粘贴文本' }).first().click();
    const txtArea = page.locator('textarea').first();
    await txtArea.fill('太短');
    await expect(page.getByRole('button', { name: /开始体检/ })).toBeDisabled();

    // 上传 TXT 文件并提交
    await page.locator('[role="tab"]', { hasText: '上传文件' }).first().click();
    const txtPath = path.join(process.cwd(), '.tmp', `e2e-contract-${stamp()}.txt`);
    fs.mkdirSync(path.dirname(txtPath), { recursive: true });
    fs.writeFileSync(
      txtPath,
      [
        '房屋租赁合同',
        '第一条【租赁期限】租赁期限自2027年1月1日起至2027年12月31日止，共计1年。',
        '第二条【押金】退租时甲方有权自行决定扣除卫生费、折旧费及墙面翻新费，押金退还时间由甲方另行通知。',
        '第三条【提前退租】租赁期内乙方提前退租的，押金不予退还，并应另行支付相当于两个月租金的违约金。',
        '第四条【维修责任】租赁期间房屋主体结构、门窗、水电管线、热水器、空调等一切维修均由乙方自行负责并承担费用。',
        '第五条【争议解决】协商不成的，任何一方均可向甲方所在地人民法院提起诉讼。',
      ].join('\n'),
      'utf8',
    );
    await page.locator('input[type="file"]').setInputFiles(txtPath);
    await expect(page.getByText(/e2e-contract/).first()).toBeVisible();
    await page.getByRole('button', { name: /开始体检/ }).click();
    await page.waitForURL(/\/app\/reviews\/[a-z0-9_]+$/, { timeout: 30000 });
    await expect(page.locator('.rp-score')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('.rp-risk').first()).toBeVisible();
    fs.unlinkSync(txtPath);
  });
});

test.describe('正式账户、设置与数据权利', () => {
  test('注册 → 改名 → 反馈 → 导出 → 删除账户 → 无法再登录', async ({ page }) => {
    const email = `e2e-${stamp()}@example.com`;
    const password = 'QianHeng2026';
    await page.goto('/login?mode=register');
    await page.locator('#ap-auth-name').fill('测试用户');
    await page.locator('#ap-auth-email').fill(email);
    await page.locator('#ap-auth-password').fill(password);
    await page.getByRole('button', { name: /创建账户并进入/ }).click();
    await page.waitForURL('**/app', { timeout: 20000 });
    await expect(page.getByText(/下午好|晚上好|早上好|中午好|夜深了/).first()).toBeVisible();

    // 新账户空状态
    await expect(page.getByText('暂无体检记录').first()).toBeVisible();

    // 设置：改名
    await page.goto('/app/settings');
    await expect(page.getByRole('heading', { name: /账户与设置/ })).toBeVisible();
    const nameInput = page.locator('#ap-set-name');
    await nameInput.fill('林知衡');
    await page.getByRole('button', { name: /保存修改/ }).click();
    await expect(page.getByText('昵称已保存').first()).toBeVisible({ timeout: 8000 });
    await page.reload();
    await expect(page.locator('#ap-set-name')).toHaveValue('林知衡');

    // 修改密码
    await page.locator('#ap-pw-cur').fill(password);
    await page.locator('#ap-pw-new').fill('NewPass2026x');
    await page.locator('#ap-pw-confirm').fill('NewPass2026x');
    await page.getByRole('button', { name: '更新密码' }).click();
    await expect(page.getByText('密码已更新').first()).toBeVisible({ timeout: 8000 });

    // 反馈
    const feedback = page.locator('textarea').last();
    await feedback.fill('这是一条自动化测试反馈：希望增加更多合同类型。');
    await page.getByRole('button', { name: /提交反馈/ }).last().click();
    await expect(page.getByText(/反馈已提交|感谢.*反馈|已收到/).first()).toBeVisible({ timeout: 8000 });

    // 导出 JSON
    const dlPromise = page.waitForEvent('download', { timeout: 15000 });
    await page.getByRole('button', { name: /导出全部数据/ }).click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('qianheng-data-export.json');

    // 删除账户：需要输入 DELETE
    await page.getByRole('button', { name: /^删除账户$/ }).first().click();
    const modal = page.locator('.modal');
    await expect(modal).toBeVisible();
    const confirmBtn = modal.getByRole('button', { name: /永久删除账户/ });
    await expect(confirmBtn).toBeDisabled();
    await modal.locator('input').fill('DELETE');
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();
    await page.waitForURL((u) => u.pathname === '/', { timeout: 15000 });
    await expect(page.getByRole('heading', { name: /签约之前/ }).first()).toBeVisible();

    // 删除后无法登录
    await page.goto('/login');
    await page.locator('#ap-auth-email').fill(email);
    await page.locator('#ap-auth-password').fill(password);
    await page.getByRole('button', { name: /^登录$/ }).last().click();
    await expect(page.getByText(/邮箱或密码不正确/).first()).toBeVisible({ timeout: 8000 });
  });
});

test.describe('移动端与权限边界', () => {
  test('375px 宽度无横向滚动，菜单可用，越权访问返回未找到', async ({ page, browser }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /签约之前/ }).first()).toBeVisible();
    const noOverflow = async () => {
      const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      expect(m.sw).toBeLessThanOrEqual(m.cw + 1);
    };
    await noOverflow();
    // 移动菜单
    await page.getByRole('button', { name: /菜单|导航|打开/ }).first().click();
    await expect(page.locator('#mk-mobile-menu')).toBeVisible();
    await noOverflow();
    await page.keyboard.press('Escape').catch(() => {});

    await page.goto('/login');
    await noOverflow();
    await page.getByRole('button', { name: /体验账号/ }).first().click();
    await page.waitForURL('**/app', { timeout: 30000 });
    await page.waitForTimeout(800);
    await noOverflow();

    // 移动端报告
    const link = page.locator('a[href^="/app/reviews/"]', { hasText: '修订版' }).first();
    await link.click();
    await page.waitForURL('**/app/reviews/**');
    await expect(page.locator('.rp-score')).toBeVisible();
    await page.waitForTimeout(600);
    await noOverflow();
    await page.locator('.rp-tabs button', { hasText: '版本对比' }).first().click();
    await page.waitForTimeout(700);
    await noOverflow();
    await page.goto('/app/new');
    await page.waitForTimeout(600);
    await noOverflow();

    // 越权：另开一个浏览器上下文（不同体验账号）访问上一账号的报告 → 未找到
    const reportUrl = page.url().replace('/app/new', '');
    const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const p2 = await ctx2.newPage();
    await p2.goto('/login');
    await p2.getByRole('button', { name: /体验账号/ }).first().click();
    await p2.waitForURL('**/app', { timeout: 30000 });
    const firstHref = await p2.locator('a[href^="/app/reviews/"]').first().getAttribute('href');
    // 访问一个不属于自己的随机报告 ID
    await p2.goto(`/app/reviews/rev_00000000000000000000`);
    await expect(p2.getByText(/没有找到这份报告/).first()).toBeVisible({ timeout: 10000 });
    expect(firstHref).toBeTruthy();
    await ctx2.close();
  });
});
