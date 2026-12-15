import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  GitCompareArrows,
  Info,
  ListChecks,
  Lock,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type { ContractType, ReviewDetail, SampleDetail, SampleMeta } from '../../shared/types';
import { CONTRACT_TYPES, CONTRACT_TYPE_META } from '../../shared/types';
import { Spinner } from '../components/ui';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { useToast } from '../lib/toast';
import { cx, formatChars } from '../lib/format';
import { Skeleton, formatBytes } from './parts';
import './app.css';

const ACCEPT_EXT = ['pdf', 'docx', 'txt', 'md'];
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MIN_CHARS = 5;
const MAX_CHARS = 60000;
const MIN_LOADING_MS = 1600;
const STEPS = ['读取合同文本', '切分条款', '匹配风险规则', '核对法律依据', '生成报告'] as const;

type InputTab = 'upload' | 'paste' | 'sample';
type TypeChoice = 'auto' | ContractType;

const TABS: Array<{ id: InputTab; label: string; icon: typeof Upload }> = [
  { id: 'upload', label: '上传文件', icon: Upload },
  { id: 'paste', label: '粘贴文本', icon: ClipboardPaste },
  { id: 'sample', label: '使用示例', icon: FileText },
];

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

interface SubmitIssue {
  code: string;
  message: string;
}

function describeCreateError(err: unknown): SubmitIssue {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'PDF_NO_TEXT':
        return {
          code: err.code,
          message: '这份 PDF 可能是扫描件，暂无法提取文字。请复制文字到「粘贴文本」，或上传 DOCX/TXT 版本。',
        };
      case 'UNSUPPORTED_FILE':
        return {
          code: err.code,
          message: '暂不支持这种文件格式。请上传 PDF、DOCX、TXT 或 Markdown 文件，或直接粘贴文字。',
        };
      case 'TEXT_TOO_SHORT':
        return { code: err.code, message: '合同内容过短，至少需要 5 个字才能体检。请补充合同正文后重试。' };
      case 'TEXT_EMPTY':
        return { code: err.code, message: '未能从文件中读取到文字，请检查文件内容后重试，或直接粘贴文本。' };
      case 'TEXT_TOO_LONG':
        return { code: err.code, message: '合同超过 6 万字上限，可删去附件与空白后重试，或拆分为两份提交。' };
      case 'FILE_TOO_LARGE':
        return { code: err.code, message: '文件超过 8MB，请压缩后重试，或直接粘贴文本。' };
      case 'UNAUTHENTICATED':
        return { code: err.code, message: '登录已过期，请重新登录后再试。' };
      case 'NOT_FOUND':
        return { code: err.code, message: '找不到要修订的原报告，可能已被删除。请返回总览重新选择。' };
      case 'NETWORK_ERROR':
        return { code: err.code, message: '网络连接失败，请检查网络后重试，已填写的内容不会丢失。' };
      default:
        return { code: err.code, message: err.message || '体检失败，请稍后重试。' };
    }
  }
  return { code: 'UNKNOWN', message: getErrorMessage(err) || '体检失败，请稍后重试。' };
}

