import {
  buildCorpus,
  CatalogLoadError,
  classifyHttpStatus,
  CORPUS_SEGMENT_CHARS,
  hydrateRow,
  prepareHydrationContext,
  ROW_BATCH_SIZE,
  toCatalogLoadError,
  type CatalogShell,
  type DownloadProgress,
  type RawReposJson,
  type SearchFacets,
  type SerializedCatalogLoadError,
} from './catalogHydration';
import type { CatalogMeta, RepoRecord } from '../types/catalog';

export type WorkerInboundMessage =
  | {
      type: 'start';
      url: string;
      displayUrl: string;
      meta: CatalogMeta;
      descZhMap: Record<string, string>;
      expectedBytes: number | null;
      trackProgress: boolean;
      retries?: number;
    }
  | {
      type: 'fetch';
      url: string;
      displayUrl: string;
      expectedBytes: number | null;
      trackProgress: boolean;
      retries?: number;
    }
  | {
      type: 'hydrate';
      displayUrl: string;
      meta: CatalogMeta;
      descZhMap: Record<string, string>;
    };

export type WorkerOutboundMessage =
  | { type: 'progress'; progress: DownloadProgress }
  | { type: 'meta'; totalRows: number; shell: CatalogShell; searchFacets: SearchFacets }
  | { type: 'rows'; offset: number; rows: RepoRecord[] }
  | { type: 'corpus-starts'; latinStarts: Int32Array; wideStarts: Int32Array }
  | { type: 'corpus-segment'; script: 'latin' | 'wide'; segment: string }
  | { type: 'done' }
  | { type: 'error'; error: SerializedCatalogLoadError };

interface WorkerScope {
  postMessage(message: WorkerOutboundMessage, transfer?: Transferable[]): void;
  onmessage: ((event: MessageEvent<WorkerInboundMessage>) => void) | null;
}

const workerSelf = self as unknown as WorkerScope;

function serializeError(err: CatalogLoadError): SerializedCatalogLoadError {
  return {
    kind: err.kind,
    url: err.url,
    status: err.status,
    retryable: err.retryable,
    technicalDetail: err.technicalDetail,
  };
}

async function readResponseJson(
  res: Response,
  displayUrl: string,
  expectedBytes: number | null,
  trackProgress: boolean,
): Promise<RawReposJson> {
  if (!trackProgress) {
    try {
      const text = await res.text();
      return JSON.parse(text) as RawReposJson;
    } catch (err) {
      throw toCatalogLoadError(err, displayUrl);
    }
  }

  const totalBytes = expectedBytes && expectedBytes > 0 ? expectedBytes : null;

  if (!res.body || typeof res.body.getReader !== 'function') {
    workerSelf.postMessage({
      type: 'progress',
      progress: { phase: 'downloading', loadedBytes: 0, totalBytes: null, percent: null },
    });
    const text = await res.text();
    const bytes = text.length;
    workerSelf.postMessage({
      type: 'progress',
      progress: { phase: 'downloading', loadedBytes: bytes, totalBytes: bytes, percent: 100 },
    });
    workerSelf.postMessage({
      type: 'progress',
      progress: { phase: 'hydrating', loadedBytes: 0, totalBytes: null, percent: 100 },
    });
    try {
      return JSON.parse(text) as RawReposJson;
    } catch (err) {
      throw toCatalogLoadError(err, displayUrl);
    }
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loadedBytes = 0;
  let lastEmitAt = 0;

  const emitProgress = (force: boolean) => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && now - lastEmitAt < 200) return;
    lastEmitAt = now;
    const percent =
      totalBytes !== null
        ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100))
        : null;
    workerSelf.postMessage({
      type: 'progress',
      progress: { phase: 'downloading', loadedBytes, totalBytes, percent },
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

  workerSelf.postMessage({
    type: 'progress',
    progress: {
      phase: 'downloading',
      loadedBytes,
      totalBytes: totalBytes ?? loadedBytes,
      percent: 100,
    },
  });

  // Notify the main thread before decode + JSON.parse + hydration so React can paint 'hydrating' immediately.
  workerSelf.postMessage({
    type: 'progress',
    progress: { phase: 'hydrating', loadedBytes: 0, totalBytes: null, percent: 100 },
  });

  const merged = new Uint8Array(loadedBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  chunks.length = 0;

  const text = new TextDecoder().decode(merged);
  try {
    return JSON.parse(text) as RawReposJson;
  } catch (err) {
    throw toCatalogLoadError(err, displayUrl);
  }
}

async function fetchJsonWithRetry(
  url: string,
  displayUrl: string,
  expectedBytes: number | null,
  trackProgress: boolean,
  retries = 2,
): Promise<RawReposJson> {
  let lastError: CatalogLoadError | null = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw classifyHttpStatus(res, displayUrl);
      }
      return await readResponseJson(res, displayUrl, expectedBytes, trackProgress);
    } catch (err) {
      const typed = toCatalogLoadError(err, displayUrl);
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
    url: displayUrl,
    retryable: false,
    technicalDetail: `Failed to fetch ${displayUrl}`,
  });
}

