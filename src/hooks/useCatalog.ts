import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CatalogLoadError,
  fetchFullCatalogData,
  fetchInitialCatalogData,
  type CatalogWarning,
  type DownloadProgress,
  type LoadedCatalog,
} from '../data/loadCatalog';
import type { CatalogMeta, WeeklyChangelog } from '../types/catalog';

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
  const [catalog, setCatalog] = useState<LoadedCatalog | null>(null);
  const [changelog, setChangelog] = useState<WeeklyChangelog | null>(null);
  const [loading, setLoading] = useState(true);
  const [isHydratingFull, setIsHydratingFull] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress>(INITIAL_PROGRESS);
  const [metaError, setMetaError] = useState<CatalogLoadError | null>(null);
  const [recordsError, setRecordsError] = useState<CatalogLoadError | null>(null);
  const [warnings, setWarnings] = useState<CatalogWarning[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const metaRef = useRef<{ meta: CatalogMeta; descZhMap: Record<string, string> } | null>(null);

  const loadFull = useCallback(
    async (
      meta: CatalogMeta,
      descZhMap: Record<string, string>,
      controller: AbortController,
    ) => {
      setIsHydratingFull(true);
      setRecordsError(null);
      setProgress({ phase: 'downloading', loadedBytes: 0, totalBytes: null, percent: null });

      try {
        const fullCatalog = await fetchFullCatalogData(
          meta,
          descZhMap,
          controller.signal,
          (next) => {
            if (!controller.signal.aborted) {
              setProgress(next);
            }
          },
        );
        if (controller.signal.aborted) return;
        setCatalog(fullCatalog);
      } catch (e) {
        if (controller.signal.aborted) return;
        setRecordsError(normalizeError(e, './data/repos.json'));
      } finally {
        if (!controller.signal.aborted) {
          setIsHydratingFull(false);
        }
      }
    },
    [],
  );

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setIsHydratingFull(false);
    setMetaError(null);
    setRecordsError(null);
    setWarnings([]);
    setProgress(INITIAL_PROGRESS);

    try {
      const initial = await fetchInitialCatalogData(controller.signal, (next) => {
        if (!controller.signal.aborted) {
          setProgress(next);
        }
      });
      if (controller.signal.aborted) return;
      metaRef.current = {
        meta: initial.catalog.meta,
        descZhMap: initial.catalog.descZhMap,
      };
      setCatalog(initial.catalog);
      setChangelog(initial.changelog);
      setWarnings(initial.warnings);
      setLoading(false);

      if (initial.isPartial) {
        await loadFull(initial.catalog.meta, initial.catalog.descZhMap, controller);
      }
    } catch (e) {
      if (controller.signal.aborted) return;
      setMetaError(normalizeError(e, './data/meta.json'));
      setLoading(false);
    }
  }, [loadFull]);

  const retryRecords = useCallback(async () => {
    const existing = metaRef.current;
    if (!existing) {
      await load();
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    await loadFull(existing.meta, existing.descZhMap, controller);
  }, [load, loadFull]);

  useEffect(() => {
    load();
    return () => {
      abortRef.current?.abort();
    };
  }, [load]);

  return {
    shell: catalog,
    catalog,
    changelog,
    loading,
    isHydratingFull,
    progress,
    metaError,
    recordsError,
    warnings,
    reload: load,
    retryRecords,
  };
}
