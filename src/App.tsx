import { useEffect, useMemo, useRef, useState } from 'react';
import { createInputController } from '@ui-sdk/react/input';
import { DomainAtlas } from './components/DomainAtlas';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FilterSidebar } from './components/FilterSidebar';
import { Divider, Rails } from './components/Frame';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { InsightsView, WeeklyView } from './components/InsightsView';
import { Pagination } from './components/Pagination';
import { RepoCard } from './components/RepoCard';
import { RepoDrawer } from './components/RepoDrawer';
import { RepoListToolbar } from './components/RepoListToolbar';
import { RepoRow } from './components/RepoRow';
import { SiteFooter } from './components/SiteFooter';
import {
  CatalogLoadingPanel,
  EmptyView,
  ErrorView,
  LoadingView,
  PartialDataBanner,
} from './components/StatusViews';
import { exportReposAsCsv, filterAndSortRepos } from './data/searchEngine';
import { useCatalog } from './hooks/useCatalog';
import { useTheme } from './hooks/useTheme';
import { useUrlFilters } from './hooks/useUrlFilters';
import { t } from './i18n/translations';
import type { Lang, RepoRecord } from './types/catalog';

const APP_VERSION = __APP_VERSION__;
const EXPORT_LIMIT = 5000;

function triggerDownload(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking in the same tick can cancel the download in Safari/Firefox.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function App() {
  const { dark, toggleTheme } = useTheme();
  const {
    shell,
    catalog,
    changelog,
    metaLoading,
    recordsLoading,
    progress,
    metaError,
    recordsError,
    warnings,
    reload,
    retryRecords,
  } = useCatalog();
  const { filters, activeTab, setActiveTab, updateFilters, resetFilters } = useUrlFilters();
  const [dismissedWarningsKey, setDismissedWarningsKey] = useState('');

  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('ohp_lang');
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {
      // ignore storage errors
    }
    // English entry links for first-time visitors. The lang filter selects a programming language.
    return new URLSearchParams(window.location.search).get('ui') === 'en' ? 'en' : 'zh';
  });
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [searchController] = useState(createInputController);
  const searchAnchorRef = useRef<HTMLDivElement>(null);

  const openSearch = () => {
    searchAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    searchController.focus();
  };

  // "/" or Ctrl/Cmd+K focuses the hero search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const editable = el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable;
      if (!editable && (e.key === '/' || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)))) {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  const [inspectedRepo, setInspectedRepo] = useState<RepoRecord | null>(null);
  const [bilingualDesc, setBilingualDesc] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ohp_bilingual');
      if (saved === '0') return false;
    } catch {
      // ignore
    }
    return true;
  });

  useEffect(() => {
    try {
      localStorage.setItem('ohp_bilingual', bilingualDesc ? '1' : '0');
    } catch {
      // ignore
    }
  }, [bilingualDesc]);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    try {
      localStorage.setItem('ohp_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const filteredRepos = useMemo(() => {
    if (!catalog) return [];
    return filterAndSortRepos(catalog, filters);
  }, [catalog, filters]);

  const totalPages = Math.max(1, Math.ceil(filteredRepos.length / filters.pageSize));
  const safePage = Math.min(filters.page, totalPages);

  useEffect(() => {
    if (catalog && filters.page > totalPages) {
      updateFilters({ page: totalPages }, false);
    }
  }, [catalog, filters.page, totalPages, updateFilters]);

  const pageSlice = useMemo(() => {
    const start = (safePage - 1) * filters.pageSize;
    return filteredRepos.slice(start, start + filters.pageSize);
  }, [filteredRepos, safePage, filters.pageSize]);

  const handleExportCsv = () => {
    if (!catalog) return;
    triggerDownload(exportReposAsCsv(catalog, filteredRepos.slice(0, EXPORT_LIMIT)), 'openhistpolindex-filtered.csv', 'text/csv;charset=utf-8');
  };

  const handleExportJson = () => {
    const payload = filteredRepos.slice(0, EXPORT_LIMIT).map((r) => ({
      full_name: r.fullName,
      platform: r.platformId,
      url: r.url,
      stars: r.stars,
      forks: r.forks,
      language: r.language,
      license: r.license,
      release_tag: r.releaseTag,
      install_cmd: r.installCmd,
      pushed_days_ago: r.pushedDays,
      description: r.desc,
      topics: r.topics,
    }));
    triggerDownload(JSON.stringify(payload, null, 2), 'openhistpolindex-filtered.json', 'application/json');
  };

  const handleJumpToRepo = (fullName: string) => {
    const found = catalog?.repoByNameLower.get(fullName.toLowerCase());
    if (found) {
      setInspectedRepo(found);
    } else {
      setActiveTab('catalog');
      updateFilters({ q: fullName });
    }
  };

  const goHome = () => {
    setActiveTab('catalog');
    resetFilters();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const warningsKey = warnings.map((w) => `${w.source}:${w.status ?? w.kind}`).join('|');
  const visibleWarnings = warningsKey && warningsKey !== dismissedWarningsKey ? warnings : [];

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-clip">
      <Rails />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-full focus:text-xs focus:font-semibold"
        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
      >
        {t(lang, 'skipToContent')}
      </a>

      <Header
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
        dark={dark}
        onToggleTheme={toggleTheme}
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        onHome={goHome}
        onOpenSearch={openSearch}
      />

      {metaLoading && !shell && (
        <main id="main-content" className="relative flex-1">
          <LoadingView lang={lang} />
        </main>
      )}
      {!metaLoading && !shell && metaError && (
        <main id="main-content" className="relative flex-1">
          <ErrorView lang={lang} error={metaError} onRetry={reload} />
        </main>
      )}

      {shell && (
        <>
          <ErrorBoundary
            scope="panel"
            contained
            lang={lang}
            sectionName={t(lang, 'sectionHero')}
            resetKey={activeTab}
          >
            <Hero
              lang={lang}
              meta={shell.meta}
              platforms={shell.platforms}
              version={APP_VERSION}
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              query={filters.q}
              onQueryChange={(q) => updateFilters({ q })}
              searchController={searchController}
              searchAnchorRef={searchAnchorRef}
              onSelectNiche={() => {
                setActiveTab('catalog');
                updateFilters({ preset: 'niche' });
              }}
              onSelectBeyondGithub={() => {
                setActiveTab('catalog');
                updateFilters({ preset: 'beyond-github', platform: '' });
              }}
            />
          </ErrorBoundary>
          <Divider />

          {visibleWarnings.length > 0 && (
            <PartialDataBanner
              lang={lang}
              warnings={visibleWarnings}
              onDismiss={() => setDismissedWarningsKey(warningsKey)}
            />
          )}

          {activeTab === 'catalog' && (
            <>
              <DomainAtlas
                domains={shell.meta.domains}
                totalRepos={shell.meta.total_repos}
                selectedDomain={filters.domain}
                selectedSub={filters.sub}
                lang={lang}
                onSelectDomain={(domId) => updateFilters({ domain: domId, sub: '' })}
                onSelectSub={(subId) => updateFilters({ sub: subId })}
              />

              <main
                id="main-content"
                className="relative max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-6 flex gap-8 flex-1 min-w-0"
              >
                <FilterSidebar
                  meta={shell.meta}
                  platforms={shell.platforms}
                  filters={filters}
                  lang={lang}
                  version={APP_VERSION}
                  onUpdate={(patch) => updateFilters(patch)}
                  onReset={resetFilters}
                  mobileOpen={mobileFiltersOpen}
                  onCloseMobile={() => setMobileFiltersOpen(false)}
                />

                <div className="flex-1 min-w-0">
                  <RepoListToolbar
                    totalMatches={filteredRepos.length}
                    exportLimit={EXPORT_LIMIT}
                    filters={filters}
                    catalog={shell}
                    lang={lang}
                    loading={recordsLoading && !recordsError}
                    bilingualDesc={bilingualDesc}
                    onToggleBilingualDesc={() => setBilingualDesc((v) => !v)}
                    mobileFiltersOpen={mobileFiltersOpen}
                    onUpdate={(patch, reset = true) => updateFilters(patch, reset)}
                    onOpenMobileFilters={() => setMobileFiltersOpen(true)}
                    onExportCsv={handleExportCsv}
                    onExportJson={handleExportJson}
                  />

                  <ErrorBoundary
                    scope="panel"
                    lang={lang}
                    sectionName={t(lang, 'sectionCatalog')}
                    resetKey={`${filters.viewMode}-${safePage}`}
                  >
                    {recordsError ? (
                      <ErrorView lang={lang} error={recordsError} onRetry={retryRecords} inline />
                    ) : recordsLoading || !catalog ? (
                      <CatalogLoadingPanel
                        lang={lang}
                        progress={progress}
                        viewMode={filters.viewMode}
                      />
                    ) : pageSlice.length === 0 ? (
                      <EmptyView lang={lang} onReset={resetFilters} />
                    ) : (
                      <>
                        {filters.viewMode === 'list' ? (
                          <div className="space-y-3">
                            {pageSlice.map((repo) => (
                              <RepoRow
                                key={repo.id}
                                repo={repo}
                                catalog={catalog}
                                lang={lang}
                                bilingualDesc={bilingualDesc}
                                query={filters.q}
                                onInspect={setInspectedRepo}
                                onSelectDomain={(domId) => updateFilters({ domain: domId, sub: '' })}
                                onSelectPlatform={(platformId) => updateFilters({ platform: platformId })}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                            {pageSlice.map((repo) => (
                              <RepoCard
                                key={repo.id}
                                repo={repo}
                                catalog={catalog}
                                lang={lang}
                                bilingualDesc={bilingualDesc}
                                query={filters.q}
                                onInspect={setInspectedRepo}
                                onSelectDomain={(domId) => updateFilters({ domain: domId, sub: '' })}
                                onSelectPlatform={(platformId) => updateFilters({ platform: platformId })}
                              />
                            ))}
                          </div>
                        )}

                        <Pagination
                          page={safePage}
                          pageSize={filters.pageSize}
                          totalItems={filteredRepos.length}
                          lang={lang}
                          onPageChange={(page) => {
                            updateFilters({ page }, false);
                            document.getElementById('main-content')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }}
                          onPageSizeChange={(pageSize) => updateFilters({ pageSize })}
                        />
                      </>
                    )}
                  </ErrorBoundary>
                </div>
              </main>
            </>
          )}

          {activeTab === 'weekly' && (
            <main id="main-content" className="relative flex-1 min-w-0">
              <ErrorBoundary
                scope="panel"
                contained
                lang={lang}
                sectionName={t(lang, 'sectionWeekly')}
                resetKey={activeTab}
              >
                {recordsError ? (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
                    <ErrorView lang={lang} error={recordsError} onRetry={retryRecords} inline />
                  </div>
                ) : recordsLoading || !catalog ? (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
                    <CatalogLoadingPanel lang={lang} progress={progress} viewMode="list" />
                  </div>
                ) : (
                  <WeeklyView
                    changelog={changelog}
                    catalog={catalog}
                    lang={lang}
                    bilingualDesc={bilingualDesc}
                    onJumpToRepo={handleJumpToRepo}
                  />
                )}
              </ErrorBoundary>
            </main>
          )}

          {activeTab === 'insights' && (
            <main id="main-content" className="relative flex-1 min-w-0">
              <ErrorBoundary
                scope="panel"
                contained
                lang={lang}
                sectionName={t(lang, 'sectionInsights')}
                resetKey={activeTab}
              >
                {recordsError ? (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
                    <ErrorView lang={lang} error={recordsError} onRetry={retryRecords} inline />
                  </div>
                ) : recordsLoading || !catalog ? (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
                    <CatalogLoadingPanel lang={lang} progress={progress} viewMode="grid" />
                  </div>
                ) : (
                  <InsightsView
                    catalog={catalog}
                    lang={lang}
                    onFilterPlatform={(platform) => {
                      setActiveTab('catalog');
                      updateFilters({ platform });
                    }}
                    onFilterDomain={(domain) => {
                      setActiveTab('catalog');
                      updateFilters({ domain, sub: '' });
                    }}
                    onFilterLang={(langName) => {
                      setActiveTab('catalog');
                      updateFilters({ lang: langName });
                    }}
                    onFilterSource={(source) => {
                      setActiveTab('catalog');
                      updateFilters({ source });
                    }}
                    onFilterLicense={(license) => {
                      setActiveTab('catalog');
                      updateFilters({ license });
                    }}
                  />
                )}
              </ErrorBoundary>
            </main>
          )}

          {catalog && (
            <ErrorBoundary
              scope="panel"
              lang={lang}
              sectionName={t(lang, 'sectionDrawer')}
              resetKey={inspectedRepo?.id ?? 'closed'}
              onReset={() => setInspectedRepo(null)}
            >
              <RepoDrawer
                repo={inspectedRepo}
                catalog={catalog}
                lang={lang}
                onClose={() => setInspectedRepo(null)}
                onInspect={setInspectedRepo}
                onSelectDomain={(domId) => {
                  setActiveTab('catalog');
                  updateFilters({ domain: domId, sub: '' });
                }}
                onSelectPlatform={(platformId) => {
                  setActiveTab('catalog');
                  updateFilters({ platform: platformId });
                }}
              />
            </ErrorBoundary>
          )}
        </>
      )}

      <SiteFooter
        lang={lang}
        version={APP_VERSION}
        meta={shell?.meta ?? null}
        onChangeTab={setActiveTab}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
      />
    </div>
  );
}

export default App;
