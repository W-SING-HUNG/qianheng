import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Info,
  SearchX,
} from 'lucide-react';
import type { LibraryItem } from '../../shared/types';
import { CONTRACT_TYPE_META } from '../../shared/types';
import { api, ApiError } from '../lib/api';
import { formatDate } from '../lib/format';
import { CopyButton, EmptyState, LegalBasisList } from '../components/ui';
import { LIBRARY_TYPE_TABS } from './content';
import { InlineQuickCheck } from './QuickCheck';
import { CtaBand, useEntryHref, usePageTitle } from './shared';

function Paragraphs({ text, className }: { text: string; className?: string }) {
  const parts = text
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <div className={className}>
      {parts.map((p, i) => (
        <p key={i}>{p}</p>
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="container mk-detail-grid" aria-hidden="true">
      <div className="mk-detail-main">
        <div className="skeleton" style={{ width: 180, height: 22 }} />
        <div className="skeleton" style={{ width: '72%', height: 40, marginTop: 18 }} />
        <div className="skeleton" style={{ width: '46%', height: 16, marginTop: 14 }} />
        <div className="skeleton" style={{ width: '100%', height: 132, marginTop: 36, borderRadius: 12 }} />
        <div className="skeleton" style={{ width: '100%', height: 18, marginTop: 40 }} />
        <div className="skeleton" style={{ width: '94%', height: 18, marginTop: 12 }} />
        <div className="skeleton" style={{ width: '88%', height: 18, marginTop: 12 }} />
        <div className="skeleton" style={{ width: '100%', height: 92, marginTop: 40, borderRadius: 12 }} />
      </div>
      <div className="mk-detail-aside">
        <div className="skeleton" style={{ width: '100%', height: 228, borderRadius: 20 }} />
        <div className="skeleton" style={{ width: '100%', height: 196, borderRadius: 20, marginTop: 16 }} />
      </div>
    </div>
  );
}

export function LibraryDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const entryHref = useEntryHref();
  const [item, setItem] = useState<LibraryItem | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'notfound' | 'error'>('loading');
  const [related, setRelated] = useState<LibraryItem[]>([]);
  const [reloadKey, setReloadKey] = useState(0);

  usePageTitle(item ? `${item.title} · 合同条款库 · 签衡 QianHeng` : '合同条款库 · 签衡 QianHeng');

  useEffect(() => {
    if (!slug) {
      setState('notfound');
      return;
    }
    let alive = true;
    setState('loading');
    setItem(null);
    setRelated([]);
    api
      .getLibraryItem(slug)
      .then((res) => {
        if (!alive) return;
        setItem(res.item);
        setState('ok');
      })
      .catch((err) => {
        if (!alive) return;
        if (err instanceof ApiError && err.status === 404) setState('notfound');
        else setState('error');
      });
    return () => {
      alive = false;
    };
  }, [slug, reloadKey]);

  useEffect(() => {
    if (!item) return;
    let alive = true;
    api
      .getLibrary({ type: item.contractType })
      .then((res) => {
        if (!alive) return;
        setRelated((res.items ?? []).filter((x) => x.slug !== item.slug).slice(0, 3));
      })
      .catch(() => {
        if (alive) setRelated([]);
      });
    return () => {
      alive = false;
    };
  }, [item]);

  if (state === 'loading') {
    return (
      <div className="mk-detail mk-detail-loading">
        <div className="container">
          <div className="skeleton" style={{ width: 220, height: 18, margin: '28px 0 30px' }} />
        </div>
        <DetailSkeleton />
      </div>
    );
  }

  if (state === 'notfound') {
    return (
      <div className="mk-detail">
        <div className="container mk-detail-missing">
          <div className="mk-empty-box">
            <EmptyState
              icon={<SearchX size={24} aria-hidden />}
              title="没有找到这条条款"
              description="该条款可能已更名、合并或链接有误。您可返回条款库查看其他条目，也可直接提交合同体检。"
              action={
                <div className="mk-missing-actions">
                  <Link to="/library" className="btn btn-ink">
                    返回条款库
                  </Link>
                  <Link to={entryHref} className="btn btn-secondary">
                    去体检我的合同
                  </Link>
                </div>
              }
            />
          </div>
        </div>
        <CtaBand />
      </div>
    );
  }

  if (state === 'error' || !item) {
    return (
      <div className="mk-detail">
        <div className="container mk-detail-missing">
          <div className="notice danger mk-lib-error" role="alert">
            <Info size={16} aria-hidden />
            <div className="mk-qc-error-body">
              <span>条款加载失败，请检查网络后重试。</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setReloadKey((k) => k + 1)}
              >
                重新加载
              </button>
            </div>
          </div>
          <p className="mk-detail-back">
            <Link to="/library" className="btn-link">
              <ArrowLeft size={14} aria-hidden /> 返回条款库
            </Link>
          </p>
        </div>
      </div>
    );
  }

  const shortLabel = CONTRACT_TYPE_META[item.contractType]?.shortLabel ?? item.contractType;
  const updated = formatDate(item.updatedAt);

  return (
    <div className="mk-detail">
      <div className="container">
        <nav className="mk-crumb" aria-label="面包屑">
          <Link to="/library" className="mk-crumb-back">
            <ArrowLeft size={14} aria-hidden />
            合同条款库
          </Link>
          <ChevronRight size={13} aria-hidden />
          <Link to={`/library?type=${item.contractType}`} className="mk-crumb-mid">
            {shortLabel}合同
          </Link>
          <ChevronRight size={13} aria-hidden />
          <span className="mk-crumb-cur" aria-current="page">
            {item.title}
          </span>
        </nav>

        <div className="mk-detail-grid">
          <article className="mk-detail-main">
            <header className="mk-detail-head">
              <div className="mk-detail-tags">
                <span className="badge badge-outline">{shortLabel}合同</span>
                <span className="tag">{item.category}</span>
                {item.tags?.slice(0, 4).map((t) => (
                  <span key={t} className="mk-hash-tag">
                    #{t}
                  </span>
                ))}
              </div>
              <h1 className="mk-h1 mk-detail-title">{item.title}</h1>
              <p className="mk-detail-meta">
                规则版本 2026.12 · 更新于 {updated}
              </p>
            </header>

            <section className="mk-detail-sec" aria-labelledby="mk-sec-clause">
              <h2 className="mk-detail-h2" id="mk-sec-clause">
                <span className="mk-detail-no num" aria-hidden>
                  01
                </span>
                条款原文
              </h2>
              <div className="mk-clause-block">
                <div className="mk-clause-block-head">
                  <span className="mk-quote-label">条款原文</span>
                  <CopyButton
                    text={item.riskyClause}
                    label="复制条款"
                    copiedLabel="已复制"
                    className="btn btn-ghost btn-sm mk-copy-ghost"
                  />
                </div>
                <p className="mk-clause-text">{item.riskyClause}</p>
              </div>
            </section>

            <section className="mk-detail-sec" aria-labelledby="mk-sec-why">
              <h2 className="mk-detail-h2" id="mk-sec-why">
                <span className="mk-detail-no num" aria-hidden>
                  02
                </span>
                风险说明
              </h2>
              <Paragraphs text={item.whyRisky} className="mk-prose" />
            </section>

            <section className="mk-detail-sec" aria-labelledby="mk-sec-law">
              <h2 className="mk-detail-h2" id="mk-sec-law">
                <span className="mk-detail-no num" aria-hidden>
                  03
                </span>
                法律依据
              </h2>
              {item.legalBasis?.length ? (
                <LegalBasisList items={item.legalBasis} />
              ) : (
                <p className="mk-prose">本条未标注具体法条，请结合合同整体情况判断。</p>
              )}
              <p className="mk-detail-note">
                法规依据核验基准日 2026-12-14。
              </p>
            </section>

            <section className="mk-detail-sec" aria-labelledby="mk-sec-safer">
              <div className="mk-detail-sec-head">
                <h2 className="mk-detail-h2" id="mk-sec-safer">
                  <span className="mk-detail-no num" aria-hidden>
                    04
                  </span>
                  稳妥表述
                </h2>
                <CopyButton
                  text={item.saferClause}
                  label="复制稳妥表述"
                  copiedLabel="已复制"
                  className="btn btn-secondary btn-sm"
                />
              </div>
              <div className="mk-safer-block">
                <p>{item.saferClause}</p>
              </div>
              <p className="mk-detail-note">可直接替换原条款；具体金额、期限与天数请按实际情况调整。</p>
            </section>

            <section className="mk-detail-sec" aria-labelledby="mk-sec-talk">
              <div className="mk-detail-sec-head">
                <h2 className="mk-detail-h2" id="mk-sec-talk">
                  <span className="mk-detail-no num" aria-hidden>
                    05
                  </span>
                  协商要点
                </h2>
                <CopyButton
                  text={item.negotiationTip}
                  label="复制话术"
                  copiedLabel="已复制"
                  className="btn btn-secondary btn-sm"
                />
              </div>
              <blockquote className="mk-talk-block">
                <p>{item.negotiationTip}</p>
              </blockquote>
              <p className="mk-detail-note">
                可根据实际情况调整称呼与细节，用于与出租人、HR 或甲方沟通。
              </p>
            </section>

            <InlineQuickCheck text={item.riskyClause} />
          </article>

          <aside className="mk-detail-aside" aria-label="相关操作与同类条款">
            <div className="mk-aside-card mk-aside-cta">
              <span className="eyebrow no-rule">整份体检</span>
              <h2>合同中的风险条款可能不止一条。</h2>
              <p>
                提交整份合同，逐条查看风险、法律依据、修订建议与协商要点，修订后可复检对比安全分。
              </p>
              <Link to={entryHref} className="btn btn-primary btn-block">
                体检整份合同
                <ArrowRight aria-hidden />
              </Link>
              <ul className="mk-aside-list">
                <li>
                  <Check size={14} aria-hidden />
                  支持示例合同体验
                </li>
                <li>
                  <Check size={14} aria-hidden />
                  仅本人可见，可随时删除
                </li>
              </ul>
            </div>

            <div className="mk-aside-card">
              <h2 className="mk-aside-title">同类条款</h2>
              {related.length > 0 ? (
                <ul className="mk-related-list">
                  {related.map((r) => (
                    <li key={r.id}>
                      <Link to={`/library/${r.slug}`} className="mk-related-link">
                        <span>{r.title}</span>
                        <ArrowRight size={14} aria-hidden />
                      </Link>
                      <span className="mk-related-cat">{r.category}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mk-aside-empty">暂无更多同类条目，请返回条款库查看其他类型。</p>
              )}
              <Link to={`/library?type=${item.contractType}`} className="btn-link mk-aside-more">
                查看全部{shortLabel}条款
                <ArrowRight size={14} aria-hidden />
              </Link>
            </div>

            <div className="mk-aside-card">
              <h2 className="mk-aside-title">切换合同类型</h2>
              <div className="mk-aside-chips">
                {LIBRARY_TYPE_TABS.filter((t) => t.value && t.value !== item.contractType).map(
                  (t) => (
                    <Link key={t.value} to={`/library?type=${t.value}`} className="chip">
                      {t.label}
                    </Link>
                  ),
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>

      <CtaBand
        title="将条款置于整份合同中审查。"
        sub="单条条款仅为局部。整份体检按风险等级排序，逐条给出条款位置、法律依据与修订建议，并核对缺失条款。"
        primaryLabel="体检整份合同"
        secondary={{ label: '返回条款库', to: '/library' }}
      />
    </div>
  );
}
