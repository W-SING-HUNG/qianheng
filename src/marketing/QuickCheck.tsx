import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lock,
  RotateCcw,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { QuickCheckMatch, QuickCheckResponse } from '../../shared/types';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { cx } from '../lib/format';
import { SeverityBadge } from '../components/ui';
import { QUICK_DEFAULT_TEXT, QUICK_PRESETS, type QuickPreset } from './content';
import { LawChips, useEntryHref } from './shared';

function friendlyError(err: unknown): string {
  if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
    return '网络连接失败，请检查网络后重试。';
  }
  return getErrorMessage(err) || '检测失败，请稍后重试。';
}

/* ---------------- 命中结果卡片（落地页与详情页共用） ---------------- */
export function QuickMatches({ matches }: { matches: QuickCheckMatch[] }) {
  return (
    <div className="mk-qc-matches">
      {matches.map((m) => (
        <article key={m.ruleId} className={cx('mk-qc-match', `sev-${m.severity}`)}>
          <div className="mk-qc-match-head">
            <SeverityBadge severity={m.severity} />
            <span className="tag">{m.category}</span>
            <h4 className="mk-qc-match-title">{m.title}</h4>
          </div>
          <p className="mk-qc-expl">{m.explanation}</p>
          <div className="mk-qc-suggest">
            <span className="mk-qc-label">修订建议</span>
            <p>{m.suggestion}</p>
          </div>
          {m.legalBasis?.length > 0 && (
            <div className="mk-qc-laws">
              <span className="mk-qc-label">法律依据</span>
              <LawChips items={m.legalBasis} />
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

/* ---------------- 落地页：完整快检卡片 ---------------- */
export function QuickCheck({
  defaultText = QUICK_DEFAULT_TEXT,
  presets = QUICK_PRESETS,
  heading = '条款风险快速检测',
}: {
  defaultText?: string;
  presets?: QuickPreset[];
  heading?: string;
}) {
  const entryHref = useEntryHref();
  const [text, setText] = useState(defaultText);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QuickCheckResponse | null>(null);
  const [error, setError] = useState('');
  const seqRef = useRef(0);
  const resultRef = useRef<HTMLDivElement>(null);

  const runCheck = async () => {
    const value = text.trim();
    if (!value) {
      setError('请输入需要检测的条款内容。');
      setResult(null);
      return;
    }
    if (value.length > 800) {
      setError('单次检测上限为 800 字，请删减后重试；整份合同请使用合同体检。');
      setResult(null);
      return;
    }
    const seq = ++seqRef.current;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.quickCheck(value);
      if (seq !== seqRef.current) return;
      setResult(res);
      window.setTimeout(() => {
        resultRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 60);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(friendlyError(err));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  };

  const pickPreset = (p: QuickPreset) => {
    seqRef.current += 1;
    setText(p.text);
    setResult(null);
    setError('');
    setLoading(false);
  };

  const count = text.length;
  const activePreset = presets.find((p) => p.text === text)?.label;

  return (
    <section className="mk-qc" id="quick-check" aria-labelledby="mk-qc-title">
      <div className="mk-qc-head">
        <div>
          <span className="mk-qc-kicker">
            <Zap size={14} aria-hidden />
            条款快检
          </span>
          <h2 className="mk-qc-title" id="mk-qc-title">
            {heading}
          </h2>
        </div>
        <p className="mk-qc-note">
          <Lock size={13} aria-hidden />
          无需登录 · 即时出结果 · 最多 800 字
        </p>
      </div>

      <form
        className="mk-qc-form"
        onSubmit={(e) => {
          e.preventDefault();
          void runCheck();
        }}
      >
        {presets.length > 0 && (
          <div className="mk-qc-presets" role="group" aria-label="常见场景示例">
            <span className="mk-qc-presets-label">常见场景</span>
            {presets.map((p) => (
              <button
                key={p.label}
                type="button"
                className={cx('chip mk-qc-preset', activePreset === p.label && 'active')}
                aria-pressed={activePreset === p.label}
                onClick={() => pickPreset(p)}
              >
                {p.label}
              </button>
            ))}
          </div>
        )}

        <div className="mk-qc-editor">
          <label htmlFor="mk-qc-text" className="sr-only">
            粘贴或输入待检测条款
          </label>
          <textarea
            id="mk-qc-text"
            className="textarea mk-qc-textarea"
            value={text}
            maxLength={800}
            rows={3}
            placeholder="粘贴需要检测的合同条款（最多 800 字）"
            aria-describedby="mk-qc-count mk-qc-fine"
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError('');
            }}
          />
          <div className="mk-qc-editor-foot">
            <span className="mk-qc-editor-hint">仅检测当前输入的片段，不保存内容。</span>
            <span
              id="mk-qc-count"
              className={cx('mk-count num', count >= 800 && 'is-over')}
              aria-live="off"
            >
              {count}/800
            </span>
          </div>
        </div>

        <div className="mk-qc-actions">
          <button type="submit" className="btn btn-primary mk-qc-submit" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner light" aria-hidden />
                正在比对规则库…
              </>
            ) : (
              <>
                <Zap aria-hidden />
                快速检测
              </>
            )}
          </button>
          <p className="mk-qc-fine" id="mk-qc-fine">
            <Lock size={12} aria-hidden />
            检测过程不保存内容 · 规则版本 2026.12
          </p>
        </div>
      </form>

      <div className="mk-qc-result" aria-live="polite" ref={resultRef}>
        {loading && (
          <div className="mk-qc-loading" role="status">
            <span className="spinner" aria-hidden />
            <span>正在比对规则库…</span>
          </div>
        )}

        {!loading && error && (
          <div className="notice danger mk-qc-error" role="alert">
            <AlertCircle size={16} aria-hidden />
            <div className="mk-qc-error-body">
              <span>{error}</span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void runCheck()}>
                <RotateCcw aria-hidden />
                重试
              </button>
            </div>
          </div>
        )}

        {!loading && !error && result && result.count === 0 && (
          <div className="mk-qc-none">
            <div className="mk-qc-none-icon" aria-hidden>
              <ShieldCheck size={26} />
            </div>
            <div className="mk-qc-none-body">
              <h3>未命中当前规则库的风险规则</h3>
              <p>
                {result.summary ||
                  '当前片段未命中规则库收录的风险条款。'}
                建议结合整份合同核对缺失条款与跨条款约定。
              </p>
              <div className="mk-qc-none-actions">
                <Link to={entryHref} className="btn btn-ink">
                  体检整份合同，逐条核对
                  <ArrowRight aria-hidden />
                </Link>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && result && result.count > 0 && (
          <div className="mk-qc-hit">
            <div className="mk-qc-hit-head">
              <span className="badge badge-cinnabar mk-qc-hit-badge">发现 {result.count} 处风险</span>
              <p className="mk-qc-hit-summary">{result.summary}</p>
            </div>
            <QuickMatches matches={result.matches} />
            <div className="mk-qc-hit-foot">
              <p className="mk-qc-disclaimer">{result.statement}</p>
              <Link to={entryHref} className="btn btn-ink mk-qc-cta">
                {result.count === 1
                  ? '已发现 1 项风险，体检整份合同查看全部'
                  : `已发现 ${result.count} 项风险，体检整份合同查看全部`}
                <ArrowRight aria-hidden />
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/* ---------------- 条款详情页：就地快检 ---------------- */
export function InlineQuickCheck({ text }: { text: string }) {
  const entryHref = useEntryHref();
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QuickCheckResponse | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(true);
  const seqRef = useRef(0);

  const run = async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError('');
    try {
      const res = await api.quickCheck(text);
      if (seq !== seqRef.current) return;
      setResult(res);
      setOpen(true);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(friendlyError(err));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  };

  return (
    <section className="mk-iqc" aria-labelledby="mk-iqc-title">
      <div className="mk-iqc-head">
        <div>
          <h2 id="mk-iqc-title">使用当前条款快速检测</h2>
          <p>
            将上述条款原文与规则库直接比对，查看命中的风险规则；无需登录，不保存内容。
          </p>
        </div>
        <div className="mk-iqc-btns">
          {!result && (
            <button
              type="button"
              className="btn btn-ink"
              onClick={() => void run()}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="spinner light" aria-hidden />
                  正在比对规则库…
                </>
              ) : (
                <>
                  <Zap aria-hidden />
                  检测当前条款
                </>
              )}
            </button>
          )}
          {result && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => void run()} disabled={loading}>
                <RotateCcw aria-hidden />
                {loading ? '正在重检…' : '重新快检'}
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                aria-expanded={open}
                aria-controls="mk-iqc-panel"
                onClick={() => setOpen((v) => !v)}
              >
                {open ? (
                  <>
                    收起结果 <ChevronUp aria-hidden />
                  </>
                ) : (
                  <>
                    展开结果 <ChevronDown aria-hidden />
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="notice danger mk-qc-error" role="alert">
          <AlertCircle size={16} aria-hidden />
          <div className="mk-qc-error-body">
            <span>{error}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void run()}>
              <RotateCcw aria-hidden />
              重试
            </button>
          </div>
        </div>
      )}

      {loading && !result && (
        <div className="mk-qc-loading" role="status">
          <span className="spinner" aria-hidden />
          <span>正在比对规则库…</span>
        </div>
      )}

      {result && (
        <div id="mk-iqc-panel" className="mk-iqc-panel" hidden={!open} aria-live="polite">
          {result.count === 0 ? (
            <div className="mk-qc-none mk-qc-none-inline">
              <div className="mk-qc-none-icon" aria-hidden>
                <ShieldCheck size={24} />
              </div>
              <div className="mk-qc-none-body">
                <h3>未命中当前规则库的风险规则</h3>
                <p>
                  {result.summary || '当前片段未命中规则库收录的风险条款。'}
                  建议提交整份合同逐条核对，并检查缺失条款。
                </p>
                <div className="mk-qc-none-actions">
                  <Link to={entryHref} className="btn btn-ink">
                    体检整份合同
                    <ArrowRight aria-hidden />
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="mk-qc-hit-head">
                <span className="badge badge-cinnabar mk-qc-hit-badge">发现 {result.count} 处风险</span>
                <p className="mk-qc-hit-summary">{result.summary}</p>
              </div>
              <QuickMatches matches={result.matches} />
              <div className="mk-qc-hit-foot">
                <p className="mk-qc-disclaimer">{result.statement}</p>
                <Link to={entryHref} className="btn btn-ink mk-qc-cta">
                  体检整份合同查看全部
                  <ArrowRight aria-hidden />
                </Link>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
