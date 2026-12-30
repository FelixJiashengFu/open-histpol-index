import {
  buildCatalogShell,
  CatalogLoadError,
  classifyHttpStatus,
  CORPUS_SEP,
  hydrateCatalog,
  hydrateCatalogTimeSliced,
  parseCreatedDateNum,
  toCatalogLoadError,
  type CatalogErrorKind,
  type CatalogShell,
  type CatalogWarning,
  type DownloadProgress,
  type InitialCatalogData,
  type LoadedCatalog,
  type OptionalDataSource,
  type RawReposJson,
  type SearchCorpus,
  type SearchFacets,
} from './catalogHydration';
import type { WorkerOutboundMessage } from './catalogWorker';
import type { CatalogMeta, RepoRecord, WeeklyChangelog } from '../types/catalog';

export {
  buildCatalogShell,
  CatalogLoadError,
  CORPUS_SEP,
  hydrateCatalog,
  parseCreatedDateNum,
  type CatalogErrorKind,
  type CatalogShell,
  type CatalogWarning,
  type DownloadProgress,
  type InitialCatalogData,
  type LoadedCatalog,
  type OptionalDataSource,
  type RawReposJson,
  type SearchCorpus,
};

export interface WeeklyChangelogResult {
  changelog: WeeklyChangelog | null;
  warning: CatalogWarning | null;
}

export interface CatalogBootOptions {
  onPreview?: (catalog: LoadedCatalog) => void;
  onMeta?: (meta: CatalogMeta, descZhMap: Record<string, string>, warnings: CatalogWarning[]) => void;
  onProgress?: (progress: DownloadProgress) => void;
}

export interface CatalogBootResult {
  catalog: LoadedCatalog;
  warnings: CatalogWarning[];
}

interface CatalogPreview extends RawReposJson {
  generated_at: string;
  descZhMap: Record<string, string>;
}

function canUseCatalogWorker(): boolean {
  return typeof Worker !== 'undefined' && typeof location !== 'undefined';
}

function createAbortError(signal?: AbortSignal): unknown {
  if (signal?.reason !== undefined) return signal.reason;
  const err = new Error('The operation was aborted.');
  err.name = 'AbortError';
  return err;
}

function createCatalogWorker(): Worker {
  return new Worker(new URL('./catalogWorker.ts', import.meta.url), { type: 'module' });
}

interface WorkerSession {
  promise: Promise<LoadedCatalog>;
  startHydration: (meta: CatalogMeta, descZhMap: Record<string, string>) => void;
  abort: () => void;
}

function startCatalogWorkerSession(
  signal?: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): WorkerSession {
  const displayUrl = './data/repos.json';
  const resolvedUrl = new URL(displayUrl, location.href).href;
  const expectedBytes = typeof __CATALOG_BYTES__ === 'number' && __CATALOG_BYTES__ > 0 ? __CATALOG_BYTES__ : null;
  const worker = createCatalogWorker();

  let settled = false;
  let hydratedStarted = false;
  let currentDescZhMap: Record<string, string> = {};
  let shell: CatalogShell | null = null;
  let searchFacets: SearchFacets | null = null;
  let repos: RepoRecord[] = [];
  const repoByNameLower = new Map<string, RepoRecord>();
  let latinStarts: Int32Array = new Int32Array(1);
  let wideStarts: Int32Array = new Int32Array(1);
  const latinSegments: string[] = [];
  const wideSegments: string[] = [];
  let rejectFn: ((err: unknown) => void) | null = null;
  let cleanupFn: (() => void) | null = null;

  const promise = new Promise<LoadedCatalog>((resolve, reject) => {
    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    cleanupFn = cleanup;

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    rejectFn = fail;

    const onAbort = () => {
      fail(createAbortError(signal));
    };

    if (signal?.aborted) {
      onAbort();
      return;
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      if (settled) return;
      if (signal?.aborted) {
        onAbort();
        return;
      }

      const msg = event.data;
      switch (msg.type) {
        case 'progress':
          onProgress?.(msg.progress);
          break;
        case 'meta':
          shell = msg.shell;
          searchFacets = msg.searchFacets;
          repos = new Array<RepoRecord>(msg.totalRows);
          break;
        case 'rows': {
          const { offset, rows } = msg;
          for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            repos[offset + i] = r;
            repoByNameLower.set(r.fullNameLower, r);
          }
          break;
        }
        case 'corpus-starts':
          latinStarts = msg.latinStarts;
          wideStarts = msg.wideStarts;
          break;
        case 'corpus-segment':
          if (msg.script === 'latin') latinSegments.push(msg.segment);
          else wideSegments.push(msg.segment);
          break;
        case 'done': {
          if (!shell || !searchFacets) {
            fail(new CatalogLoadError({
              kind: 'unknown',
              url: displayUrl,
              retryable: true,
              technicalDetail: `Catalog worker completed without metadata (${displayUrl})`,
            }));
            return;
          }
          settled = true;
          cleanup();
          const catalog: LoadedCatalog = {
            ...shell,
            repos,
            repoByNameLower,
            descZhMap: currentDescZhMap,
            searchFacets,
            searchCorpus: {
              latin: { text: latinSegments.join(''), starts: latinStarts },
              wide: { text: wideSegments.join(''), starts: wideStarts },
            },
          };
          onProgress?.({
            phase: 'ready',
            loadedBytes: 0,
            totalBytes: null,
            percent: 100,
          });
          resolve(catalog);
          break;
        }
        case 'error':
          fail(new CatalogLoadError(msg.error));
          break;
      }
    };

    worker.onerror = (event) => {
      fail(new CatalogLoadError({
        kind: 'unknown',
        url: displayUrl,
        retryable: true,
        technicalDetail: `${event.message || 'Catalog worker failed'} (${displayUrl})`,
      }));
    };

    worker.onmessageerror = () => {
      fail(new CatalogLoadError({
        kind: 'unknown',
        url: displayUrl,
        retryable: true,
        technicalDetail: `Catalog worker message deserialization failed (${displayUrl})`,
      }));
    };

    worker.postMessage({
      type: 'fetch',
      url: resolvedUrl,
      displayUrl,
      expectedBytes,
      trackProgress: Boolean(onProgress),
      retries: 2,
    });
  });

  return {
    promise,
    startHydration(meta, descZhMap) {
      if (settled || hydratedStarted) return;
      hydratedStarted = true;
      currentDescZhMap = descZhMap;
      worker.postMessage({
        type: 'hydrate',
        displayUrl,
        meta,
        descZhMap,
      });
    },
    abort() {
      if (settled) {
        cleanupFn?.();
        return;
      }
      rejectFn?.(createAbortError(signal));
    },
  };
}

