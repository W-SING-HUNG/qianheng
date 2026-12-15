import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Logo } from '../components/ui';
import { Seal, usePageTitle } from './shared';

export function NotFoundPage() {
  usePageTitle('页面走失 404 · 签衡 QianHeng');

  return (
    <div className="mk-nf">
      <header className="mk-nf-head">
        <div className="container mk-nf-head-inner">
          <Link to="/" className="mk-nf-logo" aria-label="签衡 QianHeng 首页">
            <Logo />
          </Link>
          <Link to="/" className="btn btn-ghost btn-sm">
            <ArrowLeft aria-hidden />
            返回首页
          </Link>
        </div>
      </header>

      <main className="mk-nf-main">
        <div className="container mk-nf-inner">
          <div className="mk-nf-art" aria-hidden="true">
            <span className="mk-nf-code num">404</span>
            <Seal size="md" className="mk-nf-seal">
              未找到
            </Seal>
          </div>
          <span className="eyebrow mk-nf-eyebrow">404 · 页面不存在</span>
          <h1 className="mk-h1 mk-nf-title">页面不存在或已调整。</h1>
          <p className="mk-nf-sub">
            链接可能已失效，或页面已迁移。您可返回首页，或查看合同条款库与报告样例。
          </p>
          <div className="mk-nf-actions">
            <Link to="/" className="btn btn-primary btn-lg">
              <ArrowLeft aria-hidden />
              返回首页
            </Link>
            <Link to="/library" className="btn btn-secondary btn-lg">
              查看条款库
              <ArrowRight aria-hidden />
            </Link>
          </div>
          <nav className="mk-nf-links" aria-label="常用入口">
            <Link to="/#quick-check">条款快检</Link>
            <span aria-hidden>·</span>
            <Link to="/#sample">报告样例</Link>
            <span aria-hidden>·</span>
            <Link to="/pricing">方案与价格</Link>
            <span aria-hidden>·</span>
            <Link to="/legal/disclaimer">规则说明</Link>
          </nav>
        </div>
      </main>

      <footer className="mk-nf-foot">
        <p>签衡 QianHeng · 签约之前，先看清每一项风险。</p>
      </footer>
    </div>
  );
}
