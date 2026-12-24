import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import type { InputController } from '@ui-sdk/react/input';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
import { isSearchTokenActive, SEARCH_OPERATOR_CHIPS, toggleSearchToken } from '../data/searchEngine';
import { t } from '../i18n/translations';
import type { CatalogMeta, Lang, PlatformMeta, ViewTab } from '../types/catalog';
import { Column } from './Frame';

/*
 * The one place colour lives in the chrome: a flat mosaic of history and politics tiles for the
 * glass search field and the view switch to bend. Plain DOM and flat colour only (the glass
 * engine's DOM snapshot cannot see gradients, masks or filters); each tile fades by its own
 * opacity.
 */
const COLS = 17;
const ROWS = 5;
const TILES: [string, string][] = [
  ['Ⅰ', '#ff9f0a'], ['§', '#0a84ff'], ['¶', '#bf5af2'], ['✓', '#30d158'],
  ['AD', '#ff9f0a'], ['LEX', '#0a84ff'], ['TXT', '#bf5af2'], ['VOTE', '#30d158'],
  ['TEI', '#bf5af2'], ['IIIF', '#5e5ce6'], ['OCR', '#5e5ce6'], ['HTR', '#bf5af2'],
  ['GIS', '#30d158'], ['MAP', '#30d158'], ['ARC', '#ff9f0a'], ['XML', '#5e5ce6'],
  ['RDF', '#5e5ce6'], ['LOD', '#64d2ff'], ['HIS', '#ff9f0a'], ['BC', '#ff9f0a'],
  ['ERA', '#ff9f0a'], ['DOC', '#bf5af2'], ['MSS', '#ff6482'], ['POL', '#0a84ff'],
  ['LAW', '#0a84ff'], ['IR', '#64d2ff'], ['DiD', '#ff375f'], ['MRP', '#ff375f'],
  ['GOV', '#0a84ff'],
];

const fade = (col: number, row: number) => {
  const d = Math.hypot((col - (COLS - 1) / 2) / (COLS / 2), (row - (ROWS - 1) / 2) / (ROWS / 1.6));
  return Math.min(1, Math.max(0, (1 - d) / 0.5));
};

function Mosaic() {
  return (
    <div
      aria-hidden="true"
      className="absolute left-1/2 top-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 gap-1.5 select-none"
      style={{ gridTemplateColumns: `repeat(${COLS}, 44px)` }}
    >
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const col = i % COLS;
        const row = Math.floor(i / COLS);
        const [sym, color] = TILES[(i * 7 + row * 3) % TILES.length];
        const o = fade(col, row);
        const isBehindSearch = row === 2 && col >= 3 && col <= 13;
        return (
          <span
            key={i}
            className="flex size-11 items-center justify-center rounded-[11px] text-[13px] font-semibold text-white"
            style={{ backgroundColor: color, opacity: o * (isBehindSearch ? 0.28 : 0.92) }}
          >
            {o > 0.05 ? sym : ''}
          </span>
        );
      })}
    </div>
  );
}

const SEARCH_DEBOUNCE_MS = 150;

interface HeroProps {
  lang: Lang;
  meta: CatalogMeta;
  platforms: PlatformMeta[];
  version: string;
  activeTab: ViewTab;
  onChangeTab: (tab: ViewTab) => void;
  query: string;
  onQueryChange: (q: string) => void;
  resetVersion?: number;
  searchController: InputController;
  searchAnchorRef: React.RefObject<HTMLDivElement | null>;
  compact?: boolean;
  canToggleCompact?: boolean;
  onToggleCompact?: () => void;
  onSelectNiche: () => void;
  onSelectBeyondGithub: () => void;
}

