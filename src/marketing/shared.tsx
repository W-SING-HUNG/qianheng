import {
  useEffect,
  useId,
  useRef,
  useState,
  type DependencyList,
  type ReactNode,
} from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Info,
  Minus,
  Plus,
  Scale,
} from 'lucide-react';
import { api, getErrorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { cx } from '../lib/format';
import { Modal } from '../components/ui';
import { lawShort } from './content';

export const BASE_TITLE = '签衡 QianHeng — 签约之前，先看清每一项风险';

/* ---------------- 入口链接：已登录去体检向导，未登录去登录页 ---------------- */
export function useEntryHref(): string {
  const { user } = useAuth();
  return user ? '/app/new' : '/login?next=/app/new';
}

/* ---------------- 页面标题 ---------------- */
export function usePageTitle(title?: string | null) {
  useEffect(() => {
    if (!title) return;
    document.title = title;
    return () => {
      document.title = BASE_TITLE;
    };
  }, [title]);
}

/* ---------------- 锚点滚动（支持 SPA 跳转到 /#how、/pricing#waitlist） ---------------- */
export function scrollToId(id: string, behavior?: ScrollBehavior) {
  const el = document.getElementById(id);
  if (!el) return false;
  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: behavior ?? (reduce ? 'auto' : 'smooth'), block: 'start' });
  return true;
}

export function useHashScroll(deps: DependencyList = []) {
  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const id = decodeURIComponent(hash.slice(1));
    const t = window.setTimeout(() => {
      scrollToId(id);
    }, 80);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hash, pathname, ...deps]);
}

