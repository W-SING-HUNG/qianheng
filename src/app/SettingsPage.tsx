import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  FileText,
  Gem,
  Info,
  KeyRound,
  LogOut,
  MessageSquare,
  Scale,
  ShieldCheck,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { Modal, Spinner } from '../components/ui';
import { api, ApiError, getErrorMessage } from '../lib/api';
import { isDemoUser, useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { BETA_NOTE } from '../lib/plans';
import { cx } from '../lib/format';
import { FeedbackForm, PasswordInput, SectionCard, passwordIssue } from './parts';
import './app.css';

export function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const demo = isDemoUser(user);

  /* ---------- 个人资料 ---------- */
  const [name, setName] = useState(user?.name ?? '');
  const [nameTouched, setNameTouched] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const trimmedName = name.trim();
  const nameIssue =
    trimmedName.length === 0
      ? '昵称不能为空，请输入 1–30 个字。'
      : trimmedName.length > 30
        ? '昵称不能超过 30 个字。'
        : null;
  const profileDirty = trimmedName !== (user?.name ?? '');

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    if (nameIssue) return;
    if (!profileDirty) {
      toast.info('昵称没有变化，无需保存。');
      return;
    }
    setProfileSaving(true);
    setProfileError(null);
    try {
      const res = await api.updateProfile({ name: trimmedName });
      setUser(res.user);
      setName(res.user.name);
      setNameTouched(false);
      toast.success('昵称已保存');
    } catch (err) {
      const msg = getErrorMessage(err) || '保存失败，请稍后重试。';
      setProfileError(msg);
      toast.error(msg);
    } finally {
      setProfileSaving(false);
    }
  };

  /* ---------- 修改密码 ---------- */
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwTouched, setPwTouched] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const curErr = !curPw ? '请输入当前密码。' : null;
  const newErr = !newPw ? '请输入新密码。' : passwordIssue(newPw) || (newPw === curPw ? '新密码不能与当前密码相同。' : null);
  const confirmErr = !confirmPw ? '请再次输入新密码。' : confirmPw !== newPw ? '两次输入的新密码不一致。' : null;

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (demo || pwSaving) return;
    setPwTouched(true);
    if (curErr || newErr || confirmErr) return;
    setPwSaving(true);
    setPwError(null);
    try {
      await api.changePassword({ currentPassword: curPw, newPassword: newPw });
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      setPwTouched(false);
      toast.success('密码已更新，下次登录请使用新密码。');
    } catch (err) {
      let msg = getErrorMessage(err) || '修改失败，请稍后重试。';
      if (err instanceof ApiError) {
        if (err.code === 'DEMO_ACCOUNT') msg = '体验账号不支持修改密码。注册正式账户后可开启完整账户安全设置。';
        else if (err.code === 'INVALID_CREDENTIALS' || err.code === 'INVALID_PASSWORD' || err.code === 'WRONG_PASSWORD')
          msg = '当前密码不正确，请重新输入。';
      }
      setPwError(msg);
      toast.error(msg);
    } finally {
      setPwSaving(false);
    }
  };

  /* ---------- 导出数据 ---------- */
  const [exporting, setExporting] = useState(false);
  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await api.exportAccount();
      toast.success('已开始导出，请查看浏览器下载的 qianheng-data-export.json。');
    } catch (err) {
      toast.error(getErrorMessage(err) || '导出失败，请稍后重试。');
    } finally {
      setExporting(false);
    }
  };

  /* ---------- 删除账户 ---------- */
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const closeDelete = useCallback(() => {
    if (deleting) return;
    setDeleteOpen(false);
    setConfirmText('');
    setDeleteError(null);
  }, [deleting]);

  const handleDelete = async () => {
    if (confirmText !== 'DELETE' || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteAccount('DELETE');
      setDeleteOpen(false);
      toast.success('账户已删除，全部数据已清除。');
      // 整页跳转，避免 RequireAuth 在用户状态清空的同一帧抢先重定向到登录页
      window.location.replace('/');
    } catch (err) {
      const msg =
        err instanceof ApiError && err.code === 'DEMO_ACCOUNT'
          ? '体验账号为临时会话，无需删除；退出登录即结束本次会话。'
          : getErrorMessage(err) || '删除失败，请稍后重试。';
      setDeleteError(msg);
      toast.error(msg);
      setDeleting(false);
    }
  };

  /* ---------- 退出登录 ---------- */
  const [loggingOut, setLoggingOut] = useState(false);
  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      toast.success('已退出登录');
      window.location.replace('/');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="ap-page ap-settings">
      <header className="ap-page-head">
        <div className="ap-page-head-text">
          <span className="eyebrow">账户中心</span>
          <h1 className="ap-h1">账户与设置</h1>
          <p className="ap-page-sub">管理个人资料、登录安全与数据。合同数据仅本人可见，可随时导出或删除。</p>
        </div>
      </header>

      <div className="ap-settings-wrap">
        {/* 个人资料 */}
        <SectionCard icon={<UserRound size={18} />} title="个人资料" sub="昵称会显示在总览与报告中；邮箱用于登录。">
          <form className="ap-form" onSubmit={handleProfileSubmit} noValidate>
            <div className="ap-form-grid">
              <div className="field">
                <label className="label" htmlFor="ap-set-name">
                  昵称
                  <span className="optional">{name.trim().length} / 30</span>
                </label>
                <input
                  id="ap-set-name"
                  type="text"
                  className={cx('input', nameTouched && nameIssue && 'error')}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setProfileError(null);
                  }}
                  onBlur={() => setNameTouched(true)}
                  placeholder="请输入昵称"
                  autoComplete="nickname"
                  maxLength={30}
                  disabled={profileSaving}
                  aria-invalid={(nameTouched && !!nameIssue) || undefined}
                  aria-describedby="ap-set-name-hint"
                />
                {nameTouched && nameIssue ? (
                  <p className="field-error" role="alert">{nameIssue}</p>
                ) : (
                  <p className="field-hint" id="ap-set-name-hint">1–30 个字，可随时修改；体验账号也支持改名。</p>
                )}
              </div>

              <div className="field">
                <label className="label" htmlFor="ap-set-email">
                  邮箱
                  <span className="optional">不可修改</span>
                </label>
                <input
                  id="ap-set-email"
                  type="email"
                  className="input ap-input-readonly"
                  value={user?.email ?? ''}
                  readOnly
                  aria-readonly="true"
                  tabIndex={-1}
                />
                <p className="field-hint">邮箱用于登录，暂不支持自助更换。</p>
              </div>
            </div>

            {profileError && (
              <div className="notice danger" role="alert">
                <AlertCircle size={16} aria-hidden />
                <span>{profileError}</span>
              </div>
            )}

            <div className="ap-form-row">
              <div className="ap-plan-inline">
                <span className="ap-plan-inline-label">当前方案</span>
                <span className={cx('badge', demo ? 'badge-cinnabar' : 'badge-jade')}>
                  {demo ? '体验账号' : '体验期免费'}
                </span>
              </div>
              <button type="submit" className="btn btn-ink" disabled={profileSaving}>
                {profileSaving ? <Spinner light /> : null}
                {profileSaving ? '正在保存…' : '保存修改'}
              </button>
            </div>
          </form>
        </SectionCard>

        {/* 登录与安全 */}
        <SectionCard icon={<KeyRound size={18} />} title="登录与安全" sub="定期更换密码，并避免在多个网站使用同一密码。">
          {demo ? (
            <>
              <div className="notice info" role="note">
                <Info size={16} aria-hidden />
                <span>体验账号不支持修改密码。注册正式账户后可开启完整账户安全设置。</span>
              </div>
              <div className="ap-form ap-form-disabled" aria-disabled="true">
                <div className="ap-form-grid ap-form-grid-3">
                  <div className="field">
                    <label className="label" htmlFor="ap-demo-cur">当前密码</label>
                    <PasswordInput id="ap-demo-cur" value="" onChange={() => undefined} placeholder="体验账号不可用" disabled />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="ap-demo-new">新密码</label>
                    <PasswordInput id="ap-demo-new" value="" onChange={() => undefined} placeholder="体验账号不可用" disabled />
                  </div>
                  <div className="field">
                    <label className="label" htmlFor="ap-demo-confirm">确认新密码</label>
                    <PasswordInput id="ap-demo-confirm" value="" onChange={() => undefined} placeholder="体验账号不可用" disabled />
                  </div>
                </div>
                <div className="ap-form-row">
                  <span className="field-hint">体验账号为临时会话，退出登录即结束，无需设置密码。</span>
                  <button type="button" className="btn btn-ink" disabled>更新密码</button>
                </div>
              </div>
            </>
          ) : (
            <form className="ap-form" onSubmit={handlePasswordSubmit} noValidate>
              <div className="ap-form-grid ap-form-grid-3">
                <div className="field">
                  <label className="label" htmlFor="ap-pw-cur">当前密码</label>
                  <PasswordInput
                    id="ap-pw-cur"
                    value={curPw}
                    onChange={(e) => {
                      setCurPw(e.target.value);
                      setPwError(null);
                    }}
                    placeholder="输入当前使用的密码"
                    autoComplete="current-password"
                    maxLength={72}
                    disabled={pwSaving}
                    invalid={pwTouched && !!curErr}
                    aria-describedby={pwTouched && curErr ? 'ap-pw-cur-err' : undefined}
                  />
                  {pwTouched && curErr && (
                    <p className="field-error" id="ap-pw-cur-err" role="alert">{curErr}</p>
                  )}
                </div>

                <div className="field">
                  <label className="label" htmlFor="ap-pw-new">
                    新密码
                    <span className="optional">8–72 位，含字母与数字</span>
                  </label>
                  <PasswordInput
                    id="ap-pw-new"
                    value={newPw}
                    onChange={(e) => {
                      setNewPw(e.target.value);
                      setPwError(null);
                    }}
                    placeholder="设置新的密码"
                    autoComplete="new-password"
                    maxLength={72}
                    disabled={pwSaving}
                    invalid={pwTouched && !!newErr}
                    aria-describedby="ap-pw-new-hint"
                  />
                  {pwTouched && newErr ? (
                    <p className="field-error" id="ap-pw-new-hint" role="alert">{newErr}</p>
                  ) : (
                    <p className="field-hint" id="ap-pw-new-hint">至少 8 位，同时包含字母和数字。</p>
                  )}
                </div>

                <div className="field">
                  <label className="label" htmlFor="ap-pw-confirm">确认新密码</label>
                  <PasswordInput
                    id="ap-pw-confirm"
                    value={confirmPw}
                    onChange={(e) => {
                      setConfirmPw(e.target.value);
                      setPwError(null);
                    }}
                    placeholder="再次输入新密码"
                    autoComplete="new-password"
                    maxLength={72}
                    disabled={pwSaving}
                    invalid={pwTouched && !!confirmErr}
                    aria-describedby={pwTouched && confirmErr ? 'ap-pw-confirm-err' : undefined}
                  />
                  {pwTouched && confirmErr && (
                    <p className="field-error" id="ap-pw-confirm-err" role="alert">{confirmErr}</p>
                  )}
                </div>
              </div>

              {pwError && (
                <div className="notice danger" role="alert">
                  <AlertCircle size={16} aria-hidden />
                  <span>{pwError}</span>
                </div>
              )}

              <div className="ap-form-row">
                <span className="field-hint">修改成功后，下次登录请使用新密码。</span>
                <button type="submit" className="btn btn-ink" disabled={pwSaving}>
                  {pwSaving ? <Spinner light /> : null}
                  {pwSaving ? '正在更新…' : '更新密码'}
                </button>
              </div>
            </form>
          )}
        </SectionCard>

        {/* 当前方案 */}
        <SectionCard icon={<Gem size={18} />} title="当前方案" sub="首发体验期内，所有登录用户均可使用完整功能。">
          <div className="ap-plan-box">
            <div className="ap-plan-box-main">
              <div className="ap-plan-box-head">
                <h3 className="ap-plan-name">首发体验期 · 全部功能免费</h3>
                <span className={cx('badge', demo ? 'badge-cinnabar' : 'badge-jade')}>
                  {demo ? '体验账号' : '体验期免费'}
                </span>
              </div>
              <p className="ap-plan-note">{BETA_NOTE}</p>
              <p className="ap-plan-extra">
                {demo
                  ? '体验账号与正式账户在体验期内功能一致，区别在于数据保存方式与账户安全设置。'
                  : '当前为正式账户，体验期内可使用全部体检、修订版对比、协商话术与导出功能，不设次数限制。'}
              </p>
            </div>
            <Link to="/pricing" className="btn btn-secondary ap-plan-link">
              <Gem size={16} aria-hidden />
              查看方案与权益
            </Link>
          </div>
        </SectionCard>

        {/* 数据与隐私 */}
        <SectionCard icon={<ShieldCheck size={18} />} title="数据与隐私" sub="合同数据仅本人可见，您对数据拥有完整控制权。">
          <ul className="ap-privacy-list">
            <li>
              <ShieldCheck size={17} aria-hidden />
              <div>
                <strong>合同仅本人可见</strong>
                <span>分享默认关闭；开启后分享页仅展示评分与脱敏摘要，不含原文、金额与当事人。</span>
              </div>
            </li>
            <li>
              <CheckCircle2 size={17} aria-hidden />
              <div>
                <strong>不用于模型训练</strong>
                <span>合同只保存在您的账户中，用于生成和回看您自己的报告。</span>
              </div>
            </li>
            <li>
              <Database size={17} aria-hidden />
              <div>
                <strong>可导出、可删除</strong>
                <span>可随时导出全部数据为 JSON，或永久删除账户与全部合同。</span>
              </div>
            </li>
          </ul>

          <div className="ap-export-row">
            <div className="ap-export-text">
              <strong>导出全部数据</strong>
              <span className="field-hint">包含账户信息、全部合同与体检报告，格式为 JSON。</span>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => void handleExport()} disabled={exporting}>
              {exporting ? <Spinner /> : <Download size={16} aria-hidden />}
              {exporting ? '正在打包…' : '导出全部数据（JSON）'}
            </button>
          </div>

          <div className="ap-danger-zone">
            <div className="ap-danger-text">
              <h3 className="ap-danger-title">
                <Trash2 size={16} aria-hidden />
                删除账户
              </h3>
              <p>
                将永久删除：账户信息（昵称、邮箱、密码）、全部合同与体检报告、所有修订版本记录、与账户关联的反馈记录。删除后无法恢复。
              </p>
              {demo && (
                <p className="ap-danger-demo">
                  <Info size={14} aria-hidden />
                  体验账号为临时会话，无需删除；退出登录即结束本次会话。
                </p>
              )}
            </div>
            <button
              type="button"
              className="ap-btn-danger-outline"
              onClick={() => {
                setConfirmText('');
                setDeleteError(null);
                setDeleteOpen(true);
              }}
              disabled={demo}
              title={demo ? '体验账号为临时会话，无需删除' : undefined}
            >
              <Trash2 size={16} aria-hidden />
              删除账户
            </button>
          </div>
        </SectionCard>

        {/* 意见反馈 */}
        <SectionCard
          icon={<MessageSquare size={18} />}
          title="意见反馈"
          sub="如遇问题、发现内容错误或有功能建议，请提交反馈。"
        >
          <FeedbackForm accountEmail={demo ? undefined : user?.email} submitLabel="提交反馈" />
        </SectionCard>

        {/* 法务与规则 */}
        <SectionCard icon={<Scale size={18} />} title="法务与规则" sub="了解服务条款、隐私政策与规则说明。">
          <ul className="ap-legal-list">
            <li>
              <Link to="/legal/terms" target="_blank" rel="noreferrer">
                <FileText size={16} aria-hidden />
                <span>服务条款</span>
                <ExternalLink size={14} aria-hidden />
              </Link>
            </li>
            <li>
              <Link to="/legal/privacy" target="_blank" rel="noreferrer">
                <ShieldCheck size={16} aria-hidden />
                <span>隐私政策</span>
                <ExternalLink size={14} aria-hidden />
              </Link>
            </li>
            <li>
              <Link to="/legal/disclaimer" target="_blank" rel="noreferrer">
                <Scale size={16} aria-hidden />
                <span>规则说明</span>
                <ExternalLink size={14} aria-hidden />
              </Link>
            </li>
          </ul>
          <p className="ap-legal-note">
            规则版本 <strong>2026.12</strong> · 已纳入 2025–2026 年施行的主要法规与司法解释。
          </p>
        </SectionCard>

        {/* 退出登录 */}
        <section className="card ap-section ap-logout-card">
          <div className="ap-logout-row">
            <div>
              <h2 className="ap-section-title">退出登录</h2>
              <p className="ap-section-sub">
                {demo
                  ? '退出后，本次体验会话的 3 份示例体检将无法找回。'
                  : '退出后需要重新输入邮箱与密码才能查看合同档案。'}
              </p>
            </div>
            <button type="button" className="btn btn-secondary" onClick={() => void handleLogout()} disabled={loggingOut}>
              {loggingOut ? <Spinner /> : <LogOut size={16} aria-hidden />}
              {loggingOut ? '正在退出…' : '退出登录'}
            </button>
          </div>
        </section>
      </div>

      {/* 删除账户确认弹窗 */}
      <Modal
        open={deleteOpen}
        onClose={closeDelete}
        title="确认删除账户？"
        subtitle="此操作不可撤销。删除后，以下数据将被永久清除："
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={closeDelete} disabled={deleting}>
              再想想
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => void handleDelete()}
              disabled={confirmText !== 'DELETE' || deleting}
            >
              {deleting ? <Spinner light /> : <Trash2 size={16} aria-hidden />}
              {deleting ? '正在删除…' : '永久删除账户'}
            </button>
          </>
        }
      >
        <ul className="ap-delete-list">
          <li><X size={15} aria-hidden /> 账户信息：昵称、邮箱、密码</li>
          <li><X size={15} aria-hidden /> 全部合同、体检报告与修订版本记录</li>
          <li><X size={15} aria-hidden /> 已开启的分享链接将立即失效</li>
          <li><X size={15} aria-hidden /> 与账户关联的反馈记录</li>
        </ul>
        <div className="notice danger" role="alert">
          <AlertCircle size={16} aria-hidden />
          <span>删除后无法恢复，也无法找回历史报告。如果只是想换一个账号，建议先导出数据。</span>
        </div>
        <div className="field ap-delete-field">
          <label className="label" htmlFor="ap-delete-confirm">
            请输入 <code className="ap-code">DELETE</code> 以确认删除
          </label>
          <input
            id="ap-delete-confirm"
            type="text"
            className="input"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            disabled={deleting}
          />
        </div>
        {deleteError && (
          <div className="notice danger ap-delete-error" role="alert">
            <AlertCircle size={16} aria-hidden />
            <span>{deleteError}</span>
          </div>
        )}
      </Modal>
    </div>
  );
}
