import { fastHttpUrl, safeInstallCmd } from './safeUrl';
import type {
  CatalogMeta,
  FacetMeta,
  PlatformMeta,
  RepoMetric,
  RepoRecord,
  SubcategoryMeta,
  WeeklyChangelog,
} from '../types/catalog';

const NON_LATIN1_RE = /[^\u0000-\u00ff]/;

/** Row separator inside a search corpus; Latin-1, so a Latin-1 corpus stays one-byte. */
export const CORPUS_SEP = '\u0001';

export interface SearchCorpus {
  text: string;
  starts: Int32Array;
}

function buildCorpus(texts: string[]): SearchCorpus {
  const starts = new Int32Array(texts.length + 1);
  let off = 0;
  for (let i = 0; i < texts.length; i++) {
    starts[i] = off;
    off += (texts[i] || '').length + 1;
  }
  starts[texts.length] = off;
  return { text: texts.join(CORPUS_SEP), starts };
}

export interface CatalogShell {
  meta: CatalogMeta;
  platforms: PlatformMeta[];
  subcategories: (SubcategoryMeta & { domainId: string })[];
  domainIdByIdx: string[];
  domainIdxById: Record<string, number>;
  platformIdxById: Record<string, number>;
  subIdxById: Record<string, number>;
  sourceIdxById: Record<string, number>;
  eras: FacetMeta[];
  regions: FacetMeta[];
}

export interface LoadedCatalog extends CatalogShell {
  repos: RepoRecord[];
  /** Lower-cased full_name -> record, built once at hydration (weekly digest jumps, deep links). */
  repoByNameLower: Map<string, RepoRecord>;
  descZhMap: Record<string, string>;
  /**
   * Row text (name, description, topics, curated Chinese text) concatenated per script, so a
   * query scans one long string instead of 40k+ short ones. Row i spans starts[i]..starts[i+1]-1.
   */
  searchCorpus: { latin: SearchCorpus; wide: SearchCorpus };
  /** Lower-cased labels matched once per query; rows refer to them by index / bitmask. */
  searchFacets: {
    domains: string[];
    subs: string[];
    platforms: string[];
    /** Indexed like meta.sources; '' for generic discovery channels that are not searchable. */
    sources: string[];
  };
}

export type CatalogErrorKind = 'http-4xx' | 'http-5xx' | 'network' | 'parse' | 'unknown';

export class CatalogLoadError extends Error {
  readonly kind: CatalogErrorKind;
  readonly url: string;
  readonly status?: number;
  readonly retryable: boolean;
  readonly technicalDetail: string;

  constructor(params: {
    kind: CatalogErrorKind;
    url: string;
    status?: number;
    retryable: boolean;
    technicalDetail: string;
  }) {
    super(params.technicalDetail);
    this.name = 'CatalogLoadError';
    this.kind = params.kind;
    this.url = params.url;
    this.status = params.status;
    this.retryable = params.retryable;
    this.technicalDetail = params.technicalDetail;
  }
}

export type OptionalDataSource = 'weekly_changelog' | 'desc_zh';

export interface CatalogWarning {
  source: OptionalDataSource;
  url: string;
  kind: CatalogErrorKind;
  status?: number;
  technicalDetail: string;
}

export interface DownloadProgress {
  phase: 'meta' | 'downloading' | 'hydrating' | 'ready';
  loadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
}

export interface RawReposJson {
  v: number;
  fields: string[];
  rows: any[][];
}

export interface InitialCatalogData {
  catalog: LoadedCatalog;
  isPartial: boolean;
  warnings: CatalogWarning[];
}

export interface WeeklyChangelogResult {
  changelog: WeeklyChangelog | null;
  warning: CatalogWarning | null;
}

export interface FetchCatalogOptions {
  onPreview?: (catalog: LoadedCatalog) => void;
  onMeta?: (meta: CatalogMeta, descZhMap: Record<string, string>, warnings: CatalogWarning[]) => void;
  onProgress?: (progress: DownloadProgress) => void;
}

