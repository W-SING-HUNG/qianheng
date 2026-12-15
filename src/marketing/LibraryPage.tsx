import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Info, Search, SearchX, X } from 'lucide-react';
import type { ContractType, LibraryItem } from '../../shared/types';
import { CONTRACT_TYPE_META } from '../../shared/types';
import { api } from '../lib/api';
import { cx } from '../lib/format';
import { EmptyState } from '../components/ui';
import { LIBRARY_TYPE_TABS, lawShort } from './content';
import { CtaBand, useEntryHref, usePageTitle } from './shared';

const VALID_TYPES: ContractType[] = ['rent', 'labor', 'freelance', 'prepaid', 'general'];

function parseType(raw: string | null): '' | ContractType {
  return raw && (VALID_TYPES as string[]).includes(raw) ? (raw as ContractType) : '';
}

function LibraryCard({ item }: { item: LibraryItem }) {
  const typeLabel = CONTRACT_TYPE_META[item.contractType]?.shortLabel ?? item.contractType;
  return (
    <Link to={`/library/${item.slug}`} className="mk-lib-card">
      <div className="mk-lib-card-top">
        <span className="badge badge-outline">{typeLabel}</span>
        <span className="tag">{item.category}</span>
      </div>
      <h3 className="mk-lib-card-title">{item.title}</h3>
      <blockquote className="mk-lib-card-quote">{item.riskyClause}</blockquote>
      <p className="mk-lib-card-why">
        <span className="mk-lib-card-label">为什么有问题</span>
        {item.whyRisky}
      </p>
      <div className="mk-lib-card-foot">
        <span className="mk-lib-card-law">
          {item.legalBasis?.length
            ? item.legalBasis
                .slice(0, 2)
                .map(lawShort)
                .join(' · ')
            : '法律依据见详情'}
        </span>
        <span className="mk-lib-card-more">
          查看安全写法 <ArrowRight size={14} aria-hidden />
        </span>
      </div>
    </Link>
  );
}

function LibrarySkeleton() {
  return (
    <div className="mk-lib-grid" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="mk-lib-skel">
          <div className="skeleton" style={{ width: '42%', height: 20 }} />
          <div className="skeleton" style={{ width: '86%', height: 24, marginTop: 16 }} />
          <div className="skeleton" style={{ width: '100%', height: 86, marginTop: 14 }} />
          <div className="skeleton" style={{ width: '94%', height: 16, marginTop: 14 }} />
          <div className="skeleton" style={{ width: '72%', height: 16, marginTop: 8 }} />
          <div className="skeleton" style={{ width: '100%', height: 1, marginTop: 22 }} />
          <div className="skeleton" style={{ width: '48%', height: 16, marginTop: 16 }} />
        </div>
      ))}
    </div>
  );
}

