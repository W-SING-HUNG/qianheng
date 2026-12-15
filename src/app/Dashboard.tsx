import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileSearch,
  FileText,
  Files,
  Info,
  Layers,
  Lightbulb,
  Plus,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { LibraryItem, ReviewSummary } from '../../shared/types';
import { CONTRACT_TYPE_META } from '../../shared/types';
import { GradeBadge } from '../components/ui';
import { api, getErrorMessage } from '../lib/api';
import { isDemoUser, useAuth } from '../lib/auth';
import { cx, formatDate, greetingByHour } from '../lib/format';
import { MiniScore, Skeleton } from './parts';
import './app.css';

function resolveReviewError(err: unknown): string {
  const msg = getErrorMessage(err);
  return msg || '加载失败，请稍后重试。';
}

export function Dashboard() {
  const { user } = useAuth();
  const [reviews, setReviews] = useState<ReviewSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [tips, setTips] = useState<LibraryItem[]>([]);
  const [tipsLoading, setTipsLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listReviews();
      setReviews(res.reviews);
    } catch (err) {
      setError(resolveReviewError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await api.getLibrary();
        if (!alive) return;
        setTips((res.items || []).slice(0, 3));
      } catch {
        if (alive) setTips([]);
      } finally {
        if (alive) setTipsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const stats = useMemo(() => {
    const total = reviews.length;
    const latestByRoot = new Map<string, ReviewSummary>();
    for (const r of reviews) {
      const cur = latestByRoot.get(r.rootId);
      if (!cur || r.version > cur.version) latestByRoot.set(r.rootId, r);
    }
    const latest = Array.from(latestByRoot.values());
    const avg = latest.length > 0 ? Math.round(latest.reduce((s, r) => s + r.score, 0) / latest.length) : null;
    const findingTotal = reviews.reduce((s, r) => s + r.findingCount, 0);
    const resolvedTotal = reviews.reduce((s, r) => s + r.resolvedCount, 0);
    const highTotal = reviews.reduce((s, r) => s + r.highCount, 0);
    const rate = findingTotal > 0 ? Math.round((resolvedTotal / findingTotal) * 100) : 0;
    return { total, roots: latest.length, avg, findingTotal, resolvedTotal, highTotal, rate };
  }, [reviews]);

  const demo = isDemoUser(user);

  return (
    <div className="ap-page ap-dashboard">
      <header className="ap-page-head">
        <div className="ap-page-head-text">
          <span className="eyebrow">合同档案</span>
          <h1 className="ap-h1">
            {greetingByHour()}，{user?.name || '用户'}
          </h1>
          <p className="ap-page-sub">合同档案与体检记录。签约前逐条核对，协商时更有依据。</p>
        </div>
        <div className="ap-page-actions">
          <Link to="/app/new" className="btn btn-ink ap-head-cta">
            <Plus size={17} aria-hidden />
            新建体检
          </Link>
        </div>
      </header>

      {demo && (
        <div className="ap-demo-bar" role="note">
          <Info size={16} aria-hidden />
          <p>当前为体验账号，数据仅保存在本次会话中；注册正式账户后可长期保存。</p>
        </div>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : error ? (
        <div className="card ap-error-state" role="alert">
          <span className="ap-error-icon" aria-hidden>
            <AlertCircle size={24} />
          </span>
          <h2>档案加载失败</h2>
          <p>{error}</p>
          <button type="button" className="btn btn-ink" onClick={() => void load()}>
            <RotateCcw size={16} aria-hidden />
            重新加载
          </button>
        </div>
      ) : (
        <>
          {/* KPI 四格 */}
          <section className="ap-kpi-grid" aria-label="档案概览">
            <div className="card ap-kpi">
              <div className="ap-kpi-top">
                <span className="ap-kpi-icon is-ink" aria-hidden><Files size={18} /></span>
                <span className="ap-kpi-label">合同档案数</span>
              </div>
              <div className="ap-kpi-value num">
                {stats.total}
                <span className="ap-kpi-unit">份</span>
              </div>
              <p className="ap-kpi-sub">
                {stats.total > 0 ? `${stats.roots} 份合同 · 共 ${stats.total} 个版本` : '体检后的合同会归档在这里'}
              </p>
            </div>

            <div className="card ap-kpi">
              <div className="ap-kpi-top">
                <span className="ap-kpi-icon is-jade" aria-hidden><TrendingUp size={18} /></span>
                <span className="ap-kpi-label">平均安全分</span>
              </div>
              <div className="ap-kpi-value num">
                {stats.avg === null ? '—' : stats.avg}
                {stats.avg !== null && <span className="ap-kpi-unit">/ 100</span>}
              </div>
              <p className="ap-kpi-sub">按每份合同的最新版本计算</p>
            </div>

            <div className="card ap-kpi">
              <div className="ap-kpi-top">
                <span className="ap-kpi-icon is-cinnabar" aria-hidden><ShieldAlert size={18} /></span>
                <span className="ap-kpi-label">发现风险总数</span>
              </div>
              <div className="ap-kpi-value num">
                {stats.findingTotal}
                <span className="ap-kpi-unit">处</span>
              </div>
              <p className="ap-kpi-sub">
                {stats.findingTotal > 0 ? `其中高风险 ${stats.highTotal} 处` : '全部体检检出的风险条目'}
              </p>
            </div>

            <div className="card ap-kpi">
              <div className="ap-kpi-top">
                <span className="ap-kpi-icon is-amber" aria-hidden><CheckCircle2 size={18} /></span>
                <span className="ap-kpi-label">已解决风险</span>
              </div>
              <div className="ap-kpi-value num">
                {stats.resolvedTotal}
                <span className="ap-kpi-unit">处</span>
              </div>
              <p className="ap-kpi-sub">
                {stats.findingTotal > 0 ? `占全部风险的 ${stats.rate}%` : '标记为「已解决」的风险会统计在这里'}
              </p>
            </div>
          </section>

          {/* 主体：最近体检 + 条款提示 */}
          <div className="ap-dash-grid">
            <section className="card ap-list-card" aria-labelledby="ap-recent-title">
              <div className="ap-list-head">
                <div>
                  <h2 className="ap-list-title" id="ap-recent-title">最近体检</h2>
                  <p className="ap-list-sub">按最近更新时间排序，点击卡片查看完整报告。</p>
                </div>
                {reviews.length > 0 && <span className="ap-list-count">共 {reviews.length} 份</span>}
              </div>

              {reviews.length === 0 ? (
                <div className="ap-empty-dash">
                  <span className="ap-empty-icon" aria-hidden><FileSearch size={26} /></span>
                  <h3>暂无体检记录</h3>
                  <p>提交第一份合同，约 3 分钟获取风险体检报告；也可先使用示例合同体验。</p>
                  <div className="ap-empty-actions">
                    <Link to="/app/new?mode=sample" className="btn btn-ink">
                      <FileText size={16} aria-hidden />
                      使用示例合同
                    </Link>
                    <Link to="/app/new" className="btn btn-secondary">提交我的合同</Link>
                  </div>
                </div>
              ) : (
                <ul className="ap-review-list">
                  {reviews.map((r) => {
                    const pct = r.findingCount > 0 ? Math.min(100, Math.round((r.resolvedCount / r.findingCount) * 100)) : 0;
                    const isSample = r.sourceType === 'sample' || r.sourceType === 'demo';
                    return (
                      <li key={r.id}>
                        <article className="ap-review-card">
                          <div className="ap-review-score">
                            <MiniScore score={r.score} grade={r.grade} size={88} />
                          </div>

                          <div className="ap-review-main">
                            <div className="ap-review-tags">
                              <span className="tag ap-type-tag">{r.contractTypeLabel}</span>
                              <span className={cx('ap-ver', r.version > 1 && 'is-rev')}>
                                V{r.version}{r.version > 1 ? ' · 修订版' : ''}
                              </span>
                              {isSample && <span className="ap-src">示例</span>}
                              <GradeBadge grade={r.grade} />
                            </div>

                            <h3 className="ap-review-title">
                              <Link to={`/app/reviews/${r.id}`} className="ap-review-title-link">
                                {r.title}
                              </Link>
                            </h3>

                            <div className="ap-review-meta">
                              <span className="num">{formatDate(r.updatedAt)}</span>
                              <span className="ap-meta-sep" aria-hidden>·</span>
                              <span>
                                <b className="is-high">高风险 {r.highCount}</b>
                                {' · '}中风险 {r.mediumCount}
                                {' · '}缺失 {r.missingCount}
                                {' · '}待处理 {r.openCount}
                              </span>
                            </div>

                            <div className="ap-review-progress">
                              <div
                                className="ap-progress"
                                role="progressbar"
                                aria-valuemin={0}
                                aria-valuemax={Math.max(r.findingCount, 1)}
                                aria-valuenow={r.resolvedCount}
                                aria-label={`已解决 ${r.resolvedCount} / ${r.findingCount} 处风险`}
                              >
                                <span style={{ width: `${pct}%` }} />
                              </div>
                              <span className="ap-progress-text">
                                已解决 <b>{r.resolvedCount}</b> / {r.findingCount}
                              </span>
                            </div>
                          </div>

                          <div className="ap-review-actions">
                            <Link to={`/app/reviews/${r.id}`} className="btn btn-secondary btn-sm ap-review-open">
                              查看报告
                              <ArrowRight size={15} aria-hidden />
                            </Link>
                            <Link
                              to={`/app/new?parent=${encodeURIComponent(r.id)}`}
                              className="btn btn-ghost btn-sm ap-review-revise"
                            >
                              <Layers size={15} aria-hidden />
                              上传修订版
                            </Link>
                          </div>
                        </article>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <aside className="ap-tips-card card" aria-labelledby="ap-tips-title">
              <div className="ap-tips-head">
                <span className="ap-tips-icon" aria-hidden><Lightbulb size={17} /></span>
                <div>
                  <span className="eyebrow no-rule">条款库 · 定期复核</span>
                  <h2 className="ap-tips-title" id="ap-tips-title">条款提示</h2>
                </div>
              </div>

              {tipsLoading ? (
                <div className="ap-tips-skel" aria-hidden>
                  {[0, 1, 2].map((i) => (
                    <div key={i} className="ap-tip-skel">
                      <Skeleton w={44} h={20} r={5} />
                      <Skeleton w="100%" h={15} />
                      <Skeleton w="62%" h={15} />
                    </div>
                  ))}
                </div>
              ) : tips.length > 0 ? (
                <ul className="ap-tips-list">
                  {tips.map((t) => (
                    <li key={t.id}>
                      <Link to={`/library/${t.slug}`} className="ap-tip-item">
                        <span className="tag">{CONTRACT_TYPE_META[t.contractType]?.shortLabel ?? '条款'}</span>
                        <span className="ap-tip-title">{t.title}</span>
                        <ArrowUpRight size={15} className="ap-tip-arrow" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ap-tips-empty">
                  常见问题条款的原文、原因、法条、安全写法与话术都整理好了，签约前翻一翻。
                </p>
              )}

              <Link to="/library" className="btn btn-secondary btn-sm btn-block ap-tips-more">
                进入条款库
                <ArrowRight size={15} aria-hidden />
              </Link>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-hidden>
      <div className="ap-kpi-grid">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card ap-kpi">
            <div className="ap-kpi-top">
              <Skeleton w={36} h={36} r={10} />
              <Skeleton w={72} h={13} />
            </div>
            <Skeleton w={84} h={40} style={{ marginTop: 16 }} />
            <Skeleton w="72%" h={12} style={{ marginTop: 14 }} />
          </div>
        ))}
      </div>
      <div className="ap-dash-grid">
        <div className="card ap-list-card">
          <div className="ap-list-head">
            <div style={{ display: 'grid', gap: 8 }}>
              <Skeleton w={112} h={22} />
              <Skeleton w={220} h={13} />
            </div>
          </div>
          <div className="ap-review-skel-wrap">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ap-review-skel">
                <Skeleton w={88} h={88} r={44} />
                <div className="ap-review-skel-main">
                  <Skeleton w="38%" h={14} />
                  <Skeleton w="68%" h={22} />
                  <Skeleton w="56%" h={13} />
                  <Skeleton w="100%" h={8} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="card ap-tips-card">
          <div className="ap-tips-head">
            <Skeleton w={36} h={36} r={10} />
            <div style={{ display: 'grid', gap: 8, flex: 1 }}>
              <Skeleton w={90} h={11} />
              <Skeleton w={130} h={20} />
            </div>
          </div>
          <div className="ap-tips-skel">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ap-tip-skel">
                <Skeleton w={44} h={20} r={5} />
                <Skeleton w="100%" h={15} />
                <Skeleton w="62%" h={15} />
              </div>
            ))}
          </div>
          <Skeleton w="100%" h={36} r={999} style={{ marginTop: 18 }} />
        </div>
      </div>
    </div>
  );
}
