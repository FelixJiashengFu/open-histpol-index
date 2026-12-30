import { useId } from 'react';
import { Bookmark, Download, LayoutGrid, List, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import type { CatalogShell } from '../data/loadCatalog';
import { LICENSE_FILTER_ANY } from '../data/metadataDisplay';
import { SOURCE_LABELS, t } from '../i18n/translations';
import type { FilterState, FreshnessFilter, Lang, QuickPreset, SortKey, ViewMode } from '../types/catalog';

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
  exportPending?: boolean;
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
  exportPending = false,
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
}: RepoListToolbarProps) {
  const exportCapId = useId();
  const isExportCapped = totalMatches > exportLimit;
  const isSavedPreset = filters.preset === 'saved';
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

        <div className="flex flex-wrap items-center gap-2 max-w-full">
          <label className="flex items-center gap-1.5 text-xs min-w-0" style={{ color: 'var(--text-muted)' }}>
            <span className="hidden sm:inline shrink-0">{t(lang, 'sortLabel')}:</span>
            <select
              aria-label={t(lang, 'sortLabel')}
              value={filters.sort}
              onChange={(e) => onUpdate({ sort: e.target.value as SortKey })}
              className="pill-select h-8 px-3 rounded-full border text-[13px] font-medium max-w-full cursor-pointer"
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
            className="press h-8 px-3 rounded-full border text-[13px] font-medium cursor-pointer transition-colors"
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
            <button
              type="button"
              disabled={loadFailed || (totalMatches === 0 && !countPending)}
              onClick={onExportCsv}
              aria-describedby={isExportCapped ? exportCapId : undefined}
              aria-busy={exportPending || undefined}
              className="press inline-flex h-8 items-center gap-1.5 px-3 rounded-full border text-[13px] font-medium enabled:hover:bg-[var(--accent-primary-soft)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(lang, 'exportCsv')}</span>
            </button>
            <button
              type="button"
              disabled={loadFailed || (totalMatches === 0 && !countPending)}
              onClick={onExportJson}
              aria-describedby={isExportCapped ? exportCapId : undefined}
              aria-busy={exportPending || undefined}
              className="press inline-flex h-8 items-center gap-1.5 px-3 rounded-full border text-[13px] font-medium enabled:hover:bg-[var(--accent-primary-soft)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(lang, 'exportJson')}</span>
            </button>
            <button
              type="button"
              disabled={loadFailed || (totalMatches === 0 && !countPending)}
              onClick={onExportBibtex}
              aria-describedby={isExportCapped ? exportCapId : undefined}
              aria-busy={exportPending || undefined}
              className="press inline-flex h-8 items-center gap-1.5 px-3 rounded-full border text-[13px] font-medium enabled:hover:bg-[var(--accent-primary-soft)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface)' }}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(lang, 'exportBibtex')}</span>
            </button>
            {isExportCapped && (
              <span id={exportCapId} className="sr-only">
                {t(lang, 'exportTruncatedInline', { limit: exportLimit, total: totalMatches })}
              </span>
            )}
          </div>
        </div>
      </div>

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
