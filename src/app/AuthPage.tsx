import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FileCheck2,
  GitCompareArrows,
  Mail,
  PenLine,
  Scale,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { Logo, Spinner } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { ApiError, getErrorMessage } from '../lib/api';
import { cx } from '../lib/format';
import { PasswordInput, isValidEmail, passwordIssue, passwordStrength, safeNext } from './parts';
import './app.css';

type Mode = 'login' | 'register';

function mapAuthError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'INVALID_CREDENTIALS':
        return '邮箱或密码不正确，请重新输入。';
      case 'EMAIL_TAKEN':
        return '该邮箱已注册，请直接登录，或换一个邮箱地址。';
      case 'RATE_LIMITED':
        return '尝试次数过多，请稍等几分钟后再试。';
      case 'VALIDATION_ERROR':
        return err.message || '请检查填写的信息后重试。';
      case 'NETWORK_ERROR':
        return '网络连接失败，请检查网络后重试。';
      default:
        return err.message || '操作失败，请稍后重试。';
    }
  }
  return getErrorMessage(err);
}

const POINTS = [
  { icon: Scale, title: '逐条法律依据', desc: '每项风险均标注法律名称、条号与施行日期，并随法规更新同步维护。' },
  { icon: PenLine, title: '可直接替换的修订文本', desc: '提供可直接替换回合同的条款表述与协商话术，不仅提示修改方向。' },
  { icon: GitCompareArrows, title: '修订版复检对比', desc: '上传修订版后，呈现安全分变化、已解决风险与仍存风险。' },
] as const;

