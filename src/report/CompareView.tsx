import { useMemo } from 'react';
import {
  ArrowRight,
  CircleCheck,
  GitCompare,
  Info,
  PenLine,
  Upload,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type {
  ClauseDiff,
  FindingDelta,
  FindingLite,
  MissingDelta,
  ReviewDetail,
} from '../../shared/types';
import { GRADE_LABEL } from '../../shared/types';
import { CopyButton, GradeBadge, LegalBasisList, SeverityBadge } from '../components/ui';
import { cx, formatDateTimeCN, gradeColor } from '../lib/format';
import { diffSegments, isTextChanged } from './diff';

type DeltaKind = 'resolved' | 'persisting' | 'added';

const CHANGE_LABEL: Record<DeltaKind, string> = {
  resolved: '已解决',
  persisting: '仍存在',
  added: '新增风险',
};

function deltaTitle(d: FindingDelta): string {
  return d.title || d.after?.title || d.before?.title || '风险项';
}

function deltaSeverity(d: FindingDelta) {
  return d.severity || d.after?.severity || d.before?.severity || 'medium';
}

function deltaCategory(d: FindingDelta): string {
  return d.category || d.after?.category || d.before?.category || '';
}

function DeltaQuote({
  side,
  text,
  tone = 'neutral',
}: {
  side: FindingLite | null;
  text?: string;
  tone?: 'before' | 'after' | 'neutral';
}) {
  const quote = text ?? side?.quote ?? '';
  if (!quote) return null;
  return (
    <div className={`rp-delta-quote is-${tone}`}>
      {tone !== 'neutral' && (
        <span className="rp-delta-quote-tag">{tone === 'before' ? '修改前' : '修改后'}</span>
      )}
      <p className="serif">{quote}</p>
      {side?.clauseRef && <span className="rp-delta-quote-clause">{side.clauseRef}</span>}
    </div>
  );
}

function DeltaCard({ delta, kind }: { delta: FindingDelta; kind: DeltaKind }) {
  const before = delta.before;
  const after = delta.after;
  const severity = deltaSeverity(delta);
  const clauseRef = (kind === 'resolved' ? before?.clauseRef : after?.clauseRef || before?.clauseRef) || '';
  const category = deltaCategory(delta);
  const quoteChanged = kind === 'persisting' && isTextChanged(before?.quote, after?.quote);

  return (
    <article className={`rp-delta rp-delta-${kind}`}>
      <header className="rp-delta-head">
        <div className="rp-delta-title-row">
          <SeverityBadge severity={severity} />
          <h4 className="rp-delta-title serif">{deltaTitle(delta)}</h4>
        </div>
        <div className="rp-delta-tags">
          {clauseRef && <span className="rp-clause-tag">{clauseRef}</span>}
          {category && <span className="rp-delta-cat">{category}</span>}
          <span className={`rp-delta-chip is-${kind}`}>{CHANGE_LABEL[kind]}</span>
        </div>
      </header>

      {kind === 'resolved' && (
        <>
          {before?.quote && <DeltaQuote side={before} />}
          {delta.changeNote && <p className="rp-delta-note">{delta.changeNote}</p>}
          {(before?.suggestion || before?.revisedText) && (
            <details className="rp-delta-more">
              <summary>查看原条款的改法</summary>
              <div className="rp-delta-more-body">
                {before?.suggestion && (
                  <div>
                    <span className="rp-mini-label">
                      <PenLine size={13} aria-hidden /> 原修订建议
                    </span>
                    <p className="rp-prose">{before.suggestion}</p>
                  </div>
                )}
                {before?.revisedText && (
                  <div className="rp-revised rp-revised-compact">
                    <div className="rp-revised-head">
                      <span className="rp-revised-label">
                        <PenLine size={14} aria-hidden /> 建议修订文本
                      </span>
                      <CopyButton text={before.revisedText} label="复制" className="rp-copy-btn rp-copy-jade" />
                    </div>
                    <p className="rp-revised-text serif">{before.revisedText}</p>
                  </div>
                )}
              </div>
            </details>
          )}
        </>
      )}

      {kind === 'persisting' && (
        <>
          {quoteChanged ? (
            <div className="rp-delta-quotes">
              <DeltaQuote side={before} tone="before" />
              <DeltaQuote side={after} tone="after" />
            </div>
          ) : (
            after?.quote && <DeltaQuote side={after} />
          )}
          {delta.changeNote && <p className="rp-delta-note">{delta.changeNote}</p>}
          {after?.explanation && (
            <div className="rp-delta-row">
              <span className="rp-mini-label">
                <Info size={13} aria-hidden /> 这意味着什么
              </span>
              <p className="rp-prose">{after.explanation}</p>
            </div>
          )}
          {after?.suggestion && (
            <div className="rp-delta-row">
              <span className="rp-mini-label">
                <PenLine size={13} aria-hidden /> 修订建议
              </span>
              <p className="rp-prose">{after.suggestion}</p>
            </div>
          )}
          {after?.revisedText && (
            <div className="rp-revised rp-revised-compact">
              <div className="rp-revised-head">
                <span className="rp-revised-label">
                  <PenLine size={14} aria-hidden /> 可直接替换的条款
                </span>
                <CopyButton text={after.revisedText} label="复制改法" className="rp-copy-btn rp-copy-jade" />
              </div>
              <p className="rp-revised-text serif">{after.revisedText}</p>
            </div>
          )}
        </>
      )}

      {kind === 'added' && (
        <>
          {after?.quote && <DeltaQuote side={after} />}
          {delta.changeNote && <p className="rp-delta-note">{delta.changeNote}</p>}
          {after?.explanation && (
            <div className="rp-delta-row">
              <span className="rp-mini-label">
                <Info size={13} aria-hidden /> 这意味着什么
              </span>
              <p className="rp-prose">{after.explanation}</p>
            </div>
          )}
          {after?.suggestion && (
            <div className="rp-delta-row">
              <span className="rp-mini-label">
                <PenLine size={13} aria-hidden /> 修订建议
              </span>
              <p className="rp-prose">{after.suggestion}</p>
            </div>
          )}
          {after?.revisedText && (
            <div className="rp-revised rp-revised-compact">
              <div className="rp-revised-head">
                <span className="rp-revised-label">
                  <PenLine size={14} aria-hidden /> 可直接替换的条款
                </span>
                <CopyButton text={after.revisedText} label="复制改法" className="rp-copy-btn rp-copy-jade" />
              </div>
              <p className="rp-revised-text serif">{after.revisedText}</p>
            </div>
          )}
          {after && after.legalBasis && after.legalBasis.length > 0 && (
            <LegalBasisList items={after.legalBasis} />
          )}
        </>
      )}
    </article>
  );
}

function ClauseDiffItem({ diff }: { diff: ClauseDiff }) {
  const changed = diff.status === 'modified';
  const result = useMemo(
    () => (changed ? diffSegments(diff.before || '', diff.after || '') : null),
    [changed, diff.before, diff.after],
  );
  const copyText = diff.status === 'removed' ? diff.before || '' : diff.after || diff.before || '';
  const statusLabel =
    diff.status === 'modified' ? '已修改' : diff.status === 'added' ? '新增条款' : '删除条款';

  return (
    <div className={`rp-cd-item is-${diff.status}`}>
      <div className="rp-cd-head">
        <span className="rp-clause-tag">{diff.clauseRef || '条款'}</span>
        <span className={`rp-cd-status is-${diff.status}`}>{statusLabel}</span>
        {diff.status === 'modified' && result && !result.degraded && (
          <span className="rp-cd-legend" aria-hidden>
            <del className="rp-cd-legend-del">删除</del>
            <ins className="rp-cd-legend-add">新增</ins>
          </span>
        )}
        {copyText && (
          <CopyButton
            text={copyText}
            label={diff.status === 'removed' ? '复制原条款' : '复制修改后'}
            className="rp-copy-btn rp-cd-copy"
          />
        )}
      </div>

      {diff.status === 'modified' && result && (
        <>
          {result.degraded ? (
            <div className="rp-delta-quotes rp-cd-degraded">
              <div className="rp-delta-quote is-before">
                <span className="rp-delta-quote-tag">修改前</span>
                <p className="serif">{diff.before || '（无内容）'}</p>
              </div>
              <div className="rp-delta-quote is-after">
                <span className="rp-delta-quote-tag">修改后</span>
                <p className="serif">{diff.after || '（无内容）'}</p>
              </div>
            </div>
          ) : (
            <p className="rp-diff-text serif">
              {result.segments.map((seg, i) =>
                seg.type === 'same' ? (
                  <span key={i}>{seg.text}</span>
                ) : seg.type === 'del' ? (
                  <del key={i} className="rp-diff-del">
                    {seg.text}
                  </del>
                ) : (
                  <ins key={i} className="rp-diff-add">
                    {seg.text}
                  </ins>
                ),
              )}
            </p>
          )}
        </>
      )}

      {diff.status === 'added' && <p className="rp-diff-text is-added serif">{diff.after || ''}</p>}
      {diff.status === 'removed' && <p className="rp-diff-text is-removed serif">{diff.before || ''}</p>}
    </div>
  );
}

function MissingGroup({ title, tone, items }: { title: string; tone: DeltaKind; items: MissingDelta[] }) {
  if (!items.length) return null;
  return (
    <div className={`rp-miss-group is-${tone}`}>
      <div className="rp-miss-group-head">
        <span className={`rp-delta-chip is-${tone}`}>{title}</span>
        <span className="rp-miss-group-count num">{items.length} 项</span>
      </div>
      <ul className="rp-miss-group-list">
        {items.map((m, i) => {
          const sev = m.severity || m.after?.severity || m.before?.severity || 'medium';
          const name = m.title || m.after?.title || m.before?.title || '缺失条款';
          return (
            <li key={`${m.ruleId || name}-${i}`}>
              <SeverityBadge severity={sev} />
              <span>{name}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function CompareView({ review }: { review: ReviewDetail }) {
  const navigate = useNavigate();
  const comparison = review.comparison;
  const versions = review.versions || [];

  if (!comparison) {
    const otherVersions = versions.filter((v) => v.id !== review.id).sort((a, b) => b.version - a.version);

    if (versions.length > 1) {
      return (
        <div className="rp-cmp-empty card">
          <span className="rp-cmp-empty-ico" aria-hidden>
            <GitCompare size={26} />
          </span>
          <h3 className="serif">当前版本没有上一版本可对比</h3>
          <p>
            当前为 V{review.version} 版本，无更早版本可供比较。切换至较新版本，可查看自上一版本以来的安全分变化、已解决与新增风险。
          </p>
          <div className="rp-cmp-ver-list">
            {otherVersions.map((v) => (
              <button
                key={v.id}
                type="button"
                className="rp-cmp-ver-btn"
                onClick={() => navigate(`/app/reviews/${v.id}?tab=compare`)}
              >
                <span className="rp-version-tag">V{v.version}</span>
                <span className="rp-cmp-ver-title">{v.title}</span>
                <span className="rp-cmp-ver-score num" style={{ color: gradeColor(v.grade) }}>
                  {v.score} 分 · {v.grade} 级
                </span>
                <ArrowRight size={15} aria-hidden />
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="rp-cmp-empty card">
        <span className="rp-cmp-empty-ico" aria-hidden>
          <GitCompare size={26} />
        </span>
        <h3 className="serif">还没有可对比的修订版</h3>
        <p>上传对方回传的修订版，系统会自动对比已解决、仍存在与新增的风险，并给出安全分变化。</p>
        <button type="button" className="btn btn-ink" onClick={() => navigate(`/app/new?parent=${review.id}`)}>
          <Upload size={16} aria-hidden /> 上传修订版复检
        </button>
      </div>
    );
  }

  const c = comparison;
  const resolved = c.resolved || [];
  const persisting = c.persisting || [];
  const added = c.added || [];
  const missingResolved = c.missingResolved || [];
  const missingPersisting = c.missingPersisting || [];
  const missingAdded = c.missingAdded || [];
  const clauseDiffs = (c.clauseDiffs || []).filter((d) => d.status !== 'unchanged');
  const hasMissingChanges = missingResolved.length + missingPersisting.length + missingAdded.length > 0;
  const hasAnyDelta = resolved.length + persisting.length + added.length > 0;
  const delta = Number.isFinite(c.scoreDelta) ? c.scoreDelta : c.scoreAfter - c.scoreBefore;
  const deltaTone = delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : 'is-flat';

  return (
    <div className="rp-cmp">
      {/* ---------- 对比摘要 ---------- */}
      <section className="rp-cmp-summary" aria-label="版本对比摘要">
        <div className="rp-cmp-scores">
          <div className="rp-cmp-side">
            <span className="rp-cmp-ver">V{c.baseVersion} · 修改前</span>
            <span className="rp-cmp-score num serif" style={{ color: gradeColor(c.gradeBefore) }}>
              {c.scoreBefore}
            </span>
            <GradeBadge grade={c.gradeBefore} />
          </div>

          <div className={`rp-cmp-delta ${deltaTone}`}>
            <span className="rp-cmp-delta-num num serif">
              {delta > 0 ? '+' : ''}
              {delta}
            </span>
            <span className="rp-cmp-delta-label">
              {delta > 0 ? '安全分提升' : delta < 0 ? '安全分下降' : '安全分持平'}
            </span>
            <ArrowRight size={20} aria-hidden />
          </div>

          <div className="rp-cmp-side">
            <span className="rp-cmp-ver">V{c.targetVersion} · 修改后</span>
            <span className="rp-cmp-score num serif" style={{ color: gradeColor(c.gradeAfter) }}>
              {c.scoreAfter}
            </span>
            <GradeBadge grade={c.gradeAfter} />
          </div>
        </div>

        <div className="rp-cmp-counts">
          <div className="rp-cmp-count is-resolved">
            <span className="rp-cmp-count-num num serif">{resolved.length}</span>
            <span className="rp-cmp-count-label">
              <CircleCheck size={14} aria-hidden /> 已解决
            </span>
          </div>
          <div className="rp-cmp-count is-persisting">
            <span className="rp-cmp-count-num num serif">{persisting.length}</span>
            <span className="rp-cmp-count-label">
              <Info size={14} aria-hidden /> 仍存在
            </span>
          </div>
          <div className="rp-cmp-count is-added">
            <span className="rp-cmp-count-num num serif">{added.length}</span>
            <span className="rp-cmp-count-label">
              <PenLine size={14} aria-hidden /> 新增风险
            </span>
          </div>
        </div>

        {c.summary && <p className="rp-cmp-text serif">{c.summary}</p>}

        {hasMissingChanges && (
          <div className="rp-cmp-missing-line">
            <span className="rp-cmp-missing-title">缺失条款变化</span>
            <span className="is-resolved">已补上 {missingResolved.length}</span>
            <span className="is-persisting">仍缺失 {missingPersisting.length}</span>
            <span className="is-added">新增缺失 {missingAdded.length}</span>
          </div>
        )}

        <div className="rp-cmp-meta">
          <span>
            V{c.baseVersion} → V{c.targetVersion}
          </span>
          {c.generatedAt && <span className="num">对比生成于 {formatDateTimeCN(c.generatedAt)}</span>}
        </div>
      </section>

      {!hasAnyDelta && (
        <p className="rp-cmp-nochange">
          <Info size={15} aria-hidden /> 两个版本的风险清单没有变化。{GRADE_LABEL[c.gradeAfter]}等级保持为 {c.gradeAfter} 级。
        </p>
      )}

      {/* ---------- 已解决 ---------- */}
      {resolved.length > 0 && (
        <section className="rp-cmp-section is-resolved" aria-label="已解决的风险">
          <header className="rp-cmp-section-head">
            <span className="rp-cmp-section-dot" aria-hidden />
            <h3 className="rp-cmp-h3 serif">已解决</h3>
            <span className="rp-cmp-section-count num">{resolved.length} 项</span>
            <span className="rp-cmp-section-sub">新版本已删除或改写</span>
          </header>
          <div className="rp-cmp-list">
            {resolved.map((d, i) => (
              <DeltaCard key={`resolved-${d.ruleId}-${i}`} delta={d} kind="resolved" />
            ))}
          </div>
        </section>
      )}

      {/* ---------- 仍存在 ---------- */}
      {persisting.length > 0 && (
        <section className="rp-cmp-section is-persisting" aria-label="仍然存在的风险">
          <header className="rp-cmp-section-head">
            <span className="rp-cmp-section-dot" aria-hidden />
            <h3 className="rp-cmp-h3 serif">仍存在</h3>
            <span className="rp-cmp-section-count num">{persisting.length} 项</span>
            <span className="rp-cmp-section-sub">建议下一轮继续协商</span>
          </header>
          <div className="rp-cmp-list">
            {persisting.map((d, i) => (
              <DeltaCard key={`persisting-${d.ruleId}-${i}`} delta={d} kind="persisting" />
            ))}
          </div>
        </section>
      )}

      {/* ---------- 新增风险 ---------- */}
      {added.length > 0 && (
        <section className="rp-cmp-section is-added" aria-label="新增风险">
          <header className="rp-cmp-section-head">
            <span className="rp-cmp-section-dot" aria-hidden />
            <h3 className="rp-cmp-h3 serif">新增风险</h3>
            <span className="rp-cmp-section-count num">{added.length} 项</span>
            <span className="rp-cmp-section-sub">修订时新出现，需要留意</span>
          </header>
          <div className="rp-cmp-list">
            {added.map((d, i) => (
              <DeltaCard key={`added-${d.ruleId}-${i}`} delta={d} kind="added" />
            ))}
          </div>
        </section>
      )}

      {/* ---------- 缺失条款变化 ---------- */}
      {hasMissingChanges && (
        <section className="rp-cmp-section is-missing" aria-label="缺失条款变化">
          <header className="rp-cmp-section-head">
            <span className="rp-cmp-section-dot" aria-hidden />
            <h3 className="rp-cmp-h3 serif">缺失条款变化</h3>
          </header>
          <div className="rp-miss-groups">
            <MissingGroup title="已补上" tone="resolved" items={missingResolved} />
            <MissingGroup title="仍缺失" tone="persisting" items={missingPersisting} />
            <MissingGroup title="新增缺失" tone="added" items={missingAdded} />
          </div>
        </section>
      )}

      {/* ---------- 条款级差异 ---------- */}
      {clauseDiffs.length > 0 && (
        <section className="rp-cmp-section is-clausediff" aria-label="条款级差异">
          <details className="rp-clausediff" open>
            <summary className="rp-clausediff-summary">
              <span className="rp-cmp-section-dot" aria-hidden />
              <span className="rp-cmp-h3 serif">条款级差异</span>
              <span className="rp-cmp-section-count num">{clauseDiffs.length} 处改动</span>
              <span className="rp-clausediff-hint">点击展开或收起</span>
            </summary>
            <div className="rp-cd-list">
              {clauseDiffs.map((d, i) => (
                <ClauseDiffItem key={`${d.clauseRef}-${i}`} diff={d} />
              ))}
            </div>
          </details>
        </section>
      )}
    </div>
  );
}
