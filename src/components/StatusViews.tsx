import { useEffect } from 'react';
import { AlertTriangle, Bookmark, BookOpen, RotateCcw, SearchX, X } from 'lucide-react';
import type {
  CatalogErrorKind,
  CatalogLoadError,
  CatalogWarning,
  DownloadProgress,
  OptionalDataSource,
} from '../data/loadCatalog';
import { t, type TextKey } from '../i18n/translations';
import type { Lang, ViewMode } from '../types/catalog';
import { useLiveAnnouncer } from './LiveAnnouncer';

const ERROR_KIND_TO_KEY: Record<CatalogErrorKind, TextKey> = {
  'http-4xx': 'errorHttp4xx',
  'http-5xx': 'errorHttp5xx',
  network: 'errorNetwork',
  parse: 'errorParse',
  unknown: 'errorUnknown',
};

const WARNING_SOURCE_TO_KEY: Record<OptionalDataSource, TextKey> = {
  weekly_changelog: 'warningSourceWeekly',
  desc_zh: 'warningSourceDescZh',
};

export function LoadingView({
  lang,
  announceOnMount = false,
  inline = false,
}: {
  lang: Lang;
  announceOnMount?: boolean;
  inline?: boolean;
}) {
  const { announce } = useLiveAnnouncer();

  useEffect(() => {
    if (announceOnMount) {
      announce(t(lang, 'loadingTitle'), 'polite');
    }
  }, [announceOnMount, announce, lang]);

  return (
    <div
      role="status"
      aria-busy="true"
      className="relative max-w-[1360px] mx-auto px-4 sm:px-8 py-12 space-y-6"
    >
      <div className="text-center space-y-2">
        <BookOpen className="w-8 h-8 mx-auto animate-pulse" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
        {inline ? (
          <h2 className="text-base font-semibold">{t(lang, 'loadingTitle')}</h2>
        ) : (
          <h1 className="text-base font-semibold">{t(lang, 'loadingTitle')}</h1>
        )}
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {t(lang, 'loadingDesc')}
        </p>
      </div>
      <div className="space-y-3 max-w-4xl mx-auto">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-24 rounded-2xl border animate-pulse"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
          />
        ))}
      </div>
    </div>
  );
}

function ListSkeletonCard({ widths }: { widths: [string, string, string, string] }) {
  return (
    <article
      className="px-4 sm:px-5 py-4 rounded-2xl border min-w-0"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`h-4 ${widths[0]} max-w-full rounded-md animate-pulse`}
            style={{ backgroundColor: 'var(--border-default)' }}
          />
          <div
            className="h-4 w-14 rounded-full animate-pulse shrink-0"
            style={{ backgroundColor: 'var(--bg-surface-alt)' }}
          />
        </div>
        <div className="flex sm:flex-col items-center sm:items-end gap-1.5 shrink-0">
          <div
            className="h-3.5 w-24 rounded animate-pulse"
            style={{ backgroundColor: 'var(--border-default)' }}
          />
          <div
            className="h-3 w-32 rounded animate-pulse"
            style={{ backgroundColor: 'var(--bg-surface-alt)' }}
          />
        </div>
      </div>
      <div className="space-y-2 mb-3.5">
        <div
          className={`h-3.5 ${widths[1]} rounded animate-pulse`}
          style={{ backgroundColor: 'var(--border-default)', opacity: 0.75 }}
        />
        <div
          className={`h-3.5 ${widths[2]} rounded animate-pulse`}
          style={{ backgroundColor: 'var(--bg-surface-alt)' }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div
          className={`h-6 ${widths[3]} rounded-full animate-pulse`}
          style={{ backgroundColor: 'var(--border-default)', opacity: 0.7 }}
        />
        <div className="h-6 w-28 rounded-full animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
        <div className="h-6 w-20 rounded-full animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
        <div className="h-6 w-24 rounded-full animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
      </div>
    </article>
  );
}

