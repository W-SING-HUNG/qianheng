import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  FileText,
  HeartHandshake,
  LoaderCircle,
  Mail,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Shield,
  Sparkles,
} from 'lucide-react';
import type {
  Finding,
  FindingStatus,
  NegotiationChannel,
  NegotiationResponse,
  NegotiationTone,
  ReviewDetail,
} from '../../shared/types';
import { FINDING_STATUS_LABEL } from '../../shared/types';
import { CopyButton, SeverityBadge } from '../components/ui';
import { api, getErrorMessage } from '../lib/api';
import { formatDateTimeCN } from '../lib/format';
import { useToast } from '../lib/toast';
import { CHANNEL_LABEL, TONE_LABEL, downloadTextFile, safeFilePart } from './helpers';

interface ToneOption {
  id: NegotiationTone;
  label: string;
  desc: string;
  Icon: typeof HeartHandshake;
}

const TONE_OPTIONS: ToneOption[] = [
  { id: 'friendly', label: '温和沟通', desc: '先礼后兵，适合第一次开口', Icon: HeartHandshake },
  { id: 'firm', label: '坚定协商', desc: '立场清楚、亮出底线', Icon: Shield },
  { id: 'formal', label: '正式书面', desc: '条款式表述、留存记录', Icon: FileText },
];

const CHANNEL_OPTIONS: Array<{ id: NegotiationChannel; label: string; Icon: typeof MessageCircle }> = [
  { id: 'wechat', label: '微信消息', Icon: MessageCircle },
  { id: 'email', label: '电子邮件', Icon: Mail },
];

function defaultSelectedIds(findings: Finding[]): string[] {
  return findings.filter((f) => f.status === 'open' || f.status === 'negotiating').map((f) => f.id);
}

function statusHint(status: FindingStatus): string {
  return status === 'open' ? '' : FINDING_STATUS_LABEL[status];
}

