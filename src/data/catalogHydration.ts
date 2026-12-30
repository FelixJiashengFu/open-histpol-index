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

export const ROW_BATCH_SIZE = 1000;
export const CORPUS_SEGMENT_CHARS = 150_000;

const NON_LATIN1_RE = /[^\u0000-\u00ff]/;

/** Row separator inside a search corpus; Latin-1, so a Latin-1 corpus stays one-byte. */
export const CORPUS_SEP = '\u0001';

export interface SearchCorpus {
  text: string;
  starts: Int32Array;
}

export function buildCorpus(texts: string[]): SearchCorpus {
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

export interface SearchFacets {
  domains: string[];
  subs: string[];
  platforms: string[];
  /** Indexed like meta.sources; '' for generic discovery channels that are not searchable. */
  sources: string[];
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
  searchFacets: SearchFacets;
}

export type CatalogErrorKind = 'http-4xx' | 'http-5xx' | 'network' | 'parse' | 'unknown';

export interface SerializedCatalogLoadError {
  kind: CatalogErrorKind;
  url: string;
  status?: number;
  retryable: boolean;
  technicalDetail: string;
}

export class CatalogLoadError extends Error {
  readonly kind: CatalogErrorKind;
  readonly url: string;
  readonly status?: number;
  readonly retryable: boolean;
  readonly technicalDetail: string;

  constructor(params: SerializedCatalogLoadError) {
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
  topicsVocab?: string[];
  rows: any[][];
}

export interface InitialCatalogData {
  catalog: LoadedCatalog;
  changelog: WeeklyChangelog | null;
  isPartial: boolean;
  warnings: CatalogWarning[];
}

export interface HydrationContext {
  shell: CatalogShell;
  searchFacets: SearchFacets;
  descZhMap: Record<string, string>;
  topicsVocab: string[] | null;
  langNames: string[];
  langNamesLower: string[];
  licNames: string[];
  licNamesLower: string[];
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

export function prepareHydrationContext(
  meta: CatalogMeta,
  rowCount: number,
  descZhMap: Record<string, string> = {},
  topicsVocab?: string[] | null,
): HydrationContext {
  const shell = buildCatalogShell(meta, rowCount);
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

  return {
    shell,
    searchFacets: {
      domains: domainSearchStrings,
      subs: subSearchStrings,
      platforms: platformSearchStrings,
      sources: meta.sources.map((src) => (GENERIC_SOURCES.has(src.toLowerCase()) ? '' : src.toLowerCase())),
    },
    descZhMap,
    topicsVocab: Array.isArray(topicsVocab) ? topicsVocab : null,
    langNames,
    langNamesLower,
    licNames,
    licNamesLower,
  };
}

function pushByScript(latin: string[], wide: string[], s: string) {
  if (!s) return;
  if (NON_LATIN1_RE.test(s)) wide.push(s);
  else latin.push(s);
}

export function hydrateRow(
  ctx: HydrationContext,
  row: any[],
  idx: number,
  latinTexts: string[],
  wideTexts: string[],
): RepoRecord {
  const {
    shell: { platforms },
    descZhMap,
    topicsVocab: rawTopicsVocab,
    langNames,
    langNamesLower,
    licNames,
    licNamesLower,
  } = ctx;
  const topicsVocabLen = rawTopicsVocab ? rawTopicsVocab.length : 0;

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
  const rawTopics = row[13];
  let topics: string[];
  if (!Array.isArray(rawTopics) || rawTopics.length === 0) {
    topics = [];
  } else if (rawTopicsVocab) {
    topics = [];
    for (let ti = 0; ti < rawTopics.length; ti++) {
      const entry = rawTopics[ti];
      if (typeof entry === 'number') {
        if (Number.isInteger(entry) && entry >= 0 && entry < topicsVocabLen) {
          const term = rawTopicsVocab[entry];
          if (typeof term === 'string') topics.push(term);
        }
      } else if (typeof entry === 'string') {
        topics.push(entry);
      }
    }
  } else {
    topics = rawTopics as string[];
  }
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
}

export function hydrateCatalog(
  meta: CatalogMeta,
  raw: RawReposJson,
  descZhMap: Record<string, string> = {},
): LoadedCatalog {
  const ctx = prepareHydrationContext(meta, raw.rows.length, descZhMap, raw.topicsVocab);
  const latinTexts: string[] = new Array(raw.rows.length);
  const wideTexts: string[] = new Array(raw.rows.length);
  const repos: RepoRecord[] = new Array(raw.rows.length);
  const repoByNameLower = new Map<string, RepoRecord>();

  for (let idx = 0; idx < raw.rows.length; idx++) {
    const r = hydrateRow(ctx, raw.rows[idx], idx, latinTexts, wideTexts);
    repos[idx] = r;
    repoByNameLower.set(r.fullNameLower, r);
  }

  const searchCorpus = {
    latin: buildCorpus(latinTexts),
    wide: buildCorpus(wideTexts),
  };

  return {
    ...ctx.shell,
    repos,
    repoByNameLower,
    descZhMap,
    searchFacets: ctx.searchFacets,
    searchCorpus,
  };
}

export function toCatalogLoadError(err: unknown, url: string): CatalogLoadError {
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

export function classifyHttpStatus(res: Response, url: string): CatalogLoadError {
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

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function hydrateCatalogTimeSliced(
  meta: CatalogMeta,
  raw: RawReposJson,
  descZhMap: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<LoadedCatalog> {
  const total = raw.rows.length;
  if (total <= ROW_BATCH_SIZE) {
    signal?.throwIfAborted();
    return hydrateCatalog(meta, raw, descZhMap);
  }

  const ctx = prepareHydrationContext(meta, total, descZhMap, raw.topicsVocab);
  const latinTexts: string[] = new Array(total);
  const wideTexts: string[] = new Array(total);
  const repos: RepoRecord[] = new Array(total);
  const repoByNameLower = new Map<string, RepoRecord>();

  for (let start = 0; start < total; start += ROW_BATCH_SIZE) {
    signal?.throwIfAborted();
    const end = Math.min(start + ROW_BATCH_SIZE, total);
    for (let idx = start; idx < end; idx++) {
      const r = hydrateRow(ctx, raw.rows[idx], idx, latinTexts, wideTexts);
      repos[idx] = r;
      repoByNameLower.set(r.fullNameLower, r);
    }
    if (end < total) {
      await yieldToEventLoop();
    }
  }

  signal?.throwIfAborted();
  const latin = buildCorpus(latinTexts);
  await yieldToEventLoop();
  signal?.throwIfAborted();
  const wide = buildCorpus(wideTexts);

  return {
    ...ctx.shell,
    repos,
    repoByNameLower,
    descZhMap,
    searchFacets: ctx.searchFacets,
    searchCorpus: { latin, wide },
  };
}