function GridSkeletonCard() {
  return (
    <article
      className="p-5 rounded-2xl border flex flex-col justify-between gap-3 min-w-0"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="h-4 w-3/4 rounded-md animate-pulse" style={{ backgroundColor: 'var(--border-default)' }} />
          <div className="h-4 w-4 rounded animate-pulse shrink-0" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
        </div>
        <div className="flex gap-1.5">
          <div className="h-4 w-14 rounded-full animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
          <div className="h-4 w-12 rounded-full animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
        </div>
        <div className="space-y-2 pt-1">
          <div className="h-3.5 w-full rounded animate-pulse" style={{ backgroundColor: 'var(--border-default)', opacity: 0.75 }} />
          <div className="h-3.5 w-5/6 rounded animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
          <div className="h-3.5 w-2/3 rounded animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
        </div>
      </div>
      <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-default)' }}>
        <div className="h-5 w-32 rounded-full animate-pulse" style={{ backgroundColor: 'var(--border-default)', opacity: 0.7 }} />
        <div className="flex items-center justify-between gap-2">
          <div className="h-3 w-20 rounded animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
          <div className="h-3 w-24 rounded animate-pulse" style={{ backgroundColor: 'var(--bg-surface-alt)' }} />
        </div>
      </div>
    </article>
  );
}

