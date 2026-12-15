import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, ScrollText } from 'lucide-react';
import { cx } from '../lib/format';
import { EmptyState } from '../components/ui';
import { LEGAL_DOCS, getLegalDoc } from './content';
import { useEntryHref, usePageTitle } from './shared';

export function LegalPage() {
  const { doc: docParam } = useParams<{ doc: string }>();
  const doc = getLegalDoc(docParam);
  const entryHref = useEntryHref();

  usePageTitle(doc ? `${doc.navLabel} · 签衡 QianHeng` : '未找到文档 · 签衡 QianHeng');

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [doc?.slug]);

  if (!doc) {
    return (
      <div className="mk-legal">
        <div className="container mk-legal-missing">
          <div className="mk-empty-box">
            <EmptyState
              icon={<ScrollText size={24} aria-hidden />}
              title="未找到该文档"
              description="签衡提供《服务条款》《隐私政策》与《规则说明》三份文档，您可从下方选择，或返回首页。"
              action={
                <div className="mk-missing-actions">
                  {LEGAL_DOCS.map((d) => (
                    <Link key={d.slug} to={`/legal/${d.slug}`} className="btn btn-secondary">
                      {d.navLabel}
                    </Link>
                  ))}
                </div>
              }
            />
          </div>
          <p className="mk-detail-back">
            <Link to="/" className="btn-link">
              返回首页
            </Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mk-legal">
      <div className="container">
        <header className="mk-legal-head">
          <span className="eyebrow">{doc.eyebrow}</span>
          <h1 className="mk-h1">{doc.title}</h1>
          <p className="mk-legal-updated">
            最后更新：{doc.updated} <span aria-hidden>·</span> 规则版本 2026.12{' '}
            <span aria-hidden>·</span> 核验基准日 2026-12-14
          </p>
          <p className="mk-legal-summary">{doc.summary}</p>
          <nav className="mk-legal-tabs" aria-label="法律文档">
            {LEGAL_DOCS.map((d) => (
              <Link
                key={d.slug}
                to={`/legal/${d.slug}`}
                className={cx('chip', d.slug === doc.slug && 'active')}
                aria-current={d.slug === doc.slug ? 'page' : undefined}
              >
                {d.navLabel}
              </Link>
            ))}
          </nav>
        </header>

        <div className="mk-legal-grid">
          <aside className="mk-legal-toc" aria-label="本文目录">
            <div className="mk-legal-toc-inner">
              <div className="mk-legal-toc-title">本文目录</div>
              <ol>
                {doc.sections.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.heading.replace(/^[一二三四五六七八九十]+、/, '')}</a>
                  </li>
                ))}
              </ol>
              <div className="mk-legal-toc-foot">
                <span>最后更新</span>
                <strong>{doc.updated}</strong>
              </div>
            </div>
          </aside>

          <article className="mk-legal-body">
            {doc.sections.map((s) => (
              <section key={s.id} id={s.id} className="mk-legal-sec">
                <h2>{s.heading}</h2>
                {s.paragraphs?.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
                {s.list && (
                  <ul>
                    {s.list.map((li, i) => (
                      <li key={i}>{li}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <div className="mk-legal-end">
              <p>如对本文件有疑问、意见或请求，请通过产品内「意见反馈」提交，签衡将及时核实并处理。</p>
              <p>本文档最后更新于 {doc.updated}。</p>
            </div>

            <div className="mk-legal-cta">
              <div>
                <h2>开始合同风险体检</h2>
                <p>约 3 分钟获得逐条风险、法律依据、修订建议与协商话术；支持示例合同体验。</p>
              </div>
              <Link to={entryHref} className="btn btn-primary">
                开始体检
                <ArrowRight aria-hidden />
              </Link>
            </div>

            <p className="mk-legal-switch">
              其他文档：
              {LEGAL_DOCS.filter((d) => d.slug !== doc.slug).map((d, i) => (
                <span key={d.slug}>
                  {i > 0 && <span aria-hidden> · </span>}
                  <Link to={`/legal/${d.slug}`} className="btn-link">
                    {d.navLabel}
                  </Link>
                </span>
              ))}
            </p>
          </article>
        </div>
      </div>
    </div>
  );
}