export function NegotiationPanel({ review, findings }: { review: ReviewDetail; findings: Finding[] }) {
  const toast = useToast();
  const initialIds = useMemo(() => defaultSelectedIds(findings), [findings]);

  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialIds));
  const [tone, setTone] = useState<NegotiationTone>('friendly');
  const [channel, setChannel] = useState<NegotiationChannel>('wechat');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<NegotiationResponse | null>(null);
  const [draft, setDraft] = useState('');

  const seqRef = useRef(0);
  const autoRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const doGenerate = useCallback(
    async (nextTone: NegotiationTone, nextChannel: NegotiationChannel, ids: string[]) => {
      const seq = ++seqRef.current;
      setLoading(true);
      setError(null);
      try {
        const res = await api.generateNegotiation(review.id, {
          findingIds: ids.length > 0 ? ids : undefined,
          tone: nextTone,
          channel: nextChannel,
        });
        if (!mountedRef.current || seq !== seqRef.current) return;
        setResult(res);
        setDraft(res.text || '');
      } catch (err) {
        if (!mountedRef.current || seq !== seqRef.current) return;
        setError(getErrorMessage(err));
      } finally {
        if (mountedRef.current && seq === seqRef.current) setLoading(false);
      }
    },
    [review.id],
  );

  // 首次进入：若存在默认勾选的风险（待处理 / 协商中），自动生成一次默认话术
  useEffect(() => {
    if (autoRef.current) return;
    autoRef.current = true;
    if (initialIds.length > 0) {
      void doGenerate('friendly', 'wechat', initialIds);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(findings.map((f) => f.id)));
  const clearAll = () => setSelected(new Set());

  const handleGenerate = () => {
    const ids = findings.filter((f) => selected.has(f.id)).map((f) => f.id);
    void doGenerate(tone, channel, ids);
  };

  const handleDownload = () => {
    if (!draft.trim()) return;
    downloadTextFile(`协商话术-${safeFilePart(review.title)}.txt`, draft);
    toast.success('话术已保存为 TXT 文件。');
  };

  const selectedCount = findings.filter((f) => selected.has(f.id)).length;
  const noneSelected = selectedCount === 0;
  const noActiveRisks = initialIds.length === 0 && findings.length > 0;

  return (
    <div className="rp-neg">
      {/* ---------- 左：配置 ---------- */}
      <section className="rp-neg-config" aria-label="话术配置">
        <div className="rp-neg-intro">
          <h3 className="rp-neg-h3 serif">协商方案与话术</h3>
          <p>
            选择需要协商的风险项、口吻与发送渠道，签衡将按「条款原文、修订建议、法律依据」生成可直接发送的协商文本。
          </p>
        </div>

        <div className="rp-neg-field">
          <div className="rp-neg-field-head">
            <span className="rp-neg-label">协商事项</span>
            <div className="rp-neg-field-actions">
              <button type="button" className="rp-linkbtn" onClick={selectAll} disabled={findings.length === 0}>
                全选
              </button>
              <span className="rp-linkbtn-sep" aria-hidden>
                ·
              </span>
              <button type="button" className="rp-linkbtn" onClick={clearAll} disabled={selectedCount === 0}>
                清空
              </button>
            </div>
          </div>

          {findings.length === 0 ? (
            <p className="rp-neg-empty-hint">本合同中未发现可协商的风险项。</p>
          ) : (
            <ul className="rp-neg-list">
              {findings.map((f, i) => {
                const checked = selected.has(f.id);
                return (
                  <li key={f.id}>
                    <label className={`rp-neg-item${checked ? ' is-checked' : ''}`}>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={checked}
                        onChange={() => toggle(f.id)}
                      />
                      <span className="rp-neg-check" aria-hidden>
                        {checked && <Check size={13} strokeWidth={3} />}
                      </span>
                      <span className="rp-neg-item-main">
                        <span className="rp-neg-item-top">
                          <span className="rp-neg-item-no num">{String(i + 1).padStart(2, '0')}</span>
                          <SeverityBadge severity={f.severity} />
                          <span className="rp-neg-item-title">{f.title}</span>
                        </span>
                        <span className="rp-neg-item-meta">
                          {f.clauseRef && <span className="rp-clause-tag">{f.clauseRef}</span>}
                          {statusHint(f.status) && (
                            <span className={`rp-status rp-status-${f.status}`}>
                              <span className={`status-dot ${f.status}`} aria-hidden />
                              {statusHint(f.status)}
                            </span>
                          )}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          {noActiveRisks && (
            <p className="rp-neg-tip">
              <AlertCircle size={14} aria-hidden /> 当前风险均已标记为「已解决」或「接受风险」，默认不勾选；您仍可手动勾选，或直接生成（将按全部风险生成）。
            </p>
          )}
          {!noActiveRisks && noneSelected && findings.length > 0 && (
            <p className="rp-neg-tip">
              <AlertCircle size={14} aria-hidden /> 尚未勾选风险项；直接生成时将按全部风险撰写话术。
            </p>
          )}
        </div>

        <div className="rp-neg-field">
          <span className="rp-neg-label">口吻</span>
          <div className="rp-tone-grid" role="radiogroup" aria-label="选择口吻">
            {TONE_OPTIONS.map((opt) => {
              const active = tone === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`rp-tone${active ? ' is-active' : ''}`}
                  onClick={() => setTone(opt.id)}
                >
                  <span className="rp-tone-ico" aria-hidden>
                    <opt.Icon size={17} />
                  </span>
                  <span className="rp-tone-text">
                    <span className="rp-tone-label">{opt.label}</span>
                    <span className="rp-tone-desc">{opt.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rp-neg-field">
          <span className="rp-neg-label">发送渠道</span>
          <div className="rp-channel-seg" role="radiogroup" aria-label="选择发送渠道">
            {CHANNEL_OPTIONS.map((opt) => {
              const active = channel === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`rp-channel-btn${active ? ' is-active' : ''}`}
                  onClick={() => setChannel(opt.id)}
                >
                  <opt.Icon size={15} aria-hidden />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-ink btn-block rp-neg-generate"
          onClick={handleGenerate}
          disabled={loading || findings.length === 0}
        >
          {loading ? (
            <>
              <LoaderCircle size={17} className="rp-spin" aria-hidden /> 正在生成话术…
            </>
          ) : (
            <>
              <Sparkles size={17} aria-hidden /> {result ? '按当前设置重新生成' : '生成协商话术'}
            </>
          )}
        </button>

        {error && (
          <div className="notice danger rp-neg-error" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{error}</span>
          </div>
        )}

        <p className="rp-neg-foot-note">
          话术依据规则库生成，可结合实际情况调整后使用。
        </p>
      </section>

      {/* ---------- 右：结果 ---------- */}
      <section className="rp-neg-result" aria-label="协商话术结果" aria-live="polite">
        {result ? (
          <>
            <header className="rp-neg-result-head">
              <div className="rp-neg-result-tags">
                <span className="rp-result-tag is-tone">{TONE_LABEL[result.tone] || TONE_LABEL[tone]}</span>
                <span className="rp-result-tag is-channel">
                  {result.channel === 'email' ? <Mail size={12} aria-hidden /> : <MessageCircle size={12} aria-hidden />}
                  {CHANNEL_LABEL[result.channel] || CHANNEL_LABEL[channel]}
                </span>
              </div>
              <span className="rp-neg-result-time num">生成于 {formatDateTimeCN(result.generatedAt)}</span>
            </header>

            <textarea
              className={`rp-letter${loading ? ' is-loading' : ''}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
              aria-label="协商话术内容，可直接修改"
            />

            <div className="rp-neg-result-meta">
              <span>共 {draft.length} 字 · 可直接在框内修改</span>
              {loading && (
                <span className="rp-neg-result-loading">
                  <LoaderCircle size={13} className="rp-spin" aria-hidden /> 正在重新生成…
                </span>
              )}
            </div>

            <div className="rp-neg-result-actions">
              <CopyButton
                text={draft}
                label="复制全部"
                copiedLabel="已复制"
                className="btn btn-ink btn-sm"
                onCopied={() => toast.success('话术已复制，可粘贴至沟通渠道。')}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleGenerate}
                disabled={loading || findings.length === 0}
              >
                <RefreshCw size={15} className={loading ? 'rp-spin' : undefined} aria-hidden /> 重新生成
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={handleDownload} disabled={!draft.trim()}>
                <Download size={15} aria-hidden /> 下载 TXT
              </button>
            </div>
          </>
        ) : loading ? (
          <div className="rp-neg-result-wait">
            <LoaderCircle size={26} className="rp-spin" aria-hidden />
            <div>
              <strong className="serif">正在生成协商话术…</strong>
              <p>系统正在将所选风险项整理为可直接发送的协商文本，通常数秒内完成。</p>
            </div>
          </div>
        ) : (
          <div className="rp-neg-result-empty">
            <span className="rp-neg-result-empty-ico" aria-hidden>
              <MessageSquareText size={26} />
            </span>
            <strong className="serif">协商话术将显示在此处</strong>
            <p>
              {error
                ? '生成未成功，请调整后重试。'
                : '请在左侧选择协商事项、口吻与渠道，点击「生成协商话术」。'}
            </p>
            {error && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleGenerate} disabled={loading}>
                <RefreshCw size={15} aria-hidden /> 再试一次
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
