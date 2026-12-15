import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../../server/app';
import { getSample } from '../../server/data/samples';

let app: Express;

beforeAll(() => {
  app = createApp({ dbPath: ':memory:', quiet: true, secret: 'extras-test-secret' });
});

describe('补充回归：示例预览 / 会话探测 / 版本号 / 安全头', () => {
  it('示例预览由引擎实时生成，且不泄露合同全文', async () => {
    const res = await request(app).get('/api/samples/rent-shares/preview');
    expect(res.status).toBe(200);
    const p = res.body.preview;
    expect(p.score).toBe(18);
    expect(p.grade).toBe('D');
    expect(p.high).toBe(9);
    expect(p.medium).toBe(7);
    expect(p.missing).toBe(8);
    expect(p.risks).toHaveLength(2);
    expect(p.risks[0].severity).toBe('high');
    expect(p.risks[0].quote.length).toBeGreaterThan(8);
    expect(p.risks[0].legal.length).toBeGreaterThan(0);
    expect(JSON.stringify(p)).not.toContain('第十五条');
    expect(JSON.stringify(res.body)).not.toContain('originalText');

    const labor = await request(app).get('/api/samples/labor-probation/preview');
    expect(labor.status).toBe(200);
    expect(labor.body.preview.score).toBe(15);
    expect(labor.body.preview.high).toBe(16);

    expect((await request(app).get('/api/samples/not-exist/preview')).status).toBe(404);
  });

  it('/api/auth/session 未登录返回 200 { user: null }，登录后返回用户', async () => {
    const anon = await request(app).get('/api/auth/session');
    expect(anon.status).toBe(200);
    expect(anon.body).toEqual({ user: null });

    const agent = request.agent(app);
    const demo = await agent.post('/api/auth/demo');
    expect(demo.status).toBe(200);
    const session = await agent.get('/api/auth/session');
    expect(session.status).toBe(200);
    expect(session.body.user.email).toContain('@demo.qianheng.local');
  });

  it('从旧版本（V1）发起修订时版本号继续递增为 V3，不产生重复 V2', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/demo');
    const list = await agent.get('/api/reviews');
    const v1 = list.body.reviews.find((r: { version: number; title: string }) => r.version === 1 && r.title.includes('合租'));
    const v2 = list.body.reviews.find((r: { version: number }) => r.version === 2);
    expect(v1).toBeTruthy();
    expect(v2).toBeTruthy();

    const text = getSample('rent-revised')?.text ?? '';
    const res = await agent.post('/api/reviews').send({
      text,
      title: '第三版',
      contractType: 'rent',
      parentId: v1.id,
    });
    expect(res.status).toBe(201);
    expect(res.body.review.version).toBe(3);
    expect(res.body.review.parentId).toBe(v1.id);
    expect(res.body.comparison).toBeTruthy();
    expect(res.body.comparison.baseVersion).toBe(1);
    expect(res.body.comparison.targetVersion).toBe(3);
    expect(res.body.review.versions.map((v: { version: number }) => v.version)).toEqual([1, 2, 3]);

    // 再次从 V2 发起修订 → V4
    const res2 = await agent.post('/api/reviews').send({
      text,
      title: '第四版',
      contractType: 'rent',
      parentId: v2.id,
    });
    expect(res2.status).toBe(201);
    expect(res2.body.review.version).toBe(4);
    expect(res2.body.review.versions.map((v: { version: number }) => v.version)).toEqual([1, 2, 3, 4]);
  });

  it('安全响应头：API 禁缓存、nosniff、CSP（构建产物存在时）', async () => {
    const health = await request(app).get('/api/health');
    expect(health.headers['x-content-type-options']).toBe('nosniff');
    expect(health.headers['x-frame-options']).toBe('SAMEORIGIN');
    expect(health.headers['cache-control']).toBe('no-store');
    expect(health.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');

    const home = await request(app).get('/');
    expect(home.status).toBe(200);
    const csp = String(home.headers['content-security-policy'] || '');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("script-src 'self'");
  });
});