export function CatalogLoadingPanel({
  lang,
  progress,
  viewMode,
}: {
  lang: Lang;
  progress: DownloadProgress;
  viewMode: ViewMode;
}) {
  const isHydrating = progress.phase === 'hydrating';
  const isDeterminate = !isHydrating && progress.percent !== null;

  // No megabytes: the reader counts unpacked bytes, about three times what is really transferred
  const progressLabel = isHydrating
    ? t(lang, 'loadingIndexHydrating')
    : isDeterminate
      ? `${progress.percent}%`
      : t(lang, 'loadingIndexIndeterminate');

  return (
    <div className="space-y-4" aria-busy="true">
      <div
        data-purpose="index-download-progress"
        className="rounded-2xl border p-5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 mb-2.5">
          {/* Only the title is a live region: the percentage changes several times a second */}
          <h2 className="text-[14px] font-semibold" style={{ color: 'var(--text-primary)' }}>
            <span role="status">{t(lang, 'loadingIndexTitle')}</span>
          </h2>
          <span
            className="text-[13px] font-medium font-mono-num"
            style={{ color: 'var(--text-muted)' }}
          >
            {progressLabel}
          </span>
        </div>

        <div
          role="progressbar"
          aria-label={t(lang, 'loadingIndexTitle')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={isHydrating ? 100 : isDeterminate ? progress.percent ?? 0 : undefined}
          className="w-full h-1.5 rounded-full overflow-hidden mb-2.5"
          style={{ backgroundColor: 'var(--bg-surface-alt)' }}
        >
          {isDeterminate || isHydrating ? (
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${isHydrating ? 100 : Math.max(2, progress.percent ?? 0)}%`,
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

        <p className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          {t(lang, 'loadingIndexHelper')}
        </p>
      </div>

      {viewMode === 'list' ? (
        <div aria-hidden="true" className="space-y-3" data-purpose="skeleton-cards-container">
          <ListSkeletonCard widths={['w-52', 'w-3/4', 'w-1/2', 'w-36']} />
          <ListSkeletonCard widths={['w-48', 'w-2/3', 'w-5/6', 'w-40']} />
          <ListSkeletonCard widths={['w-44', 'w-1/2', 'w-2/5', 'w-36']} />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3"
          data-purpose="skeleton-cards-container"
        >
          {Array.from({ length: 6 }).map((_, i) => (
            <GridSkeletonCard key={i} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ErrorView({
  lang,
  error,
  onRetry,
  inline = false,
}: {
  lang: Lang;
  error: CatalogLoadError | string;
  onRetry: () => void;
  inline?: boolean;
}) {
  const kind: CatalogErrorKind = typeof error === 'string' ? 'unknown' : error.kind;
  const technicalDetail = typeof error === 'string' ? error : error.technicalDetail;
  const plainMessage = t(lang, ERROR_KIND_TO_KEY[kind]);

  return (
    <div
      role="alert"
      className={
        inline
          ? 'relative p-8 rounded-2xl border text-center space-y-3'
          : 'relative max-w-lg mx-auto my-16 p-8 rounded-3xl border text-center space-y-3'
      }
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <AlertTriangle className="w-8 h-8 mx-auto" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
      {inline ? (
        <h2 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
          {t(lang, 'errorTitle')}
        </h2>
      ) : (
        <h1 className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
          {t(lang, 'errorTitle')}
        </h1>
      )}
      <p className="text-[13px] leading-relaxed max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
        {plainMessage}
      </p>
      <div className="pt-1">
        <button
          type="button"
          onClick={onRetry}
          className="press px-5 h-10 rounded-full text-[13px] font-semibold cursor-pointer hover:opacity-90"
          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
        >
          {t(lang, 'retry')}
        </button>
      </div>
      {technicalDetail && (
        <details className="pt-2 text-left max-w-md mx-auto text-xs" style={{ color: 'var(--text-muted)' }}>
          <summary className="cursor-pointer select-none text-center hover:opacity-80">
            {t(lang, 'technicalDetails')}
          </summary>
          <pre
            className="mt-2 p-3 rounded-xl border text-[11px] font-mono-num whitespace-pre-wrap break-words overflow-x-auto"
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            {technicalDetail}
          </pre>
        </details>
      )}
    </div>
  );
}

export function PartialDataBanner({
  lang,
  warnings,
  onDismiss,
}: {
  lang: Lang;
  warnings: CatalogWarning[];
  onDismiss: () => void;
}) {
  if (warnings.length === 0) return null;

  const separator = lang === 'zh' ? '、' : ', ';
  const sources = warnings
    .map((w) => t(lang, WARNING_SOURCE_TO_KEY[w.source]))
    .join(separator);

  return (
    <div
      role="status"
      aria-live="polite"
      data-purpose="partial-data-warning"
      className="relative max-w-[1360px] w-full mx-auto px-4 sm:px-8 pt-4"
    >
      <div
        className="flex items-start justify-between gap-3 px-4 py-3 rounded-2xl border text-[13px]"
        style={{
          backgroundColor: 'var(--accent-amber-soft)',
          borderColor: 'var(--border-default)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <AlertTriangle
            className="w-4 h-4 shrink-0 mt-0.5"
            style={{ color: 'var(--accent-amber)' }}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="font-semibold text-[13px]">{t(lang, 'partialDataWarningTitle')}</p>
            <p className="text-[12px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {t(lang, 'partialDataWarningDesc', { sources })}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t(lang, 'dismiss')}
          title={t(lang, 'dismiss')}
          className="press p-1 rounded-full shrink-0 cursor-pointer hover:opacity-75"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function EmptyView({ lang, onReset }: { lang: Lang; onReset: () => void }) {
  return (
    <div
      role="status"
      className="p-10 sm:p-14 rounded-3xl border text-center space-y-3"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <SearchX className="w-8 h-8 mx-auto" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
      <h3 className="text-sm font-semibold">{t(lang, 'emptyTitle')}</h3>
      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        {t(lang, 'emptyDesc')}
      </p>
      <button
        type="button"
        onClick={onReset}
        className="press inline-flex items-center gap-1.5 px-4 h-10 rounded-full text-[13px] font-semibold cursor-pointer hover:opacity-90"
        style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
      >
        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        <span>{t(lang, 'resetFilters')}</span>
      </button>
    </div>
  );
}

export function EmptySavedView({ lang, onBrowseAll }: { lang: Lang; onBrowseAll: () => void }) {
  return (
    <section
      role="status"
      data-purpose="empty-saved-state"
      className="px-6 py-16 sm:py-20 rounded-3xl border text-center"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <div className="max-w-md mx-auto flex flex-col items-center">
        <div
          className="w-12 h-12 rounded-full border flex items-center justify-center mb-4"
          style={{
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-muted)',
          }}
        >
          <Bookmark className="w-6 h-6" aria-hidden="true" />
        </div>
        <h3 className="text-base sm:text-lg font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
          {t(lang, 'savedEmptyTitle')}
        </h3>
        <p className="text-xs sm:text-sm leading-relaxed mb-6" style={{ color: 'var(--text-muted)' }}>
          {t(lang, 'savedEmptyDesc')}
        </p>
        <button
          type="button"
          onClick={onBrowseAll}
          className="press inline-flex items-center justify-center px-6 h-10 rounded-full text-[13px] font-semibold cursor-pointer hover:opacity-90"
          style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-primary-fg)' }}
        >
          {t(lang, 'browseAllTools')}
        </button>
      </div>
    </section>
  );
}