function streamCorpusText(script: 'latin' | 'wide', text: string) {
  if (text.length === 0) return;
  for (let offset = 0; offset < text.length; offset += CORPUS_SEGMENT_CHARS) {
    workerSelf.postMessage({
      type: 'corpus-segment',
      script,
      segment: text.slice(offset, offset + CORPUS_SEGMENT_CHARS),
    });
  }
}

let rawPromise: Promise<RawReposJson> | null = null;
let hydrateConfig: { displayUrl: string; meta: CatalogMeta; descZhMap: Record<string, string> } | null = null;
let startedHydration = false;

async function runHydration() {
  if (startedHydration || !rawPromise || !hydrateConfig) return;
  startedHydration = true;
  const { displayUrl, meta, descZhMap } = hydrateConfig;
  hydrateConfig = null;
  const pendingRaw = rawPromise;
  rawPromise = null;

  try {
    const raw = await pendingRaw;

    if (
      !raw ||
      raw.v !== meta.v ||
      !Array.isArray(raw.rows) ||
      raw.rows.length !== meta.total_repos
    ) {
      throw new CatalogLoadError({
        kind: 'parse',
        url: displayUrl,
        retryable: false,
        technicalDetail: `Invalid repository rows structure (${displayUrl})`,
      });
    }

    const totalRows = raw.rows.length;
    const ctx = prepareHydrationContext(meta, totalRows, descZhMap, raw.topicsVocab);
    workerSelf.postMessage({
      type: 'meta',
      totalRows,
      shell: ctx.shell,
      searchFacets: ctx.searchFacets,
    });

    const latinTexts: string[] = new Array(totalRows);
    const wideTexts: string[] = new Array(totalRows);
    for (let start = 0; start < totalRows; start += ROW_BATCH_SIZE) {
      const end = Math.min(start + ROW_BATCH_SIZE, totalRows);
      const batch: RepoRecord[] = new Array(end - start);
      for (let i = start; i < end; i++) {
        batch[i - start] = hydrateRow(ctx, raw.rows[i], i, latinTexts, wideTexts);
        raw.rows[i] = null as unknown as any[];
      }
      workerSelf.postMessage({ type: 'rows', offset: start, rows: batch });
    }
    raw.rows.length = 0;

    const latin = buildCorpus(latinTexts);
    latinTexts.length = 0;
    const wide = buildCorpus(wideTexts);
    wideTexts.length = 0;

    workerSelf.postMessage(
      { type: 'corpus-starts', latinStarts: latin.starts, wideStarts: wide.starts },
      [latin.starts.buffer, wide.starts.buffer],
    );

    streamCorpusText('latin', latin.text);
    streamCorpusText('wide', wide.text);

    workerSelf.postMessage({ type: 'done' });
  } catch (err) {
    const typed = toCatalogLoadError(err, displayUrl);
    workerSelf.postMessage({ type: 'error', error: serializeError(typed) });
  }
}

workerSelf.onmessage = (event: MessageEvent<WorkerInboundMessage>) => {
  const msg = event.data;
  if (msg.type === 'start') {
    rawPromise = fetchJsonWithRetry(
      msg.url,
      msg.displayUrl,
      msg.expectedBytes,
      msg.trackProgress,
      msg.retries ?? 2,
    );
    void rawPromise.catch(() => {});
    hydrateConfig = { displayUrl: msg.displayUrl, meta: msg.meta, descZhMap: msg.descZhMap };
    void runHydration();
  } else if (msg.type === 'fetch') {
    rawPromise = fetchJsonWithRetry(
      msg.url,
      msg.displayUrl,
      msg.expectedBytes,
      msg.trackProgress,
      msg.retries ?? 2,
    );
    void rawPromise.catch(() => {});
    void runHydration();
  } else if (msg.type === 'hydrate') {
    hydrateConfig = { displayUrl: msg.displayUrl, meta: msg.meta, descZhMap: msg.descZhMap };
    void runHydration();
  }
};
