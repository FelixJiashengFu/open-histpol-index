import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowUpRight, Check, Copy, ExternalLink, GitFork, Link2, Search, SearchX, Star, Terminal, X } from 'lucide-react';
import { useModalDialog } from '../hooks/useModalDialog';
import { MetricCounter, MetricIcon, metricLabel } from './MetricValue';
import { resolveDisplayDescription } from '../data/bilingualDesc';
import { buildEntryCitations, buildRepoPermalink } from '../data/citations';
import { buildEntryCommands } from '../data/commands';
import type { CatalogLoadError, DownloadProgress, LoadedCatalog } from '../data/loadCatalog';
import { getVisibleLanguage } from '../data/metadataDisplay';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { safeHttpUrl } from '../data/safeUrl';
import { findSimilarRepos } from '../data/searchEngine';
import { SOURCE_LABELS, t } from '../i18n/translations';
import type { FacetMeta, FilterState, Lang, RepoRecord } from '../types/catalog';
import { BilingualDescription, lineLangAttr, lineTag } from './BilingualDescription';
import { DescTag } from './DescTag';
import { SaveButton } from './SaveButton';
import { PlatformBadge } from './PlatformBadge';
import { RepoName } from './RepoRow';
import { ErrorView } from './StatusViews';

interface RepoDrawerProps {
  repo: RepoRecord | null;
  repoParam?: string;
  catalog: LoadedCatalog;
  lang: Lang;
  isHydratingFull?: boolean;
  progress?: DownloadProgress;
  recordsError?: CatalogLoadError | null;
  /** The full catalog could not be downloaded: the first 200 entries are no basis for "similar" ones. */
  loadFailed?: boolean;
  bilingualDesc: boolean;
  saved: boolean;
  onToggleSaved: (nameLower: string) => void;
  onSelectFacet: (patch: Partial<FilterState>) => void;
  onClose: () => void;
  onInspect: (repo: RepoRecord) => void;
  onSelectDomain: (domId: string) => void;
  onSelectPlatform?: (platformId: string) => void;
  onRetryRecords?: () => void;
  onSearchCatalog?: (query: string) => void;
}