export function LibraryPage() {
  const entryHref = useEntryHref();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialType = parseType(searchParams.get('type'));
  const initialQ = (searchParams.get('q') ?? '').slice(0, 60);

  const [type, setType] = useState<'' | ContractType>(initialType);
  const [q, setQ] = useState(initialQ);
  const [debouncedQ, setDebouncedQ] = useState(initialQ.trim());
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const seqRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  usePageTitle('合同条款库 · 签衡 QianHeng');

  // 输入防抖 250ms
  useEffect(() => {
    const next = q.trim();
    if (next === debouncedQ) return;
    const t = window.setTimeout(() => setDebouncedQ(next), 250);
    return () => window.clearTimeout(t);
  }, [q, debouncedQ]);

  // 将筛选同步到 URL，便于分享与返回
  useEffect(() => {
    const next = new URLSearchParams();
    if (type) next.set('type', type);
    if (debouncedQ) next.set('q', debouncedQ);
    const cur = searchParams.toString();
    const target = next.toString();
    if (cur !== target) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, debouncedQ]);

  // 拉取条款库
  useEffect(() => {
    const my = ++seqRef.current;
    setLoading(true);
    setError(false);
    api
      .getLibrary({ type: type || undefined, q: debouncedQ || undefined })
      .then((res) => {
        if (my !== seqRef.current) return;
        setItems(res.items ?? []);
      })
      .catch(() => {
        if (my !== seqRef.current) return;
        setError(true);
        setItems(null);
      })
      .finally(() => {
        if (my === seqRef.current) setLoading(false);
      });
  }, [type, debouncedQ, reloadKey]);

  const hasFilter = type !== '' || debouncedQ !== '' || q !== '';
  const activeTypeLabel = type ? CONTRACT_TYPE_META[type]?.shortLabel ?? type : '';

  const clearAll = () => {
    setType('');
    setQ('');
    setDebouncedQ('');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  return (
    <div className="mk-library">
      <section className="mk-lib-hero">
        <div className="container mk-lib-hero-inner">
          <div className="mk-lib-hero-copy">
            <span className="eyebrow">合同条款库</span>
            <h1 className="mk-h1">不公平格式条款，均有迹可循。</h1>
            <p className="mk-lib-hero-sub">
              收录租房、劳动、外包、预付式与通用合同中的高频问题条款。每条包含条款原文、风险说明、法律依据、稳妥表述与协商话术五部分。
            </p>
          </div>
          <div className="mk-lib-hero-cta">
            <Link to={entryHref} className="btn btn-ink btn-lg">
              体检我的合同
              <ArrowRight aria-hidden />
            </Link>
            <p>约 3 分钟逐条审查 · 规则版本 2026.12</p>
          </div>
        </div>
      </section>

      <div className="mk-lib-toolbar">
        <div className="container">
          <div className="mk-lib-toolbar-row">
            <form
              className="mk-lib-search"
              role="search"
              onSubmit={(e) => {
                e.preventDefault();
                setDebouncedQ(q.trim());
              }}
            >
              <label htmlFor="mk-lib-q" className="sr-only">
                搜索条款库
              </label>
              <div className="mk-lib-search-box">
                <Search size={17} aria-hidden />
                <input
                  id="mk-lib-q"
                  ref={inputRef}
                  type="search"
                  className="mk-lib-search-input"
                  placeholder="搜索关键词，如「押金」「竞业」「退款」"
                  maxLength={60}
                  value={q}
                  autoComplete="off"
                  onChange={(e) => setQ(e.target.value)}
                />
                {q && (
                  <button
                    type="button"
                    className="mk-lib-search-clear"
                    aria-label="清空搜索关键词"
                    onClick={() => {
                      setQ('');
                      setDebouncedQ('');
                      inputRef.current?.focus();
                    }}
                  >
                    <X size={16} aria-hidden />
                  </button>
                )}
              </div>
            </form>

            <div className="mk-lib-filters" role="group" aria-label="按合同类型筛选">
              {LIBRARY_TYPE_TABS.map((t) => (
                <button
                  key={t.value || 'all'}
                  type="button"
                  className={cx('chip', type === t.value && 'active')}
                  aria-pressed={type === t.value}
                  onClick={() => setType(t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="mk-lib-body" aria-live="polite" aria-busy={loading}>
        <div className="container">
          <div className="mk-lib-meta">
            {loading ? (
              <span>正在检索条款库…</span>
            ) : error ? (
              <span>加载失败</span>
            ) : (
              <span>
                共 <strong className="num">{items?.length ?? 0}</strong> 条
                {activeTypeLabel && <> · {activeTypeLabel}合同</>}
                {debouncedQ && (
                  <>
                    {' '}
                    · 关键词「<strong>{debouncedQ}</strong>」
                  </>
                )}
              </span>
            )}
            {hasFilter && !loading && !error && (
              <button type="button" className="btn-link mk-lib-clear" onClick={clearAll}>
                清空筛选
              </button>
            )}
          </div>

          {loading && <LibrarySkeleton />}

          {!loading && error && (
            <div className="notice danger mk-lib-error" role="alert">
              <Info size={16} aria-hidden />
              <div className="mk-qc-error-body">
                <span>条款库加载失败，请稍后重试。</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setReloadKey((k) => k + 1)}
                >
                  重新加载
                </button>
              </div>
            </div>
          )}

          {!loading && !error && items && items.length === 0 && (
            <div className="mk-empty-box">
              <EmptyState
                icon={<SearchX size={24} aria-hidden />}
                title="未找到相关条款"
                description={
                  debouncedQ
                    ? `未找到与「${debouncedQ}」相关的条目，请尝试更短的关键词，或清空筛选查看全部内容。`
                    : '该类型暂无收录条目，请清空筛选查看其他类型。'
                }
                action={
                  <button type="button" className="btn btn-ink" onClick={clearAll}>
                    清空筛选，查看全部
                  </button>
                }
              />
            </div>
          )}

          {!loading && !error && items && items.length > 0 && (
            <div className="mk-lib-grid">
              {items.map((item) => (
                <LibraryCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>

      <CtaBand
        title="对照条款库，体检您的合同。"
        sub="提交合同文本，逐条对照规则库，识别同类风险并获取修订建议与协商要点。"
        primaryLabel="体检我的合同"
        secondary={{ label: '查看报告样例', to: '/#sample' }}
      />
    </div>
  );
}
