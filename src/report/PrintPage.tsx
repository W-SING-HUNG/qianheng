import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import type { Grade, LegalBasis, ReviewDetail } from '../../shared/types';
import { FINDING_STATUS_LABEL, GRADE_LABEL, SEVERITY_LABEL } from '../../shared/types';
import { cx, formatChars, formatCompactMoney, formatDate, formatMoney } from '../lib/format';
import {
  EXPOSURE_NOTE,
  RULE_VERSION_FALLBACK,
  VERIFY_BASE_DATE,
  deriveStats,
  shortReportId,
} from './helpers';
import './report.css';

const GRADE_HEX: Record<Grade, string> = {
  A: '#1e6b58',
  B: '#4d7f6d',
  C: '#ad6718',
  D: '#b32b21',
};

/** 静态评分环：无入场动画，保证打印/PDF 截图时分数与进度环完整 */
function PrintScoreRing({ score, grade }: { score: number; grade: Grade }) {
  const r = 72;
  const c = 2 * Math.PI * r;
  const safe = Math.max(0, Math.min(100, Number.isFinite(score) ? score : 0));
  const color = GRADE_HEX[grade] || GRADE_HEX.C;
  return (
    <div className="rp-print-ring">
      <svg viewBox="0 0 180 180" width="152" height="152" role="img" aria-label={`安全分 ${safe} 分`}>
        <circle cx="90" cy="90" r={r} fill="none" stroke="#e6ddcd" strokeWidth="10" />
        <circle
          cx="90"
          cy="90"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - safe / 100)}
          transform="rotate(-90 90 90)"
        />
      </svg>
      <div className="rp-print-ring-in">
        <strong className="num">{Math.round(safe)}</strong>
        <span>安全分</span>
        <em style={{ color }}>{grade} 级 · {GRADE_LABEL[grade] || ''}</em>
      </div>
    </div>
  );
}

function PrintLaws({ items }: { items: LegalBasis[] }) {
  if (!items?.length) return null;
  return (
    <ul className="rp-print-laws">
      {items.map((b, i) => (
        <li key={i}>
          <strong>
            {b.law}
            {b.article ? ` ${b.article}` : ''}
          </strong>
          {b.gist ? `：${b.gist}` : ''}
          {b.effective ? `（施行日 ${b.effective}）` : ''}
        </li>
      ))}
    </ul>
  );
}

