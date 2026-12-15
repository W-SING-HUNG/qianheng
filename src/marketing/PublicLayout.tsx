import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react';
import { Logo } from '../components/ui';
import { useAuth } from '../lib/auth';
import { cx } from '../lib/format';
import { useEntryHref } from './shared';
import './marketing.css';

const NAV_LINKS: Array<{ label: string; to: string; key: 'how' | 'sample' | 'library' | 'pricing' }> = [
  { label: '服务流程', to: '/#how', key: 'how' },
  { label: '报告样例', to: '/#sample', key: 'sample' },
  { label: '合同条款库', to: '/library', key: 'library' },
  { label: '方案与价格', to: '/pricing', key: 'pricing' },
];

function useActiveKey(): string | null {
  const { pathname, hash } = useLocation();
  if (pathname === '/library' || pathname.startsWith('/library/')) return 'library';
  if (pathname === '/pricing') return 'pricing';
  if (pathname === '/') {
    if (hash === '#how') return 'how';
    if (hash === '#sample') return 'sample';
  }
  return null;
}

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const entryHref = useEntryHref();
  const location = useLocation();
  const activeKey = useActiveKey();
  const [menuOpen, setMenuOpen] = useState(false);

  // 路由变化后关闭移动端菜单
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.search, location.hash]);

  // Esc 关闭 + 打开时锁定滚动
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [menuOpen]);

  return (
    <div className="mk-shell">
      <a className="mk-skip" href="#main-content">
        跳到主要内容
      </a>
      <header className="mk-nav">
        <div className="container mk-nav-inner">
          <Link to="/" className="mk-nav-logo" aria-label="签衡 QianHeng 首页">
            <Logo />
          </Link>

          <nav className="mk-nav-links" aria-label="主导航">
            {NAV_LINKS.map((l) => (
              <Link
                key={l.key}
                to={l.to}
                className={cx('mk-nav-link', activeKey === l.key && 'is-active')}
                aria-current={activeKey === l.key ? 'page' : undefined}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="mk-nav-actions">
            {loading ? (
              <span className="mk-nav-auth-placeholder" aria-hidden />
            ) : user ? (
              <Link to="/app" className="btn btn-ink btn-sm mk-nav-cta">
                进入工作台
                <ArrowUpRight aria-hidden />
              </Link>
            ) : (
              <>
                <Link to="/login" className="mk-nav-login">
                  登录
                </Link>
                <Link to={entryHref} className="btn btn-ink btn-sm mk-nav-cta">
                  免费体检
                </Link>
              </>
            )}
            <button
              type="button"
              className="mk-nav-burger"
              aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
              aria-expanded={menuOpen}
              aria-controls="mk-mobile-menu"
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <>
            <div className="mk-mobile-backdrop" onClick={() => setMenuOpen(false)} aria-hidden />
            <div className="mk-mobile-menu" id="mk-mobile-menu">
              <nav aria-label="移动端导航">
                <ul className="mk-mobile-links">
                  {NAV_LINKS.map((l) => (
                    <li key={l.key}>
                      <Link
                        to={l.to}
                        className={cx('mk-mobile-link', activeKey === l.key && 'is-active')}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span>{l.label}</span>
                        <ArrowRight size={16} aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="mk-mobile-actions">
                {user ? (
                  <Link to="/app" className="btn btn-ink btn-block" onClick={() => setMenuOpen(false)}>
                    进入工作台
                    <ArrowUpRight aria-hidden />
                  </Link>
                ) : (
                  <>
                    <Link
                      to={entryHref}
                      className="btn btn-primary btn-block"
                      onClick={() => setMenuOpen(false)}
                    >
                      免费体检合同
                    </Link>
                    <Link
                      to="/login"
                      className="btn btn-secondary btn-block"
                      onClick={() => setMenuOpen(false)}
                    >
                      登录
                    </Link>
                  </>
                )}
              </div>
              <p className="mk-mobile-note">签约之前，先看清每一项风险。</p>
            </div>
          </>
        )}
      </header>

      <main id="main-content" className="mk-main">
        {children}
      </main>

      <footer className="mk-footer">
        <div className="container mk-footer-inner">
          <div className="mk-footer-brand">
            <Link to="/" className="mk-footer-logo" aria-label="签衡 QianHeng 首页">
              <Logo variant="light" />
            </Link>
            <p className="mk-footer-tag">签约之前，先看清每一项风险。</p>
            <p className="mk-footer-meta">
              合同风险体检与协商辅助系统
              <span className="mk-footer-dot" aria-hidden>
                ·
              </span>
              规则版本 2026.12
            </p>
            <Link to={entryHref} className="btn btn-primary btn-sm mk-footer-cta">
              免费体检合同
              <ArrowRight aria-hidden />
            </Link>
          </div>

          <div className="mk-footer-cols">
            <div className="mk-footer-col">
              <h3>产品</h3>
              <ul>
                <li>
                  <Link to={entryHref}>免费体检</Link>
                </li>
                <li>
                  <Link to="/#sample">报告样例</Link>
                </li>
                <li>
                  <Link to="/library">合同条款库</Link>
                </li>
                <li>
                  <Link to="/pricing">方案与价格</Link>
                </li>
              </ul>
            </div>
            <div className="mk-footer-col">
              <h3>场景</h3>
              <ul>
                <li>
                  <Link to="/library?type=rent">租房合同</Link>
                </li>
                <li>
                  <Link to="/library?type=labor">劳动合同</Link>
                </li>
                <li>
                  <Link to="/library?type=freelance">自由职业 / 外包</Link>
                </li>
                <li>
                  <Link to="/library?type=prepaid">预付式消费</Link>
                </li>
              </ul>
            </div>
            <div className="mk-footer-col">
              <h3>支持</h3>
              <ul>
                <li>
                  <Link to="/#faq">常见问题</Link>
                </li>
                <li>
                  <Link to="/app/settings">意见反馈</Link>
                </li>
                <li>
                  <Link to="/legal/privacy">隐私政策</Link>
                </li>
                <li>
                  <Link to="/legal/disclaimer">规则说明</Link>
                </li>
                <li>
                  <Link to="/legal/terms">服务条款</Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="container mk-footer-bottom">
          <p className="mk-footer-disclaimer">
            签衡 QianHeng · 合同风险体检与协商辅助系统 · 规则版本 2026.12 · 核验基准日 2026-12-14。咨询渠道：法律服务热线 12348 · 消费投诉热线 12315。
          </p>
          <p className="mk-footer-copy">© 2026 签衡 QianHeng · 合同风险体检与协商辅助系统</p>
        </div>
      </footer>
    </div>
  );
}