export function AuthPage() {
  const { user, loading, login, register, demoLogin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const nextParam = searchParams.get('next');
  const dest = useMemo(() => safeNext(nextParam), [nextParam]);

  const [mode, setMode] = useState<Mode>(() => (searchParams.get('mode') === 'register' ? 'register' : 'login'));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const strength = passwordStrength(password);
  const pwIssue = password ? passwordIssue(password) : null;
  const busy = submitting || demoLoading;

  if (!loading && user) {
    return <Navigate to={dest} replace />;
  }

  const switchMode = (next: Mode) => {
    if (next === mode || busy) return;
    setMode(next);
    setFieldErrors({});
    setFormError(null);
    setPassword('');
  };

  const validate = (): boolean => {
    const errs: { name?: string; email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) errs.email = '请输入邮箱地址。';
    else if (!isValidEmail(trimmedEmail)) errs.email = '邮箱格式看起来不太对，请检查一下。';

    if (mode === 'register') {
      const trimmedName = name.trim();
      if (!trimmedName) errs.name = '请输入昵称，用于报告与账户显示。';
      else if (trimmedName.length > 30) errs.name = '昵称不能超过 30 个字。';
      const issue = passwordIssue(password);
      if (issue) errs.password = issue;
    } else if (!password) {
      errs.password = '请输入密码。';
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email.trim(), password);
        toast.success(`登录成功，欢迎您，${u.name}`);
      } else {
        const u = await register({ email: email.trim(), name: name.trim(), password });
        toast.success(`账户已创建，欢迎您，${u.name}`);
      }
      navigate(dest, { replace: true });
    } catch (err) {
      const msg = mapAuthError(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    if (busy) return;
    setFormError(null);
    setDemoLoading(true);
    try {
      await demoLogin();
      toast.success('已进入体验账号，3 份示例体检已生成。');
      navigate(dest, { replace: true });
    } catch (err) {
      const msg = mapAuthError(err);
      setFormError(msg);
      toast.error(msg);
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="ap-auth">
      {/* ---------- 左：品牌面板 ---------- */}
      <aside className="ap-auth-brand" aria-label="签衡 QianHeng 产品介绍">
        <span className="ap-auth-watermark" aria-hidden>衡</span>
        <div className="ap-auth-brand-inner">
          <div className="ap-auth-brand-top">
            <Link to="/" className="ap-auth-brand-logo" aria-label="签衡 QianHeng 首页">
              <Logo variant="light" size="md" />
            </Link>
            <span className="ap-auth-brand-tag">合同风险体检与协商辅助系统</span>
          </div>

          <div className="ap-auth-brand-main">
            <span className="eyebrow on-dark">签约前合同体检</span>
            <h1 className="ap-auth-title">
              签约之前，
              <br />
              先看清每一项风险。
            </h1>
            <p className="ap-auth-lede">
              提交租房、劳动、自由职业或预付式合同，数分钟内获得逐条风险体检报告：风险条款、潜在后果、法律依据、修订文本与协商要点。
            </p>

            <ul className="ap-auth-points">
              {POINTS.map((p) => (
                <li key={p.title} className="ap-auth-point">
                  <span className="ap-auth-point-icon" aria-hidden>
                    <p.icon size={17} />
                  </span>
                  <div>
                    <strong>{p.title}</strong>
                    <span>{p.desc}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="ap-sample-card" aria-label="示例风险卡">
              <span className="ap-seal-v" aria-hidden>已体检</span>
              <div className="ap-sample-top">
                <span className="ap-sample-kicker">示例风险 · 房屋租赁合同 第四条</span>
                <span className="badge badge-high">高风险</span>
              </div>
              <p className="ap-sample-quote">
                “租赁期内乙方提前退租的，押金不予退还，并应另行支付相当于两个月租金的违约金。”
              </p>
              <div className="ap-sample-law">
                <Scale size={13} aria-hidden />
                <span>《民法典》第 585 条 · 违约金过分高于损失的可请求适当减少</span>
              </div>
              <p className="ap-sample-fix">
                <span>建议表述</span>押金在扣除实际损失后应于 3 个工作日内退还，违约金以一个月租金为限。
              </p>
            </div>
          </div>

          <div className="ap-auth-brand-foot">
            <span>规则版本 2026.12 · 已纳入 2025–2026 新规</span>
            <span>© 2026 签衡 QianHeng</span>
          </div>
        </div>
      </aside>

      {/* ---------- 右：表单面板 ---------- */}
      <main className="ap-auth-panel">
        <div className="ap-auth-mobile-brand">
          <Link to="/" aria-label="签衡 QianHeng 首页">
            <Logo size="sm" />
          </Link>
          <span>签约之前，先看清每一项风险。</span>
        </div>

        <div className="ap-auth-card card">
          <div className="ap-demo">
            <div className="ap-demo-head">
              <span className="ap-demo-badge">
                <Sparkles size={13} aria-hidden />
                免注册体验
              </span>
              <span className="ap-demo-time">3 份示例体检</span>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-lg btn-block ap-demo-btn"
              onClick={handleDemo}
              disabled={busy}
              aria-busy={demoLoading || undefined}
            >
              {demoLoading ? <Spinner light /> : null}
              <span>{demoLoading ? '正在创建体验账号…' : '进入体验账号'}</span>
              {!demoLoading && <ArrowRight size={18} aria-hidden />}
            </button>
            <p className="ap-demo-note">系统将自动生成 3 份示例体检；数据仅属于本次会话，可随时退出。</p>
          </div>

          <div className="ap-auth-divider" role="separator" aria-label="或使用邮箱">
            <span>或使用邮箱</span>
          </div>

          <div className="tabs ap-auth-tabs" role="tablist" aria-label="登录或创建账户">
            <button
              type="button"
              role="tab"
              id="ap-tab-login"
              aria-selected={mode === 'login'}
              aria-controls="ap-auth-form"
              className={cx('tab', mode === 'login' && 'active')}
              onClick={() => switchMode('login')}
            >
              登录
            </button>
            <button
              type="button"
              role="tab"
              id="ap-tab-register"
              aria-selected={mode === 'register'}
              aria-controls="ap-auth-form"
              className={cx('tab', mode === 'register' && 'active')}
              onClick={() => switchMode('register')}
            >
              创建账户
            </button>
          </div>

          <div className="ap-auth-form-head">
            <h2 className="ap-auth-form-title">{mode === 'login' ? '登录账户' : '创建账户'}</h2>
            <p className="ap-auth-form-sub">
              {mode === 'login'
                ? '登录后查看体检报告与合同档案。'
                : '注册后合同记录长期保存，可随时导出或删除。'}
            </p>
          </div>

          <form
            id="ap-auth-form"
            className="ap-auth-form"
            role="tabpanel"
            aria-labelledby={mode === 'login' ? 'ap-tab-login' : 'ap-tab-register'}
            onSubmit={handleSubmit}
            noValidate
            aria-busy={submitting || undefined}
          >
            {formError && (
              <div className="notice danger ap-auth-alert" role="alert">
                <span>{formError}</span>
              </div>
            )}

            {mode === 'register' && (
              <div className="field">
                <label className="label" htmlFor="ap-auth-name">
                  昵称
                  <span className="optional">{name.trim().length} / 30</span>
                </label>
                <div className="input-wrap">
                  <UserRound className="input-icon" aria-hidden />
                  <input
                    id="ap-auth-name"
                    name="name"
                    type="text"
                    className={cx('input ap-input-with-icon', fieldErrors.name && 'error')}
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined }));
                    }}
                    placeholder="请输入昵称，例如：小林"
                    autoComplete="nickname"
                    maxLength={30}
                    disabled={submitting}
                    aria-invalid={!!fieldErrors.name || undefined}
                    aria-describedby={fieldErrors.name ? 'ap-auth-name-err' : undefined}
                  />
                </div>
                {fieldErrors.name && (
                  <p className="field-error" id="ap-auth-name-err" role="alert">{fieldErrors.name}</p>
                )}
              </div>
            )}

            <div className="field">
              <label className="label" htmlFor="ap-auth-email">邮箱</label>
              <div className="input-wrap">
                <Mail className="input-icon" aria-hidden />
                <input
                  id="ap-auth-email"
                  name="email"
                  type="email"
                  className={cx('input ap-input-with-icon', fieldErrors.email && 'error')}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  }}
                  placeholder="name@example.com"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={120}
                  disabled={submitting}
                  aria-invalid={!!fieldErrors.email || undefined}
                  aria-describedby={fieldErrors.email ? 'ap-auth-email-err' : undefined}
                />
              </div>
              {fieldErrors.email && (
                <p className="field-error" id="ap-auth-email-err" role="alert">{fieldErrors.email}</p>
              )}
            </div>

            <div className="field">
              <label className="label" htmlFor="ap-auth-password">
                密码
                {mode === 'register' && <span className="optional">8–72 位，含字母与数字</span>}
              </label>
              <PasswordInput
                id="ap-auth-password"
                name="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                }}
                placeholder={mode === 'login' ? '请输入密码' : '设置一个不容易被猜到的密码'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={72}
                disabled={submitting}
                invalid={!!fieldErrors.password || (mode === 'register' && !!pwIssue)}
                aria-describedby={fieldErrors.password ? 'ap-auth-password-err' : mode === 'register' ? 'ap-auth-password-hint' : undefined}
              />

              {mode === 'register' && (
                <>
                  <div className="ap-pw-meter" aria-hidden>
                    {[1, 2, 3].map((i) => (
                      <span
                        key={i}
                        className={cx('ap-pw-bar', password && strength.score >= i && `is-on is-${strength.score}`)}
                      />
                    ))}
                    <em className="ap-pw-label">{password ? (pwIssue ? '尚未满足要求' : strength.label) : ' '}</em>
                  </div>
                  <ul className="ap-pw-rules" id="ap-auth-password-hint">
                    <li className={cx(password.length >= 8 && password.length <= 72 && 'ok')}>
                      <Check size={12} aria-hidden /> 8–72 位字符
                    </li>
                    <li className={cx(/[A-Za-z]/.test(password) && 'ok')}>
                      <Check size={12} aria-hidden /> 包含字母
                    </li>
                    <li className={cx(/\d/.test(password) && 'ok')}>
                      <Check size={12} aria-hidden /> 包含数字
                    </li>
                  </ul>
                </>
              )}

              {fieldErrors.password && (
                <p className="field-error" id="ap-auth-password-err" role="alert">{fieldErrors.password}</p>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-ink btn-lg btn-block ap-auth-submit"
              disabled={busy}
              aria-busy={submitting || undefined}
            >
              {submitting ? <Spinner light /> : <FileCheck2 size={18} aria-hidden />}
              {submitting
                ? mode === 'login'
                  ? '正在登录…'
                  : '正在创建账户…'
                : mode === 'login'
                  ? '登录'
                  : '创建账户并进入'}
            </button>
          </form>

          <p className="ap-auth-legal">
            登录即表示同意{' '}
            <Link to="/legal/terms" target="_blank" rel="noreferrer">服务条款</Link>
            {' · '}
            <Link to="/legal/privacy" target="_blank" rel="noreferrer">隐私政策</Link>
            {' · '}
            <Link to="/legal/disclaimer" target="_blank" rel="noreferrer">规则说明</Link>
          </p>
        </div>

        <div className="ap-auth-foot">
          <Link to="/" className="ap-auth-back">
            <ArrowLeft size={15} aria-hidden />
            返回首页
          </Link>
          <span className="ap-auth-foot-note">签衡 QianHeng · 合同风险体检与协商辅助系统 · 规则版本 2026.12</span>
        </div>
      </main>
    </div>
  );
}