/* ---------------- 朱砂方章 ---------------- */
export function Seal({
  children,
  size = 'md',
  className,
  tone = 'cinnabar',
}: {
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  tone?: 'cinnabar' | 'jade' | 'ink';
}) {
  return (
    <span
      className={cx('mk-seal', `mk-seal-${size}`, tone !== 'cinnabar' && `mk-seal-${tone}`, className)}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

/* ---------------- 区块标题 ---------------- */
export function SectionHead({
  eyebrow,
  title,
  sub,
  align = 'left',
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  sub?: ReactNode;
  align?: 'left' | 'center';
  className?: string;
}) {
  return (
    <div className={cx('mk-sec-head', align === 'center' && 'is-center', className)}>
      {eyebrow && <span className="eyebrow">{eyebrow}</span>}
      <h2 className="mk-h2">{title}</h2>
      {sub && <p className="mk-sec-sub">{sub}</p>}
    </div>
  );
}

/* ---------------- 法条胶囊 ---------------- */
export interface LawRef {
  law: string;
  article?: string;
  effective?: string;
}

export function LawChips({
  items,
  withDate = false,
  className,
}: {
  items: LawRef[];
  withDate?: boolean;
  className?: string;
}) {
  if (!items?.length) return null;
  return (
    <ul className={cx('mk-law-chips', className)}>
      {items.map((b, i) => (
        <li key={i} className="mk-law-chip">
          <Scale size={13} aria-hidden />
          <span>{lawShort(b)}</span>
          {withDate && b.effective && <em>{b.effective}</em>}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- 手风琴（一次只展开一项） ---------------- */
export function Accordion({
  items,
  defaultOpen = 0,
  idPrefix,
}: {
  items: Array<{ q: string; a: string }>;
  defaultOpen?: number;
  idPrefix: string;
}) {
  const [open, setOpen] = useState<number>(defaultOpen);
  return (
    <div className="mk-acc">
      {items.map((it, i) => {
        const isOpen = open === i;
        const btnId = `${idPrefix}-q-${i}`;
        const panelId = `${idPrefix}-a-${i}`;
        return (
          <div key={it.q} className={cx('mk-acc-item', isOpen && 'is-open')}>
            <h3 className="mk-acc-h">
              <button
                type="button"
                id={btnId}
                className="mk-acc-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? -1 : i)}
              >
                <span className="mk-acc-q">{it.q}</span>
                <span className="mk-acc-icon" aria-hidden>
                  {isOpen ? <Minus size={18} /> : <Plus size={18} />}
                </span>
              </button>
            </h3>
            <div
              id={panelId}
              role="region"
              aria-labelledby={btnId}
              className="mk-acc-panel"
              hidden={!isOpen}
            >
              <p>{it.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- 底部转化带 ---------------- */
export function CtaBand({
  title = '签约之前，先看清每一项风险。',
  sub = '提交合同，约 3 分钟获得逐条风险体检报告，含法律依据、修订建议与协商要点。支持示例合同体验，仅本人可见，可随时删除。',
  primaryLabel = '免费体检合同',
  secondary,
}: {
  title?: ReactNode;
  sub?: ReactNode;
  primaryLabel?: string;
  secondary?: { label: string; to: string };
}) {
  const entryHref = useEntryHref();
  return (
    <section className="mk-cta-section" aria-label="开始体检">
      <div className="container">
        <div className="mk-cta-card">
          <div className="mk-cta-copy">
            <span className="eyebrow">开始使用</span>
            <h2 className="mk-h2">{title}</h2>
            <p className="mk-cta-sub">{sub}</p>
            <div className="mk-cta-actions">
              <Link to={entryHref} className="btn btn-primary btn-lg">
                {primaryLabel}
                <ArrowRight aria-hidden />
              </Link>
              {secondary && (
                <Link to={secondary.to} className="btn btn-secondary btn-lg">
                  {secondary.label}
                </Link>
              )}
            </div>
            <p className="mk-cta-fine">规则版本 2026.12 · 核验基准日 2026-12-14</p>
          </div>
          <div className="mk-cta-seal-wrap" aria-hidden="true">
            <Seal size="lg" className="mk-cta-seal">
              签衡
            </Seal>
            <span className="mk-cta-seal-note">逐条审查 · 有据可依</span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------------- 候补登记表单 ---------------- */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLAN_OPTIONS: Array<{ value: 'pro' | 'team'; label: string; hint: string }> = [
  { value: 'pro', label: '签衡 Pro', hint: '¥199 / 年 · 每月 5 份完整体检' },
  { value: 'team', label: '团队版', hint: '¥499 / 年 · 5 席位' },
];

export function WaitlistForm({
  plan,
  onPlanChange,
  idPrefix,
}: {
  plan: 'pro' | 'team';
  onPlanChange: (plan: 'pro' | 'team') => void;
  idPrefix: string;
}) {
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [noteErr, setNoteErr] = useState('');
  const [submitErr, setSubmitErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [doneEmail, setDoneEmail] = useState('');
  const [donePlan, setDonePlan] = useState<'pro' | 'team'>(plan);
  const emailRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const planLabel = (p: 'pro' | 'team') => (p === 'pro' ? '签衡 Pro · ¥199/年' : '团队版 · ¥499/年（5 席位）');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const em = email.trim();
    let ok = true;
    if (!em) {
      setEmailErr('请填写邮箱，以便接收开通通知。');
      ok = false;
    } else if (em.length > 120 || !EMAIL_RE.test(em)) {
      setEmailErr('邮箱格式不正确，请检查（示例：name@example.com）。');
      ok = false;
    } else {
      setEmailErr('');
    }
    if (note.length > 200) {
      setNoteErr('备注最多 200 字，请精简后重试。');
      ok = false;
    } else {
      setNoteErr('');
    }
    if (!ok) return;
    setLoading(true);
    setSubmitErr('');
    try {
      await api.joinWaitlist({ email: em, plan, note: note.trim() || undefined });
      setDoneEmail(em);
      setDonePlan(plan);
      setDone(true);
      window.setTimeout(() => receiptRef.current?.focus?.(), 60);
    } catch (err) {
      setSubmitErr(getErrorMessage(err) || '登记失败，请稍后重试。');
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div
        className="mk-wl-receipt"
        role="status"
        aria-live="polite"
        tabIndex={-1}
        ref={receiptRef}
      >
        <div className="mk-wl-receipt-icon" aria-hidden>
          <CheckCircle2 size={30} />
        </div>
        <h3 className="mk-wl-receipt-title">登记成功，开通时将第一时间通知您</h3>
        <p className="mk-wl-receipt-sub">
          候补登记仅用于接收正式收费开通通知，不产生任何费用。
        </p>
        <dl className="mk-wl-receipt-meta">
          <div>
            <dt>意向档位</dt>
            <dd>{planLabel(donePlan)}</dd>
          </div>
          <div>
            <dt>通知邮箱</dt>
            <dd className="mk-break">{doneEmail}</dd>
          </div>
        </dl>
        <div className="mk-wl-receipt-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setDone(false);
              setSubmitErr('');
              window.setTimeout(() => emailRef.current?.focus?.(), 60);
            }}
          >
            修改信息或换一个邮箱
          </button>
          <span className="mk-wl-receipt-fine">重复登记不会产生多条记录</span>
        </div>
      </div>
    );
  }

  return (
    <form className="mk-wl-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="mk-wl-fieldset">
        <legend className="label">意向档位</legend>
        <div className="mk-wl-plans" role="radiogroup" aria-label="意向档位">
          {PLAN_OPTIONS.map((opt) => {
            const active = plan === opt.value;
            const rid = `${idPrefix}-plan-${opt.value}`;
            return (
              <label
                key={opt.value}
                htmlFor={rid}
                className={cx('mk-wl-plan', active && 'is-active')}
              >
                <input
                  id={rid}
                  type="radio"
                  name={`${idPrefix}-plan`}
                  value={opt.value}
                  checked={active}
                  onChange={() => onPlanChange(opt.value)}
                />
                <span className="mk-wl-plan-radio" aria-hidden />
                <span className="mk-wl-plan-text">
                  <strong>{opt.label}</strong>
                  <span>{opt.hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="field">
        <label className="label" htmlFor={`${idPrefix}-email`}>
          通知邮箱
          <span className="optional">必填</span>
        </label>
        <input
          id={`${idPrefix}-email`}
          ref={emailRef}
          className={cx('input', emailErr && 'error')}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="name@example.com"
          maxLength={120}
          value={email}
          aria-invalid={emailErr ? true : undefined}
          aria-describedby={emailErr ? `${idPrefix}-email-err` : undefined}
          onChange={(e) => {
            setEmail(e.target.value);
            if (emailErr) setEmailErr('');
          }}
        />
        {emailErr && (
          <p className="field-error" id={`${idPrefix}-email-err`} role="alert">
            {emailErr}
          </p>
        )}
      </div>

      <div className="field">
        <label className="label" htmlFor={`${idPrefix}-note`}>
          备注
          <span className="optional">选填 · 最多 200 字</span>
        </label>
        <textarea
          id={`${idPrefix}-note`}
          className={cx('textarea mk-wl-note', noteErr && 'error')}
          placeholder="例如：您最常签署的合同类型、希望优先支持的功能"
          rows={3}
          maxLength={200}
          value={note}
          aria-invalid={noteErr ? true : undefined}
          aria-describedby={noteErr ? `${idPrefix}-note-err` : undefined}
          onChange={(e) => {
            setNote(e.target.value);
            if (noteErr) setNoteErr('');
          }}
        />
        <div className="mk-field-foot">
          {noteErr ? (
            <p className="field-error" id={`${idPrefix}-note-err`} role="alert">
              {noteErr}
            </p>
          ) : (
            <span className="field-hint">只用于了解使用场景，不会公开。</span>
          )}
          <span className={cx('mk-count', note.length >= 200 && 'is-over')}>
            {note.length}/200
          </span>
        </div>
      </div>

      {submitErr && (
        <div className="notice danger mk-wl-error" role="alert">
          <Info size={16} aria-hidden />
          <span>{submitErr}</span>
        </div>
      )}

      <div className="mk-wl-submit">
        <button type="submit" className="btn btn-ink" disabled={loading}>
          {loading ? (
            <>
              <span className="spinner light" aria-hidden />
              正在登记…
            </>
          ) : (
            '登记候补'
          )}
        </button>
        <p className="field-hint">
          登记不产生费用；正式收费开通前将提前通知。
        </p>
      </div>
    </form>
  );
}

/* ---------------- 候补弹窗（落地页复用） ---------------- */
export function WaitlistModal({
  open,
  onClose,
  initialPlan = 'pro',
}: {
  open: boolean;
  onClose: () => void;
  initialPlan?: 'pro' | 'team';
}) {
  const [plan, setPlan] = useState<'pro' | 'team'>(initialPlan);
  const uid = useId().replace(/:/g, '');

  useEffect(() => {
    if (open) setPlan(initialPlan);
  }, [open, initialPlan]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="登记开通候补"
      subtitle="正式收费开通时，将通过邮件通知您。当前登记不产生任何费用。"
    >
      <WaitlistForm plan={plan} onPlanChange={setPlan} idPrefix={`mk-wl-modal-${uid}`} />
    </Modal>
  );
}
