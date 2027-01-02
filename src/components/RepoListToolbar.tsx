import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, Bookmark, ChevronDown, Download, LayoutGrid, List, Loader2, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import type { CatalogShell } from '../data/loadCatalog';
import { LICENSE_FILTER_ANY } from '../data/metadataDisplay';
import { SOURCE_LABELS, t } from '../i18n/translations';
import type { FilterState, FreshnessFilter, Lang, QuickPreset, SortKey, ViewMode } from '../types/catalog';

export type PendingExportKind = 'csv' | 'json' | 'bibtex';

const EXPORT_FORMAT_LABELS: Record<PendingExportKind, string> = {
  csv: 'CSV',
  json: 'JSON',
  bibtex: 'BibTeX',
};

interface RepoListToolbarProps {
  totalMatches: number;
  exportLimit: number;
  filters: FilterState;
  catalog: CatalogShell;
  lang: Lang;
  /** The full index could not be downloaded: no counts and no exports. */
  loadFailed?: boolean;
  bilingualDesc: boolean;
  countPending?: boolean;
  searchPending?: boolean;
  pendingExport?: PendingExportKind | null;
  failedExport?: PendingExportKind | null;
  onToggleBilingualDesc: () => void;
  mobileFiltersOpen: boolean;
  savedCount: number;
  onUpdate: (patch: Partial<FilterState>, resetPage?: boolean) => void;
  onReset: () => void;
  onClearSaved: () => void;
  onOpenMobileFilters: () => void;
  onExportCsv: () => void;
  onExportJson: () => void;
  onExportBibtex: () => void;
  onCancelExport?: () => void;
  onRetryFailedExport?: () => void;
  onDismissFailedExport?: () => void;
}

const PRESET_LABEL_KEYS: Record<Exclude<QuickPreset, 'all'>, Parameters<typeof t>[1]> = {
  'beyond-github': 'presetBeyondGithub',
  niche: 'presetNiche',
  new: 'presetNew',
  active90: 'presetActive',
  joss: 'presetJoss',
  systems: 'presetSystems',
  awesome: 'presetAwesome',
  saved: 'presetSaved',
};

const FRESHNESS_LABEL_KEYS: Record<Exclude<FreshnessFilter, 'all'>, Parameters<typeof t>[1]> = {
  '30d': 'fresh30',
  '180d': 'fresh180',
  '365d': 'fresh365',
};