const DEFAULT_GITHUB_PLATFORM: PlatformMeta = {
  id: 'github',
  name_zh: 'GitHub',
  name_en: 'GitHub',
  count: 0,
};

// Generic GitHub discovery channels excluded from keyword searchFacets to avoid noisy hits
const GENERIC_SOURCES = new Set(['topic', 'readme', 'org', 'seed', 'awesome']);

/** Parse a 10-char YYYY-MM-DD date into a sortable YYYYMMDD integer (0 for empty/malformed). */
export function parseCreatedDateNum(s: string): number {
  if (s.length !== 10 || s.charCodeAt(4) !== 45 || s.charCodeAt(7) !== 45) return 0;
  const y0 = s.charCodeAt(0) - 48;
  const y1 = s.charCodeAt(1) - 48;
  const y2 = s.charCodeAt(2) - 48;
  const y3 = s.charCodeAt(3) - 48;
  const m0 = s.charCodeAt(5) - 48;
  const m1 = s.charCodeAt(6) - 48;
  const d0 = s.charCodeAt(8) - 48;
  const d1 = s.charCodeAt(9) - 48;
  if (
    (y0 | y1 | y2 | y3 | m0 | m1 | d0 | d1) < 0 ||
    y0 > 9 || y1 > 9 || y2 > 9 || y3 > 9 ||
    m0 > 9 || m1 > 9 || d0 > 9 || d1 > 9
  ) {
    return 0;
  }
  return ((y0 * 1000 + y1 * 100 + y2 * 10 + y3) * 100 + (m0 * 10 + m1)) * 100 + (d0 * 10 + d1);
}

export function buildCatalogShell(meta: CatalogMeta, fallbackTotalRepos = 0): CatalogShell {
  const domainIdByIdx = meta.domains.map((d) => d.id);
  const domainIdxById: Record<string, number> = {};
  const subcategories: (SubcategoryMeta & { domainId: string })[] = [];
  const subIdxById: Record<string, number> = {};

  meta.domains.forEach((d, idx) => {
    domainIdxById[d.id] = idx;
    for (const s of d.subcategories) {
      subIdxById[s.id] = subcategories.length;
      subcategories.push({ ...s, domainId: d.id });
    }
  });

  const platforms: PlatformMeta[] =
    Array.isArray(meta.platforms) && meta.platforms.length > 0
      ? meta.platforms
      : [{ ...DEFAULT_GITHUB_PLATFORM, count: meta.total_repos || fallbackTotalRepos }];

  const platformIdxById: Record<string, number> = {};
  platforms.forEach((p, idx) => {
    platformIdxById[p.id] = idx;
  });

  const sourceIdxById: Record<string, number> = {};
  meta.sources.forEach((s, idx) => {
    sourceIdxById[s] = idx;
  });

  return {
    meta,
    platforms,
    subcategories,
    domainIdByIdx,
    domainIdxById,
    platformIdxById,
    subIdxById,
    sourceIdxById,
    eras: meta.eras ?? [],
    regions: meta.regions ?? [],
  };
}

