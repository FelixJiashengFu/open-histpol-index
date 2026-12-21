import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CatalogLoadError,
  fetchCatalogMeta,
  fetchCatalogRecords,
  type CatalogShell,
  type CatalogWarning,
  type DownloadProgress,
  type LoadedCatalog,
} from '../data/loadCatalog';
import type { WeeklyChangelog } from '../types/catalog';

const INITIAL_PROGRESS: DownloadProgress = {
  phase: 'meta',
  loadedBytes: 0,
  totalBytes: null,
  percent: null,
};

function normalizeError(e: unknown, fallbackUrl: string): CatalogLoadError {
  if (e instanceof CatalogLoadError) return e;
  return new CatalogLoadError({
    kind: 'unknown',
    url: fallbackUrl,
    retryable: true,
    technicalDetail: e instanceof Error ? e.message : String(e),
  });
}

export function useCatalog() {
  const [shell, setShell] = useState<CatalogShell | null>(null);
  const [catalog, setCatalog] = useState<LoadedCatalog | null>(null);
  const [changelog, setChangelog] = useState<WeeklyChangelog | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [progress, setProgress] = useState<DownloadProgress>(INITIAL_PROGRESS);
  const [metaError, setMetaError] = useState<CatalogLoadError | null>(null);
  const [recordsError, setRecordsError] = useState<CatalogLoadError | null>(null);
  const [warnings, setWarnings] = useState<CatalogWarning[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const shellRef = useRef<CatalogShell | null>(null);

  const loadStage2 = useCallback(async (loadedShell: CatalogShell, controller: AbortController) => {
    setRecordsLoading(true);
    setRecordsError(null);
    setWarnings([]);
    setProgress({ phase: 'downloading', loadedBytes: 0, totalBytes: null, percent: null });

    try {
      const data = await fetchCatalogRecords(loadedShell.meta, {
        signal: controller.signal,
        onProgress: (next) => {
          if (!controller.signal.aborted) {
            setProgress(next);
          }
        },
      });
      if (controller.signal.aborted) return;
      setCatalog(data.catalog);
      setChangelog(data.changelog);
      setWarnings(data.warnings);
    } catch (e) {
      if (controller.signal.aborted) return;
      setRecordsError(normalizeError(e, './data/repos.json'));
    } finally {
      if (!controller.signal.aborted) {
        setRecordsLoading(false);
      }
    }
  }, []);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setMetaLoading(true);
    setRecordsLoading(true);
    setMetaError(null);
    setRecordsError(null);
    setWarnings([]);
    setCatalog(null);
    setChangelog(null);
    setProgress(INITIAL_PROGRESS);

    let loadedShell: CatalogShell;
    try {
      loadedShell = await fetchCatalogMeta(controller.signal);
      if (controller.signal.aborted) return;
      shellRef.current = loadedShell;
      setShell(loadedShell);
      setMetaLoading(false);
    } catch (e) {
      if (controller.signal.aborted) return;
      setMetaError(normalizeError(e, './data/meta.json'));
      setMetaLoading(false);
      setRecordsLoading(false);
      return;
    }

    await loadStage2(loadedShell, controller);
  }, [loadStage2]);

  const retryRecords = useCallback(async () => {
    const existingShell = shellRef.current;
    if (!existingShell) {
      await load();
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    await loadStage2(existingShell, controller);
  }, [load, loadStage2]);

  useEffect(() => {
    load();
    return () => {
      abortRef.current?.abort();
    };
  }, [load]);

  return {
    shell,
    catalog,
    changelog,
    metaLoading,
    recordsLoading,
    loading: metaLoading || recordsLoading,
    progress,
    metaError,
    recordsError,
    warnings,
    reload: load,
    retryRecords,
  };
}
