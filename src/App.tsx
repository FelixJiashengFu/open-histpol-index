import { Suspense, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createInputController } from '@ui-sdk/react/input';
import { Info, X } from 'lucide-react';
import { DomainAtlas } from './components/DomainAtlas';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FilterSidebar } from './components/FilterSidebar';
import { Divider, Rails } from './components/Frame';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { lazyWithRetry } from './components/lazyWithRetry';
import { LiveAnnouncerProvider, useLiveAnnouncer } from './components/LiveAnnouncer';
import { Pagination } from './components/Pagination';
import { RepoCard } from './components/RepoCard';
import { RepoListToolbar, type PendingExportKind } from './components/RepoListToolbar';
import { RepoRow } from './components/RepoRow';
import { SiteFooter } from './components/SiteFooter';
import {
  CatalogLoadingPanel,
  EmptySavedView,
  EmptyView,
  ErrorView,
  LoadingView,
  PartialDataBanner,
} from './components/StatusViews';
import { buildEntryCitations } from './data/citations';
import { exportReposAsCsv, exportReposAsJson, filterAndSortRepos } from './data/searchEngine';
import { useCatalog } from './hooks/useCatalog';
import { useSaved } from './hooks/useSaved';
import { useTheme } from './hooks/useTheme';
import { DEFAULT_FILTERS, useUrlFilters } from './hooks/useUrlFilters';
import { LANG_STORAGE_KEY, t, toBcp47 } from './i18n/translations';
import type { LoadedCatalog } from './data/loadCatalog';
import type { FilterState, RepoRecord } from './types/catalog';

const APP_VERSION = __APP_VERSION__;
const EXPORT_LIMIT = 5000;

const GuidesView = lazyWithRetry(() => import('./components/GuidesView').then((m) => m.GuidesView));
const WeeklyView = lazyWithRetry(() => import('./components/WeeklyView').then((m) => m.WeeklyView));
const InsightsView = lazyWithRetry(() => import('./components/InsightsView').then((m) => m.InsightsView));
const RepoDrawer = lazyWithRetry(() => import('./components/RepoDrawer').then((m) => m.RepoDrawer));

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

export function useFilteredRepos(
  catalog: LoadedCatalog | null,
  filters: FilterState,
  savedNames: ReadonlySet<string>,
  waitingForFullCatalog: boolean,
) {
  const {
    q,
    domain,
    sub,
    era,
    region,
    platform,
    preset,
    lang,
    stars,
    freshness,
    hideArchived,
    source,
    license,
    sort,
  } = filters;

  // Typing stays responsive on 50,000 entries: the list follows the query one render later.
  // Pagination, pageSize, viewMode, and savedNames are excluded so clicking those controls
  // never re-runs the full catalog filter + sort.
  const deferredQuery = useDeferredValue(q);

  const baseFilteredRepos = useMemo(() => {
    if (!catalog) return [];
    if (waitingForFullCatalog) return [];
    return filterAndSortRepos(catalog, {
      ...DEFAULT_FILTERS,
      q: deferredQuery,
      domain,
      sub,
      era,
      region,
      platform,
      preset,
      lang,
      stars,
      freshness,
      hideArchived,
      source,
      license,
      sort,
    });
  }, [
    catalog,
    waitingForFullCatalog,
    deferredQuery,
    domain,
    sub,
    era,
    region,
    platform,
    preset,
    lang,
    stars,
    freshness,
    hideArchived,
    source,
    license,
    sort,
  ]);

  const filteredRepos = useMemo(() => {
    if (preset !== 'saved') return baseFilteredRepos;
    return baseFilteredRepos.filter((r) => savedNames.has(r.fullNameLower));
  }, [baseFilteredRepos, preset, savedNames]);

  return { deferredQuery, filteredRepos };
}

