import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, Minus } from 'lucide-react';
import { api } from '../lib/api';
import { cx } from '../lib/format';
import {
  PLANS,
  PRICING_NOTE,
  PRICING_FAQ,
  type PlanDef,
} from '../lib/plans';
import { COMPARE_ROWS } from './content';
import {
  Accordion,
  CtaBand,
  SectionHead,
  WaitlistForm,
  scrollToId,
  useEntryHref,
  useHashScroll,
  usePageTitle,
} from './shared';

const COMPARE_GROUPS = (() => {
  const groups: Array<{ name: string; rows: typeof COMPARE_ROWS }> = [];
  for (const row of COMPARE_ROWS) {
    const last = groups[groups.length - 1];
    if (last && last.name === row.group) last.rows.push(row);
    else groups.push({ name: row.group, rows: [row] });
  }
  return groups;
})();

export function PricingPage() {
  const entryHref = useEntryHref();
  const [plan, setPlan] = useState<'pro' | 'team'>('pro');
  const [mobilePlan, setMobilePlan] = useState<PlanDef['id']>('free');

  usePageTitle('方案与价格 · 签衡 QianHeng');
  useHashScroll();

  const pickPlan = (p: 'pro' | 'team') => {
    setPlan(p);
    window.setTimeout(() => {
      scrollToId('waitlist');
      window.setTimeout(() => {
        const el = document.getElementById('mk-wl-email') as HTMLInputElement | null;
        el?.focus({ preventScroll: true });
      }, 480);
    }, 30);
  };

  const renderPlanCta = (p: PlanDef) => {
    if (p.ctaType === 'start') {
      return (
        <Link
          to={entryHref}
          className={cx('btn btn-block', p.featured ? 'btn-primary' : 'btn-ink')}
        >
          {p.cta}
        </Link>
      );
    }
    const target: 'pro' | 'team' = p.ctaType === 'waitlist-team' ? 'team' : 'pro';
    return (
      <>
        <button
          type="button"
          className={cx('btn btn-block', p.featured ? 'btn-primary' : 'btn-secondary')}
          onClick={() => pickPlan(target)}
        >
          {p.cta}
        </button>
        <p className="mk-plan-cta-note">仅登记开通通知</p>
      </>
    );
  };

  return (
    <div className="mk-pricing-page">
      <section className="mk-price-hero">
        <div className="container mk-price-hero-inner">
          <span className="eyebrow">方案与价格</span>
          <h1 className="mk-h1">首发体验期：全部功能免费开放。</h1>
          <p className="mk-lede mk-price-lede">
            以下公示正式收费方案，供您提前了解；体验期内不产生任何费用，无需绑定支付方式。
          </p>
          <ul className="mk-price-trust" aria-label="规则与服务信息">
            <li>规则版本 2026.12</li>
            <li>核验基准日 2026-12-14</li>
            <li>仅本人可见</li>
            <li>可随时导出或删除</li>
          </ul>
        </div>
      </section>

      <section className="mk-price-plans" aria-label="四档方案">
        <div className="container">
          <div className="mk-plans-grid mk-plans-grid-4">
            {PLANS.map((p) => (
              <article key={p.id} className={cx('mk-plan-card', p.featured && 'is-featured')}>
                {p.featured && (
                  <span className="mk-seal mk-seal-sm mk-plan-seal" aria-hidden="true">
                    推荐
                  </span>
                )}
                <div className="mk-plan-name">{p.name}</div>
                <p className="mk-plan-tagline">{p.tagline}</p>
                <div className="mk-plan-price">
                  <strong className="num">{p.price}</strong>
                  {p.priceUnit && <span>{p.priceUnit}</span>}
                </div>
                <p className="mk-plan-note">{p.priceNote}</p>
                {p.earlyBird && <p className="mk-plan-early">{p.earlyBird}</p>}
                <div className="mk-plan-rule" aria-hidden />
                <ul className="mk-plan-feats">
                  {p.features.map((f) => (
                    <li key={f.text} className={cx(!f.included && 'is-off')}>
                      {f.included ? (
                        <Check size={15} aria-hidden />
                      ) : (
                        <Minus size={15} aria-hidden />
                      )}
                      <span>{f.text}</span>
                    </li>
                  ))}
                </ul>
                <div className="mk-plan-cta">{renderPlanCta(p)}</div>
              </article>
            ))}
          </div>
          <p className="mk-pricing-fine">{PRICING_NOTE}</p>
        </div>
      </section>

      {/* 权益对比表 */}
      <section className="mk-band mk-band-soft mk-compare" aria-labelledby="mk-compare-title">
        <div className="container">
          <SectionHead
            eyebrow="权益对比"
            title={<span id="mk-compare-title">四档方案权益对比</span>}
            sub="以下为正式收费后的权益范围；体验期内所有登录用户（含体验账号）均可使用完整功能。"
          />

          <div className="mk-compare-desktop">
            <table className="mk-compare-table">
              <caption className="sr-only">签衡四档方案权益对比</caption>
              <thead>
                <tr>
                  <th scope="col" className="mk-compare-corner">
                    权益
                  </th>
                  {PLANS.map((p) => (
                    <th
                      key={p.id}
                      scope="col"
                      className={cx('mk-compare-plan', p.featured && 'is-featured')}
                    >
                      <span className="mk-compare-plan-name">{p.name}</span>
                      <span className="mk-compare-plan-price num">
                        {p.price}
                        {p.priceUnit}
                      </span>
                      {p.featured && <span className="mk-compare-rec">推荐</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              {COMPARE_GROUPS.map((group) => (
                <tbody key={group.name}>
                  <tr className="mk-compare-group-row">
                    <th scope="colgroup" colSpan={5}>
                      {group.name}
                    </th>
                  </tr>
                  {group.rows.map((row) => (
                    <tr key={row.label}>
                      <th scope="row">{row.label}</th>
                      <td>{row.free}</td>
                      <td>{row.single}</td>
                      <td className="is-featured">{row.pro}</td>
                      <td>{row.team}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>

          <div className="mk-compare-mobile">
            <div className="mk-compare-tabs" role="tablist" aria-label="选择方案查看权益">
              {PLANS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={mobilePlan === p.id}
                  className={cx('mk-compare-tab', mobilePlan === p.id && 'is-active', p.featured && 'is-featured')}
                  onClick={() => setMobilePlan(p.id)}
                >
                  {p.name}
                </button>
              ))}
            </div>
            {PLANS.filter((p) => p.id === mobilePlan).map((p) => (
              <article
                key={p.id}
                className={cx('mk-compare-card', p.featured && 'is-featured')}
              >
                <header className="mk-compare-card-head">
                  <div>
                    <h3>{p.name}</h3>
                    <p>{p.tagline}</p>
                  </div>
                  <div className="mk-compare-card-price num">
                    {p.price}
                    <span>{p.priceUnit}</span>
                  </div>
                </header>
                <dl className="mk-compare-card-list">
                  {COMPARE_GROUPS.map((group) => (
                    <div key={group.name} className="mk-compare-card-group">
                      <dt className="mk-compare-card-group-title">{group.name}</dt>
                      {group.rows.map((row) => (
                        <div key={row.label} className="mk-compare-card-row">
                          <dt>{row.label}</dt>
                          <dd>{row[p.id]}</dd>
                        </div>
                      ))}
                    </div>
                  ))}
                </dl>
                <div className="mk-compare-card-cta">{renderPlanCta(p)}</div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 价格 FAQ */}
      <section className="mk-section mk-price-faq" aria-labelledby="mk-price-faq-title">
        <div className="container mk-faq-inner">
          <SectionHead
            eyebrow="价格常见问题"
            title={<span id="mk-price-faq-title">价格常见问题</span>}
            sub="如需进一步说明，登录后可通过「意见反馈」提交。"
            align="center"
          />
          <Accordion items={PRICING_FAQ} defaultOpen={0} idPrefix="mk-pfaq" />
        </div>
      </section>

      {/* 候补登记 */}
      <section id="waitlist" className="mk-band mk-band-deep mk-waitlist" aria-labelledby="mk-wl-title">
        <div className="container mk-wl-grid">
          <div className="mk-wl-copy">
            <span className="eyebrow">开通候补</span>
            <h2 className="mk-h2" id="mk-wl-title">
              正式开通时，将第一时间通知您。
            </h2>
            <p className="mk-lede">
              正式收费前，Pro 与团队版开放候补登记。留下邮箱，签衡将在开通时发送通知。
            </p>
            <ul className="mk-wl-points">
              <li>
                <Check size={16} aria-hidden />
                仅用于开通通知，不发送营销信息，不向第三方提供
              </li>
              <li>
                <Check size={16} aria-hidden />
                登记不产生任何费用
              </li>
              <li>
                <Check size={16} aria-hidden />
                重复登记仍会成功，不会产生多条记录
              </li>
              <li>
                <Check size={16} aria-hidden />
                如需更换档位或邮箱，重新登记即可
              </li>
            </ul>
          </div>

          <div className="mk-wl-card">
            <h3 className="mk-wl-card-title">登记候补</h3>
            <p className="mk-wl-card-sub">本登记为正式收费计划的意向登记，不涉及付款。</p>
            <WaitlistForm plan={plan} onPlanChange={setPlan} idPrefix="mk-wl" />
          </div>
        </div>
      </section>

      <CtaBand
        title="免费体检合同，按需选择服务。"
        sub="体验期内全部功能免费。提交合同，约 3 分钟获得逐条风险体检报告与协商要点。"
        primaryLabel="免费体检合同"
        secondary={{ label: '查看报告样例', to: '/#sample' }}
      />
    </div>
  );
}