export function PrintPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [review, setReview] = useState<ReviewDetail | null>(null);
  const [status, setStatus] = useState<'loading' | 'error' | 'ready'>('loading');
  const [errMsg, setErrMsg] = useState('');
  const [printReady, setPrintReady] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setStatus('loading');
    setPrintReady(false);
    setReview(null);
    setErrMsg('');

    (async () => {
      try {
        const res = await fetch(
          `/api/print/reviews/${encodeURIComponent(id)}?token=${encodeURIComponent(token)}`,
          { headers: { Accept: 'application/json' } },
        );
        if (!res.ok) {
          let serverMsg = '';
          try {
            const payload = (await res.json()) as { error?: { message?: string; code?: string } };
            serverMsg = payload?.error?.message || '';
          } catch {
            // ignore
          }
          if (!alive) return;
          const fallback =
            res.status === 401 || res.status === 403 || res.status === 404
              ? '打印链接无效或已过期，请返回报告页重新点击「导出 PDF」。'
              : '打印版加载失败，请稍后重试。';
          setErrMsg(serverMsg || fallback);
          setStatus('error');
          return;
        }
        const data = (await res.json()) as ReviewDetail;
        if (!alive) return;
        if (!data || typeof data !== 'object') {
          setErrMsg('打印版数据格式异常，请返回报告页重试。');
          setStatus('error');
          return;
        }
        setReview(data);
        setStatus('ready');
      } catch {
        if (!alive) return;
        setErrMsg('网络连接失败，无法加载打印版，请检查网络后重试。');
        setStatus('error');
      }
    })();

    return () => {
      alive = false;
    };
  }, [id, token, reloadKey]);

  // 内容与字体完全就绪后再标记 data-print-ready，供 Playwright 等待后生成 PDF
  useEffect(() => {
    if (status !== 'ready' || !review) return;
    let cancelled = false;
    let done = false;
    const mark = () => {
      if (cancelled || done) return;
      done = true;
      setPrintReady(true);
    };
    const timer = window.setTimeout(mark, 1000);
    const fonts = (document as Document & { fonts?: { ready?: Promise<unknown> } }).fonts;
    if (fonts?.ready?.then) {
      fonts.ready
        .then(() => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(mark);
          });
        })
        .catch(() => {
          mark();
        });
    } else {
      window.requestAnimationFrame(mark);
    }
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [status, review]);

  /* ---------- 加载中 ---------- */
  if (status === 'loading') {
    return (
      <div className="rp-print-screen">
        <div className="rp-print-msg">
          <span className="spinner lg" aria-hidden />
          <h1 className="serif">正在准备打印版…</h1>
          <p>正在生成打印视图，请稍候。</p>
        </div>
      </div>
    );
  }

  /* ---------- 错误（token 过期 / 无效 / 网络） ---------- */
  if (status === 'error' || !review) {
    return (
      <div className="rp-print-screen">
        <div className="rp-print-msg">
          <span className="rp-print-msg-seal" aria-hidden>
            衡
          </span>
          <h1 className="serif">打印链接已失效</h1>
          <p>{errMsg || '打印链接无效或已过期，请返回报告页重新点击「导出 PDF」。'}</p>
          <p className="rp-print-msg-note">打印链接自生成起 10 分钟内有效；过期后回到报告页重新打开即可。</p>
          <div className="rp-print-msg-actions">
            <a className="btn btn-ink" href={`/app/reviews/${encodeURIComponent(id)}`}>
              返回报告页
            </a>
            <button type="button" className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
              重新加载
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- 正常渲染 ---------- */
  const r = review;
  const findings = Array.isArray(r.findings) ? r.findings : [];
  const missing = Array.isArray(r.missingClauses) ? r.missingClauses : [];
  const keyTerms = Array.isArray(r.keyTerms) ? r.keyTerms : [];
  const categories = r.meta?.categories ?? [];
  const versions = r.versions ?? [];
  const comparison = r.comparison ?? null;
  const ruleVersion = r.meta?.ruleVersion || RULE_VERSION_FALLBACK;
  const stats = deriveStats(findings, missing, r.estimatedExposure ?? r.meta?.stats?.estimatedExposure);
  const typeLabel = r.contractTypeLabel || '合同';
  const roleLabel = r.meta?.roleLabel || r.role || '个人方视角';
  const reportNo = shortReportId(r.id);
  const originalLen = r.originalText?.length || r.charCount || 0;

  const resolved = comparison?.resolved ?? [];
  const persisting = comparison?.persisting ?? [];
  const added = comparison?.added ?? [];
  const missingResolved = comparison?.missingResolved ?? [];
  const missingPersisting = comparison?.missingPersisting ?? [];
  const missingAdded = comparison?.missingAdded ?? [];
  const hasMissingChanges = missingResolved.length + missingPersisting.length + missingAdded.length > 0;
  const cmpDelta = comparison
    ? Number.isFinite(comparison.scoreDelta)
      ? comparison.scoreDelta
      : comparison.scoreAfter - comparison.scoreBefore
    : 0;

  return (
    <div className="rp-print-screen" data-print-ready={printReady ? 'true' : undefined}>
      <article className="rp-print-sheet">
        {/* ---------- 页眉 ---------- */}
        <header className="rp-print-header">
          <div className="rp-print-brand">
            <span className="rp-print-seal" aria-hidden>
              衡
            </span>
            <div>
              <div className="rp-print-brand-name">签衡 QianHeng</div>
              <div className="rp-print-brand-sub">合同风险体检报告</div>
            </div>
          </div>
          <div className="rp-print-header-right">
            <div>规则版本 {ruleVersion}</div>
            <div>报告编号 {reportNo}</div>
          </div>
        </header>

        {/* ---------- 标题与元信息 ---------- */}
        <section className="rp-print-title-block">
          <div className="rp-print-eyebrow">
            {typeLabel} · {roleLabel} · V{r.version}
          </div>
          <h1 className="rp-print-title">{r.title}</h1>
          <div className="rp-print-meta">
            <span>体检日期 {formatDate(r.createdAt)}</span>
            <span>共 {r.meta?.stats?.clauseCount ?? '—'} 条条款</span>
            <span>{formatChars(originalLen)}</span>
            {versions.length > 1 && <span>共 {versions.length} 个版本</span>}
          </div>
        </section>

        {/* ---------- 评分摘要 ---------- */}
        <section className="rp-print-score">
          <PrintScoreRing score={r.score} grade={r.grade} />
          <div className="rp-print-score-body">
            <p className="rp-print-summary">{r.summary}</p>
            <div className="rp-print-stats">
              <div className="is-high">
                <span className="num">{stats.high}</span>
                <em>高风险</em>
              </div>
              <div className="is-medium">
                <span className="num">{stats.medium}</span>
                <em>中风险</em>
              </div>
              <div className="is-low">
                <span className="num">{stats.low}</span>
                <em>提示</em>
              </div>
              <div className="is-missing">
                <span className="num">{stats.missing}</span>
                <em>缺失条款</em>
              </div>
            </div>
            <div className="rp-print-score-meta">
              <div>
                预计风险敞口 <strong className="num">{formatCompactMoney(stats.exposure)}</strong>
                <span className="rp-print-muted">（{EXPOSURE_NOTE}）</span>
              </div>
              <div>
                处理进度：已解决 <strong className="num">{stats.resolved}</strong> / 共{' '}
                <strong className="num">{stats.total}</strong> 项
                {stats.accepted > 0 && <>，接受风险 {stats.accepted} 项</>}
                {stats.negotiating > 0 && <>，协商中 {stats.negotiating} 项</>}
              </div>
              {categories.length > 0 && (
                <div className="rp-print-cats">
                  风险分布：{categories.map((c) => `${c.category} ${c.count}`).join(' · ')}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ---------- 关键条款 ---------- */}
        {keyTerms.length > 0 && (
          <section className="rp-print-section">
            <h2 className="rp-print-h2">
              关键条款 <span>由规则引擎从原文提取，建议结合合同原文核对</span>
            </h2>
            <table className="rp-print-table">
              <thead>
                <tr>
                  <th style={{ width: '20%' }}>条款项</th>
                  <th style={{ width: '48%' }}>约定内容</th>
                  <th style={{ width: '32%' }}>备注</th>
                </tr>
              </thead>
              <tbody>
                {keyTerms.map((t, i) => (
                  <tr key={`${t.label}-${i}`} className={cx(t.risk && `is-${t.risk}`)}>
                    <td>
                      {t.label}
                      {t.risk && (
                        <span className={`rp-print-badge is-${t.risk} rp-print-term-flag`}>
                          {t.risk === 'high' ? '需重点确认' : t.risk === 'medium' ? '需确认' : '留意'}
                        </span>
                      )}
                    </td>
                    <td className="rp-print-td-strong">{t.value || '合同未明确'}</td>
                    <td>{t.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* ---------- 风险清单 ---------- */}
        <section className="rp-print-section">
          <h2 className="rp-print-h2">
            风险清单{' '}
            <span>
              共 {findings.length} 项 · 高风险 {stats.high} / 中风险 {stats.medium} / 提示 {stats.low}
            </span>
          </h2>
          {findings.length === 0 ? (
            <p className="rp-print-empty">规则引擎已逐条核对合同文本，未命中风险规则。建议核对缺失条款与合同原文。</p>
          ) : (
            findings.map((f, i) => (
              <article key={f.id} className={`rp-print-risk is-${f.severity}`}>
                <div className="rp-print-risk-head">
                  <span className="rp-print-risk-no num">{String(i + 1).padStart(2, '0')}</span>
                  <span className={`rp-print-badge is-${f.severity}`}>{SEVERITY_LABEL[f.severity] || '风险'}</span>
                  <h3 className="rp-print-risk-title">{f.title}</h3>
                  <span className="rp-print-risk-tags">
                    {f.clauseRef && <span className="rp-print-clause">{f.clauseRef}</span>}
                    <span className="rp-print-status">状态：{FINDING_STATUS_LABEL[f.status] || '待处理'}</span>
                  </span>
                </div>

                {f.quote && (
                  <blockquote className="rp-print-quote">
                    <span className="rp-print-quote-tag">原文</span>
                    {f.quote}
                  </blockquote>
                )}

                <dl className="rp-print-dl">
                  {f.explanation && (
                    <div>
                      <dt>风险说明</dt>
                      <dd>{f.explanation}</dd>
                    </div>
                  )}
                  {f.consequence && (
                    <div>
                      <dt>潜在后果</dt>
                      <dd>
                        {f.consequence}
                        {f.estimatedLoss > 0 && (
                          <span className="rp-print-loss">
                            （预计风险敞口约 {formatMoney(f.estimatedLoss)}，{EXPOSURE_NOTE}）
                          </span>
                        )}
                      </dd>
                    </div>
                  )}
                  {f.legalBasis?.length > 0 && (
                    <div>
                      <dt>法律依据</dt>
                      <dd>
                        <PrintLaws items={f.legalBasis} />
                      </dd>
                    </div>
                  )}
                  {f.suggestion && (
                    <div>
                      <dt>修订建议</dt>
                      <dd>{f.suggestion}</dd>
                    </div>
                  )}
                  {f.revisedText && (
                    <div>
                      <dt>可直接替换的条款</dt>
                      <dd className="rp-print-box is-jade">{f.revisedText}</dd>
                    </div>
                  )}
                  {f.negotiationPoint && (
                    <div>
                      <dt>协商要点</dt>
                      <dd className="rp-print-box is-talk">{f.negotiationPoint}</dd>
                    </div>
                  )}
                </dl>
              </article>
            ))
          )}
        </section>

        {/* ---------- 缺失条款 ---------- */}
        <section className="rp-print-section">
          <h2 className="rp-print-h2">
            缺失条款 <span>共 {missing.length} 项 · 合同没写清楚的，有时比写错的更危险</span>
          </h2>
          {missing.length === 0 ? (
            <p className="rp-print-empty">必备条款清单核对完成，未发现明显缺失。</p>
          ) : (
            missing.map((m, i) => (
              <article key={m.id} className={`rp-print-missing is-${m.severity}`}>
                <div className="rp-print-risk-head">
                  <span className="rp-print-risk-no num">{String(i + 1).padStart(2, '0')}</span>
                  <span className={`rp-print-badge is-${m.severity}`}>{SEVERITY_LABEL[m.severity] || '提示'}</span>
                  <h3 className="rp-print-risk-title">{m.title}</h3>
                  <span className="rp-print-risk-tags">
                    {m.accepted && <span className="rp-print-status is-accepted">已采纳进清单</span>}
                  </span>
                </div>
                <dl className="rp-print-dl">
                  {m.why && (
                    <div>
                      <dt>为什么重要</dt>
                      <dd>{m.why}</dd>
                    </div>
                  )}
                  {m.legalBasis?.length > 0 && (
                    <div>
                      <dt>法律依据</dt>
                      <dd>
                        <PrintLaws items={m.legalBasis} />
                      </dd>
                    </div>
                  )}
                  {m.suggestedText && (
                    <div>
                      <dt>建议补写条款</dt>
                      <dd className="rp-print-box is-jade">{m.suggestedText}</dd>
                    </div>
                  )}
                </dl>
              </article>
            ))
          )}
        </section>

        {/* ---------- 版本对比摘要 ---------- */}
        {comparison && (
          <section className="rp-print-section rp-print-compare">
            <h2 className="rp-print-h2">
              版本对比{' '}
              <span>
                V{comparison.baseVersion} → V{comparison.targetVersion}
              </span>
            </h2>
            <div className="rp-print-cmp">
              <div className="rp-print-cmp-side">
                <span>V{comparison.baseVersion} 修改前</span>
                <strong className="num">{comparison.scoreBefore}</strong>
                <em>
                  {comparison.gradeBefore} 级 · {GRADE_LABEL[comparison.gradeBefore] || ''}
                </em>
              </div>
              <div className={cx('rp-print-cmp-arrow', cmpDelta >= 0 ? 'is-up' : 'is-down')}>
                <span>→</span>
                <strong className="num">
                  {cmpDelta > 0 ? '+' : ''}
                  {cmpDelta}
                </strong>
              </div>
              <div className="rp-print-cmp-side">
                <span>V{comparison.targetVersion} 修改后</span>
                <strong className="num">{comparison.scoreAfter}</strong>
                <em>
                  {comparison.gradeAfter} 级 · {GRADE_LABEL[comparison.gradeAfter] || ''}
                </em>
              </div>
              <div className="rp-print-cmp-counts">
                已解决 <strong>{resolved.length}</strong> 项 · 仍存在 <strong>{persisting.length}</strong> 项 · 新增风险{' '}
                <strong>{added.length}</strong> 项
                {hasMissingChanges && (
                  <>
                    {' '}
                    · 缺失条款：已补上 {missingResolved.length} / 仍缺失 {missingPersisting.length} / 新增缺失{' '}
                    {missingAdded.length}
                  </>
                )}
              </div>
            </div>
            {comparison.summary && <p className="rp-print-cmp-text">{comparison.summary}</p>}
            <div className="rp-print-cmp-lists">
              {resolved.length > 0 && (
                <div className="is-resolved">
                  <h4>已解决（{resolved.length}）</h4>
                  <ul>
                    {resolved.map((d, i) => (
                      <li key={`r-${d.ruleId}-${i}`}>
                        {SEVERITY_LABEL[d.severity] || ''} · {d.title || d.before?.title || '风险项'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {persisting.length > 0 && (
                <div className="is-persisting">
                  <h4>仍存在（{persisting.length}）</h4>
                  <ul>
                    {persisting.map((d, i) => (
                      <li key={`p-${d.ruleId}-${i}`}>
                        {SEVERITY_LABEL[d.severity] || ''} · {d.title || d.after?.title || d.before?.title || '风险项'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {added.length > 0 && (
                <div className="is-added">
                  <h4>新增风险（{added.length}）</h4>
                  <ul>
                    {added.map((d, i) => (
                      <li key={`a-${d.ruleId}-${i}`}>
                        {SEVERITY_LABEL[d.severity] || ''} · {d.title || d.after?.title || '风险项'}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        {/* ---------- 页脚 ---------- */}
        <footer className="rp-print-footer">
          <p>
            本报告由签衡规则引擎依据规则版本 {ruleVersion}（核验基准日 {VERIFY_BASE_DATE}）生成。咨询渠道：法律服务热线 12348；消费投诉热线 12315；劳动争议可向劳动合同履行地或用人单位所在地劳动人事争议仲裁委员会申请仲裁。
          </p>
          {r.meta?.statement && <p className="rp-print-footer-note">{r.meta.statement}</p>}
          <p className="rp-print-footer-meta">
            报告编号 {reportNo} · 体检日期 {formatDate(r.createdAt)} · 签衡 QianHeng
          </p>
        </footer>
      </article>
    </div>
  );
}
