import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Clock,
  FileDiff,
  Info,
  ListChecks,
  MessageSquareText,
  Minus,
  Scale,
  ScanText,
  ShieldCheck,
} from 'lucide-react';
import type { ContractType, LibraryItem, PlatformMeta, SamplePreview } from '../../shared/types';
import { CONTRACT_TYPE_META } from '../../shared/types';
import { api } from '../lib/api';
import { cx } from '../lib/format';
import { BETA_NOTE, PLANS, PRICING_NOTE } from '../lib/plans';
import { ScoreRing, SeverityBadge } from '../components/ui';
import {
  CAPABILITIES,
  LANDING_FAQ,
  PAIN_CARDS,
  PREVIEW_TYPE_TABS,
  SAMPLE_SCENARIOS,
  STEPS,
  lawShort,
} from './content';
import { QuickCheck } from './QuickCheck';
import {
  Accordion,
  CtaBand,
  LawChips,
  Seal,
  SectionHead,
  WaitlistModal,
  useEntryHref,
  useHashScroll,
  usePageTitle,
} from './shared';

/* ---------------- Hero 报告卡上的迷您评分环 ---------------- */
function MiniRing({ score }: { score: number }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const offset = c - (c * score) / 100;
  return (
    <div
      className="mk-mini-ring"
      role="img"
      aria-label={`示例合同安全分 ${score} 分，满分 100 分，D 级高风险`}
    >
      <svg viewBox="0 0 100 100" width="104" height="104" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="#e7dfd0" strokeWidth="7" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke="var(--cinnabar)"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="mk-mini-ring-in" aria-hidden="true">
        <span className="mk-mini-ring-num num">{score}</span>
        <span className="mk-mini-ring-cap">安全分</span>
      </div>
    </div>
  );
}

/* ---------------- ① Hero 右侧：纸质报告卡视觉 ---------------- */
function HeroReportCard() {
  return (
    <div className="mk-hero-visual">
      <div className="mk-report-card">
        <div className="mk-report-top">
          <div>
            <div className="mk-report-kicker">合同风险体检报告 · 示例</div>
            <div className="mk-report-title">合租一居室租房合同</div>
            <div className="mk-report-meta">租客视角 · 规则版本 2026.12</div>
          </div>
          <Seal size="md" className="mk-report-seal">
            已体检
          </Seal>
        </div>

        <div className="mk-report-score">
          <MiniRing score={18} />
          <div className="mk-report-score-copy">
            <span className="badge badge-high">D 级 · 高风险</span>
            <p>
              共 <strong className="num">16</strong> 处风险，其中{' '}
              <strong className="num">9</strong> 处高风险，另有 8 项条款缺失。
            </p>
          </div>
        </div>

        <div className="mk-report-rule" aria-hidden />

        <ul className="mk-report-risks">
          <li>
            <div className="mk-report-risk-head">
              <span className="badge badge-high">高风险</span>
              <span className="mk-report-ref">第四条</span>
            </div>
            <div className="mk-report-risk-title">提前退租：押金不予退还，并另行支付两个月租金</div>
            <div className="mk-report-risk-meta">预计风险敞口 ¥8,400 · 依据《民法典》第 585 条</div>
          </li>
          <li>
            <div className="mk-report-risk-head">
              <span className="badge badge-high">高风险</span>
              <span className="mk-report-ref">第七条</span>
            </div>
            <div className="mk-report-risk-title">房屋及设施维修责任全部由乙方承担</div>
            <div className="mk-report-risk-meta">预计风险敞口 ¥6,000 · 依据《民法典》第 712 条</div>
          </li>
          <li>
            <div className="mk-report-risk-head">
              <span className="badge badge-medium">中风险</span>
              <span className="mk-report-ref">第十一条</span>
            </div>
            <div className="mk-report-risk-title">出租人可随时进入房屋，无需征得承租人同意</div>
            <div className="mk-report-risk-meta">建议约定「提前 24 小时通知并征得同意」</div>
          </li>
        </ul>

        <div className="mk-report-foot">
          <span className="mk-report-foot-left">
            <Clock size={13} aria-hidden />
            约 3 分钟生成 · 逐条附依据
          </span>
          <span className="mk-report-foot-more" aria-hidden>
            完整报告 <ArrowRight size={13} />
          </span>
        </div>
      </div>
      <div className="mk-report-shadow" aria-hidden />
      <p className="mk-report-caption">报告样例（节选）· 16 项风险 / 9 项高风险 / 安全分 18</p>
    </div>
  );
}