export function RepoListToolbar({
  totalMatches,
  exportLimit,
  filters,
  catalog,
  lang,
  loadFailed = false,
  bilingualDesc,
  countPending = false,
  searchPending = false,
  pendingExport = null,
  failedExport = null,
  onToggleBilingualDesc,
  mobileFiltersOpen,
  savedCount,
  onUpdate,
  onReset,
  onClearSaved,
  onOpenMobileFilters,
  onExportCsv,
  onExportJson,
  onExportBibtex,
  onCancelExport,
  onRetryFailedExport,
  onDismissFailedExport,
}: RepoListToolbarProps) {
  const exportCapId = useId();
  const exportMenuId = useId();
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportTriggerRef = useRef<HTMLButtonElement>(null);
  const exportItemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const isExportCapped = totalMatches > exportLimit;
  const isSavedPreset = filters.preset === 'saved';
  const exportPending = pendingExport !== null;
  const exportDisabled = loadFailed || exportPending || (totalMatches === 0 && !countPending);
  const exportPendingLabelKey =
    pendingExport === 'csv'
      ? 'exportPendingCsv'
      : pendingExport === 'json'
        ? 'exportPendingJson'
        : pendingExport === 'bibtex'
          ? 'exportPendingBibtex'
          : 'exportBtn';

  useEffect(() => {
    if (exportDisabled && exportMenuOpen) {
      setExportMenuOpen(false);
    }
  }, [exportDisabled, exportMenuOpen]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [exportMenuOpen]);

  const exportActions = [
    { id: 'csv', label: t(lang, 'exportCsv'), onSelect: onExportCsv },
    { id: 'json', label: t(lang, 'exportJson'), onSelect: onExportJson },
    { id: 'bibtex', label: t(lang, 'exportBibtex'), onSelect: onExportBibtex },
  ];

  const closeExportMenu = (restoreFocus = false) => {
    setExportMenuOpen(false);
    if (restoreFocus) {
      exportTriggerRef.current?.focus();
    }
  };

  const handleExportMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeExportMenu(true);
      return;
    }
    if (e.key === 'Tab') {
      setExportMenuOpen(false);
      return;
    }
    const items = exportItemRefs.current.filter((el): el is HTMLButtonElement => el !== null);
    if (items.length === 0) return;
    const currentIdx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(currentIdx + 1) % items.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      items[(currentIdx - 1 + items.length) % items.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      items[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      items[items.length - 1]?.focus();
    }
  };
  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (filters.q) chips.push({ key: 'q', label: `"${filters.q}"`, clear: () => onUpdate({ q: '' }) });
  if (filters.domain) {
    const domIdx = catalog.domainIdxById[filters.domain];
    const domMeta = domIdx !== undefined ? catalog.meta.domains[domIdx] : undefined;
    const domLabel = domMeta ? (lang === 'zh' ? domMeta.name_zh : domMeta.name_en) : filters.domain;
    chips.push({ key: 'dom', label: domLabel, clear: () => onUpdate({ domain: '', sub: '' }) });
  }
  if (filters.sub) {
    const subIdx = catalog.subIdxById[filters.sub];
    const subMeta = subIdx !== undefined ? catalog.subcategories[subIdx] : undefined;
    const subLabel = subMeta ? (lang === 'zh' ? subMeta.name_zh : subMeta.name_en) : filters.sub;
    chips.push({ key: 'sub', label: subLabel, clear: () => onUpdate({ sub: '' }) });
  }
  const era = filters.era ? catalog.eras.find((e) => e.id === filters.era) : undefined;
  if (era) chips.push({ key: 'era', label: lang === 'zh' ? era.name_zh : era.name_en, clear: () => onUpdate({ era: '' }) });
  const region = filters.region ? catalog.regions.find((g) => g.id === filters.region) : undefined;
  if (region) {
    chips.push({ key: 'region', label: lang === 'zh' ? region.name_zh : region.name_en, clear: () => onUpdate({ region: '' }) });
  }
  if (filters.platform) {
    const platIdx = catalog.platformIdxById[filters.platform];
    const platMeta = platIdx !== undefined ? catalog.platforms[platIdx] : undefined;
    const platLabel = platMeta ? (lang === 'zh' ? platMeta.name_zh : platMeta.name_en) : filters.platform;
    chips.push({ key: 'plat', label: platLabel, clear: () => onUpdate({ platform: '' }) });
  }
  if (filters.preset !== 'all') {
    chips.push({
      key: 'pre',
      label: t(lang, PRESET_LABEL_KEYS[filters.preset]),
      clear: () => onUpdate({ preset: 'all' }),
    });
  }
  if (filters.lang) {
    const langChipLabel = filters.lang.toLowerCase() === 'other' ? t(lang, 'otherNonCode') : filters.lang;
    chips.push({ key: 'lang', label: langChipLabel, clear: () => onUpdate({ lang: '' }) });
  }
  if (filters.stars !== 'all') chips.push({ key: 'stars', label: `${filters.stars}★`, clear: () => onUpdate({ stars: 'all' }) });
  if (filters.freshness !== 'all') {
    chips.push({
      key: 'fresh',
      label: t(lang, FRESHNESS_LABEL_KEYS[filters.freshness]),
      clear: () => onUpdate({ freshness: 'all' }),
    });
  }
  if (!filters.hideArchived) {
    chips.push({
      key: 'arch',
      label: t(lang, 'includeArchived'),
      clear: () => onUpdate({ hideArchived: true }),
    });
  }
  if (filters.source) {
    chips.push({
      key: 'src',
      label: SOURCE_LABELS[filters.source]?.[lang] || filters.source,
      clear: () => onUpdate({ source: '' }),
    });
  }
  if (filters.license) {
    const licLower = filters.license.toLowerCase();
    const licChipLabel =
      licLower === LICENSE_FILTER_ANY
        ? t(lang, 'anyOpenSourceLicense')
        : licLower === 'unspecified'
          ? t(lang, 'unspecifiedLicense')
          : filters.license;
    chips.push({ key: 'lic', label: licChipLabel, clear: () => onUpdate({ license: '' }) });
  }

  return (
    <div className="space-y-2.5 mb-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 py-1">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            aria-controls="mobile-filter-drawer"
            onClick={onOpenMobileFilters}
            className="press lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[13px] font-medium cursor-pointer shrink-0"
            style={{ borderColor: 'var(--border-control)', color: 'var(--text-primary)' }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t(lang, 'filtersBtn')}</span>
            {chips.length > 0 && (
              <span
                className="inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1.5 font-mono-num text-[11px] font-semibold"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
              >
                {chips.length}
              </span>
            )}
          </button>

          <p
            aria-live="polite"
            aria-atomic="true"
            className="text-[13px] sm:text-sm truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {countPending ? (
              t(lang, loadFailed ? 'errorTitle' : 'loadingIndexToolbar')
            ) : searchPending ? (
              t(lang, 'searchingToolbar')
            ) : (
              <>
                {t(lang, 'matchingPrefix')}{' '}
                <strong className="font-mono-num" style={{ color: 'var(--text-primary)' }}>
                  {totalMatches.toLocaleString()}
                </strong>{' '}
                {t(lang, 'reposUnit')}
              </>
            )}
          </p>

          <button
            type="button"
            aria-pressed={isSavedPreset}
            onClick={() => onUpdate({ preset: isSavedPreset ? 'all' : 'saved' })}
            className="press inline-flex h-8 items-center gap-1.5 px-3 rounded-full border text-[12.5px] font-medium cursor-pointer shrink-0 hover:bg-[var(--accent-primary-soft)] transition-colors"
            style={{
              backgroundColor: isSavedPreset ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
              borderColor: isSavedPreset ? 'var(--border-strong)' : 'var(--border-control)',
              color: isSavedPreset ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            <Bookmark
              className="w-3.5 h-3.5 shrink-0"
              fill={savedCount > 0 ? 'currentColor' : 'none'}
              style={{ color: savedCount > 0 ? 'var(--accent-amber)' : undefined }}
              aria-hidden="true"
            />
            <span>
              {t(lang, 'presetSaved')} (<span className="font-mono-num">{savedCount}</span>)
            </span>
          </button>

          {isSavedPreset && savedCount > 0 && (
            <button
              type="button"
              onClick={onClearSaved}
              className="press inline-flex h-8 items-center gap-1.5 px-3 rounded-full border text-[12.5px] font-medium cursor-pointer shrink-0 hover:bg-[var(--accent-primary-soft)] transition-colors"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-control)',
                color: 'var(--text-secondary)',
              }}
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t(lang, 'clearSaved')}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-2 max-w-full">
          <label className="flex items-center gap-1.5 text-xs min-w-0" style={{ color: 'var(--text-muted)' }}>
            <span className="hidden sm:inline shrink-0">{t(lang, 'sortLabel')}:</span>
            <select
              aria-label={t(lang, 'sortLabel')}
              value={filters.sort}
              onChange={(e) => onUpdate({ sort: e.target.value as SortKey })}
              className="pill-select h-8 px-2 sm:px-3 rounded-full border text-[12px] sm:text-[13px] font-medium max-w-[6.75rem] sm:max-w-full cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-control)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="quality">{t(lang, 'sortQuality')}</option>
              <option value="stars">{t(lang, 'sortStars')}</option>
              <option value="citations">{t(lang, 'sortCitations')}</option>
              <option value="pushed">{t(lang, 'sortPushed')}</option>
              <option value="rising">{t(lang, 'sortRising')}</option>
              <option value="created">{t(lang, 'sortCreated')}</option>
              <option value="name">{t(lang, 'sortName')}</option>
            </select>
          </label>

          <button
            type="button"
            aria-pressed={bilingualDesc}
            onClick={onToggleBilingualDesc}
            className="press h-8 px-2 sm:px-3 rounded-full border text-[12px] sm:text-[13px] font-medium cursor-pointer transition-colors"
            style={{
              backgroundColor: bilingualDesc ? 'var(--accent-primary)' : 'var(--bg-surface)',
              borderColor: bilingualDesc ? 'var(--accent-primary)' : 'var(--border-control)',
              color: bilingualDesc ? 'var(--accent-primary-fg)' : 'var(--text-secondary)',
            }}
          >
            {t(lang, 'bilingualToggle')}
          </button>

          <div data-glass-backdrop="toolbar-tabs" className="inline-flex">
            <GlassTabs<ViewMode>
              aria-label={`${t(lang, 'viewList')} / ${t(lang, 'viewGrid')}`}
              size="sm"
              backdrop='[data-glass-backdrop="toolbar-tabs"]'
              value={filters.viewMode}
              onValueChange={(mode) => onUpdate({ viewMode: mode }, false)}
              options={[
                { value: 'list', label: <List aria-hidden="true" />, 'aria-label': t(lang, 'viewList') },
                { value: 'grid', label: <LayoutGrid aria-hidden="true" />, 'aria-label': t(lang, 'viewGrid') },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1">
            <div ref={exportMenuRef} className="relative inline-flex items-center">
              <button
                ref={exportTriggerRef}
                type="button"
                disabled={exportDisabled}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                aria-controls={exportMenuId}
                aria-describedby={isExportCapped ? exportCapId : undefined}
                aria-busy={exportPending || undefined}
                onClick={() => setExportMenuOpen((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown' && !exportDisabled) {
                    e.preventDefault();
                    setExportMenuOpen(true);
                    requestAnimationFrame(() => exportItemRefs.current[0]?.focus());
                  } else if (e.key === 'Escape' && exportMenuOpen) {
                    e.preventDefault();
                    e.stopPropagation();
                    closeExportMenu(true);
                  }
                }}
                className={`press inline-flex h-8 items-center gap-0.5 sm:gap-1.5 px-2 sm:px-3 rounded-full border text-[12px] sm:text-[13px] font-medium cursor-pointer disabled:cursor-not-allowed ${exportPending ? '' : 'disabled:opacity-45'} ${exportMenuOpen ? '' : 'enabled:hover:bg-[var(--accent-primary-soft)]'}`}
                style={{
                  borderColor: exportMenuOpen || exportPending ? 'var(--accent-primary)' : 'var(--border-control)',
                  color: exportMenuOpen ? 'var(--accent-primary-fg)' : exportPending ? 'var(--text-primary)' : 'var(--text-secondary)',
                  backgroundColor: exportMenuOpen ? 'var(--accent-primary)' : 'var(--bg-surface)',
                }}
              >
                {exportPending ? (
                  <Loader2 className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{t(lang, exportPendingLabelKey)}</span>
                {!exportPending && (
                  <ChevronDown
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform ${exportMenuOpen ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                )}
              </button>
              {exportMenuOpen && (
                <div
                  id={exportMenuId}
                  role="menu"
                  aria-label={t(lang, 'exportMenuLabel')}
                  onKeyDown={handleExportMenuKeyDown}
                  className="absolute right-0 top-full mt-1.5 z-30 min-w-[10rem] rounded-2xl border p-1.5 space-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-default)',
                    boxShadow: 'var(--shadow-pop)',
                  }}
                >
                  {exportActions.map((action, idx) => (
                    <button
                      key={action.id}
                      ref={(el) => {
                        exportItemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeExportMenu(true);
                        action.onSelect();
                      }}
                      className="press w-full flex items-center gap-2 px-3 py-1.5 rounded-xl text-left text-[13px] font-medium cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Download className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                      <span>{action.label}</span>
                    </button>
                  ))}
                </div>
              )}
              {isExportCapped && (
                <span id={exportCapId} className="sr-only">
                  {t(lang, 'exportTruncatedInline', { limit: exportLimit, total: totalMatches })}
                </span>
              )}
            </div>
            {exportPending && onCancelExport && (
              <button
                type="button"
                onClick={onCancelExport}
                aria-label={t(lang, 'cancelExportAria')}
                className="press inline-flex h-8 items-center gap-1 px-2.5 rounded-full border text-[12px] font-medium cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                style={{
                  borderColor: 'var(--border-control)',
                  color: 'var(--text-secondary)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>{t(lang, 'cancelExport')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {failedExport && (
        <div
          role="alert"
          data-purpose="export-error-alert"
          className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl border text-xs"
          style={{
            backgroundColor: 'var(--accent-amber-soft)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
            <span>{t(lang, 'exportFailedAlert', { format: EXPORT_FORMAT_LABELS[failedExport] })}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onRetryFailedExport && (
              <button
                type="button"
                onClick={onRetryFailedExport}
                className="press px-3 py-1 rounded-full text-xs font-semibold cursor-pointer hover:opacity-90"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
              >
                {t(lang, 'retry')}
              </button>
            )}
            {onDismissFailedExport && (
              <button
                type="button"
                onClick={onDismissFailedExport}
                aria-label={t(lang, 'dismiss')}
                className="press p-1 rounded-full cursor-pointer hover:opacity-75"
                style={{ color: 'var(--text-secondary)' }}
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-label={`${t(lang, 'removeFilter')}: ${c.label}`}
              onClick={c.clear}
              className="press inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium border cursor-pointer max-w-full"
              style={{
                backgroundColor: 'var(--accent-primary)',
                borderColor: 'transparent',
                color: 'var(--accent-primary-fg)',
              }}
            >
              <span className="truncate">{c.label}</span>
              <X className="w-3 h-3 shrink-0" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={onReset}
            className="press inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-medium border cursor-pointer hover:bg-[var(--accent-primary-soft)]"
            style={{
              borderColor: 'var(--border-control)',
              color: 'var(--text-secondary)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            {t(lang, 'clearAll')}
          </button>
        </div>
      )}
    </div>
  );
}