export function Hero({
  lang,
  meta,
  platforms,
  version,
  activeTab,
  onChangeTab,
  query,
  onQueryChange,
  resetVersion,
  searchController,
  searchAnchorRef,
  compact = false,
  canToggleCompact = false,
  onToggleCompact,
  onSelectNiche,
  onSelectBeyondGithub,
}: HeroProps) {
  const [draftQuery, setDraftQuery] = useState(query);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCommittedRef = useRef(query);
  const onQueryChangeRef = useRef(onQueryChange);
  onQueryChangeRef.current = onQueryChange;
  const prevResetVersionRef = useRef(resetVersion);

  const [popoverOpen, setPopoverOpen] = useState(false);
  const popoverId = useId();

  const cancelPendingCommit = () => {
    if (debounceRef.current !== null) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  };

  useEffect(() => {
    if (query === lastCommittedRef.current) return;
    cancelPendingCommit();
    lastCommittedRef.current = query;
    setDraftQuery(query);
  }, [query]);

  useEffect(() => {
    if (resetVersion === prevResetVersionRef.current) return;
    prevResetVersionRef.current = resetVersion;
    cancelPendingCommit();
    lastCommittedRef.current = '';
    setDraftQuery('');
  }, [resetVersion]);

  useEffect(() => cancelPendingCommit, []);

  useEffect(() => {
    if (!popoverOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (searchAnchorRef.current && !searchAnchorRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [popoverOpen, searchAnchorRef]);

  const commitQueryNow = (next: string) => {
    cancelPendingCommit();
    lastCommittedRef.current = next;
    onQueryChangeRef.current(next);
  };

  const handleSearchChange = (next: string) => {
    if (activeTab !== 'catalog') onChangeTab('catalog');
    setDraftQuery(next);
    cancelPendingCommit();
    if (next === '') {
      if (query !== '' || lastCommittedRef.current !== '') {
        lastCommittedRef.current = '';
        onQueryChangeRef.current('');
      }
      return;
    }
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      lastCommittedRef.current = next;
      onQueryChangeRef.current(next);
    }, SEARCH_DEBOUNCE_MS);
  };

  const handleToggleChip = (token: string) => {
    if (activeTab !== 'catalog') onChangeTab('catalog');
    const next = toggleSearchToken(draftQuery, token);
    setDraftQuery(next);
    commitQueryNow(next);
    searchController.focus();
  };
  const activePlatforms = platforms.filter((p) => p.count > 0).length || platforms.length;
  const subCount = meta.domains.reduce((acc, d) => acc + d.subcategories.length, 0);
  const syncDate = meta.generated_at ? meta.generated_at.slice(0, 10) : '—';
  const intro = t(lang, 'siteIntro', {
    total: meta.total_repos,
    platforms: activePlatforms,
    domains: meta.domains.length,
    subs: subCount,
  });

  const figures: { id: string; fig: string; value: string; label: string; onClick?: () => void }[] = [
    { id: '0.1', fig: t(lang, 'figLabel', { n: '0.1' }), value: meta.total_repos.toLocaleString(), label: t(lang, 'kpiTools') },
    { id: '0.2', fig: t(lang, 'figLabel', { n: '0.2' }), value: String(activePlatforms), label: t(lang, 'kpiPlatforms'), onClick: onSelectBeyondGithub },
    { id: '0.3', fig: t(lang, 'figLabel', { n: '0.3' }), value: `${meta.domains.length} · ${subCount}`, label: t(lang, 'kpiDomains') },
    { id: '0.4', fig: t(lang, 'figLabel', { n: '0.4' }), value: meta.niche_gems_count.toLocaleString(), label: t(lang, 'kpiGems'), onClick: onSelectNiche },
    { id: '0.5', fig: t(lang, 'figLabel', { n: '0.5' }), value: syncDate, label: t(lang, 'kpiSync') },
  ];

  const isApplePlatform =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const searchShortcutHint = isApplePlatform ? '⌘K' : 'Ctrl+K';

  return (
    <section aria-label={t(lang, 'statsSummary')} className="relative">
      <Column className={compact ? 'py-3' : 'pt-10 sm:pt-14 pb-10 text-center'}>
        {!compact && (
          <p className="eyebrow enter">
            {t(lang, 'heroEyebrow')} · v{version}
          </p>
        )}
        <h1
          className={
            compact
              ? 'sr-only'
              : 'enter font-display text-balance mt-4 text-[2.4rem] leading-[1.05] sm:text-6xl lg:text-[4.25rem]'
          }
          style={compact ? undefined : { color: 'var(--text-primary)' }}
        >
          {t(lang, 'heroTitle')}
        </h1>
        {!compact && (
          <p className="enter mx-auto text-pretty mt-5 max-w-2xl text-[15px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            {intro}
          </p>
        )}

        {/* Keep a stable tree around GlassInput and GlassTabs so focus and caret survive compact/expanded transitions */}
        <div
          className={
            compact
              ? 'flex flex-wrap items-center justify-between gap-3 sm:gap-4'
              : 'flex flex-col items-center'
          }
        >
          {/* Glass over the mosaic: the search field bends the domain tiles behind it */}
          <div
            data-glass-backdrop=""
            className={
              compact
                ? 'relative z-20 flex-1 min-w-[220px] max-w-xl'
                : 'relative isolate z-20 mx-auto mt-10 flex h-[15.5rem] w-full max-w-3xl items-center justify-center overflow-visible'
            }
          >
            {!compact && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden sm:overflow-visible">
                <Mosaic />
              </div>
            )}
            <div
              ref={searchAnchorRef}
              className={
                compact
                  ? 'relative w-full scroll-mt-[var(--header-offset)]'
                  : 'relative w-full max-w-xl px-1 scroll-mt-[calc(var(--header-offset)+2rem)]'
              }
              onKeyDown={(e) => {
                if (e.key === 'Escape' && popoverOpen) {
                  e.preventDefault();
                  e.stopPropagation();
                  setPopoverOpen(false);
                  searchController.focus();
                }
              }}
            >
              <GlassInput
                backdrop="[data-glass-backdrop]"
                size={compact ? 'md' : 'lg'}
                type="text"
                inputMode="search"
                enterKeyHint="search"
                controller={searchController}
                value={draftQuery}
                onValueChange={handleSearchChange}
                onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                  if (e.key === 'Enter' && debounceRef.current !== null) {
                    commitQueryNow(draftQuery);
                  } else if (e.key === 'Escape') {
                    if (popoverOpen) {
                      e.preventDefault();
                      e.stopPropagation();
                      setPopoverOpen(false);
                      return;
                    }
                    if (!draftQuery) (e.currentTarget as HTMLInputElement).blur();
                  }
                }}
                aria-label={t(lang, 'heroSearchLabel')}
                placeholder={t(lang, 'searchPlaceholder')}
                clearLabel={t(lang, 'clearSearch')}
                start={<Search aria-hidden="true" />}
                end={
                  <span className="inline-flex items-center gap-1.5">
                    {!draftQuery && (
                      <kbd
                        aria-hidden="true"
                        className="hidden sm:inline-flex h-6 min-w-6 items-center justify-center whitespace-nowrap rounded-md border px-1.5 font-mono-num text-[11px] opacity-60"
                        style={{ borderColor: 'currentColor' }}
                      >
                        {searchShortcutHint}
                      </kbd>
                    )}
                    <button
                      type="button"
                      aria-expanded={popoverOpen}
                      aria-controls={popoverId}
                      aria-haspopup="dialog"
                      aria-label={t(lang, 'searchSyntaxLabel')}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        setPopoverOpen((v) => !v);
                      }}
                      className="press inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] font-medium cursor-pointer transition-colors"
                      style={
                        popoverOpen
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              borderColor: 'var(--accent-primary)',
                              color: 'var(--accent-primary-fg)',
                            }
                          : {
                              backgroundColor: 'color-mix(in srgb, var(--bg-surface) 78%, transparent)',
                              borderColor: 'var(--border-strong)',
                              color: 'var(--text-secondary)',
                            }
                      }
                    >
                      {t(lang, 'searchSyntaxBtn')}
                    </button>
                  </span>
                }
                autoComplete="off"
                spellCheck={false}
                inputClassName="placeholder:text-neutral-600 dark:placeholder:text-neutral-300"
                className="w-full"
              />

              {popoverOpen && (
                <div
                  id={popoverId}
                  role="dialog"
                  aria-label={t(lang, 'searchSyntaxLabel')}
                  className="absolute left-1 right-1 top-full mt-2.5 z-30 rounded-2xl border p-3.5 text-left"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-default)',
                    boxShadow: 'var(--shadow-pop)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {t(lang, 'searchTipsTitle')}
                    </span>
                    <button
                      type="button"
                      aria-label={t(lang, 'close')}
                      onClick={() => {
                        setPopoverOpen(false);
                        searchController.focus();
                      }}
                      className="press p-1 rounded-full hover:bg-[var(--accent-primary-soft)] cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-1 text-[11.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {t(lang, 'searchTipsBody')}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono-num text-[11.5px]">
                    {SEARCH_OPERATOR_CHIPS.map((chip) => {
                      const tok = chip.token(lang);
                      const active = isSearchTokenActive(draftQuery, tok);
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => handleToggleChip(tok)}
                          className="press px-2.5 py-1 rounded-full border cursor-pointer transition-colors"
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--accent-primary)',
                                  borderColor: 'var(--accent-primary)',
                                  color: 'var(--accent-primary-fg)',
                                }
                              : {
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-default)',
                                  color: 'var(--text-secondary)',
                                }
                          }
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* The view switch: a glass lens that travels between the views */}
          <div
            className={
              compact
                ? 'hero-tabs flex items-center gap-1.5 sm:gap-3 flex-wrap max-w-full'
                : 'hero-tabs mt-7 flex items-center justify-center gap-3 flex-wrap max-w-full'
            }
          >
            <GlassTabs<ViewTab>
              aria-label={t(lang, 'viewSwitchLabel')}
              size={compact ? 'md' : 'lg'}
              value={activeTab}
              onValueChange={onChangeTab}
              options={[
                { value: 'catalog', label: t(lang, 'tabCatalog') },
                { value: 'guides', label: t(lang, 'tabGuides') },
                { value: 'weekly', label: t(lang, 'tabWeekly') },
                { value: 'insights', label: t(lang, 'tabInsights') },
              ]}
            />
            {canToggleCompact && onToggleCompact && (
              <button
                type="button"
                onClick={onToggleCompact}
                aria-expanded={!compact}
                className="press inline-flex h-10 items-center gap-1.5 rounded-full border px-2.5 sm:px-3.5 text-[13px] font-medium whitespace-nowrap cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span className={compact ? 'sr-only sm:not-sr-only' : undefined}>
                  {compact ? t(lang, 'expandOverview') : t(lang, 'collapseOverview')}
                </span>
                {compact ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        </div>
        {/* Figures */}
        {!compact && (
          <div className="mx-auto mt-10 grid max-w-5xl grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
            {figures.map((f, idx) => {
              const spanClass = idx === figures.length - 1 ? 'col-span-2 sm:col-span-1' : '';
              const body = (
                <>
                  <span className="eyebrow block">{f.fig}</span>
                  <span className="block mt-2 font-display text-[1.75rem] leading-none sm:text-[2rem]" style={{ color: 'var(--text-primary)' }}>
                    {f.value}
                  </span>
                  <span className="block mt-2 text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {f.label}
                  </span>
                </>
              );
              return f.onClick ? (
                <button key={f.id} type="button" onClick={f.onClick} className={`press group cursor-pointer rounded-2xl px-2 py-1 hover:bg-[var(--accent-primary-soft)] ${spanClass}`}>
                  {body}
                </button>
              ) : (
                <div key={f.id} className={`px-2 py-1 ${spanClass}`}>
                  {body}
                </div>
              );
            })}
          </div>
        )}
      </Column>
    </section>
  );
}