function AppContent() {
  const { dark, toggleTheme } = useTheme();
  const {
    filters,
    activeTab,
    repoParam,
    guideParam,
    uiLang: lang,
    setActiveTab,
    setRepoParam,
    setGuide,
    setUiLang,
    updateFilters,
    replaceFilters,
    resetFilters,
  } = useUrlFilters();
  const previewOnEntry = useRef(
    activeTab === 'catalog' &&
      !repoParam &&
      !guideParam &&
      filters.q === DEFAULT_FILTERS.q &&
      filters.domain === DEFAULT_FILTERS.domain &&
      filters.sub === DEFAULT_FILTERS.sub &&
      filters.era === DEFAULT_FILTERS.era &&
      filters.region === DEFAULT_FILTERS.region &&
      filters.platform === DEFAULT_FILTERS.platform &&
      filters.preset === DEFAULT_FILTERS.preset &&
      filters.lang === DEFAULT_FILTERS.lang &&
      filters.stars === DEFAULT_FILTERS.stars &&
      filters.freshness === DEFAULT_FILTERS.freshness &&
      filters.hideArchived === DEFAULT_FILTERS.hideArchived &&
      filters.source === DEFAULT_FILTERS.source &&
      filters.license === DEFAULT_FILTERS.license &&
      filters.sort === DEFAULT_FILTERS.sort &&
      filters.page === DEFAULT_FILTERS.page,
  );
  const {
    shell,
    catalog,
    changelog,
    changelogLoading,
    loading,
    isHydratingFull,
    progress,
    metaError,
    recordsError,
    warnings,
    reload,
    retryRecords,
  } = useCatalog(previewOnEntry.current, activeTab === 'weekly');
  const { names: savedList, toggle: toggleSaved, clearAll: clearSaved } = useSaved();
  const savedNames = useMemo(() => new Set(savedList), [savedList]);
  const [dismissedWarningsKey, setDismissedWarningsKey] = useState('');
  const { announce } = useLiveAnnouncer();
  const [retryingLoad, setRetryingLoad] = useState(false);

  const toggleLang = useCallback(() => {
    setUiLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setUiLang]);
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

  const handleToggleSavedView = useCallback(() => {
    setHeroExpanded(false);
    if (activeTab === 'catalog' && filters.preset === 'saved') {
      updateFilters({ preset: 'all' });
    } else {
      setActiveTab('catalog');
      updateFilters({ preset: 'saved' });
    }
  }, [activeTab, filters.preset, setActiveTab, updateFilters]);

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

  // Ctrl/Cmd+K focuses the hero search from anywhere when no modal drawer is open
  useEffect(() => {
    if (isModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const el = document.activeElement as HTMLElement | null;
      const editable = el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.tagName === 'SELECT' || el?.isContentEditable;
      const chord = e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey);
      if (!editable && !e.altKey && chord) {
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
      localStorage.setItem(LANG_STORAGE_KEY, lang);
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
  const isEmptySavedView = filters.preset === 'saved' && savedNames.size === 0;
  const isPartialCatalog = isHydratingFull || recordsError !== null;
  const waitingForFullCatalog = isPartialCatalog && !isDefaultLandingQuery && !isEmptySavedView;

  const { deferredQuery, filteredRepos } = useFilteredRepos(
    catalog,
    filters,
    savedNames,
    waitingForFullCatalog || isEmptySavedView,
  );
  const isSearchPending = filters.q !== deferredQuery;

  const handleQueryChange = useCallback(
    (q: string) => updateFilters({ q }, true, 'replace'),
    [updateFilters],
  );
  const handleSelectDomain = useCallback(
    (domId: string) => updateFilters({ domain: domId, sub: '' }),
    [updateFilters],
  );
  const handleSelectSub = useCallback(
    (subId: string) => updateFilters({ sub: subId }),
    [updateFilters],
  );
  const handleSidebarUpdate = useCallback(
    (patch: Partial<FilterState>) => updateFilters(patch),
    [updateFilters],
  );
  const handleCloseMobileFilters = useCallback(() => setMobileFiltersOpen(false), []);

  const sidebarFilters = useMemo<FilterState>(
    () => ({
      ...DEFAULT_FILTERS,
      q: deferredQuery,
      era: filters.era,
      region: filters.region,
      platform: filters.platform,
      preset: filters.preset,
      lang: filters.lang,
      stars: filters.stars,
      freshness: filters.freshness,
      hideArchived: filters.hideArchived,
      source: filters.source,
      license: filters.license,
    }),
    [
      deferredQuery,
      filters.era,
      filters.region,
      filters.platform,
      filters.preset,
      filters.lang,
      filters.stars,
      filters.freshness,
      filters.hideArchived,
      filters.source,
      filters.license,
    ],
  );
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
    triggerDownload(exportReposAsJson(catalog, filteredRepos.slice(0, EXPORT_LIMIT)), 'openhistpolindex-filtered.json', 'application/json');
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
        onToggleLang={toggleLang}
        dark={dark}
        onToggleTheme={toggleTheme}
        activeTab={activeTab}
        onChangeTab={handleChangeTab}
        onHome={goHome}
        onOpenSearch={openSearch}
        savedCount={savedList.length}
        savedActive={activeTab === 'catalog' && filters.preset === 'saved'}
        onToggleSavedView={handleToggleSavedView}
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
              onQueryChange={handleQueryChange}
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
                onSelectDomain={handleSelectDomain}
                onSelectSub={handleSelectSub}
              />

              <div className="relative max-w-[1360px] w-full mx-auto px-4 sm:px-8 py-6 flex gap-8 flex-1 min-w-0">
                <FilterSidebar
                  meta={catalog.meta}
                  platforms={catalog.platforms}
                  filters={sidebarFilters}
                  lang={lang}
                  version={APP_VERSION}
                  onUpdate={handleSidebarUpdate}
                  savedCount={savedList.length}
                  onReset={resetFilters}
                  mobileOpen={mobileFiltersOpen}
                  onCloseMobile={handleCloseMobileFilters}
                />

                <main
                  id="main-content"
                  tabIndex={-1}
                  aria-busy={isSearchPending || undefined}
                  className="flex-1 min-w-0 scroll-mt-[var(--header-offset)]"
                >
                  <h2 className="sr-only">{t(lang, 'catalogResults')}</h2>
                  <RepoListToolbar
                    totalMatches={displayTotalMatches}
                    exportLimit={EXPORT_LIMIT}
                    filters={filters}
                    catalog={catalog}
                    lang={lang}
                    loadFailed={recordsError !== null}
                    bilingualDesc={bilingualDesc}
                    countPending={isPartialCatalog && !isEmptySavedView}
                    searchPending={isSearchPending}
                    pendingExport={pendingExport}
                    failedExport={failedExport}
                    onToggleBilingualDesc={() => setBilingualDesc((v) => !v)}
                    mobileFiltersOpen={mobileFiltersOpen}
                    savedCount={savedList.length}
                    onUpdate={(patch, reset = true) => updateFilters(patch, reset)}
                    onReset={resetFilters}
                    onClearSaved={clearSaved}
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
                      isEmptySavedView ? (
                        <EmptySavedView lang={lang} onBrowseAll={resetFilters} />
                      ) : (
                        <EmptyView lang={lang} onReset={resetFilters} />
                      )
                    ) : (
                      <>
                        {filters.viewMode === 'list' ? (
                          <div
                            className={`space-y-3 transition-opacity duration-150 ${
                              isSearchPending ? 'opacity-60' : 'opacity-100'
                            }`}
                          >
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
                                onSelectDomain={handleSelectDomain}
                                onSelectPlatform={(platformId) => updateFilters({ platform: platformId })}
                              />
                            ))}
                          </div>
                        ) : (
                          <div
                            className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 transition-opacity duration-150 ${
                              isSearchPending ? 'opacity-60' : 'opacity-100'
                            }`}
                          >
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
                                onSelectDomain={handleSelectDomain}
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
                <Suspense fallback={<LoadingView lang={lang} inline />}>
                  <GuidesView
                    catalog={catalog}
                    lang={lang}
                    isHydratingFull={isHydratingFull}
                    loadFailed={recordsError !== null}
                    selected={guideParam}
                    savedNames={savedNames}
                    onSelect={setGuide}
                    onInspect={handleJumpToRepo}
                    onToggleSaved={toggleSaved}
                  />
                </Suspense>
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
                <Suspense fallback={<LoadingView lang={lang} inline />}>
                  <WeeklyView
                    changelog={changelog}
                    loading={changelogLoading}
                    catalog={catalog}
                    lang={lang}
                    bilingualDesc={bilingualDesc}
                    onJumpToRepo={handleJumpToRepo}
                  />
                </Suspense>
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
                  <Suspense fallback={<LoadingView lang={lang} inline />}>
                    <InsightsView
                      catalog={catalog}
                      lang={lang}
                      onFilterFacets={(era, region) => {
                        replaceFilters({ era, region });
                        setActiveTab('catalog');
                      }}
                      onFilterPlatform={(platform) => {
                        replaceFilters({ platform });
                        setActiveTab('catalog');
                      }}
                      onFilterDomain={(domain) => {
                        replaceFilters({ domain });
                        setActiveTab('catalog');
                      }}
                      onFilterLang={(langName) => {
                        replaceFilters({ lang: langName });
                        setActiveTab('catalog');
                      }}
                      onFilterSource={(source) => {
                        replaceFilters({ source });
                        setActiveTab('catalog');
                      }}
                      onFilterLicense={(license) => {
                        replaceFilters({ license });
                        setActiveTab('catalog');
                      }}
                    />
                  </Suspense>
                )}
              </ErrorBoundary>
            </main>
          )}

          {(trimmedRepoParam || inspectedRepo) && (
            <ErrorBoundary
              scope="overlay"
              lang={lang}
              sectionName={t(lang, 'sectionDrawer')}
              resetKey={inspectedRepo?.id ?? (trimmedRepoParam || 'closed')}
              onReset={handleCloseDrawer}
            >
              <Suspense fallback={null}>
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
              </Suspense>
            </ErrorBoundary>
          )}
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
        onToggleLang={toggleLang}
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
