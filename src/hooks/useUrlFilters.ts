import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_FILTERS } from '../data/searchEngine';
import { parseUiLang, resolveInitialLang } from '../i18n/translations';
import type {
  FilterState,
  FreshnessFilter,
  Lang,
  QuickPreset,
  SortKey,
  StarBucket,
  ViewMode,
  ViewTab,
} from '../types/catalog';

export { DEFAULT_FILTERS };

const QUERY_URL_DEBOUNCE_MS = 300;

export type HistoryMode = 'push' | 'replace';

const MANAGED_PARAMS = [
  'ui',
  'tab',
  'q',
  'domain',
  'sub',
  'era',
  'region',
  'guide',
  'plat',
  'preset',
  'lang',
  'stars',
  'fresh',
  'arch',
  'src',
  'lic',
  'license', // read as an alias of "lic", so it must be cleared with it
  'sort',
  'view',
  'page',
  'ps',
  'repo',
] as const;

const VALID_PRESETS = new Set<QuickPreset>([
  'all',
  'beyond-github',
  'niche',
  'new',
  'active90',
  'joss',
  'systems',
  'awesome',
  'saved',
]);
const VALID_STARS = new Set<StarBucket>(['all', '500+', '100-499', '20-99', '1-19']);
const VALID_FRESHNESS = new Set<FreshnessFilter>(['all', '30d', '180d', '365d']);
const VALID_SORTS = new Set<SortKey>(['quality', 'stars', 'citations', 'pushed', 'rising', 'created', 'name']);
const VALID_VIEWS = new Set<ViewMode>(['list', 'grid']);
const VALID_TABS = new Set<ViewTab>(['catalog', 'guides', 'weekly', 'insights']);

function pickEnum<T extends string>(raw: string | null, allowed: Set<T>, fallback: T): T {
  return raw && allowed.has(raw as T) ? (raw as T) : fallback;
}

interface UrlState {
  filters: FilterState;
  tab: ViewTab;
  repo: string;
  /** Open research guide in the guides view. */
  guide: string;
  uiLang: Lang;
  /** Whether ?ui= should be emitted in the URL query string. */
  uiInUrl: boolean;
}

function getHistoryStateObject(raw: unknown): Record<string, unknown> {
  return typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
}

function readStateFromUrl(historyState?: unknown): UrlState {
  const sp = new URLSearchParams(window.location.search);
  const rawPage = Number(sp.get('page'));
  const rawPs = Number(sp.get('ps'));
  const queryUi = parseUiLang(sp.get('ui'));
  const historyUi = parseUiLang(
    typeof getHistoryStateObject(historyState).ui === 'string'
      ? (getHistoryStateObject(historyState).ui as string)
      : null
  );
  const uiLang = queryUi ?? historyUi ?? resolveInitialLang(window.location.search);

  return {
    tab: pickEnum(sp.get('tab'), VALID_TABS, 'catalog'),
    repo: sp.get('repo') || '',
    guide: sp.get('guide') || '',
    uiLang,
    uiInUrl: queryUi !== null,
    filters: {
      q: sp.get('q') || '',
      domain: sp.get('domain') || '',
      sub: sp.get('sub') || '',
      era: sp.get('era') || '',
      region: sp.get('region') || '',
      platform: sp.get('plat') || '',
      preset: pickEnum(sp.get('preset'), VALID_PRESETS, 'all'),
      lang: sp.get('lang') || '',
      stars: pickEnum(sp.get('stars'), VALID_STARS, 'all'),
      freshness: pickEnum(sp.get('fresh'), VALID_FRESHNESS, 'all'),
      hideArchived: sp.get('arch') !== '0',
      source: sp.get('src') || '',
      license: sp.get('lic') || sp.get('license') || '',
      sort: pickEnum(sp.get('sort'), VALID_SORTS, 'quality'),
      viewMode: pickEnum(sp.get('view'), VALID_VIEWS, 'list'),
      page: Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1,
      pageSize: [30, 60, 100].includes(rawPs) ? rawPs : 30,
    },
  };
}

function syncUrlState(state: UrlState, mode: HistoryMode) {
  const { filters, tab, repo, guide, uiLang, uiInUrl } = state;
  const sp = new URLSearchParams(window.location.search);
  for (const key of MANAGED_PARAMS) {
    sp.delete(key);
  }
  if (uiInUrl) sp.set('ui', uiLang);
  if (tab !== 'catalog') sp.set('tab', tab);
  if (filters.q) sp.set('q', filters.q);
  if (filters.domain) sp.set('domain', filters.domain);
  if (filters.sub) sp.set('sub', filters.sub);
  if (filters.era) sp.set('era', filters.era);
  if (filters.region) sp.set('region', filters.region);
  if (filters.platform) sp.set('plat', filters.platform);
  if (filters.preset !== 'all') sp.set('preset', filters.preset);
  if (filters.lang) sp.set('lang', filters.lang);
  if (filters.stars !== 'all') sp.set('stars', filters.stars);
  if (filters.freshness !== 'all') sp.set('fresh', filters.freshness);
  if (!filters.hideArchived) sp.set('arch', '0');
  if (filters.source) sp.set('src', filters.source);
  if (filters.license) sp.set('lic', filters.license);
  if (filters.sort !== 'quality') sp.set('sort', filters.sort);
  if (filters.viewMode !== 'list') sp.set('view', filters.viewMode);
  if (filters.page > 1) sp.set('page', String(filters.page));
  if (filters.pageSize !== 30) sp.set('ps', String(filters.pageSize));
  if (tab === 'guides' && guide) sp.set('guide', guide);
  if (repo) sp.set('repo', repo);

  const qs = sp.toString();
  const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  const prevHistory = getHistoryStateObject(window.history.state);
  const nextHistory = { ...prevHistory, ui: uiLang };

  if (nextUrl !== currentUrl) {
    if (mode === 'push') {
      window.history.pushState(nextHistory, '', nextUrl);
    } else {
      window.history.replaceState(nextHistory, '', nextUrl);
    }
  } else if (prevHistory.ui !== uiLang) {
    window.history.replaceState(nextHistory, '', currentUrl);
  }
}

