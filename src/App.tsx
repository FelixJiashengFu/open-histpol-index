import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createInputController } from '@ui-sdk/react/input';
import { Info, X } from 'lucide-react';
import { DomainAtlas } from './components/DomainAtlas';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FilterSidebar } from './components/FilterSidebar';
import { Divider, Rails } from './components/Frame';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { GuidesView } from './components/GuidesView';
import { InsightsView, WeeklyView } from './components/InsightsView';
import { LiveAnnouncerProvider, useLiveAnnouncer } from './components/LiveAnnouncer';
import { Pagination } from './components/Pagination';
import { RepoCard } from './components/RepoCard';
import { RepoDrawer } from './components/RepoDrawer';
import { RepoListToolbar, type PendingExportKind } from './components/RepoListToolbar';
import { RepoRow } from './components/RepoRow';
import { SiteFooter } from './components/SiteFooter';
import {
  CatalogLoadingPanel,
  EmptyView,
  ErrorView,
  LoadingView,
  PartialDataBanner,
} from './components/StatusViews';
import { safeHttpUrl } from './data/safeUrl';
import { buildEntryCitations } from './data/citations';
import { exportReposAsCsv, filterAndSortRepos } from './data/searchEngine';
import { useCatalog } from './hooks/useCatalog';
import { useSaved } from './hooks/useSaved';
import { useTheme } from './hooks/useTheme';
import { DEFAULT_FILTERS, useUrlFilters } from './hooks/useUrlFilters';
import { t, toBcp47 } from './i18n/translations';
import type { Lang, RepoRecord } from './types/catalog';

const APP_VERSION = __APP_VERSION__;
const EXPORT_LIMIT = 5000;

type ExportFormat = 'CSV' | 'JSON' | 'BibTeX';

const EXPORT_FORMAT_LABELS: Record<PendingExportKind, ExportFormat> = {
  csv: 'CSV',
  json: 'JSON',
  bibtex: 'BibTeX',
};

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

