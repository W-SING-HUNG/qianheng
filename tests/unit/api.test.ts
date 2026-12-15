import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../server/app';
import { getSample } from '../../server/data/samples';
import { makeMinimalDocx, makeMinimalPdf, registerUser, uniqueEmail } from './helpers';

let app: Express;
let rentText = '';
let revisedText = '';

beforeAll(() => {
  app = createApp({ dbPath: ':memory:', quiet: true, secret: 'test-secret-for-qianheng' });
  rentText = getSample('rent-shares')?.text ?? '';
  revisedText = getSample('rent-revised')?.text ?? '';
  expect(rentText.length).toBeGreaterThan(100);
  expect(revisedText.length).toBeGreaterThan(100);
});

describe('公开接口', () => {
  it('健康检查与平台元信息', async () => {
    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.name).toContain('签衡');
    expect(typeof health.body.time).toBe('string');

    const meta = await request(app).get('/api/meta');
    expect(meta.status).toBe(200);
    expect(meta.body.stats.ruleCount).toBeGreaterThan(0);
    expect(meta.body.stats.legalRefCount).toBeGreaterThan(0);
    expect(meta.body.stats.libraryCount).toBeGreaterThanOrEqual(36);
    expect(meta.body.stats.contractTypeCount).toBe(5);
    expect(meta.body.contractTypes).toHaveLength(5);
    expect(meta.body.samples).toHaveLength(5);

    const list = await request(app).get('/api/samples');
    expect(list.status).toBe(200);
    expect(list.body.samples).toHaveLength(5);

    const sample = await request(app).get('/api/samples/rent-shares');
    expect(sample.status).toBe(200);
    expect(sample.body.sample.text.length).toBeGreaterThan(100);
    expect((await request(app).get('/api/samples/not-exist')).status).toBe(404);
  });

  it('未知 API 返回 JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(typeof res.body.error.message).toBe('string');
  });

  it('快速检测', async () => {
    const ok = await request(app)
      .post('/api/quick-check')
      .send({ text: '租赁期内甲方有权随时收回房屋，乙方不得拒绝，押金一律不退。' });
    expect(ok.status).toBe(200);
    expect(ok.body.count).toBeGreaterThanOrEqual(1);
    expect(ok.body.count).toBeLessThanOrEqual(4);
    expect(['high', 'medium', 'low']).toContain(ok.body.level);
    expect(ok.body.matches.length).toBe(ok.body.count);
    expect(ok.body.statement.length).toBeGreaterThan(10);
    expect(ok.body.statement).toContain('规则版本');

    const none = await request(app).post('/api/quick-check').send({ text: '今天天气很好，我们一起去公园散步。' });
    expect(none.status).toBe(200);
    expect(none.body.count).toBe(0);
    expect(none.body.level).toBe('none');
    expect(none.body.matches).toEqual([]);

    expect((await request(app).post('/api/quick-check').send({ text: '   ' })).status).toBe(400);
    expect((await request(app).post('/api/quick-check').send({ text: '租'.repeat(801) })).status).toBe(400);
    expect((await request(app).post('/api/quick-check').send({ text: '租'.repeat(800) })).status).toBe(200);
  });

  it('条款库筛选与搜索', async () => {
    const all = await request(app).get('/api/library');
    expect(all.status).toBe(200);
    expect(all.body.items.length).toBeGreaterThanOrEqual(36);

    const rent = await request(app).get('/api/library?type=rent');
    expect(rent.status).toBe(200);
    expect(rent.body.items.length).toBeGreaterThan(0);
    expect(rent.body.items.every((i: { contractType: string }) => i.contractType === 'rent')).toBe(true);

    const q = await request(app).get(`/api/library?q=${encodeURIComponent('押金')}`);
    expect(q.status).toBe(200);
    expect(q.body.items.length).toBeGreaterThan(0);
    for (const item of q.body.items) {
      const hay = [item.title, item.riskyClause, item.whyRisky, item.category, ...item.tags].join('');
      expect(hay).toContain('押金');
    }

    const first = all.body.items[0];
    const one = await request(app).get(`/api/library/${first.slug}`);
    expect(one.status).toBe(200);
    expect(one.body.item.slug).toBe(first.slug);
    expect((await request(app).get('/api/library/not-exist-slug')).status).toBe(404);
    expect((await request(app).get('/api/library?type=unknown')).status).toBe(400);
  });
});