/* ---------------- ③ 信任数字条 ---------------- */
function TrustBar() {
  const [meta, setMeta] = useState<PlatformMeta | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .getMeta()
      .then((res) => {
        if (alive) setMeta(res);
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const stats = meta?.stats;
  const ruleCount = stats ? String(stats.ruleCount) : '—';
  const legalRefCount = stats ? String(stats.legalRefCount) : '—';
  const ruleVersion = stats?.ruleVersion || '2026.12';

  return (
    <section className="mk-trust" aria-label="规则库与平台数据">
      <div className="container">
        <div className="mk-trust-grid">
          <div className="mk-trust-cell">
            <div className="mk-trust-nums">
              <div className="mk-trust-stat">
                <strong className="num">{ruleCount}</strong>
                <span>条风险规则</span>
              </div>
              <div className="mk-trust-stat">
                <strong className="num">{legalRefCount}</strong>
                <span>条法条依据</span>
              </div>
            </div>
            <p>
              每条结论均标注法律依据与施行日期，规则版本 <span className="num">{ruleVersion}</span> 持续更新
              {failed ? '（数据加载中）' : ''}。
            </p>
          </div>
          <div className="mk-trust-cell">
            <div className="mk-trust-big">
              规则版本 <span className="num">{ruleVersion}</span>
            </div>
            <div className="mk-trust-strong">对齐 2025–2026 年新规</div>
            <p>覆盖《住房租赁条例》《劳动争议解释（二）》《预付式消费解释》等最新法规。</p>
          </div>
          <div className="mk-trust-cell">
            <div className="mk-trust-big">4 类高频合同</div>
            <div className="mk-trust-strong">约 3 分钟生成报告，修订后可复检对比</div>
            <p>覆盖租房、劳动、自由职业、预付式消费；修订版复检呈现安全分变化。</p>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- ④ 痛点 ---------------- */
function PainSection() {
  return (
    <section className="mk-section mk-pain" aria-labelledby="mk-pain-title">
      <div className="container">
        <SectionHead
          eyebrow="风险从何而来"
          title={
            <span id="mk-pain-title">
              合同条款密集，
              <br className="mk-br-desk" />
              逐条审阅成本高。
            </span>
          }
          sub="律师逐条审查通常按小时或按份收费；通用问答工具多停留在原则性提示。签约前的关键，是在落笔前把条款逐条看清。"
        />
        <div className="mk-pain-grid">
          {PAIN_CARDS.map((c, i) => (
            <article key={c.key} className="mk-pain-card">
              <span className="mk-pain-watermark" aria-hidden="true">
                {c.watermark}
              </span>
              <div className="mk-pain-top">
                <span className="eyebrow no-rule">{c.type}</span>
                <span className="mk-pain-no num" aria-hidden="true">
                  0{i + 1}
                </span>
              </div>
              <h3>{c.title}</h3>
              <p>{c.body}</p>
            </article>
          ))}
        </div>
        <p className="mk-pain-close">
          多数风险条款表述隐蔽，分布在您已收到但尚未逐条审阅的合同文本中。
        </p>
      </div>
    </section>
  );
}

/* ---------------- ⑤ 三步流程 ---------------- */
function StepsSection() {
  return (
    <section id="how" className="mk-band mk-band-deep mk-steps" aria-labelledby="mk-steps-title">
      <div className="container">
        <SectionHead
          eyebrow="服务流程"
          title={<span id="mk-steps-title">三步完成合同风险体检。</span>}
          sub="无需法律基础，按流程提交即可获得结构化报告。"
        />
        <ol className="mk-steps-grid">
          {STEPS.map((s) => (
            <li key={s.no} className="mk-step">
              <span className="mk-step-no num" aria-hidden="true">
                {s.no}
              </span>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ---------------- ⑥ 核心能力 ---------------- */
const CAP_ICONS = [
  <ScanText key="a" size={22} aria-hidden />,
  <Scale key="b" size={22} aria-hidden />,
  <MessageSquareText key="c" size={22} aria-hidden />,
  <FileDiff key="d" size={22} aria-hidden />,
  <ShieldCheck key="e" size={22} aria-hidden />,
  <ListChecks key="f" size={22} aria-hidden />,
];

function CapabilitiesSection() {
  return (
    <section className="mk-section mk-caps" aria-labelledby="mk-caps-title">
      <div className="container">
        <SectionHead
          eyebrow="核心能力"
          title={
            <span id="mk-caps-title">
              不仅识别风险，
              <br className="mk-br-desk" />
              更给出处理方案。
            </span>
          }
          sub="逐项列明条款位置、潜在后果、法律依据、可替换表述与协商要点。"
        />
        <div className="mk-caps-grid">
          {CAPABILITIES.map((c, i) => (
            <article key={c.key} className="mk-cap-card">
              <div className="mk-cap-icon">{CAP_ICONS[i]}</div>
              <h3>{c.title}</h3>
              <p>{c.body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------- ⑦ 示例报告预览 ---------------- */
const PREVIEW_SAMPLE_IDS: Record<(typeof SAMPLE_SCENARIOS)[number]['id'], string> = {
  rent: 'rent-shares',
  labor: 'labor-probation',
  freelance: 'freelance-design',
  prepaid: 'prepaid-fitness',
};

function SampleSection() {
  const entryHref = useEntryHref();
  const [activeId, setActiveId] = useState<(typeof SAMPLE_SCENARIOS)[number]['id']>('rent');
  const [previews, setPreviews] = useState<Partial<Record<(typeof SAMPLE_SCENARIOS)[number]['id'], SamplePreview>>>({});

  // 示例分数与风险节选由规则引擎实时生成，保证落地页与体验账号里的真实报告完全一致
  useEffect(() => {
    let alive = true;
    Promise.all(
      (Object.keys(PREVIEW_SAMPLE_IDS) as Array<(typeof SAMPLE_SCENARIOS)[number]['id']>).map(async (key) => {
        try {
          const res = await api.getSamplePreview(PREVIEW_SAMPLE_IDS[key]);
          return [key, res.preview] as const;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (!alive) return;
      const next: Partial<Record<(typeof SAMPLE_SCENARIOS)[number]['id'], SamplePreview>> = {};
      for (const entry of entries) {
        if (entry) next[entry[0]] = entry[1];
      }
      setPreviews(next);
    });
    return () => {
      alive = false;
    };
  }, []);

  const fallback = SAMPLE_SCENARIOS.find((s) => s.id === activeId) ?? SAMPLE_SCENARIOS[0];
  const active = previews[activeId] ?? fallback;
  const totalRisks = active.high + active.medium + active.low;
  const isLive = !!previews[activeId];

  return (
    <section id="sample" className="mk-band mk-band-soft mk-sample" aria-labelledby="mk-sample-title">
      <div className="container">
        <SectionHead
          eyebrow="报告样例"
          title={<span id="mk-sample-title">查看一份完整的合同体检报告。</span>}
          sub="以下分数与风险节选由规则引擎对内置示例合同实时分析生成。切换场景，查看四类合同的体检结果。"
        />

        <div className="mk-sample-tabs" role="tablist" aria-label="示例合同场景">
          {SAMPLE_SCENARIOS.map((s) => {
            const selected = s.id === activeId;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                id={`mk-sample-tab-${s.id}`}
                aria-selected={selected}
                aria-controls="mk-sample-panel"
                tabIndex={selected ? 0 : -1}
                className={cx('chip mk-sample-tab', selected && 'active')}
                onClick={() => setActiveId(s.id)}
                onKeyDown={(e) => {
                  const idx = SAMPLE_SCENARIOS.findIndex((x) => x.id === activeId);
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const next =
                      e.key === 'ArrowRight'
                        ? (idx + 1) % SAMPLE_SCENARIOS.length
                        : (idx - 1 + SAMPLE_SCENARIOS.length) % SAMPLE_SCENARIOS.length;
                    const nextId = SAMPLE_SCENARIOS[next].id;
                    setActiveId(nextId);
                    window.setTimeout(
                      () => document.getElementById(`mk-sample-tab-${nextId}`)?.focus(),
                      0,
                    );
                  }
                }}
              >
                {s.tab}
              </button>
            );
          })}
        </div>
        <p className="mk-sample-note">
          说明：以上为内置示例合同的真实分析节选（每类展示前 2 项风险）；完整风险清单、缺失条款与协商话术可在登录后载入示例查看。
        </p>

        <div
          id="mk-sample-panel"
          role="tabpanel"
          aria-labelledby={`mk-sample-tab-${active.id}`}
          className="mk-sample-grid"
        >
          <div className="mk-sample-left">
            <div className="mk-sample-score-card">
              <div className="mk-sample-score-head">
                <span className="mk-sample-type">
                  {active.tab} · {active.role}
                </span>
                <span className="mk-sample-demo">{isLive ? '引擎实时分析' : '示例数据'}</span>
              </div>
              <h3 className="mk-sample-title">{active.title}</h3>
              <div className="mk-sample-ring-wrap">
                <ScoreRing key={active.id} score={active.score} grade={active.grade} size={176} />
                <Seal size="md" className="mk-sample-seal">
                  高风险
                </Seal>
              </div>
              <p className="mk-sample-summary">{active.summary}</p>
              <div className="mk-sample-stats">
                <div>
                  <strong className="num">{active.high}</strong>
                  <span>高风险</span>
                </div>
                <div>
                  <strong className="num">{active.medium}</strong>
                  <span>中风险</span>
                </div>
                <div>
                  <strong className="num">{active.low}</strong>
                  <span>提示</span>
                </div>
                <div>
                  <strong className="num">{active.missing}</strong>
                  <span>缺失条款</span>
                </div>
              </div>
              <div className="mk-sample-score-foot">
                共 {totalRisks} 处风险 · 规则版本 2026.12 · {isLive ? '与体验账号中的示例报告一致' : '示例内容'}
              </div>
            </div>
          </div>

          <div className="mk-sample-right">
            {active.risks.map((r) => (
              <article key={r.title} className={cx('mk-risk-card', `sev-${r.severity}`)}>
                <header className="mk-risk-head">
                  <div className="mk-risk-tags">
                    <SeverityBadge severity={r.severity} />
                    <span className="tag">{r.category}</span>
                    <span className="mk-clause-ref">{r.clauseRef}</span>
                  </div>
                  <h4 className="mk-risk-title">{r.title}</h4>
                </header>
                <blockquote className="mk-quote">
                  <span className="mk-quote-label">原文</span>
                  {r.quote}
                </blockquote>
                <dl className="mk-risk-dl">
                  <div className="mk-risk-row">
                    <dt>风险说明</dt>
                    <dd>{r.explanation}</dd>
                  </div>
                  <div className="mk-risk-row">
                    <dt>法律依据</dt>
                    <dd>
                      <LawChips items={r.legal} withDate />
                    </dd>
                  </div>
                  <div className="mk-risk-row">
                    <dt>修订建议</dt>
                    <dd>
                      <p className="mk-revised">{r.revised}</p>
                    </dd>
                  </div>
                  <div className="mk-risk-row">
                    <dt>协商要点</dt>
                    <dd>
                      <p className="mk-talk">{r.talk}</p>
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </div>

        <div className="mk-sample-cta">
          <Link to={entryHref} className="btn btn-primary btn-lg">
            使用示例合同开始体检
            <ArrowRight aria-hidden />
          </Link>
          <p>示例合同已内置，登录后可直接载入，也可提交您的合同。</p>
        </div>
      </div>
    </section>
  );
}

/* ---------------- ⑧ 条款库预览 ---------------- */
function LibraryPreviewSection() {
  const [items, setItems] = useState<LibraryItem[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [type, setType] = useState<'' | ContractType>('');

  const load = useCallback(() => {
    setLoading(true);
    setError(false);
    api
      .getLibrary()
      .then((res) => {
        setItems(res.items ?? []);
      })
      .catch(() => {
        setError(true);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = (items ?? []).filter((it) => !type || it.contractType === type);
  const shown = filtered.slice(0, 6);

  return (
    <section className="mk-section mk-lib-preview" aria-labelledby="mk-lib-title">
      <div className="container">
        <div className="mk-lib-head">
          <SectionHead
            eyebrow="合同条款库"
            title={<span id="mk-lib-title">不公平格式条款，均有迹可循。</span>}
            sub="每条拆分为四部分：条款原文、风险说明、稳妥表述与协商要点。"
          />
          <div className="mk-lib-filters" role="group" aria-label="按合同类型筛选条款">
            {PREVIEW_TYPE_TABS.map((t) => (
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

        {loading && (
          <div className="mk-lib-grid" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="mk-lib-skel">
                <div className="skeleton" style={{ width: '42%', height: 20 }} />
                <div className="skeleton" style={{ width: '86%', height: 24, marginTop: 16 }} />
                <div className="skeleton" style={{ width: '100%', height: 74, marginTop: 14 }} />
                <div className="skeleton" style={{ width: '92%', height: 16, marginTop: 14 }} />
                <div className="skeleton" style={{ width: '64%', height: 16, marginTop: 8 }} />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="notice danger mk-lib-error" role="alert">
            <Info size={16} aria-hidden />
            <div className="mk-qc-error-body">
              <span>条款库加载失败，请检查网络后重试。</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
                重新加载
              </button>
            </div>
          </div>
        )}

        {!loading && !error && shown.length === 0 && (
          <div className="mk-lib-empty">
            <p>该类型暂无收录条目。</p>
            <Link to="/library" className="btn-link">
              查看全部条款 <ArrowRight aria-hidden />
            </Link>
          </div>
        )}

        {!loading && !error && shown.length > 0 && (
          <div className="mk-lib-grid">
            {shown.map((item) => (
              <Link key={item.id} to={`/library/${item.slug}`} className="mk-lib-card">
                <div className="mk-lib-card-top">
                  <span className="badge badge-outline">
                    {CONTRACT_TYPE_META[item.contractType]?.shortLabel ?? item.contractType}
                  </span>
                  <span className="tag">{item.category}</span>
                </div>
                <h3 className="mk-lib-card-title">{item.title}</h3>
                <blockquote className="mk-lib-card-quote">{item.riskyClause}</blockquote>
                <p className="mk-lib-card-why">
                  <span className="mk-lib-card-label">风险说明</span>
                  {item.whyRisky}
                </p>
                <div className="mk-lib-card-foot">
                  <span className="mk-lib-card-law">
                    {item.legalBasis?.length ? lawShort(item.legalBasis[0]) : ''}
                  </span>
                  <span className="mk-lib-card-more">
                    稳妥表述 <ArrowRight size={14} aria-hidden />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}

        <div className="mk-lib-more">
          <Link to="/library" className="btn btn-secondary">
            查看全部条款
            <ArrowRight aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ---------------- ⑨ 价格预览 ---------------- */
function PricingPreview() {
  const entryHref = useEntryHref();
  const [wlOpen, setWlOpen] = useState(false);
  const [wlPlan, setWlPlan] = useState<'pro' | 'team'>('pro');
  const plans = PLANS.filter((p) => p.id === 'free' || p.id === 'single' || p.id === 'pro');

  return (
    <section id="pricing" className="mk-band mk-band-deep mk-pricing" aria-labelledby="mk-pricing-title">
      <div className="container">
        <SectionHead
          eyebrow="方案与价格"
          title={<span id="mk-pricing-title">免费体检合同，按需选择服务。</span>}
          sub="单份购买优先；Pro 按年续费，到期前提醒；首发体验期内全部功能免费。"
          align="center"
        />

        <div className="mk-beta-banner" role="note">
          <Info size={16} aria-hidden />
          <span>{BETA_NOTE}</span>
        </div>

        <div className="mk-plans-grid mk-plans-grid-3">
          {plans.map((plan) => (
            <article key={plan.id} className={cx('mk-plan-card', plan.featured && 'is-featured')}>
              {plan.featured && (
                <Seal size="sm" className="mk-plan-seal">
                  推荐
                </Seal>
              )}
              <div className="mk-plan-name">{plan.name}</div>
              <p className="mk-plan-tagline">{plan.tagline}</p>
              <div className="mk-plan-price">
                <strong className="num">{plan.price}</strong>
                {plan.priceUnit && <span>{plan.priceUnit}</span>}
              </div>
              <p className="mk-plan-note">{plan.priceNote}</p>
              {plan.earlyBird && <p className="mk-plan-early">{plan.earlyBird}</p>}
              <div className="mk-plan-rule" aria-hidden />
              <ul className="mk-plan-feats">
                {plan.features.map((f) => (
                  <li key={f.text} className={cx(!f.included && 'is-off')}>
                    {f.included ? <Check size={15} aria-hidden /> : <Minus size={15} aria-hidden />}
                    <span>{f.text}</span>
                  </li>
                ))}
              </ul>
              <div className="mk-plan-cta">
                {plan.ctaType === 'start' ? (
                  <Link
                    to={entryHref}
                    className={cx('btn btn-block', plan.featured ? 'btn-primary' : 'btn-ink')}
                  >
                    {plan.cta}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className={cx('btn btn-block', plan.featured ? 'btn-primary' : 'btn-secondary')}
                    onClick={() => {
                      setWlPlan('pro');
                      setWlOpen(true);
                    }}
                  >
                    {plan.cta}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>

        <p className="mk-pricing-fine">{PRICING_NOTE}</p>
        <div className="mk-pricing-more">
          <Link to="/pricing" className="btn-link">
            查看四档方案对比与候补登记 <ArrowRight aria-hidden />
          </Link>
        </div>
      </div>

      <WaitlistModal open={wlOpen} onClose={() => setWlOpen(false)} initialPlan={wlPlan} />
    </section>
  );
}

/* ---------------- ⑩ FAQ ---------------- */
function FaqSection() {
  return (
    <section id="faq" className="mk-section mk-faq" aria-labelledby="mk-faq-title">
      <div className="container mk-faq-inner">
        <SectionHead
          eyebrow="常见问题"
          title={<span id="mk-faq-title">签约前常见问题。</span>}
          sub="如需进一步说明，登录后可通过「意见反馈」提交，签衡将及时回复。"
          align="center"
        />
        <Accordion items={LANDING_FAQ} defaultOpen={0} idPrefix="mk-faq" />
      </div>
    </section>
  );
}

/* ---------------- 落地页 ---------------- */
export function LandingPage() {
  const entryHref = useEntryHref();
  usePageTitle('签衡 QianHeng — 签约之前，先看清每一项风险');
  useHashScroll();

  return (
    <div className="mk-landing">
      {/* ① Hero + 快检 */}
      <section className="mk-hero" aria-labelledby="mk-hero-title">
        <div className="container">
          <div className="mk-hero-grid">
            <div className="mk-hero-copy">
              <span className="eyebrow mk-hero-eyebrow">
                签约前体检 · 租房 / 劳动 / 自由职业 / 预付式
              </span>
              <h1 className="mk-hero-title" id="mk-hero-title">
                签约之前，先看清
                <span className="mk-hero-mark">
                  <mark>每一项风险</mark>
                  <svg
                    className="mk-hero-underline"
                    viewBox="0 0 220 14"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M3 9.5C38 4.5 82 3 118 6.2c31 2.8 64 1.2 99-2.4"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                。
              </h1>
              <p className="mk-hero-lead">
                上传租房、劳动、自由职业或预付式合同，约 3 分钟生成逐条风险体检报告：风险所在、潜在后果、法律依据、修订文本与协商要点。
                <strong>签衡提供条款分析，签约决策由您作出。</strong>
              </p>
              <div className="mk-hero-actions">
                <Link to={entryHref} className="btn btn-primary btn-lg mk-hero-cta">
                  免费体检合同
                  <ArrowRight aria-hidden />
                </Link>
                <a href="#sample" className="btn btn-secondary btn-lg">
                  查看示例报告 →
                </a>
              </div>
              <ul className="mk-hero-fine" aria-label="使用说明">
                <li>
                  <Check size={14} aria-hidden />
                  支持示例合同体验
                </li>
                <li>
                  <Check size={14} aria-hidden />
                  仅本人可见
                </li>
                <li>
                  <Check size={14} aria-hidden />
                  可随时删除
                </li>
              </ul>
            </div>

            <HeroReportCard />
          </div>

          <QuickCheck />
        </div>
      </section>

      {/* ③ 信任数字条 */}
      <TrustBar />

      {/* ④ 痛点 */}
      <PainSection />

      {/* ⑤ 三步流程 */}
      <StepsSection />

      {/* ⑥ 核心能力 */}
      <CapabilitiesSection />

      {/* ⑦ 示例报告预览 */}
      <SampleSection />

      {/* ⑧ 条款库预览 */}
      <LibraryPreviewSection />

      {/* ⑨ 价格 */}
      <PricingPreview />

      {/* ⑩ FAQ */}
      <FaqSection />

      {/* ⑪ 底部 CTA */}
      <CtaBand />
    </div>
  );
}