function AppContent() {
  const { dark, toggleTheme } = useTheme();
  const {
    shell,
    catalog,
    changelog,
    loading,
    isHydratingFull,
    progress,
    metaError,
    recordsError,
    warnings,
    reload,
    retryRecords,
  } = useCatalog();
  const { filters, activeTab, repoParam, guideParam, setActiveTab, setRepoParam, setGuide, updateFilters, resetFilters } =
    useUrlFilters();
  const { names: savedList, toggle: toggleSaved } = useSaved();
  const savedNames = useMemo(() => new Set(savedList), [savedList]);
  const [dismissedWarningsKey, setDismissedWarningsKey] = useState('');
  const { announce } = useLiveAnnouncer();
  const [retryingLoad, setRetryingLoad] = useState(false);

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
  const [heroExpanded, setHeroExpanded] = useState(false);
  const trimmedRepoParam = repoParam.trim();
  const inspectedRepo = useMemo<RepoRecord | null>(() => {
    if (!catalog || !trimmedRepoParam) return null;
    return catalog.repoByNameLower.get(trimmedRepoParam.toLowerCase()) ?? null;
  }, [catalog, trimmedRepoParam]);

  const [searchController] = useState(createInputController);
  const searchAnchorRef = useRef<HTMLDivElement>(null);
  const isModalOpen = mobileFiltersOpen || trimmedRepoParam !== '';

  const hasActiveDiscovery =
    activeTab !== 'catalog' ||
    filters.q !== DEFAULT_FILTERS.q ||
    filters.domain !== DEFAULT_FILTERS.domain ||
    filters.sub !== DEFAULT_FILTERS.sub ||
    filters.era !== DEFAULT_FILTERS.era ||
    filters.region !== DEFAULT_FILTERS.region ||
    filters.platform !== DEFAULT_FILTERS.platform ||
    filters.preset !== DEFAULT_FILTERS.preset ||
    filters.lang !== DEFAULT_FILTERS.lang ||
    filters.stars !== DEFAULT_FILTERS.stars ||
    filters.freshness !== DEFAULT_FILTERS.freshness ||
    filters.hideArchived !== DEFAULT_FILTERS.hideArchived ||
    filters.source !== DEFAULT_FILTERS.source ||
    filters.license !== DEFAULT_FILTERS.license ||
    filters.sort !== DEFAULT_FILTERS.sort ||
    filters.viewMode !== DEFAULT_FILTERS.viewMode ||
    filters.page !== DEFAULT_FILTERS.page ||
    filters.pageSize !== DEFAULT_FILTERS.pageSize;

  useEffect(() => {
    if (!hasActiveDiscovery) {
      setHeroExpanded(false);
    }
  }, [hasActiveDiscovery]);

  const handleChangeTab = (tab: typeof activeTab) => {
    setHeroExpanded(false);
    setActiveTab(tab);
  };

  const isHeroCompact = hasActiveDiscovery && !heroExpanded;

  const prevCompactRef = useRef(isHeroCompact);
  useEffect(() => {
    if (isHeroCompact && !prevCompactRef.current && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    prevCompactRef.current = isHeroCompact;
  }, [isHeroCompact]);

  const openSearch = useCallback(() => {
    searchAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    searchController.focus();
  }, [searchController]);

  // "/" or Ctrl/Cmd+K focuses the hero search from anywhere when no modal drawer is open
  useEffect(() => {
    if (isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      const editable = el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable;
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey;
      const chord = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey);
      if (!editable && !e.altKey && (slash || chord)) {
        e.preventDefault();
        openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen, openSearch]);

  const handleInspectRepo = useCallback(
    (repo: RepoRecord) => {
      setRepoParam(repo.fullName);
    },
    [setRepoParam]
  );

  const handleCloseDrawer = useCallback(() => {
    setRepoParam('');
  }, [setRepoParam]);

  const [exportNotice, setExportNotice] = useState<{ format: ExportFormat; exported: number; total: number } | null>(
    null
  );
  const exportNoticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exportNoticeTimerRef.current !== null) {
        window.clearTimeout(exportNoticeTimerRef.current);
      }
    };
  }, []);

  const showCappedExportNotice = useCallback((format: ExportFormat, total: number) => {
    if (total <= EXPORT_LIMIT) return;
    setExportNotice({ format, exported: EXPORT_LIMIT, total });
    if (exportNoticeTimerRef.current !== null) {
      window.clearTimeout(exportNoticeTimerRef.current);
    }
    exportNoticeTimerRef.current = window.setTimeout(() => {
      setExportNotice(null);
      exportNoticeTimerRef.current = null;
    }, 8000);
  }, []);

  const dismissExportNotice = useCallback(() => {
    if (exportNoticeTimerRef.current !== null) {
      window.clearTimeout(exportNoticeTimerRef.current);
      exportNoticeTimerRef.current = null;
    }
    setExportNotice(null);
  }, []);
  const [pendingExport, setPendingExport] = useState<PendingExportKind | null>(null);
  const [failedExport, setFailedExport] = useState<PendingExportKind | null>(null);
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
    document.documentElement.lang = toBcp47(lang);
    try {
      localStorage.setItem('ohp_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const isDefaultLandingQuery =
    filters.q.trim() === '' &&
    !filters.domain &&
    !filters.sub &&
    !filters.era &&
    !filters.region &&
    !filters.platform &&
    filters.preset === 'all' &&
    !filters.lang &&
    filters.stars === 'all' &&
    filters.freshness === 'all' &&
    filters.hideArchived &&
    !filters.source &&
    !filters.license &&
    filters.sort === 'quality' &&
    filters.page === 1 &&
    filters.pageSize <= 100;

  // Only the top shard is here: still downloading, or the full index failed. Counts, pages and exports must
  // never be worked out from those 200 rows as if they were the whole catalog.
  const isPartialCatalog = isHydratingFull || recordsError !== null;
  const waitingForFullCatalog = isPartialCatalog && !isDefaultLandingQuery;

  // Typing stays responsive on 50,000 entries: the list follows the query one render later
  const deferredQuery = useDeferredValue(filters.q);
  const deferredFilters = useMemo(
    () => (deferredQuery === filters.q ? filters : { ...filters, q: deferredQuery }),
    [filters, deferredQuery],
  );

  const filteredRepos = useMemo(() => {
    if (!catalog) return [];
    if (waitingForFullCatalog) return [];
    const matches = filterAndSortRepos(catalog, deferredFilters);
    return deferredFilters.preset === 'saved' ? matches.filter((r) => savedNames.has(r.fullNameLower)) : matches;
  }, [catalog, deferredFilters, savedNames, waitingForFullCatalog]);

  const displayTotalMatches =
    isPartialCatalog && isDefaultLandingQuery && catalog
      ? catalog.meta.total_repos
      : filteredRepos.length;

  const totalPages = Math.max(1, Math.ceil(displayTotalMatches / filters.pageSize));
  const safePage = waitingForFullCatalog ? filters.page : Math.min(filters.page, totalPages);

  useEffect(() => {
    if (catalog && !isPartialCatalog && filters.page > totalPages) {
      updateFilters({ page: totalPages }, false, 'replace');
    }
  }, [catalog, isPartialCatalog, filters.page, totalPages, updateFilters]);

  const pageSlice = useMemo(() => {
    if (waitingForFullCatalog) return [];
    const start = (safePage - 1) * filters.pageSize;
    return filteredRepos.slice(start, start + filters.pageSize);
  }, [filteredRepos, safePage, filters.pageSize, waitingForFullCatalog]);

  useEffect(() => {
    if (!loading) {
      setRetryingLoad(false);
    }
  }, [loading]);

  const handleRetry = () => {
    setRetryingLoad(true);
    reload();
  };

  const announceExport = (format: ExportFormat, totalCount: number) => {
    const exportedCount = Math.min(totalCount, EXPORT_LIMIT);
    const message =
      totalCount > EXPORT_LIMIT
        ? t(lang, 'exportCompletedCapped', {
            format,
            count: exportedCount,
            total: totalCount,
            limit: EXPORT_LIMIT,
          })
        : t(lang, 'exportCompleted', {
            format,
            count: exportedCount,
          });
    announce(message, 'polite');
  };

  const runExportCsv = () => {
    if (!catalog) return;
    triggerDownload(exportReposAsCsv(catalog, filteredRepos.slice(0, EXPORT_LIMIT)), 'openhistpolindex-filtered.csv', 'text/csv;charset=utf-8');
    showCappedExportNotice('CSV', filteredRepos.length);
    announceExport('CSV', filteredRepos.length);
  };

  const runExportJson = () => {
    if (!catalog) return;
    const payload = filteredRepos.slice(0, EXPORT_LIMIT).map((r) => ({
      full_name: r.fullName,
      platform: r.platformId,
      url: safeHttpUrl(r.url),
      stars: r.stars,
      metric: r.metric,
      forks: r.forks,
      language: r.language,
      license: r.license,
      release_tag: r.releaseTag,
      install_cmd: r.installCmd,
      periods: catalog?.eras.filter((_, i) => (r.eraMask >> i) & 1).map((e) => e.id) ?? [],
      regions: catalog?.regions.filter((_, i) => (r.regionMask >> i) & 1).map((g) => g.id) ?? [],
      pushed_days_ago: r.pushedDays,
      description: r.desc,
      topics: r.topics,
    }));
    triggerDownload(JSON.stringify(payload, null, 2), 'openhistpolindex-filtered.json', 'application/json');
    showCappedExportNotice('JSON', filteredRepos.length);
    announceExport('JSON', filteredRepos.length);
  };

  const handleExportCsv = () => {
    if (!catalog) return;
    setFailedExport(null);
    if (isHydratingFull) {
      setPendingExport('csv');
      return;
    }
    runExportCsv();
  };

  const runExportBibtex = () => {
    const entries = filteredRepos.slice(0, EXPORT_LIMIT).map((r) => buildEntryCitations(r).bibtex);
    triggerDownload(entries.join('\n\n') + '\n', 'openhistpolindex-filtered.bib', 'application/x-bibtex;charset=utf-8');
    showCappedExportNotice('BibTeX', filteredRepos.length);
    announceExport('BibTeX', filteredRepos.length);
  };

  const handleExportBibtex = () => {
    if (!catalog) return;
    setFailedExport(null);
    if (isHydratingFull) {
      setPendingExport('bibtex');
      return;
    }
    runExportBibtex();
  };

  const handleExportJson = () => {
    if (!catalog) return;
    setFailedExport(null);
    if (isHydratingFull) {
      setPendingExport('json');
      return;
    }
    runExportJson();
  };

  const handleCancelExport = useCallback(() => {
    setPendingExport(null);
    announce(t(lang, 'exportCanceledAnnouncement'), 'polite');
  }, [announce, lang]);

  const handleRetryFailedExport = useCallback(() => {
    if (!failedExport) return;
    const kind = failedExport;
    setFailedExport(null);
    setPendingExport(kind);
    void retryRecords();
  }, [failedExport, retryRecords]);

  const handleDismissFailedExport = useCallback(() => {
    setFailedExport(null);
  }, []);

  useEffect(() => {
    if (!isHydratingFull && !recordsError && failedExport) {
      setFailedExport(null);
    }
  }, [isHydratingFull, recordsError, failedExport]);

  useEffect(() => {
    if (!pendingExport || isHydratingFull || !catalog) return;
    const kind = pendingExport;
    setPendingExport(null);
    if (recordsError) {
      setFailedExport(kind);
      announce(t(lang, 'exportFailedAnnouncement', { format: EXPORT_FORMAT_LABELS[kind] }), 'assertive');
      return;
    }
    if (kind === 'csv') {
      runExportCsv();
    } else if (kind === 'bibtex') {
      runExportBibtex();
    } else {
      runExportJson();
    }
  }, [pendingExport, isHydratingFull, recordsError, catalog, filteredRepos, lang, announce]);

  const handleJumpToRepo = useCallback(
    (fullName: string) => {
      const found = catalog?.repoByNameLower.get(fullName.toLowerCase());
      setRepoParam(found ? found.fullName : fullName);
    },
    [catalog, setRepoParam]
  );

  const handleSearchCatalogFromDrawer = useCallback(
    (query: string) => {
      setRepoParam('');
      setActiveTab('catalog');
      updateFilters({ q: query });
    },
    [setRepoParam, setActiveTab, updateFilters]
  );

  const goHome = () => {
    setHeroExpanded(false);
    setActiveTab('catalog');
    setRepoParam('');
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
        onChangeTab={handleChangeTab}
        onHome={goHome}
        onOpenSearch={openSearch}
      />

      {loading && !catalog && (
        <main id="main-content" tabIndex={-1} className="relative flex-1 scroll-mt-[var(--header-offset)]">
          <LoadingView lang={lang} announceOnMount={retryingLoad} />
        </main>
      )}
      {!loading && !catalog && metaError && (
        <main id="main-content" tabIndex={-1} className="relative flex-1 scroll-mt-[var(--header-offset)]">
          <ErrorView lang={lang} error={metaError} onRetry={handleRetry} />
        </main>
      )}

      {catalog && (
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
              meta={catalog.meta}
              platforms={catalog.platforms}
              version={APP_VERSION}
              activeTab={activeTab}
              onChangeTab={handleChangeTab}
              query={filters.q}
              onQueryChange={(q) => updateFilters({ q }, true, 'replace')}
              searchController={searchController}
              searchAnchorRef={searchAnchorRef}
              compact={isHeroCompact}
              canToggleCompact={hasActiveDiscovery}
              onToggleCompact={() => setHeroExpanded((v) => !v)}
              onSelectNiche={() => {
                setHeroExpanded(false);
                setActiveTab('catalog');
                updateFilters({ preset: 'niche' });
              }}
              onSelectBeyondGithub={() => {
                setHeroExpanded(false);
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
                domains={catalog.meta.domains}
                totalRepos={catalog.meta.total_repos}
                selectedDomain={filters.domain}
                selectedSub={filters.sub}
                lang={lang}
                onSelectDomain={(domId) => updateFilters({ domain: domId, sub: '' })}
                onSelectSub={(subId) => updateFilters({ sub: subId })}
              />

              <div className="relative max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-6 flex gap-8 flex-1 min-w-0">
                <FilterSidebar
                  meta={catalog.meta}
                  platforms={catalog.platforms}
                  filters={filters}
                  lang={lang}
                  version={APP_VERSION}
                  onUpdate={(patch) => updateFilters(patch)}
                  savedCount={savedList.length}
                  onReset={resetFilters}
                  mobileOpen={mobileFiltersOpen}
                  onCloseMobile={() => setMobileFiltersOpen(false)}
                />

                <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 scroll-mt-[var(--header-offset)]">
                  <h2 className="sr-only">{t(lang, 'catalogResults')}</h2>
                  <RepoListToolbar
                    totalMatches={displayTotalMatches}
                    exportLimit={EXPORT_LIMIT}
                    filters={filters}
                    catalog={catalog}
                    lang={lang}
                    loadFailed={recordsError !== null}
                    bilingualDesc={bilingualDesc}
                    countPending={isPartialCatalog}
                    pendingExport={pendingExport}
                    failedExport={failedExport}
                    onToggleBilingualDesc={() => setBilingualDesc((v) => !v)}
                    mobileFiltersOpen={mobileFiltersOpen}
                    onUpdate={(patch, reset = true) => updateFilters(patch, reset)}
                    onReset={resetFilters}
                    onOpenMobileFilters={() => setMobileFiltersOpen(true)}
                    onExportCsv={handleExportCsv}
                    onExportJson={handleExportJson}
                    onExportBibtex={handleExportBibtex}
                    onCancelExport={handleCancelExport}
                    onRetryFailedExport={handleRetryFailedExport}
                    onDismissFailedExport={handleDismissFailedExport}
                  />

                  <ErrorBoundary
                    scope="panel"
                    lang={lang}
                    sectionName={t(lang, 'sectionCatalog')}
                    resetKey={JSON.stringify(filters)}
                  >
                    {recordsError && (
                      <div className="mb-3">
                        <ErrorView lang={lang} error={recordsError} onRetry={retryRecords} inline />
                      </div>
                    )}
                    {waitingForFullCatalog ? (
                      !recordsError && (
                        <CatalogLoadingPanel lang={lang} progress={progress} viewMode={filters.viewMode} />
                      )
                    ) : pageSlice.length === 0 ? (
                      <EmptyView lang={lang} onReset={resetFilters} />
                    ) : (
                      <>
                        {filters.viewMode === 'list' ? (
                          <div className="space-y-3">
                            {pageSlice.map((repo) => (
                              <RepoRow
                                key={repo.fullName}
                                repo={repo}
                                catalog={catalog}
                                lang={lang}
                                bilingualDesc={bilingualDesc}
                                query={deferredQuery}
                                saved={savedNames.has(repo.fullNameLower)}
                                onToggleSaved={toggleSaved}
                                onInspect={handleInspectRepo}
                                onSelectDomain={(domId) => updateFilters({ domain: domId, sub: '' })}
                                onSelectPlatform={(platformId) => updateFilters({ platform: platformId })}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                            {pageSlice.map((repo) => (
                              <RepoCard
                                key={repo.fullName}
                                repo={repo}
                                catalog={catalog}
                                lang={lang}
                                bilingualDesc={bilingualDesc}
                                query={deferredQuery}
                                saved={savedNames.has(repo.fullNameLower)}
                                onToggleSaved={toggleSaved}
                                onInspect={handleInspectRepo}
                                onSelectDomain={(domId) => updateFilters({ domain: domId, sub: '' })}
                                onSelectPlatform={(platformId) => updateFilters({ platform: platformId })}
                              />
                            ))}
                          </div>
                        )}

                        <Pagination
                          page={safePage}
                          pageSize={filters.pageSize}
                          totalItems={displayTotalMatches}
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
                </main>
              </div>
            </>
          )}

          {activeTab === 'guides' && (
            <main id="main-content" tabIndex={-1} className="relative flex-1 min-w-0 scroll-mt-[var(--header-offset)]">
              <ErrorBoundary
                scope="panel"
                contained
                lang={lang}
                sectionName={t(lang, 'sectionGuides')}
                resetKey={activeTab}
              >
                {recordsError && (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-8">
                    <ErrorView lang={lang} error={recordsError} onRetry={retryRecords} inline />
                  </div>
                )}
                <GuidesView
                  catalog={catalog}
                  lang={lang}
                  isHydratingFull={isHydratingFull}
                  selected={guideParam}
                  savedNames={savedNames}
                  onSelect={setGuide}
                  onInspect={handleJumpToRepo}
                  onToggleSaved={toggleSaved}
                />
              </ErrorBoundary>
            </main>
          )}

          {activeTab === 'weekly' && (
            <main id="main-content" tabIndex={-1} className="relative flex-1 min-w-0 scroll-mt-[var(--header-offset)]">
              <ErrorBoundary
                scope="panel"
                contained
                lang={lang}
                sectionName={t(lang, 'sectionWeekly')}
                resetKey={activeTab}
              >
                <WeeklyView
                  changelog={changelog}
                  catalog={catalog}
                  lang={lang}
                  bilingualDesc={bilingualDesc}
                  onJumpToRepo={handleJumpToRepo}
                />
              </ErrorBoundary>
            </main>
          )}

          {activeTab === 'insights' && (
            <main id="main-content" tabIndex={-1} className="relative flex-1 min-w-0 scroll-mt-[var(--header-offset)]">
              <ErrorBoundary
                scope="panel"
                contained
                lang={lang}
                sectionName={t(lang, 'sectionInsights')}
                resetKey={activeTab}
              >
                {/* Every figure here is about the whole catalog: the 200-entry first shard would give wrong ones */}
                {recordsError ? (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
                    <h2 className="sr-only">{t(lang, 'insightsTitle')}</h2>
                    <ErrorView lang={lang} error={recordsError} onRetry={retryRecords} inline />
                  </div>
                ) : isHydratingFull ? (
                  <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-8">
                    <h2 className="sr-only">{t(lang, 'insightsTitle')}</h2>
                    <CatalogLoadingPanel lang={lang} progress={progress} viewMode="grid" />
                  </div>
                ) : (
                  <InsightsView
                    catalog={catalog}
                    lang={lang}
                    onFilterFacets={(era, region) => {
                      setActiveTab('catalog');
                      updateFilters({ era, region });
                    }}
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

          <ErrorBoundary
            scope="overlay"
            lang={lang}
            sectionName={t(lang, 'sectionDrawer')}
            resetKey={inspectedRepo?.id ?? (trimmedRepoParam || 'closed')}
            onReset={handleCloseDrawer}
          >
            <RepoDrawer
              repo={inspectedRepo}
              repoParam={trimmedRepoParam}
              catalog={catalog}
              lang={lang}
              isHydratingFull={isHydratingFull}
              progress={progress}
              recordsError={recordsError}
              loadFailed={recordsError !== null}
              bilingualDesc={bilingualDesc}
              saved={inspectedRepo ? savedNames.has(inspectedRepo.fullNameLower) : false}
              onToggleSaved={toggleSaved}
              onSelectFacet={(patch) => {
                setActiveTab('catalog');
                updateFilters(patch);
              }}
              onClose={handleCloseDrawer}
              onInspect={handleInspectRepo}
              onSelectDomain={(domId) => {
                setActiveTab('catalog');
                updateFilters({ domain: domId, sub: '' });
              }}
              onSelectPlatform={(platformId) => {
                setActiveTab('catalog');
                updateFilters({ platform: platformId });
              }}
              onRetryRecords={retryRecords}
              onSearchCatalog={handleSearchCatalogFromDrawer}
            />
          </ErrorBoundary>
        </>
      )}

      {exportNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 left-4 sm:left-auto z-40 sm:max-w-md flex items-start gap-2.5 px-4 py-3 rounded-2xl border text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
            boxShadow: 'var(--shadow-pop)',
          }}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
          <p className="flex-1 min-w-0">
            {t(lang, 'exportTruncatedToast', {
              limit: exportNotice.exported,
              total: exportNotice.total,
              format: exportNotice.format,
            })}
          </p>
          <button
            type="button"
            onClick={dismissExportNotice}
            aria-label={t(lang, 'dismiss')}
            className="press p-1 -m-1 rounded-full cursor-pointer hover:bg-[var(--accent-primary-soft)] shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <SiteFooter
        lang={lang}
        version={APP_VERSION}
        meta={shell?.meta ?? null}
        onChangeTab={handleChangeTab}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
      />
    </div>
  );
}

export function App() {
  return (
    <LiveAnnouncerProvider>
      <AppContent />
    </LiveAnnouncerProvider>
  );
}

export default App;
