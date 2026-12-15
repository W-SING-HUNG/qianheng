import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Lock, Share2, Sparkles } from 'lucide-react';
import type { ShareReport } from '../../shared/types';
import { GRADE_LABEL } from '../../shared/types';
import { GradeBadge, Logo, ScoreRing, SeverityBadge } from '../components/ui';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { cx, formatDate } from '../lib/format';
import { QrImage } from './QrImage';
import { RULE_VERSION_FALLBACK, sealFor } from './helpers';
import './report.css';

const SHARE_STATEMENT_FALLBACK =
  '本卡由签衡规则引擎依据规则版本 2026.12 生成，展示安全分、风险数量与脱敏摘要；完整报告可在签衡查看。';

export function SharePage() {
  const { token = '' } = useParams<{ token: string }>();
  const [report, setReport] = useState<ShareReport | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [errCode, setErrCode] = useState('');
  const [shareUrl, setShareUrl] = useState('');

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    setReport(null);
    setErrCode('');
    if (!token) {
      setStatus('error');
      setErrCode('NOT_FOUND');
      return;
    }
    api
      .getPublicReport(token)
      .then((res) => {
        if (!alive) return;
        setReport(res.report);
        setStatus('ready');
      })
      .catch((err) => {
        if (!alive) return;
        setErrCode(err instanceof ApiError ? err.code : 'LOAD_FAILED');
        setStatus('error');
      });
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setShareUrl(`${window.location.origin}/s/${encodeURIComponent(token)}`);
  }, [token]);

  useEffect(() => {
    if (!report) return;
    const gradeText = GRADE_LABEL[report.grade] || report.grade;
    document.title = `合同安全分 ${report.score} · ${gradeText}｜签衡体检卡`;
  }, [report]);

  /* ---------- 加载中 ---------- */
  if (status === 'loading') {
    return (
      <div className="rp-share">
        <div className="rp-share-top">
          <Link to="/?ref=share" className="rp-share-brand" aria-label="签衡 QianHeng">
            <Logo size="sm" />
          </Link>
          <span className="rp-share-top-label">签约前风险体检卡</span>
          <span className="rp-share-top-date" />
        </div>
        <main className="rp-share-main">
          <div className="rp-share-card rp-share-card-skeleton" aria-busy="true" aria-live="polite">
            <div className="skeleton rp-sk rp-sk-crumb" style={{ width: 180 }} />
            <div className="rp-share-sk-hero">
              <div className="skeleton rp-sk-ring" style={{ width: 170, height: 170, borderRadius: '50%' }} />
              <div className="rp-sk-lines" style={{ flex: 1 }}>
                <div className="skeleton rp-sk-line" style={{ width: '72%', height: 26 }} />
                <div className="skeleton rp-sk-line" style={{ width: '94%' }} />
                <div className="skeleton rp-sk-line" style={{ width: '80%' }} />
              </div>
            </div>
            <p className="rp-sk-note">
              <span className="spinner" aria-hidden /> 正在加载体检卡…
            </p>
          </div>
        </main>
      </div>
    );
  }

  /* ---------- 已关闭 / 不存在 ---------- */
  if (status === 'error' || !report) {
    const notFound = errCode === 'NOT_FOUND' || errCode === '404';
    return (
      <div className="rp-share">
        <div className="rp-share-top">
          <Link to="/?ref=share" className="rp-share-brand" aria-label="签衡 QianHeng">
            <Logo size="sm" />
          </Link>
          <span className="rp-share-top-label">签约前风险体检卡</span>
          <span className="rp-share-top-date" />
        </div>
        <main className="rp-share-main">
          <div className="rp-share-card rp-share-gone">
            <div className="rp-share-gone-seal" aria-hidden>
              衡
            </div>
            <h1 className="serif">{notFound ? '该分享卡已关闭或不存在' : '分享卡暂时无法打开'}</h1>
            <p>
              {notFound
                ? '分享链接可能已被发布者关闭，或链接不完整。您仍可免费体检自己的合同，查看需要优先协商的条款。'
                : getErrorMessage(new Error('加载分享卡失败，请稍后重试。'))}
            </p>
            <div className="rp-share-gone-actions">
              <Link to="/?ref=share" className="btn btn-primary btn-lg">
                免费体检合同 <ArrowRight size={17} aria-hidden />
              </Link>
              <Link to="/?ref=share#quick-check" className="btn btn-secondary btn-lg">
                先快检一段条款
              </Link>
            </div>
            <p className="rp-share-gone-note">分享默认关闭；发布者关闭后，原链接立即失效。</p>
          </div>
        </main>
        <footer className="rp-share-foot">签衡 QianHeng · 签约之前，先看清每一项风险。</footer>
      </div>
    );
  }

  /* ---------- 正常展示 ---------- */
  const r = report;
  const stats = {
    high: r.stats?.high ?? 0,
    medium: r.stats?.medium ?? 0,
    low: r.stats?.low ?? 0,
    missing: r.stats?.missing ?? 0,
  };
  const categories = r.categories ?? [];
  const maxCat = Math.max(1, ...categories.map((c) => c.count || 0));
  const topFindings = r.topFindings ?? [];
  const seal = sealFor(r.grade, stats.high + stats.medium + stats.low);

  return (
    <div className="rp-share">
      <div className="rp-share-top">
        <Link to="/?ref=share" className="rp-share-brand" aria-label="签衡 QianHeng">
          <Logo size="sm" />
        </Link>
        <span className="rp-share-top-label">签约前风险体检卡</span>
        <span className="rp-share-top-date num">{formatDate(r.createdAt)}</span>
      </div>

      <main className="rp-share-main">
        <article className="rp-share-card" aria-label="合同风险体检卡">
          <header className="rp-share-card-head">
            <div className="rp-share-type">
              <span className="rp-share-type-label">{r.contractTypeLabel || '合同'}</span>
              <span className="rp-share-type-dot" aria-hidden>
                ·
              </span>
              <span>{r.audience || '个人签约方视角'}</span>
            </div>
            {seal && (
              <div className={cx('rp-seal rp-share-seal', seal.tone === 'jade' && 'is-jade')} aria-hidden>
                <span>{seal.text}</span>
              </div>
            )}
          </header>

          <div className="rp-share-hero">
            <div className="rp-share-hero-left">
              <h1 className="rp-share-h1 serif">这份合同的安全分是</h1>
              <ScoreRing score={r.score} grade={r.grade} size={190} />
            </div>
            <div className="rp-share-hero-right">
              <GradeBadge grade={r.grade} />
              <p className="rp-share-summary serif">{r.summary}</p>
            </div>
          </div>

          <div className="rp-share-stats" role="group" aria-label="风险数量">
            <div className="rp-share-stat is-high">
              <span className="rp-share-stat-num num serif">{stats.high}</span>
              <span className="rp-share-stat-label">高风险</span>
            </div>
            <div className="rp-share-stat is-medium">
              <span className="rp-share-stat-num num serif">{stats.medium}</span>
              <span className="rp-share-stat-label">中风险</span>
            </div>
            <div className="rp-share-stat is-low">
              <span className="rp-share-stat-num num serif">{stats.low}</span>
              <span className="rp-share-stat-label">提示</span>
            </div>
            <div className="rp-share-stat is-missing">
              <span className="rp-share-stat-num num serif">{stats.missing}</span>
              <span className="rp-share-stat-label">缺失条款</span>
            </div>
          </div>

          {categories.length > 0 && (
            <section className="rp-share-cats" aria-label="风险分类分布">
              <h2 className="rp-share-cats-title">风险分布</h2>
              <div className="rp-share-cats-list">
                {categories.map((c) => (
                  <div key={c.category} className="rp-share-cat">
                    <span className="rp-share-cat-name">{c.category}</span>
                    <span className="rp-share-cat-track" aria-hidden>
                      <i style={{ width: `${Math.max(8, Math.round(((c.count || 0) / maxCat) * 100))}%` }} />
                    </span>
                    <span className="rp-share-cat-num num">{c.count}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {topFindings.length > 0 && (
            <section className="rp-share-findings" aria-label="优先协商的风险">
              <h2 className="rp-share-h2 serif">
                优先协商的 {topFindings.length} 项风险
                <span className="rp-share-h2-sub">已脱敏，不含条款原文</span>
              </h2>
              <ol className="rp-share-list">
                {topFindings.map((f, i) => (
                  <li key={`${f.title}-${i}`} className={cx('rp-share-finding', `is-${f.severity}`)}>
                    <div className="rp-share-finding-head">
                      <span className="rp-share-finding-no num" aria-hidden>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <SeverityBadge severity={f.severity} />
                      <h3 className="rp-share-finding-title serif">{f.title}</h3>
                    </div>
                    {f.explanation && <p className="rp-share-finding-exp">{f.explanation}</p>}
                    {f.suggestion && (
                      <div className="rp-share-finding-fix">
                        <span className="rp-share-fix-label">修订建议</span>
                        <p>{f.suggestion}</p>
                      </div>
                    )}
                    {f.legalBasis?.length > 0 && (
                      <div className="rp-share-laws">
                        {f.legalBasis.map((b, j) => (
                          <span key={j} className="rp-share-law">
                            {b.law}
                            {b.article ? ` ${b.article}` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          <footer className="rp-share-card-foot">
            <p className="rp-share-disc">{r.statement || SHARE_STATEMENT_FALLBACK}</p>
            <div className="rp-share-sign">
              <span className="num">规则版本 {r.ruleVersion || RULE_VERSION_FALLBACK}</span>
              <span aria-hidden>·</span>
              <span className="num">生成于 {formatDate(r.createdAt)}</span>
              <span aria-hidden>·</span>
              <span>由签衡 QianHeng 生成</span>
            </div>
          </footer>
        </article>

        {/* ---------- 主卡下方：转化 CTA + 二维码 ---------- */}
        <section className="rp-share-cta" aria-label="免费体检合同">
          <div className="rp-share-cta-text">
            <span className="rp-share-cta-eyebrow">
              <Sparkles size={13} aria-hidden /> 签约之前，先看清每一项风险
            </span>
            <h2 className="rp-share-cta-title serif">您的合同，安全分是多少？</h2>
            <p className="rp-share-cta-desc">
              上传租房、劳动、自由职业或预付式合同，约 3 分钟生成逐条风险体检报告：风险所在、潜在后果、法律依据、修订文本与协商要点。
            </p>
            <div className="rp-share-cta-btns">
              <Link to="/?ref=share" className="btn btn-primary btn-lg">
                免费体检合同 <ArrowRight size={17} aria-hidden />
              </Link>
              <Link to="/?ref=share#quick-check" className="btn btn-secondary btn-lg">
                先快检一段条款
              </Link>
            </div>
            <p className="rp-share-cta-note">
              <Lock size={13} aria-hidden /> 上传后仅本人可见，可先用示例合同体验
            </p>
          </div>

          <div className="rp-share-qr">
            <div className="rp-share-qr-box">
              <QrImage text={shareUrl} size={132} alt="打开这张体检卡的二维码" />
            </div>
            <p className="rp-share-qr-hint">
              <Share2 size={13} aria-hidden /> 长按保存卡片或截图分享给朋友
            </p>
            <p className="rp-share-qr-sub">扫码在手机上打开这张体检卡</p>
          </div>
        </section>
      </main>

      <footer className="rp-share-foot">
        <span>签衡 QianHeng</span>
        <span aria-hidden>·</span>
        <span>签约之前，先看清每一项风险。</span>
      </footer>
    </div>
  );
}