describe('鉴权与账号', () => {
  it('注册 / 登录 / me / 退出 / 错误密码 / 改密', async () => {
    const email = uniqueEmail('auth');
    const agent = request.agent(app);

    const reg = await agent.post('/api/auth/register').send({ email: `  ${email.toUpperCase()}  `, name: '张三', password: 'abc12345' });
    expect(reg.status).toBe(201);
    expect(reg.body.user.email).toBe(email);
    expect(reg.body.user.plan).toBe('free');
    expect(reg.body.user.name).toBe('张三');
    const setCookie = (reg.headers['set-cookie'] as unknown as string[]).join(';');
    expect(setCookie).toContain('qh_session=');
    expect(setCookie.toLowerCase()).toContain('httponly');
    expect(setCookie.toLowerCase()).toContain('samesite=lax');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe(email);

    const dup = await request(app).post('/api/auth/register').send({ email, name: '李四', password: 'abc12345' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_TAKEN');

    const weak = await request(app).post('/api/auth/register').send({ email: uniqueEmail('weak'), name: '弱密码', password: 'abcdefgh' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(200);
    expect(out.body.ok).toBe(true);
    expect((await agent.get('/api/auth/me')).status).toBe(401);

    const bad = await request(app).post('/api/auth/login').send({ email, password: 'wrong12345' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');

    const login = await agent.post('/api/auth/login').send({ email, password: 'abc12345' });
    expect(login.status).toBe(200);
    expect((await agent.get('/api/auth/me')).status).toBe(200);

    const prof = await agent.patch('/api/auth/profile').send({ name: '张三丰' });
    expect(prof.status).toBe(200);
    expect(prof.body.user.name).toBe('张三丰');

    const cp = await agent.post('/api/auth/change-password').send({ currentPassword: 'abc12345', newPassword: 'newpass456' });
    expect(cp.status).toBe(200);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'abc12345' })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password: 'newpass456' })).status).toBe(200);
  });

  it('同源校验：跨站 Origin 拒绝，同源放行', async () => {
    const bad = await request(app)
      .post('/api/auth/login')
      .set('Origin', 'http://evil.example.com')
      .send({ email: 'a@b.com', password: 'whatever1' });
    expect(bad.status).toBe(403);
    expect(bad.body.error.code).toBe('ORIGIN_MISMATCH');

    const good = await request(app)
      .post('/api/auth/login')
      .set('Host', 'localhost:5173')
      .set('Origin', 'http://localhost:5173')
      .send({ email: 'nobody@example.com', password: 'whatever1' });
    expect(good.status).toBe(401);
    expect(good.body.error.code).toBe('INVALID_CREDENTIALS');

    const h = await request(app).get('/api/health').set('Origin', 'http://evil.example.com');
    expect(h.status).toBe(200);
  });

  it('体验账号：隔离用户 + 3 份演示体检（含版本对比）+ 限制', async () => {
    const agent = request.agent(app);
    const demo = await agent.post('/api/auth/demo');
    expect(demo.status).toBe(200);
    expect(demo.body.user.name).toBe('体验用户');
    expect(demo.body.user.plan).toBe('pro');
    expect(demo.body.user.email).toMatch(/^visitor-[a-f0-9]+@demo\.qianheng\.local$/);

    const list = await agent.get('/api/reviews');
    expect(list.status).toBe(200);
    expect(list.body.reviews).toHaveLength(3);
    const titles = list.body.reviews.map((r: { title: string }) => r.title);
    expect(titles).toContain('合租一居室租赁合同');
    expect(titles).toContain('合租一居室租赁合同（修订版）');
    expect(titles).toContain('品牌设计服务合同');

    const v1 = list.body.reviews.find((r: { title: string }) => r.title === '合租一居室租赁合同');
    const v2 = list.body.reviews.find((r: { title: string }) => r.title === '合租一居室租赁合同（修订版）');
    const free = list.body.reviews.find((r: { title: string }) => r.title === '品牌设计服务合同');
    expect(v1.version).toBe(1);
    expect(v1.parentId).toBeNull();
    expect(v2.version).toBe(2);
    expect(v2.parentId).toBe(v1.id);
    expect(v2.rootId).toBe(v1.rootId);
    expect(free.version).toBe(1);
    expect(v1.sourceType).toBe('demo');
    expect(v2.sourceType).toBe('demo');

    const detail2 = await agent.get(`/api/reviews/${v2.id}`);
    expect(detail2.status).toBe(200);
    expect(detail2.body.comparison).toBeTruthy();
    expect(detail2.body.comparison.resolved.length).toBeGreaterThanOrEqual(1);
    expect(detail2.body.comparison.added.length).toBeGreaterThanOrEqual(1);
    expect(detail2.body.comparison.scoreDelta).toBe(detail2.body.score - v1.score);
    expect(detail2.body.comparison.scoreDelta).toBeGreaterThan(0);
    expect(detail2.body.versions.map((v: { version: number }) => v.version)).toEqual([1, 2]);

    const detail1 = await agent.get(`/api/reviews/${v1.id}`);
    expect(detail1.body.comparison).toBeNull();

    // 隔离：另一个体验账号互不可见
    const agent2 = request.agent(app);
    const demo2 = await agent2.post('/api/auth/demo');
    expect(demo2.body.user.id).not.toBe(demo.body.user.id);
    expect((await agent2.get('/api/reviews')).body.reviews).toHaveLength(3);
    expect((await agent2.get(`/api/reviews/${v1.id}`)).status).toBe(404);

    // 体验账号限制
    const cp = await agent.post('/api/auth/change-password').send({ currentPassword: 'x', newPassword: 'abc12345' });
    expect(cp.status).toBe(403);
    expect(cp.body.error.code).toBe('DEMO_ACCOUNT');
    const del = await agent.delete('/api/account').send({ confirm: 'DELETE' });
    expect(del.status).toBe(403);
    expect(del.body.error.code).toBe('DEMO_ACCOUNT');

    // 允许改名
    const ren = await agent.patch('/api/auth/profile').send({ name: '体验访客' });
    expect(ren.status).toBe(200);
    expect(ren.body.user.name).toBe('体验访客');
  });

  it('账户数据导出与删除（正式账号）', async () => {
    const u = await registerUser(app, 'account');
    await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });

    const exp = await u.agent.get('/api/account/export');
    expect(exp.status).toBe(200);
    expect(String(exp.headers['content-disposition'])).toContain('qianheng-data-export.json');
    expect(exp.body.user.email).toBe(u.email);
    expect(exp.body.reviews).toHaveLength(1);
    expect(exp.body.reviews[0].originalText).toBe(rentText);
    expect(typeof exp.body.exportedAt).toBe('string');

    expect((await u.agent.delete('/api/account').send({ confirm: 'no' })).status).toBe(400);
    const del = await u.agent.delete('/api/account').send({ confirm: 'DELETE' });
    expect(del.status).toBe(200);
    expect(del.body.ok).toBe(true);
    expect((await u.agent.get('/api/auth/me')).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email: u.email, password: u.password })).status).toBe(401);

    const db = app.locals.db;
    const left = db.prepare('SELECT COUNT(*) AS c FROM reviews WHERE user_id = ?').get(u.user.id) as { c: number };
    expect(left.c).toBe(0);
    const sessions = db.prepare('SELECT COUNT(*) AS c FROM sessions WHERE user_id = ?').get(u.user.id) as { c: number };
    expect(sessions.c).toBe(0);
  });

  it('反馈与候补幂等', async () => {
    const fb = await request(app)
      .post('/api/feedback')
      .send({ category: 'idea', content: '希望增加更多租房场景的条款解释。', email: 'reader@example.com' });
    expect(fb.status).toBe(200);
    expect(fb.body.ok).toBe(true);
    expect((await request(app).post('/api/feedback').send({ category: 'idea', content: '太短' })).status).toBe(400);
    expect((await request(app).post('/api/feedback').send({ category: 'bad', content: '这是一条足够长的反馈内容' })).status).toBe(400);

    const email = uniqueEmail('wait');
    const w1 = await request(app).post('/api/waitlist').send({ email, plan: 'pro', note: '想先体验专业版' });
    expect(w1.status).toBe(200);
    expect(w1.body.ok).toBe(true);
    const w2 = await request(app).post('/api/waitlist').send({ email: email.toUpperCase(), plan: 'team' });
    expect(w2.status).toBe(200);
    expect(w2.body.ok).toBe(true);
    expect((await request(app).post('/api/waitlist').send({ email: 'not-email', plan: 'pro' })).status).toBe(400);
  });
});

