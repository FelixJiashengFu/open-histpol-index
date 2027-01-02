import { CHANGELOG_URL, REPO_URL } from '../data/projectLinks';
import { t, toBcp47 } from '../i18n/translations';
import type { CatalogMeta, Lang, ViewTab } from '../types/catalog';
import { Column, Divider } from './Frame';

interface SiteFooterProps {
  lang: Lang;
  version: string;
  meta: CatalogMeta | null;
  onChangeTab: (tab: ViewTab) => void;
  onToggleLang: () => void;
}

export function SiteFooter({ lang, version, meta, onChangeTab, onToggleLang }: SiteFooterProps) {
  const zh = lang === 'zh';
  const go = (tab: ViewTab) => () => {
    onChangeTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const columns: { title: string; links: { label: string; href?: string; onClick?: () => void }[] }[] = [
    {
      title: t(lang, 'footerExplore'),
      links: [
        { label: t(lang, 'tabCatalog'), onClick: go('catalog') },
        { label: t(lang, 'tabGuides'), onClick: go('guides') },
        { label: t(lang, 'tabWeekly'), onClick: go('weekly') },
        { label: t(lang, 'tabInsights'), onClick: go('insights') },
      ],
    },
    {
      title: t(lang, 'footerApiMcp'),
      links: [
        { label: t(lang, 'footerOpenApi'), href: './api/v1/index.json' },
        { label: t(lang, 'footerAtomFeed'), href: zh ? './feed.zh.xml' : './feed.xml' },
        { label: t(lang, 'footerLlmsTxt'), href: './llms.txt' },
        { label: t(lang, 'footerMcpCli'), href: `${REPO_URL}/blob/main/mcp/README.md` },
      ],
    },
    {
      title: t(lang, 'footerRawData'),
      links: [
        { label: t(lang, 'footerDataRepos'), href: `${REPO_URL}/blob/main/public/data/repos.json` },
        { label: t(lang, 'footerDataMeta'), href: `${REPO_URL}/blob/main/public/data/meta.json` },
        { label: t(lang, 'footerDataDescZh'), href: `${REPO_URL}/blob/main/public/data/desc_zh.json` },
        { label: t(lang, 'methodologyLink'), href: `${REPO_URL}/blob/main/docs/METHODOLOGY_AND_ARCHITECTURE${zh ? '.zh-CN' : ''}.md` },
      ],
    },
    {
      title: t(lang, 'footerProject'),
      links: [
        { label: zh ? '在 GitHub 上点星' : 'Star on GitHub', href: REPO_URL },
        { label: t(lang, 'navChangelog'), href: CHANGELOG_URL },
        { label: t(lang, 'submitRepo'), href: `${REPO_URL}/issues/new?template=submit-repo.yml` },
        { label: t(lang, 'footerContributing'), href: `${REPO_URL}/blob/main/CONTRIBUTING.md` },
      ],
    },
  ];

  const linkCls = 'text-[13px] hover:underline underline-offset-4 cursor-pointer text-left';

  return (
    <footer className="mt-auto relative">
      <Divider />
      <Column className="py-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.6fr_repeat(4,1fr)]">
        <div className="sm:col-span-2 lg:col-span-1 max-w-sm">
          <div className="flex items-center gap-2.5">
            <img src="./favicon.svg?v=histpol" alt="" aria-hidden="true" width="32" height="32" />
            <span className="text-[17px] tracking-tight" style={{ color: 'var(--text-primary)' }}>
              <span className="font-light">Open</span>
              <span className="font-semibold">HistPolIndex</span>
            </span>
          </div>
          <p className="mt-3 text-[13px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {t(lang, 'footerTagline')}
          </p>
          <a
            href={CHANGELOG_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="press mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-medium"
            style={{ borderColor: 'var(--border-default)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface)' }}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-green)' }} aria-hidden="true" />
            <span className="font-mono-num">v{version}</span>
            <span aria-hidden="true">·</span>
            <span>{t(lang, 'whatsNew')}</span>
          </a>
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <h2 className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {col.title}
            </h2>
            <ul className="mt-3 space-y-2" style={{ color: 'var(--text-muted)' }}>
              {col.links.map((l) => (
                <li key={l.label}>
                  {l.href ? (
                    <a href={l.href} target="_blank" rel="noopener noreferrer" className={linkCls}>
                      {l.label}
                    </a>
                  ) : (
                    <button type="button" onClick={l.onClick} className={linkCls}>
                      {l.label}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Column>
      <Divider />
      <Column className="py-5 flex flex-wrap items-center justify-between gap-3 text-[12px]" >
        <p style={{ color: 'var(--text-muted)' }}>
          <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noopener noreferrer" className="hover:underline underline-offset-4">
            {t(lang, 'footerLicense')}
          </a>
          {' · '}
          {t(lang, 'footerBuiltBy')}
          {meta ? ` · ${t(lang, 'footerToolsCount', { count: meta.total_repos })}` : ''}
        </p>
        <div className="flex items-center gap-1 rounded-full border p-0.5" style={{ borderColor: 'var(--border-default)' }}>
          {(['zh', 'en'] as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              lang={toBcp47(l)}
              aria-pressed={lang === l}
              onClick={() => lang !== l && onToggleLang()}
              className="press rounded-full px-2.5 py-1 font-medium cursor-pointer"
              style={{
                backgroundColor: lang === l ? 'var(--accent-primary-soft)' : 'transparent',
                color: lang === l ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {l === 'zh' ? '简体中文' : 'English'}
            </button>
          ))}
        </div>
      </Column>
    </footer>
  );
}
