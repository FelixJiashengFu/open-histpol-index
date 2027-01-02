import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CatalogLoadError,
  clearWeeklyChangelogCache,
  fetchCatalogData,
  fetchFullCatalogData,
  fetchWeeklyChangelog,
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

export function useCatalog(enablePreview = true, loadWeekly = false) {
  const [catalog, setCatalog] = useState<LoadedCatalog | null>(null);
  const [changelog, setChangelog] = useState<WeeklyChangelog | null>(null);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isHydratingFull, setIsHydratingFull] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress>(INITIAL_PROGRESS);
  const [metaError, setMetaError] = useState<CatalogLoadError | null>(null);
  const [recordsError, setRecordsError] = useState<CatalogLoadError | null>(null);
  const [warnings, setWarnings] = useState<CatalogWarning[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const changelogAbortRef = useRef<AbortController | null>(null);
  const previewOnMount = useRef(enablePreview);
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

  const load = useCallback(async (requestPreview: boolean, resetChangelog = false) => {
    abortRef.current?.abort();
    changelogAbortRef.current?.abort();
    if (resetChangelog) {
      clearWeeklyChangelogCache();
    }
    const controller = new AbortController();
    abortRef.current = controller;
    metaRef.current = null;

    setLoading(true);
    setIsHydratingFull(false);
    setMetaError(null);
    setRecordsError(null);
    setWarnings([]);
    setChangelog(null);
    setChangelogLoading(false);
    setProgress(INITIAL_PROGRESS);

    let metaResolved = false;

    try {
      const result = await fetchCatalogData(controller.signal, {
        onPreview: requestPreview
          ? (previewCatalog) => {
              if (controller.signal.aborted) return;
              setCatalog(previewCatalog);
              setLoading(false);
              setIsHydratingFull(true);
            }
          : undefined,
        onMeta: (meta, descZhMap, metaWarnings) => {
          if (controller.signal.aborted) return;
          metaResolved = true;
          metaRef.current = { meta, descZhMap };
          if (metaWarnings.length > 0) {
            setWarnings((prev) => [
              ...prev.filter((w) => w.source !== 'desc_zh'),
              ...metaWarnings,
            ]);
          }
        },
        onProgress: (next) => {
          if (!controller.signal.aborted) {
            setProgress(next);
          }
        },
      });
      if (controller.signal.aborted) return;
      metaRef.current = {
        meta: result.catalog.meta,
        descZhMap: result.catalog.descZhMap,
      };
      setCatalog(result.catalog);
      setWarnings((prev) => [
        ...prev.filter((w) => w.source === 'weekly_changelog'),
        ...result.warnings,
      ]);
      setLoading(false);
      setIsHydratingFull(false);
    } catch (e) {
      if (controller.signal.aborted) return;
      if (metaResolved) {
        setRecordsError(normalizeError(e, './data/repos.json'));
      } else {
        setMetaError(normalizeError(e, './data/meta.json'));
      }
      setLoading(false);
      setIsHydratingFull(false);
    }
  }, []);

  const retryRecords = useCallback(async () => {
    const existing = metaRef.current;
    if (!existing) {
      await load(enablePreview, true);
      return;
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    await loadFull(existing.meta, existing.descZhMap, controller);
  }, [enablePreview, load, loadFull]);

  useEffect(() => {
    void load(previewOnMount.current);
    return () => {
      abortRef.current?.abort();
      changelogAbortRef.current?.abort();
    };
  }, [load]);

  const meta = catalog?.meta ?? null;
  const snapshotKey = meta?.generated_at ?? null;

  useEffect(() => {
    if (!loadWeekly || !meta) return;
    changelogAbortRef.current?.abort();
    const controller = new AbortController();
    changelogAbortRef.current = controller;
    setChangelogLoading(true);
    void fetchWeeklyChangelog(meta, controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        setChangelog(res.changelog);
        setWarnings((prev) => {
          const withoutWeekly = prev.filter((w) => w.source !== 'weekly_changelog');
          return res.warning ? [...withoutWeekly, res.warning] : withoutWeekly;
        });
        setChangelogLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setChangelog(null);
        setChangelogLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [loadWeekly, snapshotKey, reloadNonce]);

  const reload = useCallback(() => {
    setReloadNonce((n) => n + 1);
    return load(enablePreview, true);
  }, [enablePreview, load]);

  return {
    shell: catalog,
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
  };
}