export function NewReviewWizard() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const parentId = searchParams.get('parent') || '';
  const locked = !!parentId;
  const modeParam = searchParams.get('mode');
  const sampleParam = searchParams.get('sample') || '';

  /* ---------- 输入状态 ---------- */
  const [tab, setTab] = useState<InputTab>(() => (modeParam === 'sample' && !parentId ? 'sample' : 'paste'));
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [text, setText] = useState('');
  const [sourceType, setSourceType] = useState<'paste' | 'sample'>('paste');
  const [title, setTitle] = useState('');
  const [contractType, setContractType] = useState<TypeChoice>('auto');

  /* ---------- 示例 ---------- */
  const [samples, setSamples] = useState<SampleMeta[]>([]);
  const [samplesLoading, setSamplesLoading] = useState(true);
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const [samplesReloadKey, setSamplesReloadKey] = useState(0);
  const [loadingSampleId, setLoadingSampleId] = useState<string | null>(null);
  const autoSampleRef = useRef<string | null>(null);

  /* ---------- 修订版父报告 ---------- */
  const [parentReview, setParentReview] = useState<ReviewDetail | null>(null);
  const [parentLoading, setParentLoading] = useState(false);
  const [parentError, setParentError] = useState<string | null>(null);

  /* ---------- 提交 ---------- */
  const [submitting, setSubmitting] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [submitIssue, setSubmitIssue] = useState<SubmitIssue | null>(null);
  const timerRef = useRef<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /* 加载父报告（修订版模式） */
  useEffect(() => {
    if (!parentId) {
      setParentReview(null);
      setParentLoading(false);
      setParentError(null);
      return;
    }
    let alive = true;
    setParentLoading(true);
    setParentError(null);
    setParentReview(null);
    (async () => {
      try {
        const r = await api.getReview(parentId);
        if (!alive) return;
        setParentReview(r);
        setContractType(r.contractType);
      } catch (err) {
        if (!alive) return;
        setParentError(
          err instanceof ApiError && err.code === 'NOT_FOUND'
            ? '找不到要修订的原报告，可能已被删除。'
            : getErrorMessage(err),
        );
      } finally {
        if (alive) setParentLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [parentId]);

  /* 加载示例列表 */
  useEffect(() => {
    let alive = true;
    setSamplesLoading(true);
    setSamplesError(null);
    (async () => {
      try {
        const res = await api.getSamples();
        if (!alive) return;
        setSamples(res.samples || []);
      } catch (err) {
        if (alive) setSamplesError(getErrorMessage(err));
      } finally {
        if (alive) setSamplesLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [samplesReloadKey]);

  /* 组件卸载时清理计时器 */
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
    };
  }, []);

  /* 提交中锁定页面滚动 */
  useEffect(() => {
    if (!submitting) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [submitting]);

  const trimmedLen = text.trim().length;
  const charCount = text.length;

  const textIssue =
    trimmedLen === 0
      ? null
      : trimmedLen < MIN_CHARS
        ? `合同内容太短了，至少需要 ${MIN_CHARS} 个字才能体检。`
        : trimmedLen > MAX_CHARS
          ? '合同超过 6 万字上限，可删去附件与空白后重试，或分成两份体检。'
          : null;

  const activeType: TypeChoice = locked && parentReview ? parentReview.contractType : contractType;
  const inputReady = tab === 'upload' ? !!file && !fileError : trimmedLen >= MIN_CHARS && trimmedLen <= MAX_CHARS;
  const canSubmit = inputReady && !submitting && !parentLoading && !parentError;

  /* ---------- 示例载入 ---------- */
  const loadSample = useCallback(
    async (meta: SampleMeta, opts: { auto?: boolean } = {}) => {
      if (loadingSampleId) return;
      setLoadingSampleId(meta.id);
      setSubmitIssue(null);
      try {
        const res = await api.getSample(meta.id);
        const s: SampleDetail = res.sample;
        setText(s.text);
        setSourceType('sample');
        setFile(null);
        setFileError(null);
        setTitle(s.title);
        setTab('paste');
        if (!parentId) setContractType(s.contractType);
        toast.success('已载入示例合同，可直接开始体检');
        if (!opts.auto) {
          window.setTimeout(() => {
            formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 50);
        }
      } catch (err) {
        toast.error(getErrorMessage(err) || '示例载入失败，请稍后重试。');
      } finally {
        setLoadingSampleId(null);
      }
    },
    [loadingSampleId, parentId, toast],
  );

  /* 通过 ?sample=<id> 自动载入对应示例 */
  useEffect(() => {
    if (!sampleParam || samplesLoading || samples.length === 0) return;
    if (autoSampleRef.current === sampleParam) return;
    const meta = samples.find((s) => s.id === sampleParam);
    autoSampleRef.current = sampleParam;
    if (meta) void loadSample(meta, { auto: true });
  }, [sampleParam, samples, samplesLoading, loadSample]);

  /* ---------- 文件处理 ---------- */
  const acceptFile = (f: File | null | undefined) => {
    setSubmitIssue(null);
    if (!f) return;
    const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '';
    if (!ACCEPT_EXT.includes(ext)) {
      setFile(null);
      setFileError('暂不支持这种格式，请上传 PDF、DOCX、TXT 或 Markdown 文件。');
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      setFile(null);
      setFileError(`文件超过 8MB（当前 ${formatBytes(f.size)}），请压缩后重试，或直接粘贴文字。`);
      return;
    }
    if (f.size === 0) {
      setFile(null);
      setFileError('该文件为空，请更换文件或直接粘贴文本。');
      return;
    }
    setFileError(null);
    setFile(f);
  };

  const removeFile = () => {
    setFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (submitting) return;
    acceptFile(e.dataTransfer?.files?.[0]);
  };

  const clearText = () => {
    setText('');
    setSourceType('paste');
    setSubmitIssue(null);
    textareaRef.current?.focus();
  };

  /* ---------- 提交 ---------- */
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitIssue(null);

    if (tab === 'upload' && !file) {
      setFileError('请先选择需要上传的合同文件。');
      return;
    }
    if (tab !== 'upload' && (trimmedLen < MIN_CHARS || trimmedLen > MAX_CHARS)) {
      setSubmitIssue({ code: trimmedLen > MAX_CHARS ? 'TEXT_TOO_LONG' : 'TEXT_TOO_SHORT', message: textIssue || '请检查合同内容长度。' });
      return;
    }

    const submitType: string = locked && parentReview ? parentReview.contractType : contractType;
    const submitRole: string | undefined =
      locked && parentReview
        ? parentReview.role
        : contractType === 'auto'
          ? undefined
          : CONTRACT_TYPE_META[contractType].roleLabel;
    const submitTitle = title.trim() ? title.trim().slice(0, 60) : undefined;
    const submitParent = parentId || undefined;

    setSubmitting(true);
    setStepIndex(0);
    const startedAt = Date.now();
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setStepIndex((i) => (i + 1) % STEPS.length);
    }, 420);

    try {
      const res =
        tab === 'upload' && file
          ? await api.createReviewFile({
              file,
              title: submitTitle,
              contractType: submitType,
              role: submitRole,
              parentId: submitParent,
            })
          : await api.createReviewText({
              title: submitTitle,
              contractType: submitType,
              role: submitRole,
              text: text.trim(),
              parentId: submitParent,
              sourceType: sourceType === 'sample' ? 'sample' : 'paste',
            });

      const elapsed = Date.now() - startedAt;
      if (elapsed < MIN_LOADING_MS) await delay(MIN_LOADING_MS - elapsed);
      if (timerRef.current) window.clearInterval(timerRef.current);

      const newId = res.review.id;
      toast.success(parentId ? '复检完成，正在打开版本对比…' : '体检完成，报告已生成。');
      navigate(parentId ? `/app/reviews/${newId}?tab=compare` : `/app/reviews/${newId}`, { replace: true });
    } catch (err) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      const issue = describeCreateError(err);
      setSubmitting(false);
      setSubmitIssue(issue);
      toast.error(issue.message);
      window.setTimeout(() => {
        formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const fileExtLabel = file ? (file.name.split('.').pop() || '').toUpperCase() : '';

  return (
    <div className="ap-page ap-wizard">
      <header className="ap-page-head">
        <div className="ap-page-head-text">
          <span className="eyebrow">新建体检</span>
          <h1 className="ap-h1">{locked ? '体检修订版合同' : '体检新合同'}</h1>
          <p className="ap-page-sub">
            {locked
              ? '提交修订后的合同，核对已解决与仍存的风险。'
              : '上传或粘贴合同全文，数分钟内获得逐条风险、法律依据与修订建议。'}
          </p>
        </div>
        <div className="ap-privacy-pill">
          <ShieldCheck size={15} aria-hidden />
          <span>文档仅用于本次分析，仅本人可见；可随时删除</span>
        </div>
      </header>

      {/* 修订版横幅 */}
      {locked && (
        <div className="ap-parent-banner" role="note">
          <span className="ap-parent-icon" aria-hidden>
            <GitCompareArrows size={18} />
          </span>
          {parentLoading ? (
            <div className="ap-parent-text" aria-label="正在载入原报告">
              <Skeleton w={260} h={15} />
              <Skeleton w="70%" h={12} style={{ marginTop: 8 }} />
            </div>
          ) : parentReview ? (
            <div className="ap-parent-text">
              <strong>
                正在基于《{parentReview.title}》V{parentReview.version} 创建修订版
              </strong>
              <span>新版本沿用合同类型与审查视角，完成后自动展示与上一版本的风险对比。</span>
            </div>
          ) : (
            <div className="ap-parent-text">
              <strong>修订版模式</strong>
              <span>{parentError || '无法载入原报告。'}</span>
            </div>
          )}
          <div className="ap-parent-actions">
            <Link to={parentReview ? `/app/reviews/${parentReview.id}` : '/app'} className="btn btn-ghost btn-sm">
              <ArrowLeft size={15} aria-hidden />
              {parentReview ? '返回报告' : '返回总览'}
            </Link>
          </div>
        </div>
      )}

      {locked && parentError && !parentLoading && (
        <div className="notice danger ap-wizard-alert" role="alert">
          <AlertCircle size={16} aria-hidden />
          <div>
            <p>{parentError} 请返回总览重新选择，或新建体检。</p>
          </div>
        </div>
      )}

      <div className="ap-wizard-grid">
        {/* ---------- 左：主表单 ---------- */}
        <div className="ap-wizard-main" ref={formRef}>
          {submitIssue && (
            <div className="notice danger ap-submit-alert" role="alert">
              <AlertCircle size={16} aria-hidden />
              <div className="ap-submit-alert-body">
                <p>{submitIssue.message}</p>
                <div className="ap-submit-alert-actions">
                  {submitIssue.code === 'PDF_NO_TEXT' && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        setTab('paste');
                        setSubmitIssue(null);
                        window.setTimeout(() => textareaRef.current?.focus(), 60);
                      }}
                    >
                      <ClipboardPaste size={15} aria-hidden />
                      改为粘贴文本
                    </button>
                  )}
                  {submitIssue.code === 'UNAUTHENTICATED' && (
                    <Link to="/login" className="btn btn-secondary btn-sm">重新登录</Link>
                  )}
                  {submitIssue.code === 'NOT_FOUND' && (
                    <Link to="/app" className="btn btn-secondary btn-sm">返回总览</Link>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSubmitIssue(null)}>
                    知道了
                  </button>
                </div>
              </div>
            </div>
          )}

          <form className="card ap-wizard-card" onSubmit={handleSubmit} noValidate aria-busy={submitting || undefined}>
            {/* 输入方式 Tabs */}
            <div className="tabs ap-wiz-tabs" role="tablist" aria-label="合同输入方式">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`ap-wiz-tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="ap-wiz-panel"
                  className={cx('tab', tab === t.id && 'active')}
                  onClick={() => setTab(t.id)}
                  disabled={submitting}
                >
                  <t.icon size={16} aria-hidden />
                  {t.label}
                  {t.id === 'paste' && sourceType === 'sample' && trimmedLen > 0 && (
                    <span className="ap-tab-flag">示例</span>
                  )}
                </button>
              ))}
            </div>

            <div
              className="ap-wiz-panel"
              id="ap-wiz-panel"
              role="tabpanel"
              aria-labelledby={`ap-wiz-tab-${tab}`}
            >
              {/* 上传文件 */}
              {tab === 'upload' && (
                <div className="ap-upload">
                  <input
                    ref={fileInputRef}
                    id="ap-file-input"
                    type="file"
                    accept=".pdf,.docx,.txt,.md"
                    className="sr-only"
                    tabIndex={-1}
                    onChange={(e) => {
                      acceptFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  {!file ? (
                    <div
                      className={cx('ap-dropzone', dragOver && 'is-drag', fileError && 'has-error')}
                      role="button"
                      tabIndex={0}
                      onClick={() => fileInputRef.current?.click()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!dragOver) setDragOver(true);
                      }}
                      onDragLeave={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                      }}
                      onDrop={onDrop}
                      aria-label="上传合同文件：点击选择，或将文件拖到这里"
                      aria-describedby="ap-upload-hint"
                    >
                      <span className="ap-drop-icon" aria-hidden>
                        <Upload size={24} />
                      </span>
                      <strong className="ap-drop-title">
                        把合同拖到这里，或<span>点击选择文件</span>
                      </strong>
                      <span className="ap-drop-sub" id="ap-upload-hint">
                        支持 PDF（文字版）、DOCX、TXT、Markdown，单个不超过 8MB
                      </span>
                    </div>
                  ) : (
                    <div className="ap-file-card">
                      <span className="ap-file-icon" aria-hidden>
                        <FileText size={22} />
                      </span>
                      <div className="ap-file-info">
                        <strong>{file.name}</strong>
                        <span>
                          {formatBytes(file.size)} · {fileExtLabel} 文件 · 尚未上传
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm ap-file-remove"
                        onClick={removeFile}
                        disabled={submitting}
                        aria-label={`移除文件 ${file.name}`}
                      >
                        <X size={16} aria-hidden />
                        移除
                      </button>
                    </div>
                  )}

                  {fileError && (
                    <p className="field-error ap-inline-error" role="alert">
                      <AlertCircle size={14} aria-hidden />
                      <span>{fileError}</span>
                    </p>
                  )}

                  <ul className="ap-upload-notes">
                    <li>
                      <Check size={14} aria-hidden />
                      文件将在点击「开始体检」时上传，仅用于本次分析。
                    </li>
                    <li>
                      <Info size={14} aria-hidden />
                      扫描件 PDF 暂无法提取文字，请改用「粘贴文本」。
                    </li>
                  </ul>
                </div>
              )}

              {/* 粘贴文本 */}
              {tab === 'paste' && (
                <div className="ap-paste">
                  <div className="ap-paste-head">
                    <label className="label" htmlFor="ap-contract-text">合同全文</label>
                    <div className="ap-paste-tools">
                      {sourceType === 'sample' && trimmedLen > 0 && (
                        <span className="ap-loaded-flag">
                          <CheckCircle2 size={13} aria-hidden />
                          已载入示例合同
                        </span>
                      )}
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={clearText}
                        disabled={!text || submitting}
                      >
                        清空
                      </button>
                    </div>
                  </div>
                  <textarea
                    ref={textareaRef}
                    id="ap-contract-text"
                    className={cx('textarea ap-contract-textarea', textIssue && 'error')}
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setSourceType('paste');
                      setSubmitIssue(null);
                    }}
                    placeholder={'请粘贴合同全文，或先使用「使用示例」体验…\n\n例如：\n第三条 押金与退还：租赁期内乙方提前退租的，押金不予退还……'}
                    disabled={submitting}
                    spellCheck={false}
                    aria-invalid={!!textIssue || undefined}
                    aria-describedby="ap-text-foot"
                  />
                  <div className="ap-paste-foot" id="ap-text-foot">
                    <span className={cx('ap-paste-hint', textIssue && 'is-danger')}>
                      {textIssue || '建议粘贴完整合同（含附件与补充条款），至少 5 个字。'}
                    </span>
                    <span
                      className={cx(
                        'ap-count ap-count-lg num',
                        trimmedLen > MAX_CHARS && 'is-danger',
                        trimmedLen > 0 && trimmedLen < MIN_CHARS && 'is-warn',
                      )}
                    >
                      {charCount.toLocaleString('zh-CN')} / 60,000 字
                    </span>
                  </div>
                </div>
              )}

              {/* 使用示例 */}
              {tab === 'sample' && (
                <div className="ap-samples">
                  <p className="ap-samples-intro">暂无现成合同？选择一份示例载入，可体验完整流程。</p>

                  {samplesLoading ? (
                    <div className="ap-sample-list" aria-hidden>
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="ap-sample-item ap-sample-skel">
                          <div className="ap-sample-item-head">
                            <Skeleton w={72} h={22} r={5} />
                            <Skeleton w={110} h={12} />
                          </div>
                          <Skeleton w="56%" h={20} style={{ marginTop: 12 }} />
                          <Skeleton w="92%" h={13} style={{ marginTop: 10 }} />
                          <Skeleton w="100%" h={36} r={999} style={{ marginTop: 16 }} />
                        </div>
                      ))}
                    </div>
                  ) : samplesError ? (
                    <div className="ap-samples-error" role="alert">
                      <AlertCircle size={20} aria-hidden />
                      <p>示例列表加载失败：{samplesError}</p>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setSamplesReloadKey((k) => k + 1)}
                      >
                        <RotateCcw size={15} aria-hidden />
                        重新加载
                      </button>
                    </div>
                  ) : samples.length === 0 ? (
                    <div className="ap-samples-error">
                      <p>暂无可用示例合同，请切换至「粘贴文本」输入合同。</p>
                    </div>
                  ) : (
                    <ul className="ap-sample-list">
                      {samples.map((s) => {
                        const isRevised = s.id === 'rent-revised';
                        const isLoading = loadingSampleId === s.id;
                        return (
                          <li key={s.id} className="ap-sample-item">
                            <div className="ap-sample-item-head">
                              <div className="ap-sample-item-tags">
                                <span className="tag">{s.contractTypeLabel}</span>
                                {isRevised && <span className="badge badge-cinnabar">修订版示例</span>}
                              </div>
                              <span className="ap-sample-chars">
                                {formatChars(s.charCount)} · {s.roleLabel}视角
                              </span>
                            </div>
                            <h3 className="ap-sample-item-title">{s.title}</h3>
                            <p className="ap-sample-item-desc">{s.description}</p>
                            {s.highlights?.length > 0 && (
                              <ul className="ap-sample-highlights">
                                {s.highlights.slice(0, 4).map((h, i) => (
                                  <li key={i}>{h}</li>
                                ))}
                              </ul>
                            )}
                            <div className="ap-sample-item-foot">
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                onClick={() => void loadSample(s)}
                                disabled={!!loadingSampleId || submitting}
                              >
                                {isLoading ? <Spinner /> : <Sparkles size={15} aria-hidden />}
                                {isLoading ? '正在载入…' : '载入这份示例'}
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <hr className="divider ap-wiz-divider" />

            {/* 合同信息 */}
            <div className="ap-wiz-section">
              <div className="ap-wiz-section-head">
                <h2 className="ap-wiz-section-title">合同信息</h2>
                <span className="ap-wiz-section-note">选填 · 按您的立场审查</span>
              </div>

              <fieldset className="ap-type-fieldset" disabled={locked || submitting}>
                <legend className="label ap-type-legend">合同类型</legend>
                {locked && (
                  <p className="ap-lock-note">
                    <Lock size={13} aria-hidden />
                    修订版沿用原报告的合同类型与审查视角。
                  </p>
                )}
                <div className="ap-type-grid" role="radiogroup" aria-label="合同类型">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={activeType === 'auto'}
                    className={cx('ap-type-option', activeType === 'auto' && 'is-active')}
                    onClick={() => setContractType('auto')}
                    disabled={locked || submitting}
                  >
                    <span className="ap-type-radio" aria-hidden>{activeType === 'auto' && <Check size={12} />}</span>
                    <span className="ap-type-text">
                      <strong>自动识别</strong>
                      <em>不确定类型？根据合同内容自动判断并给出置信度</em>
                    </span>
                  </button>
                  {CONTRACT_TYPES.map((t) => {
                    const meta = CONTRACT_TYPE_META[t];
                    const active = activeType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={cx('ap-type-option', active && 'is-active')}
                        onClick={() => setContractType(t)}
                        disabled={locked || submitting}
                      >
                        <span className="ap-type-radio" aria-hidden>{active && <Check size={12} />}</span>
                        <span className="ap-type-text">
                          <strong>{meta.label}</strong>
                          <em>{meta.audience} · {meta.description}</em>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="ap-role-line">
                <span className="ap-role-icon" aria-hidden>
                  <UserCheck size={15} />
                </span>
                {locked && parentReview ? (
                  <span>
                    当前从：<strong>{parentReview.role}</strong> 视角 审查
                  </span>
                ) : activeType === 'auto' ? (
                  <span>
                    当前视角：<strong>自动识别</strong>，识别后按对应类型的个人方视角审查
                  </span>
                ) : (
                  <span>
                    当前从：<strong>{CONTRACT_TYPE_META[activeType].roleLabel}</strong> 视角 审查
                  </span>
                )}
              </div>

              <div className="field ap-title-field">
                <label className="label" htmlFor="ap-review-title">
                  给这份合同起个名字
                  <span className="optional">选填 · {title.length} / 60</span>
                </label>
                <input
                  id="ap-review-title"
                  type="text"
                  className="input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="为合同命名（选填），例如：合租一居室租房合同"
                  maxLength={60}
                  disabled={submitting}
                />
                <p className="field-hint">未填写时，将按合同类型与体检日期自动命名。</p>
              </div>
            </div>

            {/* 提交 */}
            <div className="ap-wiz-submit">
              <p className="ap-wiz-submit-hint" aria-live="polite">
                {submitting
                  ? '正在体检，请勿关闭页面…'
                  : !inputReady
                    ? tab === 'upload'
                      ? fileError
                        ? '请重新选择符合要求的文件。'
                        : '请先选择要上传的合同文件。'
                      : tab === 'sample'
                        ? '请先载入示例，或切换至「粘贴文本」输入合同。'
                        : trimmedLen === 0
                          ? '请粘贴合同全文（至少 5 个字），或改用示例合同。'
                          : textIssue || ''
                    : '将按当前输入方式提交，通常数秒内完成。'}
              </p>
              <button type="submit" className="btn btn-ink btn-lg ap-wiz-submit-btn" disabled={!canSubmit}>
                {submitting ? <Spinner light /> : null}
                {submitting ? '正在体检…' : '开始体检'}
                {!submitting && <ArrowRight size={18} aria-hidden />}
              </button>
            </div>
          </form>
        </div>

        {/* ---------- 右：说明与贴士 ---------- */}
        <aside className="ap-wizard-side" aria-label="体检说明">
          <section className="card ap-side-card">
            <h2 className="ap-side-title">
              <ListChecks size={17} aria-hidden />
              体检后可获得
            </h2>
            <ul className="ap-side-list ap-side-list-check">
              <li>逐条风险定位：原文引用、严重程度与潜在后果</li>
              <li>每项结论对应的法律依据与施行日期</li>
              <li>可直接替换回合同的修订文本</li>
              <li>三种口吻的协商话术，可直接复制使用</li>
              <li>上传修订版后，呈现安全分前后对比</li>
            </ul>
          </section>

          <section className="card ap-side-card">
            <h2 className="ap-side-title">
              <ClipboardPaste size={17} aria-hidden />
              提交前准备
            </h2>
            <ul className="ap-side-list">
              <li>建议提供完整合同，包含附件与补充条款。</li>
              <li>确认身份视角（租客 / 员工 / 乙方 / 消费者），结论将随之调整。</li>
              <li>身份证号、手机号等敏感信息可预先遮蔽，不影响主要风险识别。</li>
            </ul>
          </section>

          <section className="card ap-side-card ap-side-card-rule">
            <h2 className="ap-side-title">
              <Scale size={17} aria-hidden />
              规则覆盖说明
            </h2>
            <p className="ap-side-text">
              当前规则版本 <strong>2026.12</strong>，已纳入 2025–2026 年施行的《住房租赁条例》、劳动争议司法解释（二）、预付式消费司法解释等法规。
            </p>
            <p className="ap-side-text">
              支持房屋租赁、劳动合同、自由职业 / 服务外包、培训 / 健身预付式与通用合同；扫描件 PDF 暂不支持，请粘贴文本。
            </p>
            <p className="ap-side-disclaimer">
              规则依据核验基准日为 2026-12-14。涉及重大交易或复杂争议，建议同时咨询执业律师或拨打法律服务热线 12348。
            </p>
          </section>
        </aside>
      </div>

      {/* 提交加载遮罩 */}
      {submitting && (
        <div className="ap-wiz-overlay" role="status" aria-live="polite" aria-label="正在生成体检报告">
          <div className="ap-wiz-overlay-inner">
            <span className="eyebrow on-dark">签衡 · 合同体检</span>
            <h2 className="ap-wiz-overlay-title">正在逐条审阅合同…</h2>
            <p className="ap-wiz-overlay-sub">通常数秒内完成，请勿关闭页面。</p>
            <ol className="ap-wiz-steps">
              {STEPS.map((s, i) => (
                <li key={s} className={cx('ap-wiz-step', i === stepIndex && 'is-active')}>
                  <span className="ap-wiz-step-dot" aria-hidden>
                    {i === stepIndex ? <Spinner light /> : <span className="ap-wiz-step-idx">{i + 1}</span>}
                  </span>
                  <span>{s}</span>
                </li>
              ))}
            </ol>
            <div className="ap-wiz-overlay-bar" aria-hidden>
              <span />
            </div>
            <p className="ap-wiz-overlay-foot">
              <Lock size={13} aria-hidden />
              文档仅用于本次分析，仅本人可见
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
