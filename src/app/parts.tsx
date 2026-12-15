import {
  useEffect,
  useId,
  useState,
  type CSSProperties,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import { Eye, EyeOff, Lock, Send } from 'lucide-react';
import type { FeedbackRequest, Grade } from '../../shared/types';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { cx, gradeColor } from '../lib/format';
import { useToast } from '../lib/toast';
import { Spinner } from '../components/ui';

/* ---------------- 通用小工具 ---------------- */

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/** 注册 / 改密共用：8–72 位，至少包含字母与数字 */
export function passwordIssue(pw: string): string | null {
  if (pw.length < 8) return '密码至少需要 8 位字符。';
  if (pw.length > 72) return '密码不能超过 72 位字符。';
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return '密码需要同时包含字母和数字。';
  return null;
}

export function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { score: 0, label: '' };
  let variety = 0;
  if (/[a-z]/.test(pw)) variety += 1;
  if (/[A-Z]/.test(pw)) variety += 1;
  if (/\d/.test(pw)) variety += 1;
  if (/[^A-Za-z0-9]/.test(pw)) variety += 1;
  let score: 1 | 2 | 3 = 1;
  if (pw.length >= 10 && variety >= 2) score = 2;
  if (pw.length >= 10 && variety >= 3) score = 3;
  if (pw.length >= 14 && variety >= 3) score = 3;
  const label = score === 1 ? '强度一般' : score === 2 ? '强度良好' : '强度很强';
  return { score, label };
}

/** 仅允许站内以单个 / 开头的相对路径 */
export function safeNext(raw: string | null | undefined): string {
  if (!raw) return '/app';
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  const v = decoded.trim();
  if (!v.startsWith('/') || v.startsWith('//') || v.startsWith('/\\')) return '/app';
  if (v.includes('\\') || v.startsWith('/login')) return '/app';
  return v;
}

/* ---------------- 骨架块 ---------------- */
export function Skeleton({
  w,
  h = 14,
  r,
  className,
  style,
}: {
  w?: number | string;
  h?: number | string;
  r?: number | string;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={cx('skeleton ap-skel', className)}
      style={{ display: 'block', width: w ?? '100%', height: h, borderRadius: r, ...style }}
      aria-hidden
    />
  );
}

/* ---------------- 紧凑评分环 ---------------- */
export function MiniScore({
  score,
  grade,
  size = 88,
  label = '安全分',
}: {
  score: number;
  grade: Grade;
  size?: number;
  label?: string;
}) {
  const [shown, setShown] = useState(0);
  const safe = Math.max(0, Math.min(100, Math.round(score)));
  const color = gradeColor(grade);
  const r = 42;
  const c = 2 * Math.PI * r;

  useEffect(() => {
    const t = window.setTimeout(() => setShown(safe), 60);
    return () => window.clearTimeout(t);
  }, [safe]);

  return (
    <div
      className="ap-miniscore"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`合同安全分 ${safe} 分（满分 100），${grade} 级`}
    >
      <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--line)" strokeWidth="6.5" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * shown) / 100}
          transform="rotate(-90 50 50)"
          style={{ transition: 'stroke-dashoffset 1s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="ap-miniscore-inner">
        <span className="ap-miniscore-num num" style={{ color: 'var(--ink)' }}>
          {safe}
        </span>
        <span className="ap-miniscore-label">{label}</span>
      </div>
    </div>
  );
}

/* ---------------- 密码输入框（带显示/隐藏） ---------------- */
type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  invalid?: boolean;
  leadingIcon?: boolean;
  wrapClassName?: string;
};

export function PasswordInput({
  invalid,
  leadingIcon = true,
  wrapClassName,
  className,
  id,
  disabled,
  ...rest
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={cx('input-wrap', wrapClassName)}>
      {leadingIcon && <Lock className="input-icon" aria-hidden />}
      <input
        {...rest}
        id={id}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cx('input', leadingIcon && 'ap-input-with-icon', 'ap-input-with-trailing', invalid && 'error', className)}
        aria-invalid={invalid || undefined}
      />
      <button
        type="button"
        className="input-trailing ap-eye-btn"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? '隐藏密码' : '显示密码'}
        aria-pressed={visible}
        title={visible ? '隐藏密码' : '显示密码'}
        disabled={disabled}
        tabIndex={-1}
      >
        {visible ? <EyeOff size={17} aria-hidden /> : <Eye size={17} aria-hidden />}
      </button>
    </div>
  );
}