export function useUrlFilters() {
  const [urlState, setUrlState] = useState<UrlState>(() => readStateFromUrl(window.history.state));
  const { filters, tab, repo, guide, uiLang, uiInUrl } = urlState;
  const historyModeRef = useRef<HistoryMode>('replace');
  const prevStateRef = useRef<UrlState>(urlState);

  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      historyModeRef.current = 'replace';
      const next = readStateFromUrl(e.state);
      prevStateRef.current = next;
      setUrlState(next);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const prev = prevStateRef.current;
    const qChanged = prev.filters.q !== filters.q;
    const otherFilterChanged =
      prev.uiLang !== uiLang ||
      prev.uiInUrl !== uiInUrl ||
      prev.tab !== tab ||
      prev.repo !== repo ||
      prev.guide !== guide ||
      prev.filters.domain !== filters.domain ||
      prev.filters.sub !== filters.sub ||
      prev.filters.era !== filters.era ||
      prev.filters.region !== filters.region ||
      prev.filters.platform !== filters.platform ||
      prev.filters.preset !== filters.preset ||
      prev.filters.lang !== filters.lang ||
      prev.filters.stars !== filters.stars ||
      prev.filters.freshness !== filters.freshness ||
      prev.filters.hideArchived !== filters.hideArchived ||
      prev.filters.source !== filters.source ||
      prev.filters.license !== filters.license ||
      prev.filters.sort !== filters.sort ||
      prev.filters.viewMode !== filters.viewMode ||
      prev.filters.pageSize !== filters.pageSize;

    const nextState: UrlState = { filters, tab, repo, guide, uiLang, uiInUrl };
    prevStateRef.current = nextState;

    if (qChanged && !otherFilterChanged) {
      const timer = window.setTimeout(() => {
        const mode = historyModeRef.current;
        historyModeRef.current = 'replace';
        syncUrlState(nextState, mode);
      }, QUERY_URL_DEBOUNCE_MS);
      return () => window.clearTimeout(timer);
    }

    const mode = historyModeRef.current;
    historyModeRef.current = 'replace';
    syncUrlState(nextState, mode);
    return undefined;
  }, [filters, tab, repo, guide, uiLang, uiInUrl]);

  const updateFilters = useCallback(
    (patch: Partial<FilterState>, resetPage = true, historyMode: HistoryMode = 'push') => {
      if (historyMode === 'push') {
        historyModeRef.current = 'push';
      }
      setUrlState((prev) => ({
        ...prev,
        filters: {
          ...prev.filters,
          ...patch,
          page: resetPage ? 1 : patch.page ?? prev.filters.page,
        },
      }));
    },
    []
  );

  const setActiveTab = useCallback((nextTab: ViewTab) => {
    setUrlState((prev) => {
      if (prev.tab === nextTab) return prev;
      historyModeRef.current = 'push';
      return { ...prev, tab: nextTab };
    });
  }, []);

  const setRepoParam = useCallback((nextRepo: string) => {
    setUrlState((prev) => {
      if (prev.repo === nextRepo) return prev;
      historyModeRef.current = 'push';
      return { ...prev, repo: nextRepo };
    });
  }, []);

  const setGuide = useCallback((nextGuide: string) => {
    setUrlState((prev) => {
      if (prev.guide === nextGuide) return prev;
      historyModeRef.current = 'push';
      return { ...prev, guide: nextGuide };
    });
  }, []);

  const setUiLang = useCallback((nextLang: Lang) => {
    setUrlState((prev) => {
      if (prev.uiLang === nextLang && prev.uiInUrl) return prev;
      historyModeRef.current = 'push';
      return { ...prev, uiLang: nextLang, uiInUrl: true };
    });
  }, []);

  const replaceFilters = useCallback(
    (patch: Partial<FilterState>, historyMode: HistoryMode = 'push') => {
      if (historyMode === 'push') {
        historyModeRef.current = 'push';
      }
      setUrlState((prev) => ({
        ...prev,
        filters: {
          ...DEFAULT_FILTERS,
          viewMode: prev.filters.viewMode,
          pageSize: prev.filters.pageSize,
          ...patch,
          page: patch.page ?? 1,
        },
      }));
    },
    []
  );

  const resetFilters = useCallback(() => {
    historyModeRef.current = 'push';
    setUrlState((prev) => ({ ...prev, filters: DEFAULT_FILTERS }));
  }, []);

  return {
    filters,
    activeTab: tab,
    repoParam: repo,
    guideParam: guide,
    uiLang,
    setActiveTab,
    setRepoParam,
    setGuide,
    setUiLang,
    updateFilters,
    replaceFilters,
    resetFilters,
  };
}
