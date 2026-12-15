import { useId } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Info,
  LoaderCircle,
  MessageCircle,
  PenLine,
  Scale,
} from 'lucide-react';
import type { Finding, FindingStatus } from '../../shared/types';
import { FINDING_STATUSES, FINDING_STATUS_LABEL } from '../../shared/types';
import { CopyButton, LegalBasisList, SeverityBadge } from '../components/ui';
import { cx, formatCompactMoney, formatMoney } from '../lib/format';
import { EXPOSURE_NOTE } from './helpers';

export interface RiskCardProps {
  finding: Finding;
  /** 在 review.findings 中的原始序号（从 1 开始） */
  index: number;
  expanded: boolean;
  onToggle: () => void;
  onStatusChange: (status: FindingStatus) => void;
  pendingStatus?: FindingStatus | null;
}

export function RiskCard({
  finding,
  index,
  expanded,
  onToggle,
  onStatusChange,
  pendingStatus = null,
}: RiskCardProps) {
  const bodyId = useId();
  const f = finding;
  const busy = !!pendingStatus;
  const confidencePct = Math.round((Number.isFinite(f.confidence) ? f.confidence : 1) * 100);
  const showConfidence = Number.isFinite(f.confidence) && f.confidence > 0 && f.confidence < 0.9;

  return (
    <article
      className={cx('rp-risk', `rp-risk-${f.severity}`, `is-st-${f.status}`, expanded && 'is-expanded')}
      aria-label={`风险 ${index}：${f.title}`}
    >
      <button
        type="button"
        className="rp-risk-head"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={bodyId}
      >
        <span className="rp-risk-no num" aria-hidden>
          {String(index).padStart(2, '0')}
        </span>
        <span className="rp-risk-main">
          <span className="rp-risk-title-row">
            <SeverityBadge severity={f.severity} />
            <span className="rp-risk-title serif">{f.title}</span>
          </span>
          <span className="rp-risk-meta">
            {f.clauseRef && <span className="rp-clause-tag">{f.clauseRef}</span>}
            <span className={`rp-status rp-status-${f.status}`}>
              <span className={`status-dot ${f.status}`} aria-hidden />
              {FINDING_STATUS_LABEL[f.status] || '待处理'}
            </span>
            {f.estimatedLoss > 0 && (
              <span className="rp-risk-loss num">预计敞口 {formatCompactMoney(f.estimatedLoss)}</span>
            )}
            {showConfidence && <span className="rp-risk-conf num">规则匹配度 {confidencePct}%</span>}
          </span>
        </span>
        <span className="rp-risk-chev" aria-hidden>
          {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </span>
      </button>

      {expanded && (
        <div className="rp-risk-body" id={bodyId}>
          {f.quote && (
            <figure className={`rp-quote rp-quote-${f.severity}`}>
              <figcaption className="rp-quote-head">
                <span className="rp-quote-label">{f.clauseRef ? `${f.clauseRef} · 条款原文` : '合同条款原文'}</span>
                <CopyButton text={f.quote} label="复制条款" copiedLabel="已复制" className="rp-copy-btn" />
              </figcaption>
              <blockquote className="rp-quote-text serif">{f.quote}</blockquote>
            </figure>
          )}

          <div className="rp-insight-grid">
            <section className="rp-insight">
              <h4 className="rp-insight-title">
                <span className="rp-insight-ico" aria-hidden>
                  <Info size={14} />
                </span>
                风险说明
              </h4>
              <p className="rp-prose">{f.explanation}</p>
            </section>
            <section className="rp-insight rp-insight-warn">
              <h4 className="rp-insight-title">
                <span className="rp-insight-ico" aria-hidden>
                  <AlertCircle size={14} />
                </span>
                潜在后果
              </h4>
              <p className="rp-prose">{f.consequence}</p>
              {f.estimatedLoss > 0 && (
                <p className="rp-insight-note">
                  预计风险敞口约 <strong className="num">{formatMoney(f.estimatedLoss)}</strong>
                  <span>（{EXPOSURE_NOTE}）</span>
                </p>
              )}
            </section>
          </div>

          {f.legalBasis?.length > 0 && (
            <section className="rp-block">
              <h4 className="rp-block-title">
                <Scale size={14} aria-hidden /> 法律依据
              </h4>
              <LegalBasisList items={f.legalBasis} />
            </section>
          )}

          {f.suggestion && (
            <section className="rp-block">
              <h4 className="rp-block-title">
                <PenLine size={14} aria-hidden /> 修订建议
              </h4>
              <p className="rp-prose">{f.suggestion}</p>
            </section>
          )}

          {f.revisedText && (
            <div className="rp-revised">
              <div className="rp-revised-head">
                <span className="rp-revised-label">
                  <PenLine size={14} aria-hidden /> 可直接替换的条款
                </span>
                <CopyButton text={f.revisedText} label="复制修订文本" copiedLabel="已复制" className="rp-copy-btn rp-copy-jade" />
              </div>
              <p className="rp-revised-text serif">{f.revisedText}</p>
            </div>
          )}

          {f.negotiationPoint && (
            <div className="rp-talk">
              <div className="rp-revised-head">
                <span className="rp-revised-label">
                  <MessageCircle size={14} aria-hidden /> 协商要点
                </span>
                <CopyButton
                  text={f.negotiationPoint}
                  label="复制话术"
                  copiedLabel="已复制"
                  className="rp-copy-btn"
                />
              </div>
              <p className="rp-talk-text">{f.negotiationPoint}</p>
            </div>
          )}

          <footer className="rp-risk-foot">
            <span className="rp-foot-label">处理状态</span>
            <div className="rp-seg" role="group" aria-label="处理状态">
              {FINDING_STATUSES.map((s) => {
                const active = f.status === s;
                return (
                  <button
                    key={s}
                    type="button"
                    className={cx('rp-seg-btn', `rp-seg-${s}`, active && 'is-active')}
                    aria-pressed={active}
                    disabled={busy}
                    onClick={() => {
                      if (!active) onStatusChange(s);
                    }}
                  >
                    {pendingStatus === s ? (
                      <LoaderCircle size={13} className="rp-spin" aria-hidden />
                    ) : (
                      <span className={`status-dot ${s}`} aria-hidden />
                    )}
                    {FINDING_STATUS_LABEL[s]}
                  </button>
                );
              })}
            </div>
          </footer>
        </div>
      )}
    </article>
  );
}