export function hydrateCatalog(
  meta: CatalogMeta,
  raw: RawReposJson,
  descZhMap: Record<string, string> = {}
): LoadedCatalog {
  const shell = buildCatalogShell(meta, raw.rows.length);
  const { platforms, subcategories } = shell;

  const langNames = meta.languages.map((l) => l.name);
  const langNamesLower = langNames.map((l) => l.toLowerCase());
  const licNames = meta.licenses.map((l) => l.name);
  const licNamesLower = licNames.map((l) => l.toLowerCase());

  const domainSearchStrings = meta.domains.map((d) =>
    `${d.id} ${d.name_zh} ${d.name_en}`.toLowerCase()
  );
  const subSearchStrings = subcategories.map((s) =>
    `${s.id} ${s.name_zh} ${s.name_en}`.toLowerCase()
  );
  const platformSearchStrings = platforms.map((p) =>
    `${p.id} ${p.name_zh} ${p.name_en}`.toLowerCase()
  );

  // Text haystacks are split by script: V8 scans one-byte (Latin-1) strings much faster than
  // two-byte ones, and one CJK character makes a whole concatenation two-byte. Domain, subfield,
  // platform, source and language labels are not copied into every row; the search engine matches
  // a query against each label once and then tests the row's bitmasks (see searchFacets).
  const pushByScript = (latin: string[], wide: string[], s: string) => {
    if (!s) return;
    if (NON_LATIN1_RE.test(s)) wide.push(s);
    else latin.push(s);
  };

  const latinTexts: string[] = new Array(raw.rows.length);
  const wideTexts: string[] = new Array(raw.rows.length);
  const repos: RepoRecord[] = raw.rows.map((row, idx) => {
    const fullName = String(row[0] || '');
    const desc = String(row[1] || '');
    const stars = Number(row[2] || 0);
    const forks = Number(row[3] || 0);
    const langIdx = Number(row[4] || 0);
    const licIdx = Number(row[5] || 0);
    const pushedDays = Number(row[6] ?? 9999);
    const createdDate = String(row[7] || '');
    const createdDateNum = parseCreatedDateNum(createdDate);
    const flags = Number(row[8] || 0);
    const primaryDomIdx = Number(row[9] || 0);
    const domMask = Number(row[10] || 0);
    const subIdxs = Array.isArray(row[11]) ? (row[11] as number[]) : [];
    const srcMask = Number(row[12] || 0);
    const topics = Array.isArray(row[13]) ? (row[13] as string[]) : [];
    const rawHomepage = String(row[14] || '');
    const homepage = rawHomepage.trim();
    const releaseTag = String(row[15] || '');
    const starsDelta = Number(row[16] || 0);
    const quality = Number(row[17] || 0);

    // v2 multi-platform fields (backward-compatible with 18-column v1 rows)
    const rawPlatIdx = row.length > 18 ? Number(row[18] || 0) : 0;
    const platformIdx = rawPlatIdx >= 0 && rawPlatIdx < platforms.length ? rawPlatIdx : 0;
    const platformMeta = platforms[platformIdx] || DEFAULT_GITHUB_PLATFORM;
    const rawUrl = row.length > 19 ? String(row[19] || '') : '';
    const installCmd = row.length > 20 ? safeInstallCmd(String(row[20] || '')) : '';
    const eraMask = row.length > 21 ? Number(row[21] || 0) : 0;
    const regionMask = row.length > 22 ? Number(row[22] || 0) : 0;
    const url =
      (rawUrl ? fastHttpUrl(rawUrl) : '') ||
      (platformIdx === 0 ? `https://github.com/${fullName}` : fastHttpUrl(homepage));
    const isNonGithub = (flags & 32) !== 0 || platformIdx !== 0;
    const platformId = platformMeta.id;
    const metric: RepoMetric =
      platformId === 'journals'
        ? 'citations'
        : platformId === 'huggingface'
          ? 'likes'
          : 'stars';

    const language = langNames[langIdx] || 'Other';
    const langLower = langNamesLower[langIdx] || 'other';
    const license = licIdx > 0 ? licNames[licIdx] || '' : '';
    const licenseLower = licIdx > 0 ? licNamesLower[licIdx] || '' : '';

    const fullNameLower = fullName.toLowerCase();
    const descLower = desc.toLowerCase();
    const topicsLower = topics.join(' ').toLowerCase();
    const curatedZh = descZhMap[fullNameLower];

    const latinParts: string[] = [];
    const wideParts: string[] = [];
    pushByScript(latinParts, wideParts, fullNameLower);
    pushByScript(latinParts, wideParts, descLower);
    pushByScript(latinParts, wideParts, topicsLower);
    if (curatedZh) pushByScript(latinParts, wideParts, curatedZh.toLowerCase());
    latinTexts[idx] = latinParts.join(' ');
    wideTexts[idx] = wideParts.join(' ');
    const searchDomMask = domMask !== 0 ? domMask : 1 << primaryDomIdx;

    return {
      id: idx,
      fullName,
      fullNameLower,
      desc,
      descLower,
      stars,
      metric,
      forks,
      langIdx,
      language,
      langLower,
      licIdx,
      license,
      licenseLower,
      pushedDays,
      createdDate,
      createdDateNum,
      flags,
      isArchived: (flags & 1) !== 0,
      isNew: (flags & 2) !== 0,
      isNicheGem: (flags & 4) !== 0,
      isJoss: (flags & 8) !== 0,
      isAwesome: (flags & 16) !== 0,
      isNonGithub,
      primaryDomIdx,
      domMask,
      subIdxs,
      srcMask,
      topics,
      topicsLower,
      searchDomMask,
      homepage,
      releaseTag,
      starsDelta,
      quality,
      platformIdx,
      platformId,
      platformNameZh: platformMeta.name_zh,
      platformNameEn: platformMeta.name_en,
      url,
      installCmd,
      eraMask,
      regionMask,
    };
  });

  const searchCorpus = {
    latin: buildCorpus(latinTexts),
    wide: buildCorpus(wideTexts),
  };

  const repoByNameLower = new Map<string, RepoRecord>();
  for (const r of repos) repoByNameLower.set(r.fullNameLower, r);

  return {
    ...shell,
    repos,
    repoByNameLower,
    descZhMap,
    searchFacets: {
      domains: domainSearchStrings,
      subs: subSearchStrings,
      platforms: platformSearchStrings,
      sources: meta.sources.map((src) => (GENERIC_SOURCES.has(src.toLowerCase()) ? '' : src.toLowerCase())),
    },
    searchCorpus,
  };
}

