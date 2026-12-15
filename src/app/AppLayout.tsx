import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronUp,
  FilePlus2,
  Gem,
  LayoutDashboard,
  LibraryBig,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Logo, Modal } from '../components/ui';
import { isDemoUser, useAuth } from '../lib/auth';
import { useToast } from '../lib/toast';
import { getErrorMessage } from '../lib/api';
import { cx } from '../lib/format';
import { FeedbackForm } from './parts';
import './app.css';

const MAIN_NAV = [
  { to: '/app', label: '总览', icon: LayoutDashboard, end: true },
  { to: '/app/new', label: '新建体检', icon: FilePlus2, end: false },
] as const;

const EXPLORE_NAV = [
  { to: '/library', label: '合同条款库', icon: LibraryBig },
  { to: '/pricing', label: '价格与权益', icon: Gem },
] as const;

export function AppLayout() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeFeedback = useCallback(() => setFeedbackOpen(false), []);

  /* 路由变化时收起抽屉与用户菜单 */
  useEffect(() => {
    setDrawerOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.search]);

  /* 抽屉打开时：锁定 body 滚动 + Esc 关闭 */
  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [drawerOpen]);

  /* 点击外部收起用户菜单 */
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  if (!user) return null;

  const demo = isDemoUser(user);
  const initial = (user.name || user.email || '签').trim().slice(0, 1).toUpperCase();

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    setMenuOpen(false);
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
    <div className="ap-shell">
      {/* 移动端顶部栏 */}
      <header className="ap-topbar">
        <button
          type="button"
          className="ap-topbar-btn"
          onClick={() => setDrawerOpen(true)}
          aria-label="打开导航菜单"
          aria-controls="ap-sidebar"
          aria-expanded={drawerOpen}
        >
          <Menu size={20} aria-hidden />
        </button>
        <Link to="/app" className="ap-topbar-logo" aria-label="签衡 QianHeng 总览">
          <Logo size="sm" />
        </Link>
        <Link to="/app/new" className="btn btn-ink btn-sm ap-topbar-new">
          <Plus size={15} aria-hidden />
          新建体检
        </Link>
      </header>

      {/* 抽屉遮罩 */}
      <div
        className={cx('ap-drawer-overlay', drawerOpen && 'open')}
        onClick={closeDrawer}
        aria-hidden
      />

      {/* 侧边栏 */}
      <aside id="ap-sidebar" className={cx('ap-sidebar', drawerOpen && 'open')} aria-label="应用导航">
        <div className="ap-side-top">
          <Link to="/app" className="ap-side-logo" aria-label="签衡 QianHeng 总览">
            <Logo size="sm" />
          </Link>
          <button type="button" className="ap-side-close" onClick={closeDrawer} aria-label="关闭导航">
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="ap-side-caption">合同档案工作台</div>

        <nav className="ap-nav" aria-label="主导航">
          <span className="ap-nav-label">工作台</span>
          {MAIN_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => cx('ap-nav-link', isActive && 'active')}
              onClick={closeDrawer}
            >
              <item.icon size={18} aria-hidden />
              <span>{item.label}</span>
            </NavLink>
          ))}

          <span className="ap-nav-label">发现</span>
          {EXPLORE_NAV.map((item) => (
            <Link key={item.to} to={item.to} className="ap-nav-link" onClick={closeDrawer}>
              <item.icon size={18} aria-hidden />
              <span>{item.label}</span>
            </Link>
          ))}
          <NavLink
            to="/app/settings"
            className={({ isActive }) => cx('ap-nav-link', isActive && 'active')}
            onClick={closeDrawer}
          >
            <Settings size={18} aria-hidden />
            <span>设置</span>
          </NavLink>
        </nav>

        <div className="ap-side-foot">
          <div className="ap-side-rules">
            <span className="ap-side-rules-icon" aria-hidden>
              <ShieldCheck size={15} />
            </span>
            <div>
              <strong>规则版本 2026.12</strong>
              <span>已纳入 2025–2026 新规</span>
            </div>
          </div>

          <div className="ap-user" ref={userMenuRef}>
            {menuOpen && (
              <div className="ap-user-menu" role="menu" aria-label="账户菜单">
                <button
                  type="button"
                  role="menuitem"
                  className="ap-user-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate('/app/settings');
                  }}
                >
                  <Settings size={16} aria-hidden />
                  设置
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="ap-user-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setFeedbackOpen(true);
                  }}
                >
                  <MessageSquare size={16} aria-hidden />
                  意见反馈
                </button>
                <div className="ap-user-menu-sep" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  className="ap-user-menu-item is-danger"
                  onClick={handleLogout}
                  disabled={loggingOut}
                >
                  <LogOut size={16} aria-hidden />
                  {loggingOut ? '正在退出…' : '退出登录'}
                </button>
              </div>
            )}
            <button
              type="button"
              className={cx('ap-user-btn', menuOpen && 'is-open')}
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="avatar ap-user-avatar" aria-hidden>{initial}</span>
              <span className="ap-user-info">
                <span className="ap-user-name-row">
                  <strong>{user.name}</strong>
                  <span className={cx('badge', demo ? 'badge-cinnabar' : 'badge-jade', 'ap-user-plan')}>
                    {demo ? '体验账号' : '体验期免费'}
                  </span>
                </span>
                <span className="ap-user-email">{user.email}</span>
              </span>
              <ChevronUp size={15} className={cx('ap-user-chev', menuOpen && 'is-open')} aria-hidden />
            </button>
          </div>
        </div>
      </aside>

      {/* 主内容 */}
      <main className="ap-main">
        <div className="ap-main-inner">
          <Outlet />
        </div>
      </main>

      {/* 意见反馈弹窗 */}
      <Modal
        open={feedbackOpen}
        onClose={closeFeedback}
        title="意见反馈"
        subtitle="如遇问题或有功能建议，请提交反馈，签衡将逐条审阅。"
      >
        <FeedbackForm
          compact
          accountEmail={demo ? undefined : user.email}
          onSuccess={closeFeedback}
          submitLabel="提交反馈"
        />
      </Modal>
    </div>
  );
}