describe('体检接口', () => {
  it('创建文本体检、修订版本对比与读取', async () => {
    const u = await registerUser(app, 'review');
    const create = await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });
    expect(create.status).toBe(201);
    const review = create.body.review;
    expect(create.body.comparison).toBeNull();
    expect(review.id).toBeTruthy();
    expect(review.version).toBe(1);
    expect(review.rootId).toBe(review.id);
    expect(review.parentId).toBeNull();
    expect(review.title).toContain('租房合同');
    expect(review.title.endsWith('体检')).toBe(true);
    expect(review.sourceType).toBe('paste');
    expect(review.findings.length).toBeGreaterThanOrEqual(5);
    expect(Array.isArray(review.missingClauses)).toBe(true);
    expect(review.score).toBeGreaterThanOrEqual(0);
    expect(review.score).toBeLessThanOrEqual(100);
    expect(review.originalText).toBe(rentText);
    expect(review.comparison).toBeNull();
    expect(review.versions).toHaveLength(1);
    expect(review.meta.stats.high).toBe(review.highCount);

    // findings 排序：high→medium→low，estimatedLoss 降序，ruleId 升序
    const rank: Record<string, number> = { high: 0, medium: 1, low: 2 };
    for (let i = 1; i < review.findings.length; i += 1) {
      const a = review.findings[i - 1];
      const b = review.findings[i];
      const cmp =
        rank[a.severity] - rank[b.severity] ||
        b.estimatedLoss - a.estimatedLoss ||
        (a.ruleId < b.ruleId ? -1 : a.ruleId > b.ruleId ? 1 : 0);
      expect(cmp).toBeLessThanOrEqual(0);
    }

    // 自动识别
    const auto = await u.agent.post('/api/reviews').send({ text: rentText });
    expect(auto.status).toBe(201);
    expect(auto.body.review.contractType).toBe('rent');

    // 修订版本
    const rev = await u.agent
      .post('/api/reviews')
      .send({ text: revisedText, contractType: 'rent', parentId: review.id, title: '合租合同修订版' });
    expect(rev.status).toBe(201);
    expect(rev.body.review.version).toBe(2);
    expect(rev.body.review.rootId).toBe(review.id);
    expect(rev.body.review.parentId).toBe(review.id);
    expect(rev.body.review.title).toBe('合租合同修订版');
    const comp = rev.body.comparison;
    expect(comp).toBeTruthy();
    expect(comp.baseReviewId).toBe(review.id);
    expect(comp.targetReviewId).toBe(rev.body.review.id);
    expect(comp.baseVersion).toBe(1);
    expect(comp.targetVersion).toBe(2);
    expect(comp.resolved.length).toBeGreaterThanOrEqual(1);
    expect(comp.added.length).toBeGreaterThanOrEqual(1);
    expect(comp.scoreDelta).toBe(rev.body.review.score - review.score);
    expect(rev.body.review.comparison.scoreDelta).toBe(comp.scoreDelta);

    const detail = await u.agent.get(`/api/reviews/${rev.body.review.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.comparison.scoreDelta).toBe(comp.scoreDelta);
    expect(detail.body.versions.map((v: { version: number }) => v.version)).toEqual([1, 2]);
    expect(detail.body.versions[0].id).toBe(review.id);

    const cmp = await u.agent.get(`/api/reviews/${rev.body.review.id}/compare`);
    expect(cmp.status).toBe(200);
    expect(cmp.body.comparison.scoreDelta).toBe(comp.scoreDelta);
    const cmpRoot = await u.agent.get(`/api/reviews/${review.id}/compare`);
    expect(cmpRoot.body.comparison).toBeNull();

    const list = await u.agent.get('/api/reviews');
    expect(list.status).toBe(200);
    expect(list.body.reviews.length).toBeGreaterThanOrEqual(3);
    for (const r of list.body.reviews) {
      expect(r.originalText).toBeUndefined();
    }
    // 按 updatedAt 降序
    for (let i = 1; i < list.body.reviews.length; i += 1) {
      expect(list.body.reviews[i - 1].updatedAt >= list.body.reviews[i].updatedAt).toBe(true);
    }

    // 边界校验
    const empty = await u.agent.post('/api/reviews').send({ text: '   ' });
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('TEXT_EMPTY');
    const short = await u.agent.post('/api/reviews').send({ text: '太短' });
    expect(short.status).toBe(400);
    expect(short.body.error.code).toBe('TEXT_TOO_SHORT');
    const long = await u.agent.post('/api/reviews').send({ text: '租'.repeat(60001) });
    expect(long.status).toBe(413);
    expect(long.body.error.code).toBe('TEXT_TOO_LONG');
    const badParent = await u.agent.post('/api/reviews').send({ text: rentText, parentId: 'rev_nope' });
    expect(badParent.status).toBe(404);
    const badType = await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'unknown' });
    expect(badType.status).toBe(400);
  });

  it('越权访问返回 404 且不泄露存在性', async () => {
    const a = await registerUser(app, 'owner');
    const b = await registerUser(app, 'other');
    const created = await a.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });
    const rid = created.body.review.id;
    const fid = created.body.review.findings[0].id;

    expect((await b.agent.get(`/api/reviews/${rid}`)).status).toBe(404);
    expect((await b.agent.patch(`/api/reviews/${rid}`).send({ title: '篡改' })).status).toBe(404);
    expect((await b.agent.delete(`/api/reviews/${rid}`)).status).toBe(404);
    expect((await b.agent.patch(`/api/reviews/${rid}/findings/${fid}`).send({ status: 'resolved' })).status).toBe(404);
    expect((await b.agent.post(`/api/reviews/${rid}/negotiation`).send({})).status).toBe(404);
    expect((await b.agent.post(`/api/reviews/${rid}/share`).send({ enabled: true })).status).toBe(404);
    expect((await b.agent.get(`/api/reviews/${rid}/export.pdf`)).status).toBe(404);
    expect((await b.agent.post('/api/reviews').send({ text: rentText, parentId: rid })).status).toBe(404);

    expect((await request(app).get(`/api/reviews/${rid}`)).status).toBe(401);
    expect((await request(app).get('/api/reviews')).body.error.code).toBe('UNAUTHENTICATED');
  });

  it('finding 状态与缺失条款 accepted 更新持久化', async () => {
    const u = await registerUser(app, 'finding');
    const created = await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });
    const rid = created.body.review.id;
    const f = created.body.review.findings[0];

    const upd = await u.agent.patch(`/api/reviews/${rid}/findings/${f.id}`).send({ status: 'resolved' });
    expect(upd.status).toBe(200);
    expect(upd.body.finding.id).toBe(f.id);
    expect(upd.body.finding.status).toBe('resolved');

    const detail = await u.agent.get(`/api/reviews/${rid}`);
    expect(detail.body.findings.find((x: { id: string }) => x.id === f.id).status).toBe('resolved');
    expect(detail.body.meta.stats.resolved).toBe(1);
    expect(detail.body.resolvedCount).toBe(1);

    const invalid = await u.agent.patch(`/api/reviews/${rid}/findings/${f.id}`).send({ status: 'nope' });
    expect(invalid.status).toBe(400);

    // 缺失条款：使用条款很少的合同确保存在缺失项
    const minimal = await u.agent
      .post('/api/reviews')
      .send({ text: '房屋租赁合同\n第一条 甲方将房屋出租给乙方，月租金3000元。\n第二条 租期一年。', contractType: 'rent' });
    expect(minimal.status).toBe(201);
    const mid = minimal.body.review.id;
    const m = minimal.body.review.missingClauses[0];
    expect(m).toBeTruthy();
    const updM = await u.agent.patch(`/api/reviews/${mid}/missing/${m.id}`).send({ accepted: true });
    expect(updM.status).toBe(200);
    expect(updM.body.missing.accepted).toBe(true);
    const detailM = await u.agent.get(`/api/reviews/${mid}`);
    expect(detailM.body.missingClauses.find((x: { id: string }) => x.id === m.id).accepted).toBe(true);
  });

  it('分享开关、公开报告脱敏与软删除', async () => {
    const u = await registerUser(app, 'share');
    const created = await u.agent
      .post('/api/reviews')
      .send({ text: rentText, contractType: 'rent', title: '我的私密租房合同' });
    const rid = created.body.review.id;

    expect((await request(app).get(`/api/public/reports/${'0'.repeat(32)}`)).status).toBe(404);

    const share = await u.agent.post(`/api/reviews/${rid}/share`).send({ enabled: true });
    expect(share.status).toBe(200);
    expect(share.body.enabled).toBe(true);
    expect(share.body.token).toMatch(/^[a-f0-9]{32}$/);
    expect(share.body.path).toBe(`/s/${share.body.token}`);
    expect(share.body.url).toContain(`/s/${share.body.token}`);

    const pub = await request(app).get(`/api/public/reports/${share.body.token}`);
    expect(pub.status).toBe(200);
    const report = pub.body.report;
    expect(report.token).toBe(share.body.token);
    expect(report.score).toBe(created.body.review.score);
    expect(report.topFindings.length).toBeGreaterThan(0);
    expect(report.topFindings.length).toBeLessThanOrEqual(5);
    expect(report.audience).toBeTruthy();
    const raw = JSON.stringify(report);
    expect(report.originalText).toBeUndefined();
    expect(report.title).toBeUndefined();
    expect(raw).not.toContain('我的私密租房合同');
    expect(raw).not.toContain(rentText.slice(0, 30));
    expect(raw).not.toContain(created.body.review.findings[0].quote);
    expect(raw).not.toContain('estimatedLoss');
    expect(raw).not.toContain('originalText');

    // 关闭后公开端点 404，但保留 token
    const off = await u.agent.post(`/api/reviews/${rid}/share`).send({ enabled: false });
    expect(off.status).toBe(200);
    expect(off.body.enabled).toBe(false);
    expect(off.body.path).toBeNull();
    expect((await request(app).get(`/api/public/reports/${share.body.token}`)).status).toBe(404);

    const on = await u.agent.post(`/api/reviews/${rid}/share`).send({ enabled: true });
    expect(on.body.token).toBe(share.body.token);

    const patched = await u.agent.patch(`/api/reviews/${rid}`).send({ shareEnabled: false, title: '新标题' });
    expect(patched.status).toBe(200);
    expect(patched.body.shareEnabled).toBe(false);
    expect(patched.body.title).toBe('新标题');
    expect(patched.body.shareToken).toBe(share.body.token);
    expect((await request(app).get(`/api/public/reports/${share.body.token}`)).status).toBe(404);

    // 再次开启并创建子版本，删除根版本应软删除同一 root 所有版本
    await u.agent.post(`/api/reviews/${rid}/share`).send({ enabled: true });
    const child = await u.agent.post('/api/reviews').send({ text: revisedText, contractType: 'rent', parentId: rid });
    expect(child.status).toBe(201);
    const childId = child.body.review.id;
    const childShare = await u.agent.post(`/api/reviews/${childId}/share`).send({ enabled: true });
    expect(childShare.body.token).toBeTruthy();

    const del = await u.agent.delete(`/api/reviews/${rid}`);
    expect(del.status).toBe(200);
    expect((await u.agent.get(`/api/reviews/${rid}`)).status).toBe(404);
    expect((await u.agent.get(`/api/reviews/${childId}`)).status).toBe(404);
    expect((await request(app).get(`/api/public/reports/${share.body.token}`)).status).toBe(404);
    expect((await request(app).get(`/api/public/reports/${childShare.body.token}`)).status).toBe(404);
    const list = await u.agent.get('/api/reviews');
    expect(list.body.reviews.find((r: { id: string }) => r.id === rid || r.id === childId)).toBeUndefined();
  });

  it('协商话术：3 种口吻 × 2 种渠道', async () => {
    const u = await registerUser(app, 'nego');
    const created = await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });
    const rid = created.body.review.id;
    const review = created.body.review;
    const pick = review.findings.slice(0, 2);

    const results: Record<string, string> = {};
    for (const tone of ['friendly', 'firm', 'formal'] as const) {
      for (const channel of ['wechat', 'email'] as const) {
        const res = await u.agent
          .post(`/api/reviews/${rid}/negotiation`)
          .send({ findingIds: pick.map((f: { id: string }) => f.id), tone, channel });
        expect(res.status).toBe(200);
        const body = res.body;
        expect(body.tone).toBe(tone);
        expect(body.channel).toBe(channel);
        expect(body.includedRuleIds).toEqual(pick.map((f: { ruleId: string }) => f.ruleId));
        expect(body.text).not.toContain('不构成法律意见');
        expect(body.text).not.toContain('律师');
        expect(body.text).not.toContain('律所');
        for (const f of pick) {
          expect(body.text).toContain(f.title);
          const normQuote = f.quote.replace(/\s+/g, ' ').trim();
          expect(body.text).toContain(normQuote.slice(0, Math.min(20, normQuote.length)));
        }
        if (channel === 'email') {
          expect(body.text).toContain(`主题：关于《${review.title}》若干条款的协商建议`);
          expect(body.text).toContain('【您的姓名】');
        } else {
          expect(body.text).not.toContain('主题：');
          expect(body.text).not.toContain('【您的姓名】');
        }
        if (tone === 'formal') expect(body.text).toContain('依据：');
        results[`${tone}-${channel}`] = body.text;
      }
    }
    // 6 种组合文本互不相同
    expect(new Set(Object.values(results)).size).toBe(6);

    // 默认选中未解决/未接受的 findings
    const def = await u.agent.post(`/api/reviews/${rid}/negotiation`).send({});
    expect(def.status).toBe(200);
    expect(def.body.includedRuleIds.length).toBe(review.findings.length);

    // 传入部分 findingIds 的顺序被保留，未知 id 忽略
    const subset = await u.agent
      .post(`/api/reviews/${rid}/negotiation`)
      .send({ findingIds: [pick[1].id, 'unknown-id', pick[0].id], tone: 'firm', channel: 'wechat' });
    expect(subset.body.includedRuleIds).toEqual([pick[1].ruleId, pick[0].ruleId]);

    // 全未知回退全部
    const unknown = await u.agent.post(`/api/reviews/${rid}/negotiation`).send({ findingIds: ['nope'] });
    expect(unknown.body.includedRuleIds.length).toBe(review.findings.length);

    // 全部 resolved 时回退全部
    for (const f of review.findings) {
      await u.agent.patch(`/api/reviews/${rid}/findings/${f.id}`).send({ status: 'resolved' });
    }
    const fallback = await u.agent.post(`/api/reviews/${rid}/negotiation`).send({});
    expect(fallback.body.includedRuleIds.length).toBe(review.findings.length);

    // 非法枚举
    expect((await u.agent.post(`/api/reviews/${rid}/negotiation`).send({ tone: 'angry' })).status).toBe(400);
  });

  it('打印 token 签名与校验', async () => {
    const u = await registerUser(app, 'print');
    const created = await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });
    const rid = created.body.review.id;

    expect((await request(app).post(`/api/reviews/${rid}/print-token`)).status).toBe(401);

    const pt = await u.agent.post(`/api/reviews/${rid}/print-token`).send({});
    expect(pt.status).toBe(200);
    expect(typeof pt.body.token).toBe('string');
    const exp = new Date(pt.body.expiresAt).getTime();
    expect(exp).toBeGreaterThan(Date.now());
    expect(exp).toBeLessThanOrEqual(Date.now() + 11 * 60 * 1000);

    const printed = await request(app).get(`/api/print/reviews/${rid}?token=${encodeURIComponent(pt.body.token)}`);
    expect(printed.status).toBe(200);
    expect(printed.body.id).toBe(rid);
    expect(printed.body.originalText).toBe(rentText);

    const tampered = pt.body.token.slice(0, -2) + (pt.body.token.endsWith('aa') ? 'bb' : 'aa');
    expect((await request(app).get(`/api/print/reviews/${rid}?token=${encodeURIComponent(tampered)}`)).status).toBe(401);
    expect((await request(app).get(`/api/print/reviews/${rid}`)).status).toBe(401);

    const other = await u.agent.post('/api/reviews').send({ text: rentText, contractType: 'rent' });
    expect(
      (await request(app).get(`/api/print/reviews/${other.body.review.id}?token=${encodeURIComponent(pt.body.token)}`)).status,
    ).toBe(401);
  });

  it('文件上传：TXT / DOCX / PDF 与不支持类型', async () => {
    const u = await registerUser(app, 'upload');

    const txt = await u.agent
      .post('/api/reviews')
      .attach('file', Buffer.from(rentText, 'utf8'), { filename: '租房合同.txt', contentType: 'text/plain' })
      .field('contractType', 'rent');
    expect(txt.status).toBe(201);
    expect(txt.body.review.sourceType).toBe('upload');
    expect(txt.body.review.originalText).toContain('房屋租赁合同');
    expect(txt.body.review.findings.length).toBeGreaterThan(0);

    const docxBuf = makeMinimalDocx([
      '房屋租赁合同',
      '第一条 租赁期内甲方有权随时收回房屋，押金一律不退。',
      '第二条 乙方提前退租的，押金全部扣除并支付两个月租金作为违约金。',
    ]);
    const docx = await u.agent
      .post('/api/reviews')
      .attach('file', docxBuf, {
        filename: '合同.docx',
        contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
      .field('contractType', 'rent')
      .field('title', '上传的 Word 合同');
    expect(docx.status).toBe(201);
    expect(docx.body.review.sourceType).toBe('upload');
    expect(docx.body.review.title).toBe('上传的 Word 合同');
    expect(docx.body.review.originalText).toContain('押金一律不退');
    expect(docx.body.review.findings.length).toBeGreaterThan(0);

    // 无文字 PDF → 422 PDF_NO_TEXT
    const blankPdf = await u.agent
      .post('/api/reviews')
      .attach('file', makeMinimalPdf(''), { filename: 'scan.pdf', contentType: 'application/pdf' });
    expect(blankPdf.status).toBe(422);
    expect(blankPdf.body.error.code).toBe('PDF_NO_TEXT');

    // 英文 PDF（提取文字足够长）
    const pdf = await u.agent
      .post('/api/reviews')
      .attach('file', makeMinimalPdf('This is a rental contract sample text for testing.'), {
        filename: 'contract.pdf',
        contentType: 'application/pdf',
      });
    expect(pdf.status).toBe(201);
    expect(pdf.body.review.sourceType).toBe('upload');
    expect(pdf.body.review.originalText).toContain('rental contract');

    // 不支持的类型
    const exe = await u.agent
      .post('/api/reviews')
      .attach('file', Buffer.from('MZ'), { filename: 'virus.exe', contentType: 'application/octet-stream' });
    expect(exe.status).toBe(415);
    expect(exe.body.error.code).toBe('UNSUPPORTED_FILE');

    // 缺少文件
    const none = await u.agent.post('/api/reviews').field('contractType', 'rent');
    expect(none.status).toBe(400);
  });

  it('畸形 JSON 返回 400 INVALID_JSON', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