function toCatalogLoadError(err: unknown, url: string): CatalogLoadError {
  if (err instanceof CatalogLoadError) return err;
  if (err instanceof SyntaxError) {
    return new CatalogLoadError({
      kind: 'parse',
      url,
      retryable: false,
      technicalDetail: `JSON parse error (${url}): ${err.message}`,
    });
  }
  if (err instanceof TypeError) {
    return new CatalogLoadError({
      kind: 'network',
      url,
      retryable: true,
      technicalDetail: `Network error (${url}): ${err.message}`,
    });
  }
  const msg = err instanceof Error ? err.message : String(err);
  return new CatalogLoadError({
    kind: 'unknown',
    url,
    retryable: true,
    technicalDetail: `${msg} (${url})`,
  });
}

function classifyHttpStatus(res: Response, url: string): CatalogLoadError {
  const statusText = res.statusText ? ` ${res.statusText}` : '';
  const detail = `HTTP ${res.status}${statusText} (${url})`;
  if (res.status >= 400 && res.status < 500) {
    return new CatalogLoadError({
      kind: 'http-4xx',
      url,
      status: res.status,
      retryable: [408, 425, 429].includes(res.status),
      technicalDetail: detail,
    });
  }
  return new CatalogLoadError({
    kind: 'http-5xx',
    url,
    status: res.status,
    retryable: true,
    technicalDetail: detail,
  });
}

