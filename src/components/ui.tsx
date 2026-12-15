import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, X, Inbox, Scale } from 'lucide-react';
import type { Grade, LegalBasis, Severity } from '../../shared/types';
import { GRADE_LABEL, SEVERITY_LABEL } from '../../shared/types';
import { cx, gradeColor } from '../lib/format';

/* ---------------- Logo ---------------- */
export function Logo({
  variant = 'ink',
  compact = false,
  size = 'md',
}: {
  variant?: 'ink' | 'light';
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  return (
    <span className={cx('qh-logo', `qh-logo-${variant}`, `qh-logo-${size}`, compact && 'is-compact')}>
      <img src="/brand/logo-mark.svg" alt="" className="qh-logo-mark" aria-hidden />
      {!compact && (
        <span className="qh-logo-text">
          <span className="qh-logo-cn">签衡</span>
          <span className="qh-logo-en">QIANHENG</span>
        </span>
      )}
    </span>
  );
}

/* ---------------- Badges ---------------- */
export function SeverityBadge({ severity, count }: { severity: Severity; count?: number }) {
  return (
    <span className={`badge badge-${severity}`}>
      {SEVERITY_LABEL[severity]}
      {typeof count === 'number' ? ` ${count}` : ''}
    </span>
  );
}

export function GradeBadge({ grade }: { grade: Grade }) {
  const cls = grade === 'A' || grade === 'B' ? 'badge-jade' : grade === 'C' ? 'badge-medium' : 'badge-high';
  return (
    <span className={`badge ${cls}`}>
      {grade} 级 · {GRADE_LABEL[grade]}
    </span>
  );
}

/* ---------------- ScoreRing ---------------- */
export function ScoreRing({
  score,
  grade,
  size = 188,
  stroke = 9,
  dark = false,
  showGrade = true,
  caption,
}: {
  score: number;
  grade?: Grade;
  size?: number;
  stroke?: number;
  dark?: boolean;
  showGrade?: boolean;
  caption?: string;
}) {
  const [shown, setShown] = useState(0);
  const r = 88;
  const c = 2 * Math.PI * r;
  const safe = Math.max(0, Math.min(100, score));
  const color = grade ? gradeColor(grade) : 'var(--cinnabar)';

  useEffect(() => {
    const t = window.setTimeout(() => setShown(safe), 80);
    return () => window.clearTimeout(t);
  }, [safe]);

  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 200 200" width={size} height={size} role="img" aria-label={`合同安全分 ${score} 分（满分 100）`}>
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke={dark ? 'rgba(247,241,230,0.14)' : 'rgba(24,26,30,0.08)'}
          strokeWidth={stroke}
        />
        <circle
          cx="100"
          cy="100"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * shown) / 100}
          transform="rotate(-90 100 100)"
          style={{ transition: 'stroke-dashoffset 1.15s cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
        <circle cx="100" cy="12" r={stroke * 0.42} fill={color} opacity={0.25} />
      </svg>
      <div className="score-ring-inner">
        <div className="score-ring-num num" style={{ color: dark ? 'var(--cream)' : 'var(--ink)' }}>
          {Math.round(shown)}
        </div>
        <div className="score-ring-unit" style={{ color: dark ? 'var(--cream-muted)' : 'var(--muted)' }}>
          / 100 安全分
        </div>
        {showGrade && grade && (
          <div className="score-ring-grade" style={{ color: dark ? '#fff' : color, background: dark ? 'rgba(255,255,255,0.1)' : `${color}18` }}>
            {grade} 级 · {GRADE_LABEL[grade]}
          </div>
        )}
        {caption && <div className="score-ring-caption">{caption}</div>}
      </div>
    </div>
  );
}

/* ---------------- Modal ---------------- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'md',
  hideClose = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
  hideClose?: boolean;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocus.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const timer = window.setTimeout(() => {
      const el = panelRef.current;
      if (!el) return;
      const focusable = el.querySelector<HTMLElement>(
        'input, textarea, select, button:not(.modal-close), [href], [tabindex]:not([tabindex="-1"])',
      );
      (focusable || el).focus({ preventScroll: true });
    }, 40);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
      if (e.key === 'Tab' && panelRef.current) {
        const nodes = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])',
        );
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
      window.clearTimeout(timer);
      lastFocus.current?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cx('modal', size === 'lg' && 'modal-lg')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        ref={panelRef}
        tabIndex={-1}
      >
        {(title || !hideClose) && (
          <div className="modal-head">
            <div>
              {title && (
                <h2 className="modal-title" id={titleId}>
                  {title}
                </h2>
              )}
              {subtitle && <p className="modal-sub">{subtitle}</p>}
            </div>
            {!hideClose && (
              <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        {children}
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------------- CopyButton ---------------- */
export function CopyButton({
  text,
  label = '复制',
  copiedLabel = '已复制',
  className = 'btn btn-secondary btn-sm',
  onCopied,
}: {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
  onCopied?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const handle = async () => {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand('copy');
        ta.remove();
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      onCopied?.();
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <button type="button" className={className} onClick={handle} aria-live="polite">
      {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
      {copied ? copiedLabel : label}
    </button>
  );
}

/* ---------------- Legal basis ---------------- */
export function LegalBasisList({ items, compact = false }: { items: LegalBasis[]; compact?: boolean }) {
  if (!items?.length) return null;
  if (compact) {
    return (
      <span className="legal-inline">
        {items.map((b) => `${b.law}${b.article}`).join(' · ')}
      </span>
    );
  }
  return (
    <ul className="legal-list">
      {items.map((b, i) => (
        <li key={i} className="legal-item">
          <span className="legal-cite">
            <Scale size={13} aria-hidden />
            {b.law}
            {b.article ? ` ${b.article}` : ''}
          </span>
          <span className="legal-gist">{b.gist}</span>
          {b.effective && <span className="legal-eff">{b.effective}</span>}
        </li>
      ))}
    </ul>
  );
}

/* ---------------- Empty / loading ---------------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon || <Inbox size={24} />}</div>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action && <div style={{ marginTop: 10 }}>{action}</div>}
    </div>
  );
}

export function PageLoading({ label = '正在加载…' }: { label?: string }) {
  return (
    <div className="page-loading">
      <div className="spinner lg" />
      <span>{label}</span>
    </div>
  );
}

export function Spinner({ light = false, size = 'md' }: { light?: boolean; size?: 'md' | 'lg' }) {
  return <span className={cx('spinner', light && 'light', size === 'lg' && 'lg')} aria-hidden />;
}
