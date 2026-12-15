import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Ellipsis,
  FileDown,
  FileSearch,
  GitCompare,
  Info,
  LoaderCircle,
  PenLine,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  SearchX,
  Share2,
  Trash,
  Upload,
  WandSparkles,
} from 'lucide-react';
import type {
  Finding,
  FindingStatus,
  MissingClause,
  ReviewDetail,
  Severity,
} from '../../shared/types';
import {
  CONTRACT_TYPE_META,
  FINDING_STATUSES,
  FINDING_STATUS_LABEL,
  SEVERITY_LABEL,
} from '../../shared/types';
import {
  CopyButton,
  LegalBasisList,
  Modal,
  ScoreRing,
  SeverityBadge,
} from '../components/ui';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { cx, formatChars, formatCompactMoney, formatDate } from '../lib/format';
import { useToast } from '../lib/toast';
import { CompareView } from './CompareView';
import { NegotiationPanel } from './NegotiationPanel';
import { RiskCard } from './RiskCard';
import { ShareModal } from './ShareModal';
import {
  EXPOSURE_NOTE,
  RULE_VERSION_FALLBACK,
  VERIFY_BASE_DATE,
  deriveStats,
  openPrintPage,
  sealFor,
} from './helpers';
import './report.css';

const TABS = ['risks', 'missing', 'terms', 'negotiation', 'compare', 'text'] as const;
type TabKey = (typeof TABS)[number];

const HELP_LINE =
  '规则说明：本报告依据签衡规则库 2026.12 版（核验基准日 2026-12-14）生成，逐项列明风险条款、法律依据、修订建议与协商要点。咨询渠道：法律服务热线 12348；消费投诉热线 12315；劳动争议可向劳动合同履行地或用人单位所在地劳动人事争议仲裁委员会申请仲裁。';

/* ============================================================
   重命名 Modal
   ============================================================ */
