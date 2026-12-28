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

function fetchFullCatalogWithWorker(
  meta: CatalogMeta,
  descZhMap: Record<string, string>,
  signal?: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<LoadedCatalog> {
  if (signal?.aborted) {
    return Promise.reject(createAbortError(signal));
  }

  const displayUrl = './data/repos.json';
  const resolvedUrl = new URL(displayUrl, location.href).href;
  const expectedBytes = typeof __CATALOG_BYTES__ === 'number' && __CATALOG_BYTES__ > 0 ? __CATALOG_BYTES__ : null;
  const worker = createCatalogWorker();

  let settled = false;
  let shell: CatalogShell | null = null;
  let searchFacets: SearchFacets | null = null;
  let repos: RepoRecord[] = [];
  const repoByNameLower = new Map<string, RepoRecord>();
  let latinStarts: Int32Array = new Int32Array(1);
  let wideStarts: Int32Array = new Int32Array(1);
  const latinSegments: string[] = [];
  const wideSegments: string[] = [];

  return new Promise<LoadedCatalog>((resolve, reject) => {
    const cleanup = () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      signal?.removeEventListener('abort', onAbort);
      worker.terminate();
    };

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const onAbort = () => {
      fail(createAbortError(signal));
    };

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
            descZhMap,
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
      type: 'start',
      url: resolvedUrl,
      displayUrl,
      meta,
      descZhMap,
      expectedBytes,
      trackProgress: Boolean(onProgress),
      retries: 2,
    });
  });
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
    return await fetchJsonWithRetry<T>(url, { signal });
  } catch (err) {
    if (signal?.aborted) throw err;
    return null;
  }
}

/** Stage 1: fetch meta.json + repos_top.json + optional files; falls back to repos.json if shard is missing. */
export async function fetchInitialCatalogData(
  signal?: AbortSignal,
  onProgress?: (progress: DownloadProgress) => void,
): Promise<InitialCatalogData> {
  const [meta, rawTop, changelogRes, descZhRes] = await Promise.all([
    fetchJsonWithRetry<CatalogMeta>('./data/meta.json', { signal }),
    fetchOptionalShard<RawReposJson>('./data/repos_top.json', signal),
    fetchOptionalJson<WeeklyChangelog>('./data/weekly_changelog.json', 'weekly_changelog', signal),
    fetchOptionalJson<Record<string, string>>('./data/desc_zh.json', 'desc_zh', signal),
  ]);

  if (!meta || !Array.isArray(meta.domains)) {
    throw new CatalogLoadError({
      kind: 'parse',
      url: './data/meta.json',
      retryable: false,
      technicalDetail: 'Invalid catalog metadata structure (./data/meta.json)',
    });
  }

  const warnings: CatalogWarning[] = [];
  if (changelogRes.warning) warnings.push(changelogRes.warning);
  if (descZhRes.warning) warnings.push(descZhRes.warning);

  const resolvedDescZh = descZhRes.data ?? {};
  if (rawTop && Array.isArray(rawTop.rows) && rawTop.rows.length > 0) {
    return {
      catalog: hydrateCatalog(meta, rawTop, resolvedDescZh),
      changelog: changelogRes.data,
      isPartial: true,
      warnings,
    };
  }

  const catalog = await fetchFullCatalogData(meta, resolvedDescZh, signal, onProgress);

  return {
    catalog,
    changelog: changelogRes.data,
    isPartial: false,
    warnings,
  };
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

  const rawRepos = await fetchJsonWithRetry<RawReposJson>('./data/repos.json', { signal, onProgress });
  if (!rawRepos || !Array.isArray(rawRepos.rows)) {
    throw new CatalogLoadError({
      kind: 'parse',
      url: './data/repos.json',
      retryable: false,
      technicalDetail: 'Invalid repository rows structure (./data/repos.json)',
    });
  }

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