/* ---------------- 设置页分区卡片 ---------------- */
export function SectionCard({
  icon,
  title,
  sub,
  children,
  className,
  tone,
  id,
}: {
  icon?: ReactNode;
  title: string;
  sub?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: 'danger';
  id?: string;
}) {
  const titleId = useId();
  return (
    <section id={id} className={cx('card ap-section', tone === 'danger' && 'ap-section-danger', className)} aria-labelledby={titleId}>
      <header className="ap-section-head">
        {icon && <span className="ap-section-icon" aria-hidden>{icon}</span>}
        <div className="ap-section-heading">
          <h2 className="ap-section-title" id={titleId}>{title}</h2>
          {sub && <p className="ap-section-sub">{sub}</p>}
        </div>
      </header>
      <div className="ap-section-body">{children}</div>
    </section>
  );
}

/* ---------------- 意见反馈表单（外壳弹窗与设置页共用） ---------------- */
const FEEDBACK_CATEGORIES: Array<{ value: FeedbackRequest['category']; label: string }> = [
  { value: 'idea', label: '功能建议' },
  { value: 'bug', label: '问题反馈' },
  { value: 'content', label: '内容纠错' },
  { value: 'other', label: '其他' },
];

export function FeedbackForm({
  accountEmail,
  onSuccess,
  compact = false,
  submitLabel = '提交反馈',
}: {
  accountEmail?: string;
  onSuccess?: () => void;
  compact?: boolean;
  submitLabel?: string;
}) {
  const toast = useToast();
  const uid = useId();
  const [category, setCategory] = useState<FeedbackRequest['category']>('idea');
  const [content, setContent] = useState('');
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const len = content.trim().length;
  const contentError = len === 0 ? '请填写反馈内容。' : len < 5 ? '反馈内容至少 5 个字，请补充具体描述。' : len > 1000 ? '反馈内容不能超过 1000 字。' : null;
  const emailError = email.trim() && !isValidEmail(email) ? '邮箱格式不正确，请检查或留空。' : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (contentError || emailError) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.sendFeedback({
        category,
        content: content.trim(),
        email: email.trim() ? email.trim() : undefined,
      });
      toast.success('反馈已收到，感谢您对签衡的支持。');
      setContent('');
      setEmail('');
      setTouched(false);
      setCategory('idea');
      onSuccess?.();
    } catch (err) {
      const msg = err instanceof ApiError && err.code === 'RATE_LIMITED' ? '提交太频繁了，请稍后再试。' : getErrorMessage(err);
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form className={cx('ap-feedback', compact && 'is-compact')} onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label className="label" htmlFor={`${uid}-cat`}>反馈类别</label>
        <select
          id={`${uid}-cat`}
          className="select"
          value={category}
          onChange={(e) => setCategory(e.target.value as FeedbackRequest['category'])}
          disabled={submitting}
        >
          {FEEDBACK_CATEGORIES.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>
      </div>

      <div className="field">
        <label className="label" htmlFor={`${uid}-content`}>
          反馈内容
          <span className={cx('ap-count', len > 1000 && 'is-danger', len > 0 && len < 5 && 'is-warn')}>
            {len} / 1000
          </span>
        </label>
        <textarea
          id={`${uid}-content`}
          className={cx('textarea', touched && contentError && 'error')}
          rows={compact ? 4 : 5}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onBlur={() => setTouched(true)}
          placeholder="遇到了什么问题，或希望签衡增加什么功能？请尽量描述具体场景（5–1000 字）。"
          maxLength={1200}
          disabled={submitting}
          aria-invalid={(touched && !!contentError) || undefined}
          aria-describedby={touched && contentError ? `${uid}-content-err` : undefined}
        />
        {touched && contentError && (
          <p className="field-error" id={`${uid}-content-err`} role="alert">{contentError}</p>
        )}
      </div>

      <div className="field">
        <label className="label" htmlFor={`${uid}-email`}>
          联系邮箱 <span className="optional">选填</span>
        </label>
        <input
          id={`${uid}-email`}
          type="email"
          className={cx('input', emailError && 'error')}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={accountEmail ? `留空则使用账户邮箱 ${accountEmail}` : 'name@example.com（用于接收回复）'}
          autoComplete="email"
          maxLength={120}
          disabled={submitting}
          aria-invalid={!!emailError || undefined}
        />
        {emailError && <p className="field-error" role="alert">{emailError}</p>}
      </div>

      {error && (
        <div className="notice danger" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className="ap-form-actions">
        <button type="submit" className="btn btn-ink" disabled={submitting}>
          {submitting ? <Spinner light /> : <Send size={16} aria-hidden />}
          {submitting ? '正在提交…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