function RenameModal({
  open,
  initialTitle,
  onClose,
  onSave,
}: {
  open: boolean;
  initialTitle: string;
  onClose: () => void;
  onSave: (title: string) => Promise<void>;
}) {
  const [value, setValue] = useState(initialTitle);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setValue(initialTitle);
    setErr(null);
    setSaving(false);
  }, [open, initialTitle]);

  const trimmed = value.trim();
  const len = Array.from(trimmed).length;
  const tooLong = len > 60;
  const invalid = len === 0 || tooLong;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (invalid || saving) return;
    setSaving(true);
    setErr(null);
    try {
      await onSave(trimmed);
    } catch (error) {
      setErr(getErrorMessage(error));
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="重命名这份体检"
      subtitle="起一个好认的名字，之后在「我的体检」里更容易找到它。"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            取消
          </button>
          <button type="submit" form="rp-rename-form" className="btn btn-ink" disabled={invalid || saving}>
            {saving ? <LoaderCircle size={16} className="rp-spin" aria-hidden /> : <Check size={16} aria-hidden />}
            {saving ? '正在保存…' : '保存名称'}
          </button>
        </>
      }
    >
      <form id="rp-rename-form" onSubmit={submit} className="rp-form" noValidate>
        <label className="field">
          <span className="label">
            报告名称
            <span className={cx('rp-counter num', tooLong && 'is-over')}>{len} / 60</span>
          </span>
          <input
            type="text"
            className={cx('input', (tooLong || (err && invalid)) && 'error')}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="例如：合租一居室租房合同 · 12月体检"
            maxLength={80}
            aria-invalid={tooLong || len === 0}
            autoComplete="off"
          />
          {tooLong ? (
            <span className="field-error">名称最多 60 个字，请精简一下。</span>
          ) : len === 0 ? (
            <span className="field-hint">名称不能为空，至少输入 1 个字。</span>
          ) : (
            <span className="field-hint">1–60 个字，仅本人可见。</span>
          )}
        </label>
        {err && (
          <div className="notice danger" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{err}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ============================================================
   删除 Modal
   ============================================================ */
function DeleteModal({
  open,
  title,
  onClose,
  onConfirm,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setBusy(false);
    setErr(null);
  }, [open]);

  const confirm = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    try {
      await onConfirm();
    } catch (error) {
      setErr(getErrorMessage(error));
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="删除这份体检？"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            再想想
          </button>
          <button type="button" className="btn btn-danger" onClick={() => void confirm()} disabled={busy}>
            {busy ? <LoaderCircle size={16} className="rp-spin" aria-hidden /> : <Trash size={16} aria-hidden />}
            {busy ? '正在删除…' : '确认删除'}
          </button>
        </>
      }
    >
      <div className="rp-delete-body">
        <p>
          确定删除《<strong>{title}</strong>》吗？
        </p>
        <div className="notice danger">
          <AlertCircle size={16} aria-hidden />
          <span>
            删除后将同时移除这份合同的<strong>所有版本</strong>与<strong>分享页</strong>，旧链接会立即失效，且<strong>无法恢复</strong>。体验账号也可以删除自己创建的合同。
          </span>
        </div>
        {err && (
          <div className="notice danger" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{err}</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ============================================================
   PDF 不可用降级 Modal
   ============================================================ */
function PdfFallbackModal({
  open,
  reviewId,
  onClose,
}: {
  open: boolean;
  reviewId: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setBusy(false);
  }, [open]);

  const openPrint = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await openPrintPage(reviewId);
      onClose();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="PDF 导出暂时不可用"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button type="button" className="btn btn-ink" onClick={() => void openPrint()} disabled={busy}>
            {busy ? <LoaderCircle size={16} className="rp-spin" aria-hidden /> : <Printer size={16} aria-hidden />}
            {busy ? '正在准备打印页…' : '打开打印页'}
          </button>
        </>
      }
    >
      <div className="rp-pdf-fallback">
        <p>服务端 PDF 生成组件暂不可用，您可使用浏览器打印功能将报告另存为 PDF：</p>
        <ol>
          <li>点击下方「打开打印页」，新窗口会打开适合 A4 排版的完整报告；</li>
          <li>
            在打印页按 <kbd className="kbd">Ctrl</kbd> / <kbd className="kbd">⌘</kbd> + <kbd className="kbd">P</kbd> 打开打印对话框；
          </li>
          <li>目标打印机选择「另存为 PDF」，即可保存到本地。</li>
        </ol>
        <p className="rp-muted-note">打印页链接 10 分钟内有效；过期后回到本页重新打开即可。</p>
      </div>
    </Modal>
  );
}

/* ============================================================
   报告页
   ============================================================ */
export function ReportPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [review, setReview] = useState<ReviewDetail | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [missing, setMissing] = useState<MissingClause[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ code: string; message: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [sevFilter, setSevFilter] = useState<'all' | Severity>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | FindingStatus>('all');
  const [pendingStatus, setPendingStatus] = useState<Record<string, FindingStatus>>({});
  const [pendingMissing, setPendingMissing] = useState<Record<string, boolean>>({});

  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [printBusy, setPrintBusy] = useState(false);

  /* ---------- 加载数据 ---------- */
  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(null);
    setMoreOpen(false);
    setShareOpen(false);
    setRenameOpen(false);
    setDeleteOpen(false);
    setPdfOpen(false);
    setPdfBusy(false);
    setPrintBusy(false);
    setSevFilter('all');
    setStatusFilter('all');
    setPendingStatus({});
    setPendingMissing({});

    api
      .getReview(id)
      .then((data) => {
        if (!alive) return;
        const list = Array.isArray(data.findings) ? data.findings : [];
        setReview(data);
        setFindings(list);
        setMissing(Array.isArray(data.missingClauses) ? data.missingClauses : []);
        const firstHigh = list.find((f) => f.severity === 'high');
        setExpanded(firstHigh ? new Set([firstHigh.id]) : new Set());
        setLoading(false);
      })
      .catch((err) => {
        if (!alive) return;
        setReview(null);
        setLoadError({
          code: err instanceof ApiError ? err.code : 'LOAD_FAILED',
          message: getErrorMessage(err),
        });
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [id, reloadKey]);

  /* ---------- 派生数据 ---------- */
  const versions = review?.versions ?? [];
  const comparison = review?.comparison ?? null;
  const hasCompare = !!comparison || versions.length > 1;
  const keyTerms = review?.keyTerms ?? [];
  const categories = review?.meta?.categories ?? [];
  const ruleVersion = review?.meta?.ruleVersion || RULE_VERSION_FALLBACK;

  const rawTab = searchParams.get('tab');
  let tab: TabKey = (TABS as readonly string[]).includes(rawTab || '') ? (rawTab as TabKey) : 'risks';
  if (tab === 'compare' && !hasCompare && review) tab = 'risks';

  const setTab = useCallback(
    (next: TabKey) => {
      setSearchParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next === 'risks') p.delete('tab');
          else p.set('tab', next);
          return p;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const stats = useMemo(
    () => deriveStats(findings, missing, review?.estimatedExposure ?? review?.meta?.stats?.estimatedExposure),
    [findings, missing, review],
  );

  const maxCat = Math.max(1, ...categories.map((c) => c.count || 0));
  const seal = review ? sealFor(review.grade, stats.total) : null;
  const cmpDelta = comparison
    ? Number.isFinite(comparison.scoreDelta)
      ? comparison.scoreDelta
      : comparison.scoreAfter - comparison.scoreBefore
    : 0;

  const indexed = useMemo(() => findings.map((f, i) => ({ f, index: i + 1 })), [findings]);
  const filtered = useMemo(
    () =>
      indexed.filter(
        ({ f }) =>
          (sevFilter === 'all' || f.severity === sevFilter) &&
          (statusFilter === 'all' || f.status === statusFilter),
      ),
    [indexed, sevFilter, statusFilter],
  );
  const allExpanded = filtered.length > 0 && filtered.every(({ f }) => expanded.has(f.id));

  /* ---------- 风险展开 ---------- */
  const toggleExpand = useCallback((fid: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(fid)) next.delete(fid);
      else next.add(fid);
      return next;
    });
  }, []);

  const toggleAll = () => {
    if (allExpanded) {
      setExpanded(new Set());
    } else {
      setExpanded((prev) => {
        const next = new Set(prev);
        filtered.forEach(({ f }) => next.add(f.id));
        return next;
      });
    }
  };

  /* ---------- 风险状态（乐观更新 + 失败回滚） ---------- */
  const handleStatus = useCallback(
    async (findingId: string, status: FindingStatus) => {
      const target = findings.find((f) => f.id === findingId);
      if (!target || target.status === status) return;
      const prevStatus = target.status;

      setPendingStatus((prev) => ({ ...prev, [findingId]: status }));
      setFindings((list) => list.map((f) => (f.id === findingId ? { ...f, status } : f)));

      try {
        const res = await api.updateFinding(id, findingId, { status });
        setFindings((list) =>
          list.map((f) => (f.id === findingId ? { ...f, ...(res?.finding ?? {}), status: res?.finding?.status ?? status } : f)),
        );
        if (status === 'resolved') toast.success('已标记为「已解决」，进度已更新');
        else if (status === 'accepted') toast.success('已标记为「接受风险」，进度已更新');
        else toast.success(`已标记为「${FINDING_STATUS_LABEL[status]}」`);
      } catch (err) {
        setFindings((list) => list.map((f) => (f.id === findingId ? { ...f, status: prevStatus } : f)));
        toast.error(getErrorMessage(err));
      } finally {
        setPendingStatus((prev) => {
          const next = { ...prev };
          delete next[findingId];
          return next;
        });
      }
    },
    [findings, id, toast],
  );

  /* ---------- 缺失条款采纳（乐观更新 + 失败回滚） ---------- */
  const handleMissingToggle = useCallback(
    async (m: MissingClause) => {
      const nextAccepted = !m.accepted;
      setPendingMissing((prev) => ({ ...prev, [m.id]: true }));
      setMissing((list) => list.map((x) => (x.id === m.id ? { ...x, accepted: nextAccepted } : x)));

      try {
        const res = await api.updateMissing(id, m.id, { accepted: nextAccepted });
        setMissing((list) =>
          list.map((x) =>
            x.id === m.id ? { ...x, ...(res?.missing ?? {}), accepted: res?.missing?.accepted ?? nextAccepted } : x,
          ),
        );
        toast.success(nextAccepted ? '已采纳进清单，签署前记得补上这一条' : '已取消采纳');
      } catch (err) {
        setMissing((list) => list.map((x) => (x.id === m.id ? { ...x, accepted: m.accepted } : x)));
        toast.error(getErrorMessage(err));
      } finally {
        setPendingMissing((prev) => {
          const next = { ...prev };
          delete next[m.id];
          return next;
        });
      }
    },
    [id, toast],
  );

  /* ---------- 标题重命名 ---------- */
  const handleRenameSave = useCallback(
    async (title: string) => {
      const res = await api.updateReview(id, { title });
      setReview((prev) => {
        if (!prev) return prev;
        const nextTitle = res?.title ?? title;
        return {
          ...prev,
          title: nextTitle,
          updatedAt: res?.updatedAt ?? prev.updatedAt,
          versions: (prev.versions ?? []).map((v) => (v.id === prev.id ? { ...v, title: nextTitle } : v)),
        };
      });
      setRenameOpen(false);
      toast.success('标题已更新');
    },
    [id, toast],
  );

  /* ---------- 分享状态同步 ---------- */
  const handleShareChange = useCallback((enabled: boolean, token: string | null) => {
    setReview((prev) => (prev ? { ...prev, shareEnabled: enabled, shareToken: token ?? prev.shareToken } : prev));
  }, []);

  /* ---------- 删除 ---------- */
  const handleDelete = useCallback(async () => {
    await api.deleteReview(id);
    toast.success('体检报告已删除');
    navigate('/app', { replace: true });
  }, [id, navigate, toast]);

  /* ---------- 导出 PDF ---------- */
  const handleExport = useCallback(async () => {
    if (pdfBusy) return;
    setPdfBusy(true);
    try {
      await api.downloadReviewPdf(id);
      toast.success('PDF 已开始下载，请查看浏览器下载列表');
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PDF_UNAVAILABLE') {
        setPdfOpen(true);
      } else {
        toast.error(getErrorMessage(err));
      }
    } finally {
      setPdfBusy(false);
    }
  }, [id, pdfBusy, toast]);

  /* ---------- 打开打印页 ---------- */
  const handleOpenPrint = useCallback(async () => {
    if (printBusy) return;
    setPrintBusy(true);
    try {
      await openPrintPage(id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setPrintBusy(false);
    }
  }, [id, printBusy, toast]);

  /* ---------- 弹窗关闭（保持引用稳定，避免 Modal 重聚焦） ---------- */
  const closeShare = useCallback(() => setShareOpen(false), []);
  const closeRename = useCallback(() => setRenameOpen(false), []);
  const closeDelete = useCallback(() => setDeleteOpen(false), []);
  const closePdf = useCallback(() => setPdfOpen(false), []);

  /* ---------- 「更多」菜单：点击外部 / Esc 关闭 ---------- */
  useEffect(() => {
    if (!moreOpen) return;
    const onDown = (e: MouseEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMoreOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [moreOpen]);

  /* ============================================================
     加载中 / 错误态
     ============================================================ */
  if (loading) {
    return (
      <div className="rp-page rp-skeleton-page" aria-busy="true" aria-live="polite">
        <div className="skeleton rp-sk rp-sk-crumb" />
        <div className="skeleton rp-sk rp-sk-title" />
        <div className="skeleton rp-sk rp-sk-meta" />
        <div className="rp-sk-card card">
          <div className="skeleton rp-sk-ring" />
          <div className="rp-sk-lines">
            <div className="skeleton rp-sk-line" style={{ width: '84%', height: 20 }} />
            <div className="skeleton rp-sk-line" style={{ width: '62%', height: 20 }} />
            <div className="rp-sk-stats">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton rp-sk-stat" />
              ))}
            </div>
            <div className="skeleton rp-sk-line" style={{ width: '100%', height: 10 }} />
          </div>
        </div>
        <div className="skeleton rp-sk rp-sk-tabs" />
        <div className="rp-sk-card card">
          <div className="skeleton rp-sk-line" style={{ width: '46%', height: 22 }} />
          <div className="skeleton rp-sk-line" style={{ width: '92%' }} />
          <div className="skeleton rp-sk-line" style={{ width: '74%' }} />
        </div>
        <p className="rp-sk-note">
          <span className="spinner" aria-hidden /> 正在逐条核对条款与法律依据…
        </p>
      </div>
    );
  }

  if (loadError || !review) {
    const notFound = loadError?.code === 'NOT_FOUND' || loadError?.code === '404';
    return (
      <div className="rp-page">
        <div className="rp-error-state card">
          <span className="rp-error-seal" aria-hidden>
            衡
          </span>
          <h1 className="serif">没有找到这份报告</h1>
          <p>
            {notFound
              ? '该报告可能已被删除，或链接不完整。您可在「我的体检」中查看仍保存的报告。'
              : loadError?.message || '加载报告时出了点问题，请稍后重试。'}
          </p>
          <div className="rp-error-actions">
            <Link to="/app" className="btn btn-ink">
              <ArrowLeft size={16} aria-hidden /> 返回总览
            </Link>
            {!notFound && (
              <button type="button" className="btn btn-secondary" onClick={() => setReloadKey((k) => k + 1)}>
                <RefreshCw size={15} aria-hidden /> 重新加载
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const typeLabel =
    review.contractTypeLabel || CONTRACT_TYPE_META[review.contractType]?.label || '合同';
  const roleLabel = review.meta?.roleLabel || review.role || '个人方视角';
  const originalText = review.originalText || '';
  const charCount = review.charCount || originalText.length;
  const progressPct = stats.total ? Math.round((stats.handled / stats.total) * 100) : 0;

  const handleStatusFor = (fid: string) => (status: FindingStatus) => {
    void handleStatus(fid, status);
  };

  return (
    <div className="rp-page">
      {/* ================= 页头 ================= */}
      <header className="rp-head">
        <nav className="rp-crumb" aria-label="面包屑">
          <Link to="/app" className="rp-crumb-link">
            我的体检
          </Link>
          <span className="rp-crumb-sep" aria-hidden>
            /
          </span>
          <span className="rp-crumb-cur" aria-current="page">
            {review.title}
          </span>
        </nav>

        <div className="rp-title-row">
          <div className="rp-title-wrap">
            <h1 className="rp-title serif">{review.title}</h1>
            <button
              type="button"
              className="rp-title-edit"
              onClick={() => setRenameOpen(true)}
              aria-label="重命名报告"
              title="重命名"
            >
              <Pencil size={15} aria-hidden />
            </button>
          </div>

          {versions.length > 1 && (
            <div className="rp-versions" role="group" aria-label="切换版本">
              {versions.map((v) => {
                const active = v.id === review.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    className={cx('rp-version-btn', active && 'is-active')}
                    aria-current={active ? 'true' : undefined}
                    title={`V${v.version} · ${v.title} · ${v.score} 分`}
                    onClick={() => {
                      if (active) return;
                      navigate(`/app/reviews/${encodeURIComponent(v.id)}${tab !== 'risks' ? `?tab=${tab}` : ''}`);
                    }}
                  >
                    <span className="rp-version-tag">V{v.version}</span>
                    <span className="rp-version-score num">{v.score}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="rp-head-bar">
          <div className="rp-meta">
            <span className="rp-type-tag">{typeLabel}</span>
            <span className="rp-meta-item">{roleLabel}</span>
            <span className="rp-meta-item">V{review.version}</span>
            <span className="rp-meta-item">规则版本 {ruleVersion}</span>
            <span className="rp-meta-item">体检日期 {formatDate(review.createdAt)}</span>
          </div>

          <div className="rp-actions">
            <button type="button" className="btn btn-ink rp-act-primary" onClick={() => setTab('negotiation')}>
              <WandSparkles size={16} aria-hidden /> 生成协商话术
            </button>
            <button
              type="button"
              className="btn btn-secondary rp-act-pdf"
              onClick={() => void handleExport()}
              disabled={pdfBusy}
              aria-busy={pdfBusy}
            >
              {pdfBusy ? (
                <LoaderCircle size={16} className="rp-spin" aria-hidden />
              ) : (
                <FileDown size={16} aria-hidden />
              )}
              {pdfBusy ? '正在生成 PDF…' : '导出 PDF'}
            </button>
            <button type="button" className="btn btn-secondary rp-act-share" onClick={() => setShareOpen(true)}>
              <Share2 size={16} aria-hidden /> 分享
            </button>
            <button
              type="button"
              className="btn btn-ghost rp-act-upload"
              onClick={() => navigate(`/app/new?parent=${encodeURIComponent(id)}`)}
            >
              <Upload size={16} aria-hidden /> 上传修订版
            </button>

            <div className="rp-more" ref={moreRef}>
              <button
                type="button"
                className="btn btn-ghost rp-more-btn"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
              >
                <Ellipsis size={17} aria-hidden /> 更多
              </button>
              {moreOpen && (
                <div className="rp-menu" role="menu" aria-label="更多操作">
                  <button
                    type="button"
                    role="menuitem"
                    className="rp-menu-item"
                    onClick={() => {
                      setMoreOpen(false);
                      setRenameOpen(true);
                    }}
                  >
                    <Pencil size={15} aria-hidden /> 重命名
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="rp-menu-item rp-only-mobile"
                    onClick={() => {
                      setMoreOpen(false);
                      void handleExport();
                    }}
                  >
                    <FileDown size={15} aria-hidden /> 导出 PDF
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="rp-menu-item rp-only-mobile"
                    onClick={() => {
                      setMoreOpen(false);
                      navigate(`/app/new?parent=${encodeURIComponent(id)}`);
                    }}
                  >
                    <Upload size={15} aria-hidden /> 上传修订版
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="rp-menu-item"
                    onClick={() => {
                      setMoreOpen(false);
                      void handleOpenPrint();
                    }}
                    disabled={printBusy}
                  >
                    {printBusy ? (
                      <LoaderCircle size={15} className="rp-spin" aria-hidden />
                    ) : (
                      <Printer size={15} aria-hidden />
                    )}
                    {printBusy ? '正在准备打印页…' : '打印页'}
                  </button>
                  <div className="rp-menu-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="rp-menu-item is-danger"
                    onClick={() => {
                      setMoreOpen(false);
                      setDeleteOpen(true);
                    }}
                  >
                    <Trash size={15} aria-hidden /> 删除报告
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ================= 评分卡 ================= */}
      <section className="rp-score" aria-label="体检总览">
        <div className="rp-score-main">
          <div className="rp-score-ring">
            <ScoreRing score={review.score} grade={review.grade} size={184} />
          </div>

          <div className="rp-score-body">
            <div className="rp-score-summary-wrap">
              <p className="rp-summary serif">
                {review.summary || '这份合同的体检已完成，请查看下方风险清单。'}
              </p>
              {seal && (
                <div className={cx('rp-seal', seal.tone === 'jade' && 'is-jade')} aria-hidden>
                  <span>{seal.text}</span>
                </div>
              )}
            </div>

            <div className="rp-stats" role="group" aria-label="风险数量统计">
              <div className="rp-stat is-high">
                <span className="rp-stat-num num serif">{stats.high}</span>
                <span className="rp-stat-label">
                  <i className="rp-stat-dot" aria-hidden />
                  高风险
                </span>
              </div>
              <div className="rp-stat is-medium">
                <span className="rp-stat-num num serif">{stats.medium}</span>
                <span className="rp-stat-label">
                  <i className="rp-stat-dot" aria-hidden />
                  中风险
                </span>
              </div>
              <div className="rp-stat is-low">
                <span className="rp-stat-num num serif">{stats.low}</span>
                <span className="rp-stat-label">
                  <i className="rp-stat-dot" aria-hidden />
                  提示
                </span>
              </div>
              <div className="rp-stat is-missing">
                <span className="rp-stat-num num serif">{stats.missing}</span>
                <span className="rp-stat-label">
                  <i className="rp-stat-dot" aria-hidden />
                  缺失条款
                </span>
              </div>
            </div>

            <div className="rp-score-foot">
              <div className="rp-exposure">
                <span className="rp-exposure-label">预计风险敞口</span>
                <span className="rp-exposure-num num serif">{formatCompactMoney(stats.exposure)}</span>
                <span className="rp-exposure-note">{EXPOSURE_NOTE}</span>
              </div>

              <div className="rp-progress">
                <div className="rp-progress-head">
                  <span className="rp-progress-title">处理进度</span>
                  <span className="rp-progress-text num">
                    已解决 {stats.resolved} / 共 {stats.total} 项
                    {stats.accepted > 0 ? ` · 接受风险 ${stats.accepted} 项` : ''}
                  </span>
                </div>
                <div
                  className="rp-progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={stats.total || 1}
                  aria-valuenow={stats.handled}
                  aria-label="风险处理进度"
                >
                  <span className="rp-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
                {(stats.negotiating > 0 || stats.open > 0) && (
                  <span className="rp-progress-sub">
                    {stats.negotiating > 0 ? `协商中 ${stats.negotiating} 项` : ''}
                    {stats.negotiating > 0 && stats.open > 0 ? ' · ' : ''}
                    {stats.open > 0 ? `待处理 ${stats.open} 项` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {categories.length > 0 && (
          <div className="rp-cats">
            <span className="rp-cats-label">风险分布</span>
            <div className="rp-cats-list">
              {categories.map((c) => (
                <div key={c.category} className="rp-cat">
                  <div className="rp-cat-top">
                    <span className="rp-cat-name">{c.category}</span>
                    <span className="rp-cat-count num">{c.count}</span>
                  </div>
                  <span className="rp-cat-bar" aria-hidden>
                    <i style={{ width: `${Math.max(8, Math.round(((c.count || 0) / maxCat) * 100))}%` }} />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="rp-score-disc">
          <p>{review.meta?.statement || '本报告由签衡规则引擎依据规则版本 2026.12（核验基准日 2026-12-14）生成。'}</p>
          <span className="rp-rule-stamp num">
            规则版本 {ruleVersion} · 核验基准日 {VERIFY_BASE_DATE}
          </span>
        </div>
      </section>

      {/* ================= 版本对比条 ================= */}
      {comparison && (
        <section className="rp-compare-bar" aria-label="版本对比摘要">
          <div className="rp-compare-text">
            <span className="rp-cb-tag">
              <GitCompare size={14} aria-hidden /> 版本对比
            </span>
            <p>
              V{comparison.baseVersion} 安全分 <strong className="num">{comparison.scoreBefore}</strong>
              <ArrowRight size={14} className="rp-cb-arrow" aria-hidden />
              V{comparison.targetVersion} 安全分 <strong className="num">{comparison.scoreAfter}</strong>
              <span className={cx('rp-cb-delta', cmpDelta > 0 ? 'is-up' : cmpDelta < 0 ? 'is-down' : 'is-flat')}>
                （{cmpDelta > 0 ? '+' : ''}
                {cmpDelta}）
              </span>
              <span className="rp-cb-dot" aria-hidden>
                ·
              </span>
              已解决 {(comparison.resolved ?? []).length} 项
              <span className="rp-cb-dot" aria-hidden>
                ·
              </span>
              仍存在 {(comparison.persisting ?? []).length} 项
              <span className="rp-cb-dot" aria-hidden>
                ·
              </span>
              新增 {(comparison.added ?? []).length} 项
            </p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm rp-cb-btn" onClick={() => setTab('compare')}>
            查看版本对比 <ArrowRight size={14} aria-hidden />
          </button>
        </section>
      )}

      {/* ================= 标签页 ================= */}
      <div className="rp-tabs-wrap">
        <div className="tabs rp-tabs" role="tablist" aria-label="报告内容">
          <button
            type="button"
            role="tab"
            id="rp-tab-risks"
            aria-selected={tab === 'risks'}
            aria-controls="rp-panel-risks"
            className={cx('tab', tab === 'risks' && 'active')}
            onClick={() => setTab('risks')}
          >
            风险清单
            <span className="tab-count num">{stats.total}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="rp-tab-missing"
            aria-selected={tab === 'missing'}
            aria-controls="rp-panel-missing"
            className={cx('tab', tab === 'missing' && 'active')}
            onClick={() => setTab('missing')}
          >
            缺失条款
            <span className="tab-count num">{stats.missing}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="rp-tab-terms"
            aria-selected={tab === 'terms'}
            aria-controls="rp-panel-terms"
            className={cx('tab', tab === 'terms' && 'active')}
            onClick={() => setTab('terms')}
          >
            关键条款
            <span className="tab-count num">{keyTerms.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="rp-tab-negotiation"
            aria-selected={tab === 'negotiation'}
            aria-controls="rp-panel-negotiation"
            className={cx('tab', tab === 'negotiation' && 'active')}
            onClick={() => setTab('negotiation')}
          >
            协商助手
          </button>
          {hasCompare && (
            <button
              type="button"
              role="tab"
              id="rp-tab-compare"
              aria-selected={tab === 'compare'}
              aria-controls="rp-panel-compare"
              className={cx('tab', tab === 'compare' && 'active')}
              onClick={() => setTab('compare')}
            >
              版本对比
              {comparison && cmpDelta !== 0 && (
                <span className={cx('rp-tab-delta num', cmpDelta > 0 ? 'is-up' : 'is-down')}>
                  较上版 {cmpDelta > 0 ? '+' : ''}
                  {cmpDelta}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            role="tab"
            id="rp-tab-text"
            aria-selected={tab === 'text'}
            aria-controls="rp-panel-text"
            className={cx('tab', tab === 'text' && 'active')}
            onClick={() => setTab('text')}
          >
            合同原文
          </button>
        </div>
      </div>

      {/* ================= 风险清单 ================= */}
      {tab === 'risks' && (
        <div className="rp-panel" role="tabpanel" id="rp-panel-risks" aria-labelledby="rp-tab-risks">
          {findings.length === 0 ? (
            <div className="rp-empty card">
              <span className="rp-empty-ico is-jade" aria-hidden>
                <CircleCheck size={26} />
              </span>
              <h3 className="serif">未发现明显风险</h3>
              <p>
                规则引擎已逐条核对合同文本，未命中风险规则。建议继续核对「缺失条款」与「关键条款」。
              </p>
              {stats.missing > 0 && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab('missing')}>
                  查看缺失条款（{stats.missing}）
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="rp-toolbar">
                <div className="rp-filters" role="group" aria-label="按严重度筛选">
                  <button
                    type="button"
                    className={cx('chip rp-chip', sevFilter === 'all' && 'active')}
                    aria-pressed={sevFilter === 'all'}
                    onClick={() => setSevFilter('all')}
                  >
                    全部 <span className="count num">{stats.total}</span>
                  </button>
                  <button
                    type="button"
                    className={cx('chip rp-chip', sevFilter === 'high' && 'active')}
                    aria-pressed={sevFilter === 'high'}
                    onClick={() => setSevFilter('high')}
                  >
                    <span className="rp-chip-dot is-high" aria-hidden />
                    {SEVERITY_LABEL.high} <span className="count num">{stats.high}</span>
                  </button>
                  <button
                    type="button"
                    className={cx('chip rp-chip', sevFilter === 'medium' && 'active')}
                    aria-pressed={sevFilter === 'medium'}
                    onClick={() => setSevFilter('medium')}
                  >
                    <span className="rp-chip-dot is-medium" aria-hidden />
                    {SEVERITY_LABEL.medium} <span className="count num">{stats.medium}</span>
                  </button>
                  <button
                    type="button"
                    className={cx('chip rp-chip', sevFilter === 'low' && 'active')}
                    aria-pressed={sevFilter === 'low'}
                    onClick={() => setSevFilter('low')}
                  >
                    <span className="rp-chip-dot is-low" aria-hidden />
                    {SEVERITY_LABEL.low} <span className="count num">{stats.low}</span>
                  </button>
                </div>

                <div className="rp-toolbar-right">
                  <label className="rp-status-filter">
                    <span className="sr-only">按处理状态筛选</span>
                    <select
                      className="select rp-status-select"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as 'all' | FindingStatus)}
                    >
                      <option value="all">全部状态</option>
                      {FINDING_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {FINDING_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="rp-expand-all" onClick={toggleAll}>
                    {allExpanded ? <ChevronUp size={15} aria-hidden /> : <ChevronDown size={15} aria-hidden />}
                    {allExpanded ? '全部收起' : '全部展开'}
                  </button>
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rp-empty card">
                  <span className="rp-empty-ico" aria-hidden>
                    <SearchX size={26} />
                  </span>
                  <h3 className="serif">没有符合条件的风险</h3>
                  <p>请更换严重程度或处理状态筛选，或清除筛选查看全部 {stats.total} 项风险。</p>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      setSevFilter('all');
                      setStatusFilter('all');
                    }}
                  >
                    <RotateCcw size={14} aria-hidden /> 清除筛选
                  </button>
                </div>
              ) : (
                <div className="rp-risk-list">
                  {filtered.map(({ f, index }) => (
                    <RiskCard
                      key={f.id}
                      finding={f}
                      index={index}
                      expanded={expanded.has(f.id)}
                      onToggle={() => toggleExpand(f.id)}
                      onStatusChange={handleStatusFor(f.id)}
                      pendingStatus={pendingStatus[f.id] ?? null}
                    />
                  ))}
                </div>
              )}

              <p className="rp-list-hint">
                <Info size={14} aria-hidden /> 点击任意一项展开条款原文、法律依据、修订建议与协商要点；标记「已解决」或「接受风险」后，顶部进度将同步更新。
              </p>
            </>
          )}
        </div>
      )}

      {/* ================= 缺失条款 ================= */}
      {tab === 'missing' && (
        <div className="rp-panel" role="tabpanel" id="rp-panel-missing" aria-labelledby="rp-tab-missing">
          <p className="rp-panel-intro">
            <Info size={15} aria-hidden /> 合同未明确约定的条款，风险可能高于已写明的条款。以下条款建议在签署前补充或确认。
          </p>

          {missing.length === 0 ? (
            <div className="rp-empty card">
              <span className="rp-empty-ico is-jade" aria-hidden>
                <CircleCheck size={26} />
              </span>
              <h3 className="serif">必备条款完整</h3>
              <p>规则引擎已核对必备条款清单，未发现缺失。建议对照合同原文逐项确认。</p>
            </div>
          ) : (
            <div className="rp-missing-list">
              {missing.map((m) => {
                const busy = !!pendingMissing[m.id];
                return (
                  <article
                    key={m.id}
                    className={cx('rp-missing', `is-${m.severity}`, m.accepted && 'is-accepted')}
                  >
                    <header className="rp-missing-head">
                      <div className="rp-missing-title-row">
                        <SeverityBadge severity={m.severity} />
                        <h3 className="rp-missing-title serif">{m.title}</h3>
                        {m.accepted && (
                          <span className="rp-accepted-tag">
                            <Check size={12} aria-hidden /> 已采纳进清单
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className={cx('btn btn-sm rp-missing-btn', m.accepted ? 'is-accepted' : 'btn-secondary')}
                        aria-pressed={m.accepted}
                        disabled={busy}
                        onClick={() => void handleMissingToggle(m)}
                      >
                        {busy ? (
                          <LoaderCircle size={15} className="rp-spin" aria-hidden />
                        ) : m.accepted ? (
                          <Check size={15} aria-hidden />
                        ) : (
                          <Plus size={15} aria-hidden />
                        )}
                        {m.accepted ? '已采纳' : '采纳进清单'}
                      </button>
                    </header>

                    {m.why && <p className="rp-prose rp-missing-why">{m.why}</p>}

                    {m.legalBasis?.length > 0 && <LegalBasisList items={m.legalBasis} />}

                    {m.suggestedText && (
                      <div className="rp-revised">
                        <div className="rp-revised-head">
                          <span className="rp-revised-label">
                            <PenLine size={14} aria-hidden /> 建议补写条款
                          </span>
                          <CopyButton
                            text={m.suggestedText}
                            label="复制条款"
                            copiedLabel="已复制"
                            className="rp-copy-btn rp-copy-jade"
                          />
                        </div>
                        <p className="rp-revised-text serif">{m.suggestedText}</p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= 关键条款 ================= */}
      {tab === 'terms' && (
        <div className="rp-panel" role="tabpanel" id="rp-panel-terms" aria-labelledby="rp-tab-terms">
          {keyTerms.length === 0 ? (
            <div className="rp-empty card">
              <span className="rp-empty-ico" aria-hidden>
                <FileSearch size={26} />
              </span>
              <h3 className="serif">未提取到结构化关键条款</h3>
              <p>规则引擎未从原文中识别出结构化关键条款，可直接查看合同原文逐项核对。</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setTab('text')}>
                查看合同原文
              </button>
            </div>
          ) : (
            <>
              <div className="rp-terms-grid">
                {keyTerms.map((t, i) => (
                  <div key={`${t.label}-${i}`} className={cx('rp-term', t.risk && `is-${t.risk}`)}>
                    <div className="rp-term-top">
                      <span className="rp-term-label">{t.label}</span>
                      {t.risk && (
                        <span className={cx('rp-term-flag', `is-${t.risk}`)}>
                          {t.risk === 'high' ? '需重点确认' : t.risk === 'medium' ? '需确认' : '留意'}
                        </span>
                      )}
                    </div>
                    <div className={cx('rp-term-value serif', !t.value && 'is-empty')}>
                      {t.value || '合同未明确'}
                    </div>
                    {t.note && <p className="rp-term-note">{t.note}</p>}
                  </div>
                ))}
              </div>
              <p className="rp-terms-hint">
                <Info size={14} aria-hidden /> 关键条款由规则引擎从原文提取，建议结合合同原文核对。
                <button type="button" className="rp-linkbtn" onClick={() => setTab('text')}>
                  查看合同原文 →
                </button>
              </p>
            </>
          )}
        </div>
      )}

      {/* ================= 协商助手 ================= */}
      {tab === 'negotiation' && (
        <div className="rp-panel" role="tabpanel" id="rp-panel-negotiation" aria-labelledby="rp-tab-negotiation">
          <NegotiationPanel review={review} findings={findings} />
        </div>
      )}

      {/* ================= 版本对比 ================= */}
      {tab === 'compare' && hasCompare && (
        <div className="rp-panel" role="tabpanel" id="rp-panel-compare" aria-labelledby="rp-tab-compare">
          <CompareView review={review} />
        </div>
      )}

      {/* ================= 合同原文 ================= */}
      {tab === 'text' && (
        <div className="rp-panel" role="tabpanel" id="rp-panel-text" aria-labelledby="rp-tab-text">
          <section className="rp-paper">
            <div className="rp-paper-head">
              <div className="rp-paper-head-left">
                <h3 className="rp-paper-title serif">合同原文</h3>
                <span className="rp-paper-count num">
                  {formatChars(charCount)} · {review.meta?.stats?.clauseCount ?? 0} 条条款
                </span>
              </div>
              {originalText && (
                <CopyButton
                  text={originalText}
                  label="复制全文"
                  copiedLabel="已复制全文"
                  className="btn btn-secondary btn-sm"
                />
              )}
            </div>
            {originalText ? (
              <div className="rp-paper-body">{originalText}</div>
            ) : (
              <p className="rp-paper-empty">这份报告没有保存合同原文。</p>
            )}
            <div className="rp-paper-foot">
              <span>
                <Info size={13} aria-hidden /> 原文按体检时的内容完整保存，未作任何改动。
              </span>
            </div>
          </section>
        </div>
      )}

      {/* ================= 规则说明与咨询渠道 ================= */}
      <footer className="rp-disclaimer">
        <div className="rp-disclaimer-mark" aria-hidden>
          衡
        </div>
        <div className="rp-disclaimer-text">
          <strong>规则说明与咨询渠道</strong>
          <p>{HELP_LINE}</p>
        </div>
      </footer>

      {/* ================= 移动端固定操作条 ================= */}
      <div className="rp-mobile-bar no-print">
        <button type="button" className="btn btn-ghost" onClick={() => setShareOpen(true)}>
          <Share2 size={17} aria-hidden /> 分享
        </button>
        <button type="button" className="btn btn-ink rp-mobile-primary" onClick={() => setTab('negotiation')}>
          <WandSparkles size={17} aria-hidden /> 生成协商话术
        </button>
      </div>

      {/* ================= 弹窗 ================= */}
      <ShareModal open={shareOpen} onClose={closeShare} review={review} onShareChange={handleShareChange} />
      <RenameModal open={renameOpen} initialTitle={review.title} onClose={closeRename} onSave={handleRenameSave} />
      <DeleteModal open={deleteOpen} title={review.title} onClose={closeDelete} onConfirm={handleDelete} />
      <PdfFallbackModal open={pdfOpen} reviewId={id} onClose={closePdf} />
    </div>
  );
}