async function readResponseJson<T>(
  res: Response,
  url: string,
  onProgress?: (progress: DownloadProgress) => void
): Promise<T> {
  if (!onProgress) {
    try {
      return (await res.json()) as T;
    } catch (err) {
      throw toCatalogLoadError(err, url);
    }
  }

  // The reader counts unpacked bytes, while Content-Length counts compressed ones, so the total comes from the build
  // (scripts bundle this file without Vite, hence the typeof check)
  const totalBytes = typeof __CATALOG_BYTES__ === 'number' && __CATALOG_BYTES__ > 0 ? __CATALOG_BYTES__ : null;

  if (!res.body || typeof res.body.getReader !== 'function') {
    onProgress({ phase: 'downloading', loadedBytes: 0, totalBytes: null, percent: null });
    const text = await res.text();
    const bytes = text.length;
    onProgress({ phase: 'downloading', loadedBytes: bytes, totalBytes: bytes, percent: 100 });
    try {
      return JSON.parse(text) as T;
    } catch (err) {
      throw toCatalogLoadError(err, url);
    }
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  let lastEmitAt = 0;

  const emitProgress = (force: boolean) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - lastEmitAt < 200) {
      return;
    }
    lastEmitAt = now;
    const percent =
      totalBytes !== null
        ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100))
        : null;
    onProgress({
      phase: 'downloading',
      loadedBytes,
      totalBytes,
      percent,
    });
  };

  emitProgress(true);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value && value.byteLength > 0) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        emitProgress(false);
      }
    }
  } catch (err) {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel error
    }
    throw err;
  }

  onProgress({
    phase: 'downloading',
    loadedBytes,
    totalBytes: totalBytes ?? loadedBytes,
    percent: 100,
  });

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder().decode(merged);
  try {
    return JSON.parse(text) as T;
  } catch (err) {
    throw toCatalogLoadError(err, url);
  }
}

async function fetchJsonWithRetry<T>(
  url: string,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: DownloadProgress) => void;
  },
  retries = 2,
): Promise<T> {
  let lastError: CatalogLoadError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: options?.signal });
      if (!res.ok) {
        throw classifyHttpStatus(res, url);
      }
      return await readResponseJson<T>(res, url, options?.onProgress);
    } catch (err) {
      if (options?.signal?.aborted) throw err;
      const typed = toCatalogLoadError(err, url);
      lastError = typed;
      if (!typed.retryable) {
        throw typed;
      }
      if (attempt < retries) {
        const delayMs = 250 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError ?? new CatalogLoadError({
    kind: 'unknown',
    url,
    retryable: false,
    technicalDetail: `Failed to fetch ${url}`,
  });
}

async function fetchOptionalJson<T>(
  url: string,
  source: OptionalDataSource,
  signal?: AbortSignal,
): Promise<{ data: T | null; warning: CatalogWarning | null }> {
  try {
    const data = await fetchJsonWithRetry<T>(url, { signal });
    return { data, warning: null };
  } catch (err) {
    if (signal?.aborted) throw err;
    const typed = toCatalogLoadError(err, url);
    return {
      data: null,
      warning: {
        source,
        url,
        kind: typed.kind,
        status: typed.status,
        technicalDetail: typed.technicalDetail,
      },
    };
  }
}

async function fetchOptionalShard<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  try {
    return await fetchJsonWithRetry<T>(url, { signal }, 0);
  } catch (err) {
    if (signal?.aborted) throw err;
    return null;
  }
}

interface CatalogPreview extends RawReposJson {
  generated_at: string;
  descZhMap: Record<string, string>;
}

function validateMeta(meta: CatalogMeta | null): CatalogMeta {
  if (!meta || !Array.isArray(meta.domains)) {
    throw new CatalogLoadError({
      kind: 'parse',
      url: './data/meta.json',
      retryable: false,
      technicalDetail: 'Invalid catalog metadata structure (./data/meta.json)',
    });
  }
  return meta;
}

function hydratePreview(meta: CatalogMeta | null, preview: CatalogPreview | null): LoadedCatalog | null {
  if (
    !meta || !preview || preview.generated_at !== meta.generated_at || preview.v !== meta.v ||
    !Array.isArray(preview.rows) || preview.rows.length !== Math.min(200, meta.total_repos) ||
    !Array.isArray(preview.fields) || preview.fields.length !== 23 ||
    !preview.rows.every(
      (row) => Array.isArray(row) && row.length === preview.fields.length &&
        typeof row[0] === 'string' && !(Number(row[8]) & 1),
    )
  ) {
    return null;
  }
  return hydrateCatalog(meta, preview, preview.descZhMap ?? {});
}

