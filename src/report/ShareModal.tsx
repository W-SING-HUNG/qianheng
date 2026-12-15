import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  ExternalLink,
  Link as LinkIcon,
  LoaderCircle,
  Lock,
  QrCode,
  Share2,
} from 'lucide-react';
import type { ReviewDetail } from '../../shared/types';
import { CopyButton, Modal } from '../components/ui';
import { api, getErrorMessage } from '../lib/api';
import { useToast } from '../lib/toast';
import { QrImage } from './QrImage';

export interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  review: ReviewDetail;
  onShareChange: (enabled: boolean, token: string | null) => void;
}

const PUBLIC_ITEMS = ['安全分与等级', '高 / 中 / 提示 / 缺失数量', '优先协商的风险标题与修订建议', '风险分类分布'];
const PRIVATE_ITEMS = ['合同原文与条款引用', '合同标题、姓名与当事人', '金额与风险敞口', '账户与体检记录'];

export function ShareModal({ open, onClose, review, onShareChange }: ShareModalProps) {
  const toast = useToast();
  const [enabled, setEnabled] = useState(!!review.shareEnabled);
  const [token, setToken] = useState<string | null>(review.shareToken ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 每次打开时与最新的 review 状态对齐
  useEffect(() => {
    if (!open) return;
    setEnabled(!!review.shareEnabled);
    setToken(review.shareToken ?? null);
    setError(null);
    setBusy(false);
  }, [open, review.shareEnabled, review.shareToken]);

  const url = token ? `${window.location.origin}/s/${token}` : '';

  const toggle = async (next: boolean) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const info = await api.setShare(review.id, next);
      const nextToken = info.token ?? token;
      setEnabled(!!info.enabled);
      setToken(nextToken);
      onShareChange(!!info.enabled, nextToken);
      toast.success(info.enabled ? '分享已开启，链接已生成。' : '分享已关闭，原链接已失效。');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="分享脱敏报告卡"
      subtitle="分享页仅展示安全分、等级、风险数量与脱敏后的风险摘要，不包含合同原文、标题、姓名、金额及条款引用。您可随时关闭。"
      footer={
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          完成
        </button>
      }
    >
      <div className="rp-sharemodal">
        <div className="rp-privacy-grid">
          <div className="rp-privacy is-public">
            <span className="rp-privacy-title">
              <Share2 size={13} aria-hidden /> 将会公开
            </span>
            <ul>
              {PUBLIC_ITEMS.map((item) => (
                <li key={item}>
                  <Check size={13} aria-hidden /> {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="rp-privacy is-private">
            <span className="rp-privacy-title">
              <Lock size={13} aria-hidden /> 不会公开
            </span>
            <ul>
              {PRIVATE_ITEMS.map((item) => (
                <li key={item}>
                  <span className="rp-privacy-x" aria-hidden>
                    ×
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={`rp-share-switch-row${enabled ? ' is-on' : ''}`}>
          <div className="rp-share-switch-text">
            <strong>{enabled ? '分享链接已开启' : '分享链接已关闭'}</strong>
            <span>{enabled ? '任何获得链接的人均可查看脱敏体检卡；关闭后立即失效。' : '开启后将生成只读的脱敏体检卡链接，可随时关闭。'}</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label={enabled ? '关闭分享' : '开启分享'}
            className={`rp-switch${enabled ? ' is-on' : ''}`}
            disabled={busy}
            onClick={() => void toggle(!enabled)}
          >
            <span className="rp-switch-thumb">{busy ? <LoaderCircle size={12} className="rp-spin" aria-hidden /> : null}</span>
          </button>
        </div>

        {error && (
          <div className="notice danger" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{error}</span>
          </div>
        )}

        {enabled && url && (
          <div className="rp-share-link-area">
            <div className="rp-share-link-row">
              <div className="rp-share-link-input">
                <LinkIcon size={15} aria-hidden />
                <input
                  type="text"
                  className="input"
                  readOnly
                  value={url}
                  aria-label="分享链接"
                  onFocus={(e) => e.currentTarget.select()}
                />
              </div>
              <CopyButton
                text={url}
                label="复制链接"
                copiedLabel="已复制"
                className="btn btn-ink btn-sm rp-share-copy"
                onCopied={() => toast.success('分享链接已复制。')}
              />
              <a className="btn btn-secondary btn-sm" href={url} target="_blank" rel="noreferrer">
                <ExternalLink size={15} aria-hidden /> 打开分享页
              </a>
            </div>

            <div className="rp-share-qr-row">
              <div className="rp-share-qr-frame">
                <QrImage text={url} size={132} alt="分享页二维码" />
              </div>
              <div className="rp-share-qr-text">
                <strong>
                  <QrCode size={15} aria-hidden /> 手机扫码查看
                </strong>
                <p>可将链接或二维码发送给他人或群组，对方无需登录即可查看脱敏体检卡。</p>
                <p className="rp-share-qr-warn">关闭分享后，原链接与二维码立即失效。</p>
              </div>
            </div>
          </div>
        )}

        {!enabled && (
          <div className="rp-share-off">
            <span className="rp-share-off-ico" aria-hidden>
              <Lock size={18} />
            </span>
            <div>
              <strong>分享已关闭</strong>
              <p>任何获得旧链接的人均无法查看该报告。需要时可随时重新开启。</p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void toggle(true)}>
              {busy ? <LoaderCircle size={15} className="rp-spin" aria-hidden /> : <Share2 size={15} aria-hidden />}
              {busy ? '正在开启…' : '重新开启分享'}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}