function fetchFullCatalogWithWorker(
  meta: CatalogMeta,
  descZhMap: Record<string, string>,
  signal?: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<LoadedCatalog> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError(signal));
  }
  const session = startCatalogWorkerSession(signal, onProgress);
  session.startHydration(meta, descZhMap);
  return session.promise;
}

async function readResponseJson<T>(
  res: Response,
  url: string,
  onProgress?: (progress: DownloadProgress) => void,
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

  const catalog = await hydrateCatalogTimeSliced(meta, validatedFull, descZhRes.data ?? {}, signal);
  signal?.throwIfAborted();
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

/** Parallel boot: start meta.json, desc_zh.json, repos_top.json (when requested), and repos.json concurrently. */
export async function fetchCatalogData(
  signal?: AbortSignal,
  options?: CatalogBootOptions,
): Promise<CatalogBootResult> {
  const { onPreview, onMeta, onProgress } = options ?? {};
  const metaPromise = fetchJsonWithRetry<CatalogMeta>('./data/meta.json', { signal }).then(validateMeta);
  const descZhPromise = fetchOptionalJson<Record<string, string>>('./data/desc_zh.json', 'desc_zh', signal);

  // Prevent unhandled rejections if metaPromise rejects before descZhPromise/worker are awaited.
  void descZhPromise.catch(() => {});

  const useWorker = canUseCatalogWorker();
  const workerSession = useWorker ? startCatalogWorkerSession(signal, onProgress) : null;
  const rawReposPromise = workerSession
    ? null
    : fetchJsonWithRetry<RawReposJson>('./data/repos.json', { signal, onProgress });
  if (workerSession) void workerSession.promise.catch(() => {});
  if (rawReposPromise) void rawReposPromise.catch(() => {});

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

    if (workerSession) {
      workerSession.startHydration(meta, descZhMap);
      const catalog = await workerSession.promise;
      signal?.throwIfAborted();
      return { catalog, warnings };
    }

    const rawRepos = validateFullRows(await rawReposPromise, meta);
    signal?.throwIfAborted();

    onProgress?.({
      phase: 'hydrating',
      loadedBytes: 0,
      totalBytes: null,
      percent: 100,
    });

    const catalog = await hydrateCatalogTimeSliced(meta, rawRepos, descZhMap, signal);
    signal?.throwIfAborted();
    onProgress?.({
      phase: 'ready',
      loadedBytes: 0,
      totalBytes: null,
      percent: 100,
    });

    return { catalog, warnings };
  } catch (err) {
    workerSession?.abort();
    throw err;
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
  signal?.throwIfAborted();
  if (canUseCatalogWorker()) {
    return fetchFullCatalogWithWorker(meta, descZhMap, signal, onProgress);
  }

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

  const catalog = await hydrateCatalogTimeSliced(meta, rawRepos, descZhMap, signal);
  signal?.throwIfAborted();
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