function validateFullRows(rawRepos: RawReposJson | null, meta: CatalogMeta): RawReposJson {
  if (!rawRepos || rawRepos.v !== meta.v || !Array.isArray(rawRepos.rows) || rawRepos.rows.length !== meta.total_repos) {
    throw new CatalogLoadError({
      kind: 'parse',
      url: './data/repos.json',
      retryable: false,
      technicalDetail: 'Invalid repository rows structure (./data/repos.json)',
    });
  }
  return rawRepos;
}

/** Stage 1: fetch meta.json + repos_top.json; falls back to repos.json + desc_zh.json if shard is missing or stale. */
export async function fetchInitialCatalogData(
  signal?: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<InitialCatalogData> {
  const [rawMeta, rawTop] = await Promise.all([
    fetchJsonWithRetry<CatalogMeta>('./data/meta.json', { signal }),
    fetchOptionalShard<CatalogPreview>('./data/repos_top.json', signal),
  ]);
  signal?.throwIfAborted();
  const meta = validateMeta(rawMeta);

  const previewCatalog = hydratePreview(meta, rawTop);
  if (previewCatalog) {
    return {
      catalog: previewCatalog,
      isPartial: true,
      warnings: [],
    };
  }

  const [rawFull, descZhRes] = await Promise.all([
    fetchJsonWithRetry<RawReposJson>('./data/repos.json', { signal, onProgress }),
    fetchOptionalJson<Record<string, string>>('./data/desc_zh.json', 'desc_zh', signal),
  ]);
  signal?.throwIfAborted();
  const validatedFull = validateFullRows(rawFull, meta);
  const warnings: CatalogWarning[] = [];
  if (descZhRes.warning) warnings.push(descZhRes.warning);

  onProgress?.({
    phase: 'hydrating',
    loadedBytes: 0,
    totalBytes: null,
    percent: 100,
  });

  const catalog = hydrateCatalog(meta, validatedFull, descZhRes.data ?? {});
  onProgress?.({
    phase: 'ready',
    loadedBytes: 0,
    totalBytes: null,
    percent: 100,
  });

  return {
    catalog,
    isPartial: false,
    warnings,
  };
}

/** Parallel boot: start meta.json, repos_top.json, repos.json, and desc_zh.json concurrently. */
export async function fetchCatalogData(
  signal?: AbortSignal,
  options?: FetchCatalogOptions,
): Promise<{ catalog: LoadedCatalog; warnings: CatalogWarning[] }> {
  const onPreview = options?.onPreview;
  const onProgress = options?.onProgress;
  const onMeta = options?.onMeta;

  const metaPromise = fetchJsonWithRetry<CatalogMeta>('./data/meta.json', { signal }).then(validateMeta);
  const descZhPromise = fetchOptionalJson<Record<string, string>>('./data/desc_zh.json', 'desc_zh', signal);
  const rawReposPromise = fetchJsonWithRetry<RawReposJson>('./data/repos.json', { signal, onProgress });
  // Prevent unhandled rejections if repos.json or desc_zh.json rejects before metaPromise settles.
  rawReposPromise.catch(() => {});
  descZhPromise.catch(() => {});

  let finished = false;
  if (onPreview) {
    void Promise.all([
      metaPromise,
      fetchOptionalShard<CatalogPreview>('./data/repos_top.json', signal),
    ])
      .then(([meta, preview]) => {
        if (finished || signal?.aborted) return;
        const catalog = hydratePreview(meta, preview);
        if (catalog) onPreview(catalog);
      })
      .catch(() => {
        /* A missing, stale or malformed preview must never delay the full catalog. */
      });
  }

  try {
    const meta = await metaPromise;
    signal?.throwIfAborted();
    const descZhRes = await descZhPromise;
    signal?.throwIfAborted();
    const descZhMap = descZhRes.data ?? {};
    const warnings: CatalogWarning[] = [];
    if (descZhRes.warning) warnings.push(descZhRes.warning);
    onMeta?.(meta, descZhMap, warnings);

    const rawRepos = validateFullRows(await rawReposPromise, meta);
    signal?.throwIfAborted();

    onProgress?.({
      phase: 'hydrating',
      loadedBytes: 0,
      totalBytes: null,
      percent: 100,
    });

    const catalog = hydrateCatalog(meta, rawRepos, descZhMap);
    onProgress?.({
      phase: 'ready',
      loadedBytes: 0,
      totalBytes: null,
      percent: 100,
    });

    return { catalog, warnings };
  } finally {
    finished = true;
  }
}

/** Stage 2 (full hydration): stream repos.json with live progress and hydrate the full catalog. */
export async function fetchFullCatalogData(
  meta: CatalogMeta,
  descZhMap: Record<string, string> = {},
  signal?: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<LoadedCatalog> {
  const rawRepos = validateFullRows(
    await fetchJsonWithRetry<RawReposJson>('./data/repos.json', { signal, onProgress }),
    meta,
  );
  signal?.throwIfAborted();

  onProgress?.({
    phase: 'hydrating',
    loadedBytes: 0,
    totalBytes: null,
    percent: 100,
  });

  const catalog = hydrateCatalog(meta, rawRepos, descZhMap);
  onProgress?.({
    phase: 'ready',
    loadedBytes: 0,
    totalBytes: null,
    percent: 100,
  });

  return catalog;
}

interface ChangelogCacheEntry {
  key: string;
  value: WeeklyChangelogResult;
}

interface InflightChangelog {
  key: string;
  controller: AbortController;
  waiters: number;
  promise: Promise<WeeklyChangelogResult>;
}

let changelogCache: ChangelogCacheEntry | null = null;
let inflightChangelog: InflightChangelog | null = null;

export function clearWeeklyChangelogCache() {
  inflightChangelog?.controller.abort();
  inflightChangelog = null;
  changelogCache = null;
}

export function fetchWeeklyChangelog(
  meta: Pick<CatalogMeta, 'generated_at'>,
  signal?: AbortSignal,
): Promise<WeeklyChangelogResult> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
  }
  const key = meta.generated_at ?? '';
  if (changelogCache && changelogCache.key === key) {
    return Promise.resolve(changelogCache.value);
  }

  let entry = inflightChangelog;
  if (!entry || entry.key !== key) {
    entry?.controller.abort();
    const controller = new AbortController();
    const next: InflightChangelog = {
      key,
      controller,
      waiters: 0,
      promise: fetchOptionalJson<WeeklyChangelog>(
        './data/weekly_changelog.json',
        'weekly_changelog',
        controller.signal,
      )
        .then((res) => {
          const validated = res.data && (!key || res.data.generated_at === key) ? res.data : null;
          const result: WeeklyChangelogResult = {
            changelog: validated,
            warning: res.warning,
          };
          if (!controller.signal.aborted) {
            changelogCache = { key, value: result };
          }
          return result;
        })
        .finally(() => {
          if (inflightChangelog === next) {
            inflightChangelog = null;
          }
        }),
    };
    inflightChangelog = next;
    entry = next;
  }

  const active = entry;
  active.waiters += 1;
  return new Promise<WeeklyChangelogResult>((resolve, reject) => {
    let settled = false;
    const cleanup = () => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      active.waiters = Math.max(0, active.waiters - 1);
    };
    const onAbort = () => {
      cleanup();
      if (active.waiters === 0) {
        active.controller.abort();
      }
      reject(signal?.reason ?? new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    active.promise.then(
      (value) => {
        if (settled) return;
        cleanup();
        resolve(value);
      },
      (err) => {
        if (settled) return;
        cleanup();
        reject(err);
      },
    );
  });
}