export function RepoDrawer({
  repo,
  repoParam = '',
  catalog,
  lang,
  isHydratingFull = false,
  progress,
  recordsError = null,
  loadFailed = false,
  bilingualDesc,
  saved,
  onToggleSaved,
  onSelectFacet,
  onClose,
  onInspect,
  onSelectDomain,
  onSelectPlatform,
  onRetryRecords,
  onSearchCatalog,
}: RepoDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [copyFailedCmd, setCopyFailedCmd] = useState<string | null>(null);
  const trimmedRepoParam = repoParam.trim();
  const isOpen = repo !== null || trimmedRepoParam !== '';
  const activeKey = repo?.id ?? trimmedRepoParam;

  const clearCopyTimer = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  };

  useModalDialog({
    isOpen,
    containerRef: panelRef,
    initialFocusRef: closeBtnRef,
    onClose,
    focusResetKey: isOpen ? activeKey : null,
  });

  useEffect(() => {
    if (!isOpen) return;
    clearCopyTimer();
    setCopiedCmd(null);
    setCopyFailedCmd(null);
    panelRef.current?.scrollTo({ top: 0 });
  }, [isOpen, activeKey]);

  useEffect(() => () => clearCopyTimer(), []);

  const similar = useMemo(
    () => (repo && !isHydratingFull && !loadFailed ? findSimilarRepos(catalog, repo, 6) : []),
    [catalog, repo, isHydratingFull, loadFailed]
  );
  const citations = useMemo(() => (repo ? buildEntryCitations(repo) : null), [repo]);
  const statusAnnouncement = useMemo(() => {
    if (!isOpen) return '';
    if (repo) return t(lang, 'drawerAnnounceOpened', { name: repo.fullName });
    if (isHydratingFull) return t(lang, 'drawerAnnounceHydrating', { name: trimmedRepoParam });
    if (recordsError) return t(lang, 'drawerAnnounceError', { name: trimmedRepoParam });
    return t(lang, 'drawerAnnounceNotFound', { name: trimmedRepoParam });
  }, [isOpen, repo, isHydratingFull, recordsError, trimmedRepoParam, lang]);

  if (!isOpen) return null;

  const liveAnnouncement = copiedCmd
    ? t(lang, 'copied')
    : copyFailedCmd
      ? t(lang, 'copyErrorAnnouncement')
      : statusAnnouncement;

  if (!repo) {
    const isHydratingPhase = progress?.phase === 'hydrating';
    const isDeterminate = !isHydratingPhase && progress?.percent !== null && progress?.percent !== undefined;
    const progressLabel = isHydratingPhase
      ? t(lang, 'loadingIndexHydrating')
      : isDeterminate
        ? `${progress.percent}%`
        : t(lang, 'loadingIndexIndeterminate');

    return createPortal(
      <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={trimmedRepoParam}>
        <div className="fixed inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
        <div
          ref={panelRef}
          tabIndex={-1}
          className="relative z-10 w-full max-w-xl h-full overflow-y-auto border-l p-5 sm:p-7 space-y-6 sm:rounded-l-3xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
            boxShadow: 'var(--shadow-pop)',
          }}
        >
          {/* Inside the dialog on purpose: everything outside an open drawer is inert, live regions included */}
          <span role="status" aria-live="polite" className="sr-only">
            {liveAnnouncement}
          </span>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-2xl break-words">
                <RepoName fullName={trimmedRepoParam} query="" />
              </h2>
              {isHydratingFull && (
                <p className="mt-1.5 text-sm" style={{ color: 'var(--text-muted)' }}>
                  {t(lang, 'drawerHydratingSubtitle')}
                </p>
              )}
            </div>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={t(lang, 'close')}
              className="press p-2 rounded-full border shrink-0 cursor-pointer hover:bg-[var(--accent-primary-soft)]"
              style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {isHydratingFull ? (
            <>
              <section
                aria-label={t(lang, 'loadingIndexTitle')}
                data-purpose="hydrating-progress-card"
                className="rounded-2xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                    {t(lang, 'loadingIndexTitle')}
                  </span>
                  <span className="text-sm font-mono-num font-medium" style={{ color: 'var(--text-primary)' }}>
                    {progressLabel}
                  </span>
                </div>

                <div
                  role="progressbar"
                  aria-label={t(lang, 'loadingIndexTitle')}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={isHydratingPhase ? 100 : isDeterminate ? progress.percent ?? 0 : undefined}
                  className="w-full h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-alt)' }}
                >
                  {isDeterminate || isHydratingPhase ? (
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${isHydratingPhase ? 100 : Math.max(2, progress.percent ?? 0)}%`,
                        backgroundColor: 'var(--accent-primary)',
                      }}
                    />
                  ) : (
                    <div
                      className="h-full rounded-full progress-indeterminate"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                  )}
                </div>

                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {t(lang, 'drawerHydratingHelper')}
                </p>

                <div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="press inline-flex items-center px-3.5 py-1.5 rounded-full border text-xs font-medium cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-control)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {t(lang, 'drawerCancelAndClose')}
                  </button>
                </div>
              </section>

              <div aria-hidden="true" data-purpose="drawer-skeleton-placeholders" className="space-y-5 animate-pulse">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="h-9 w-36 rounded-full" style={{ backgroundColor: 'var(--border-default)' }} />
                  <div className="h-9 w-24 rounded-full border" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }} />
                  <div className="h-9 w-20 rounded-full border" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }} />
                  <div className="h-9 w-28 rounded-full border" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }} />
                </div>

                <div
                  className="rounded-2xl border p-4 grid grid-cols-2 sm:grid-cols-4 gap-4"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
                >
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="h-3 w-12 rounded" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
                      <div className="h-4 w-14 rounded" style={{ backgroundColor: 'var(--border-default)' }} />
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {['w-3/4', 'w-2/3'].map((w) => (
                    <div
                      key={w}
                      className="rounded-xl border px-3.5 py-3 flex items-center justify-between gap-3"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
                    >
                      <div className="flex items-center gap-2.5 flex-1 min-w-0">
                        <div className="h-5 w-12 rounded shrink-0" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
                        <div className={`h-3.5 ${w} rounded`} style={{ backgroundColor: 'var(--border-default)' }} />
                      </div>
                      <div className="h-7 w-16 rounded-full shrink-0" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : recordsError ? (
            <ErrorView lang={lang} error={recordsError} onRetry={onRetryRecords ?? onClose} inline />
          ) : (
            <div
              data-purpose="drawer-not-found"
              className="rounded-2xl border p-6 sm:p-8 text-center space-y-3"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
            >
              <SearchX className="w-8 h-8 mx-auto" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
              <h3 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                {t(lang, 'drawerNotFoundTitle')}
              </h3>
              <p className="text-[13px] leading-relaxed max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                {t(lang, 'drawerNotFoundDesc', { name: trimmedRepoParam })}
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                {onSearchCatalog && (
                  <button
                    type="button"
                    onClick={() => onSearchCatalog(trimmedRepoParam)}
                    className="press inline-flex items-center gap-1.5 px-4 h-10 rounded-full text-[13px] font-semibold cursor-pointer hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t(lang, 'drawerSearchCatalog')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="press inline-flex items-center px-4 h-10 rounded-full border text-[13px] font-semibold cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-control)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {t(lang, 'close')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>,
      document.body
    );
  }

  const platformLabel = lang === 'zh' ? repo.platformNameZh : repo.platformNameEn;
  const openPlatformLabel = `${t(lang, 'openOnPlatformPrefix')}${platformLabel}${t(lang, 'openOnPlatformSuffix')}`;

  const repoHref = safeHttpUrl(repo.url);
  const homepageHref = safeHttpUrl(repo.homepage);
  const commands = buildEntryCommands(repo);

  const copy = async (text: string, kind: string) => {
    clearCopyTimer();
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopyFailedCmd(null);
      setCopiedCmd(kind);
    } catch {
      setCopiedCmd(null);
      setCopyFailedCmd(kind);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedCmd(null);
      setCopyFailedCmd(null);
      copyTimerRef.current = null;
    }, 1500);
  };

  const copyIcon = (kind: string, Idle: typeof Copy, size: string) => {
    if (copyFailedCmd === kind) return <AlertCircle className={size} style={{ color: 'var(--danger)' }} aria-hidden="true" />;
    const Icon = copiedCmd === kind ? Check : Idle;
    return <Icon className={size} aria-hidden="true" />;
  };
  const copyText = (kind: string, idle: 'copy' | 'copyLink') =>
    t(lang, copiedCmd === kind ? 'copied' : copyFailedCmd === kind ? 'copyFailed' : idle);
  const citationCopyAriaLabel = (
    kind: string,
    idleKey: 'copyBibtex' | 'copyApa' | 'copyDoi' | 'copyUrl',
    targetLabel: string
  ) => (copiedCmd === kind || copyFailedCmd === kind ? `${copyText(kind, 'copy')}: ${targetLabel}` : t(lang, idleKey));

  const matchedDomains = catalog.meta.domains.filter((_, i) => (repo.domMask & (1 << i)) !== 0);
  const matchedSources = catalog.meta.sources.filter((_, i) => (repo.srcMask & (1 << i)) !== 0);
  const showHomepage = Boolean(homepageHref) && homepageHref.replace(/\/$/, '') !== repoHref.replace(/\/$/, '');

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={repo.fullName}>
      <div className="fixed inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="relative z-10 w-full max-w-xl h-full overflow-y-auto border-l p-5 sm:p-7 space-y-6 sm:rounded-l-3xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          boxShadow: 'var(--shadow-pop)',
        }}
      >
        {/* Inside the dialog on purpose: everything outside an open drawer is inert, live regions included */}
        <span role="status" aria-live="polite" className="sr-only">
          {liveAnnouncement}
        </span>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-2xl break-words">
                <RepoName fullName={repo.fullName} query="" />
              </h2>
              {repo.isNonGithub && (
                <PlatformBadge
                  platformId={repo.platformId}
                  nameZh={repo.platformNameZh}
                  nameEn={repo.platformNameEn}
                  lang={lang}
                  onClick={
                    onSelectPlatform
                      ? () => {
                          onSelectPlatform(repo.platformId);
                          onClose();
                        }
                      : undefined
                  }
                />
              )}
            </div>
            <BilingualDescription
              repo={repo}
              catalog={catalog}
              lang={lang}
              bilingualDesc={bilingualDesc}
              emptyFallback={t(lang, 'noDescription')}
              className="mt-2 space-y-1.5"
              primaryClassName="text-sm leading-relaxed break-words [overflow-wrap:anywhere]"
              secondaryClassName="text-xs leading-relaxed break-words [overflow-wrap:anywhere]"
            />
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="press p-2 rounded-full border shrink-0 cursor-pointer hover:bg-[var(--accent-primary-soft)]"
            style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {repoHref && (
            <GlassButton
              asChild
              size="md"
              material="tinted"
              icon={<ArrowUpRight aria-hidden="true" />}
              className="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
            >
              <a href={repoHref} target="_blank" rel="noopener noreferrer">
                {openPlatformLabel}
              </a>
            </GlassButton>
          )}

          <button
            type="button"
            onClick={() => copy(buildRepoPermalink(repo.fullName, window.location.origin, window.location.pathname), 'permalink')}
            className="press inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[13px] font-semibold border cursor-pointer hover:bg-[var(--accent-primary-soft)]"
            style={{ borderColor: 'var(--border-control)', color: 'var(--text-primary)', backgroundColor: 'var(--bg-surface)' }}
          >
            {copyIcon('permalink', Link2, 'w-3.5 h-3.5')}
            <span>{copyText('permalink', 'copyLink')}</span>
          </button>

          <SaveButton labelled saved={saved} name={repo.fullName} lang={lang} onToggle={() => onToggleSaved(repo.fullNameLower)} />

          {showHomepage && (
            <a
              href={homepageHref}
              target="_blank"
              rel="noopener noreferrer"
              className="press inline-flex items-center gap-1.5 h-10 px-4 rounded-full text-[13px] font-semibold border hover:bg-[var(--accent-primary-soft)]"
              style={{ borderColor: 'var(--border-control)', color: 'var(--text-primary)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(lang, 'openHomepage')}</span>
            </a>
          )}
        </div>

        {/* Metrics */}
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-2xl border text-xs font-mono-num"
          style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
        >
          {!repo.isNonGithub ? (
            <>
              <div className="min-w-0">
                <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'starsLabel')}</div>
                <div className="mt-0.5 font-semibold flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
                  {repo.stars.toLocaleString()}
                </div>
              </div>
              <div className="min-w-0">
                <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'forksLabel')}</div>
                <div className="mt-0.5 font-semibold flex items-center gap-1">
                  <GitFork className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  {repo.forks.toLocaleString()}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0">
                <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'platformLabel')}</div>
                <div className="mt-0.5 font-semibold truncate">{platformLabel}</div>
              </div>
              <div className="min-w-0">
                {repo.stars > 0 ? (
                  <>
                    <div style={{ color: 'var(--text-muted)' }}>{metricLabel(repo.metric, lang)}</div>
                    <div className="mt-0.5 font-semibold flex items-center gap-1">
                      <MetricIcon metric={repo.metric} className="w-3.5 h-3.5 shrink-0" />
                      {repo.stars.toLocaleString()}
                    </div>
                  </>
                ) : repo.releaseTag ? (
                  <>
                    <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'releaseLabel')}</div>
                    <div className="mt-0.5 font-semibold truncate">{repo.releaseTag}</div>
                  </>
                ) : (
                  <>
                    <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'createdLabel')}</div>
                    <div className="mt-0.5 font-semibold truncate">{repo.createdDate || '—'}</div>
                  </>
                )}
              </div>
            </>
          )}
          <div className="min-w-0">
            <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'languageLabel')}</div>
            <div className="mt-0.5 font-semibold truncate">{getVisibleLanguage(repo.language, repo.platformId) || '—'}</div>
          </div>
          <div className="min-w-0">
            <div style={{ color: 'var(--text-muted)' }}>{t(lang, 'licenseLabel')}</div>
            <div className="mt-0.5 font-semibold truncate">{repo.license || '—'}</div>
          </div>
        </div>

        {/* Cite this entry */}
        {citations && (
          <div className="space-y-2">
            <h3 className="eyebrow">
              {t(lang, 'citeThisEntry')}
            </h3>
            <div className="space-y-2">
              <div
                className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className="shrink-0 text-[11px] font-medium rounded-md px-1.5 py-0.5 border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    BibTeX
                  </span>
                  <code
                    title={citations.bibtex}
                    className="text-xs font-mono-num truncate"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {citations.bibtex}
                  </code>
                </div>
                <button
                  type="button"
                  aria-label={citationCopyAriaLabel('bibtex', 'copyBibtex', 'BibTeX')}
                  onClick={() => copy(citations.bibtex, 'bibtex')}
                  className="press shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {copyIcon('bibtex', Copy, 'w-3 h-3')}
                  <span>{copyText('bibtex', 'copy')}</span>
                </button>
              </div>

              <div
                className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className="shrink-0 text-[11px] font-medium rounded-md px-1.5 py-0.5 border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    APA
                  </span>
                  <span
                    title={citations.apa}
                    className="text-xs truncate"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {citations.apa}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={citationCopyAriaLabel('apa', 'copyApa', 'APA')}
                  onClick={() => copy(citations.apa, 'apa')}
                  className="press shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {copyIcon('apa', Copy, 'w-3 h-3')}
                  <span>{copyText('apa', 'copy')}</span>
                </button>
              </div>

              {(citations.doi || citations.url) && (
                <div
                  className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl border"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span
                      className="shrink-0 text-[11px] font-medium rounded-md px-1.5 py-0.5 border"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {citations.doi ? 'DOI' : 'URL'}
                    </span>
                    <code
                      title={citations.doi || citations.url}
                      className="text-xs font-mono-num truncate"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {citations.doi || citations.url}
                    </code>
                  </div>
                  <button
                    type="button"
                    aria-label={
                      citations.doi
                        ? citationCopyAriaLabel('ref', 'copyDoi', 'DOI')
                        : citationCopyAriaLabel('ref', 'copyUrl', 'URL')
                    }
                    onClick={() => copy(citations.doi || citations.url, 'ref')}
                    className="press shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {copyIcon('ref', Copy, 'w-3 h-3')}
                    <span>{copyText('ref', 'copy')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Clone / Install Commands */}
        {commands.length > 0 && (
          <div className="space-y-2">
            <h3 className="eyebrow">
              {repo.isNonGithub ? t(lang, 'installCommand') : t(lang, 'cloneRepo')}
            </h3>
            {commands.map((item) => (
              <div
                key={item.kind}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs font-mono-num"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Terminal className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
                  <span className="truncate">{item.cmd}</span>
                </div>
                <button
                  type="button"
                  aria-label={`${copyText(item.kind, 'copy')}: ${item.cmd}`}
                  onClick={() => copy(item.cmd, item.kind)}
                  className="press shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                  style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
                >
                  {copyIcon(item.kind, Copy, 'w-3 h-3')}
                  <span>{copyText(item.kind, 'copy')}</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Domains & Subcategories */}
        <div>
          <h3 className="eyebrow mb-2.5">
            {t(lang, 'allDomainsLabel')}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {matchedDomains.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => {
                  onSelectDomain(d.id);
                  onClose();
                }}
                className="press px-3 py-1 rounded-full text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
              >
                {lang === 'zh' ? d.name_zh : d.name_en}
              </button>
            ))}
            {repo.subIdxs.map((si) => {
              const s = catalog.subcategories[si];
              if (!s) return null;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelectFacet({ domain: s.domainId, sub: s.id });
                    onClose();
                  }}
                  className="press px-3 py-1 rounded-full text-xs border cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                  style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
                >
                  {lang === 'zh' ? s.name_zh : s.name_en}
                </button>
              );
            })}
          </div>
        </div>

        {/* Period & Region */}
        {(repo.eraMask !== 0 || repo.regionMask !== 0) && (
          <div>
            <h3 className="eyebrow mb-2.5">{t(lang, 'eraRegionLabel')}</h3>
            <div className="flex flex-wrap gap-1.5">
              {[
                ...catalog.eras.filter((_, i) => (repo.eraMask >> i) & 1).map((f) => ({ f, patch: { era: f.id } })),
                ...catalog.regions.filter((_, i) => (repo.regionMask >> i) & 1).map((f) => ({ f, patch: { region: f.id } })),
              ].map(({ f, patch }: { f: FacetMeta; patch: Partial<FilterState> }) => (
                <button
                  key={f.id}
                  type="button"
                  title={lang === 'zh' ? f.span_zh : f.span_en}
                  onClick={() => {
                    onSelectFacet(patch);
                    onClose();
                  }}
                  className="press min-h-6 px-3 py-1 rounded-full text-xs border cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                  style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
                >
                  {lang === 'zh' ? f.name_zh : f.name_en}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Discovery Provenance */}
        <div>
          <h3 className="eyebrow mb-2.5">
            {t(lang, 'discoveryChannels')}
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {matchedSources.map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => {
                  onSelectFacet({ source: src });
                  onClose();
                }}
                className="press px-2.5 py-0.5 rounded-full text-xs font-medium cursor-pointer hover:opacity-85"
                style={{ backgroundColor: 'var(--accent-teal-soft)', color: 'var(--accent-teal)' }}
              >
                {SOURCE_LABELS[src]?.[lang] || src}
              </button>
            ))}
          </div>
        </div>

        {/* Topics */}
        {repo.topics.length > 0 && (
          <div>
            <h3 className="eyebrow mb-2.5">
              {t(lang, 'allTopics')}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {repo.topics.map((tp) => {
                const clean = tp.trim();
                const topicQuery = /\s/.test(clean) ? `"${clean.replace(/"/g, '')}"` : clean;
                return (
                  <button
                    key={tp}
                    type="button"
                    onClick={() => {
                      onSelectFacet({ q: topicQuery });
                      onClose();
                    }}
                    className="press px-2 py-0.5 rounded-full text-xs font-mono-num border cursor-pointer hover:bg-[var(--accent-primary-soft)]"
                    style={{ borderColor: 'var(--border-control)', color: 'var(--text-secondary)' }}
                  >
                    #{tp}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Similar Repos */}
        {(isHydratingFull || similar.length > 0) && (
          <div>
            <h3 className="eyebrow mb-2.5">
              {t(lang, 'similarRepos')}
            </h3>
            {isHydratingFull ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {t(lang, 'hydratingSimilar')}
              </p>
            ) : (
            <div className="space-y-2">
              {similar.map((sim) => {
                const simDesc = resolveDisplayDescription(sim, catalog, lang, false);
                const simTag = simDesc.primary && lineTag(simDesc.primary, lang);
                const simLang = getVisibleLanguage(sim.language, sim.platformId);
                return (
                  <button
                    key={sim.fullName}
                    type="button"
                    onClick={() => onInspect(sim)}
                    className="press w-full text-left p-3 rounded-xl border hover:border-[var(--border-strong)] cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-[13px] font-semibold truncate">
                        <RepoName fullName={sim.fullName} query="" />
                      </span>
                      <span className="font-mono-num text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                        {!sim.isNonGithub || sim.stars > 0 ? (
                          <MetricCounter metric={sim.metric} value={sim.stars} lang={lang} display="glyph" />
                        ) : lang === 'zh' ? (
                          sim.platformNameZh
                        ) : (
                          sim.platformNameEn
                        )}
                        {simLang ? ` · ${simLang}` : ''}
                      </span>
                    </div>
                    <p lang={lineLangAttr(simDesc.primary, lang)} className="mt-1 text-xs line-clamp-1" style={{ color: 'var(--text-secondary)' }}>
                      {simDesc.primary ? (
                        <>
                          {simTag && (
                            <DescTag tag={simTag} isSynthetic={simDesc.primary.isSynthetic} />
                          )}
                          {simDesc.primary.text}
                        </>
                      ) : (
                        t(lang, 'noDescription')
                      )}
                    </p>
                  </button>
                );
              })}
            </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
