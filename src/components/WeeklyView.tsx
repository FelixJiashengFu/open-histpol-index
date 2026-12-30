import { useEffect, useState, type ReactNode } from 'react';
import { Calendar, Rss, Sparkles, Star, Tag, TrendingUp } from 'lucide-react';
import { ExternalIconLink } from './ExternalIconLink';
import { BilingualDescription } from './BilingualDescription';
import { MetricCounter, weeklyDeltaLabel } from './MetricValue';
import { PlatformBadge } from './PlatformBadge';
import type { LoadedCatalog } from '../data/loadCatalog';
import { getVisibleLanguage } from '../data/metadataDisplay';
import { safeHttpUrl } from '../data/safeUrl';
import { t } from '../i18n/translations';
import type { DigestEntry, Lang, WeeklyChangelog } from '../types/catalog';

const DIGEST_PAGE_SIZE = 25;

function getSyncModeLabel(mode: string, lang: Lang): string {
  const normalized = mode.trim().toLowerCase();
  if (normalized === 'weekly') return t(lang, 'syncModeWeekly');
  if (normalized === 'full') return t(lang, 'syncModeFull');
  return mode;
}

interface WeeklyViewProps {
  changelog: WeeklyChangelog | null;
  loading?: boolean;
  catalog: LoadedCatalog;
  lang: Lang;
  bilingualDesc: boolean;
  onJumpToRepo: (fullName: string) => void;
}

function DigestColumn({
  title,
  icon,
  items,
  catalog,
  lang,
  bilingualDesc,
  emptyText,
  onJump,
}: {
  title: string;
  icon: ReactNode;
  items: DigestEntry[];
  catalog: LoadedCatalog;
  lang: Lang;
  bilingualDesc: boolean;
  emptyText: string;
  onJump: (name: string) => void;
}) {
  const [visibleCount, setVisibleCount] = useState(DIGEST_PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(DIGEST_PAGE_SIZE);
  }, [items]);

  const repoByName = catalog.repoByNameLower;
  const shown = Math.min(visibleCount, items.length);
  const remaining = items.length - shown;

  return (
    <div
      className="rounded-3xl border p-5 sm:p-6 space-y-4 min-w-0 atlas-panel"
      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <h2 className="text-sm font-semibold flex items-center gap-2 min-w-0">
          {icon}
          <span className="truncate">{title}</span>
        </h2>
        <span
          className="shrink-0 font-mono-num text-[11px] font-medium rounded-full px-2.5 py-0.5 border"
          style={{
            color: 'var(--text-muted)',
            backgroundColor: 'var(--bg-surface-alt)',
            borderColor: 'var(--border-default)',
          }}
        >
          {shown.toLocaleString()} / {items.length.toLocaleString()}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
          {emptyText}
        </p>
      ) : (
        <>
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {items.slice(0, visibleCount).map((item) => {
              const platIdx = item.platform ? catalog.platformIdxById[item.platform] : undefined;
              const platMeta = platIdx !== undefined ? catalog.platforms[platIdx] : undefined;
              return (
                <div
                  key={item.full_name}
                  className="p-3 rounded-2xl border text-xs min-w-0"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-default)' }}
                >
                  <div className="flex items-center justify-between gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onJump(item.full_name)}
                      className="font-semibold hover:underline underline-offset-4 text-left truncate cursor-pointer"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {item.full_name}
                    </button>
                    <ExternalIconLink
                      href={safeHttpUrl(item.url) || `https://github.com/${item.full_name}`}
                      label={t(lang, 'openItem', { name: item.full_name })}
                    />
                  </div>
                  <BilingualDescription
                    repo={repoByName.get(item.full_name.toLowerCase())}
                    fallbackDesc={item.desc}
                    catalog={catalog}
                    lang={lang}
                    bilingualDesc={bilingualDesc}
                    emptyFallback="—"
                    className="mt-1 space-y-0.5"
                    primaryClassName="line-clamp-2 break-words [overflow-wrap:anywhere]"
                    secondaryClassName="line-clamp-1 text-[11px] break-words [overflow-wrap:anywhere]"
                  />
                  <div
                    className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono-num text-[11px]"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {item.platform && item.platform !== 'github' && (
                      <span className="font-sans inline-flex max-w-full">
                        <PlatformBadge
                          platformId={item.platform}
                          nameZh={platMeta?.name_zh || item.platform}
                          nameEn={platMeta?.name_en || item.platform}
                          lang={lang}
                        />
                      </span>
                    )}
                    {(() => {
                      const digestMetric =
                        item.platform === 'journals'
                          ? 'citations'
                          : item.platform === 'huggingface'
                            ? 'likes'
                            : 'stars';
                      if (!item.platform || item.platform === 'github' || item.stars > 0) {
                        return (
                          <MetricCounter
                            metric={digestMetric}
                            value={item.stars}
                            delta={item.stars_delta}
                            lang={lang}
                            display="glyph"
                          />
                        );
                      }
                      return item.stars_delta > 0 ? (
                        <span style={{ color: 'var(--accent-teal)' }}>
                          +{item.stars_delta.toLocaleString()}
                          <span className="sr-only"> {weeklyDeltaLabel(digestMetric, lang, item.stars_delta)}</span>
                        </span>
                      ) : null;
                    })()}
                    {item.release_tag && (
                      <span className="px-1 rounded border" style={{ borderColor: 'var(--border-default)' }}>
                        {item.release_tag}
                      </span>
                    )}
                    {getVisibleLanguage(item.language, item.platform || 'github') && <span>{item.language}</span>}
                    {typeof item.pushed_days === 'number' && item.pushed_days < 9000 && (
                      <span>
                        {item.pushed_days === 0
                          ? t(lang, 'today')
                          : `${item.pushed_days}${t(lang, 'daysAgo')}`}
                      </span>
                    )}
                    {item.created_date && (
                      <span>
                        {t(lang, 'createdLabel')}: {item.created_date}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {items.length > DIGEST_PAGE_SIZE && (
            <div
              className="border-t pt-3 flex flex-wrap items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-default)' }}
            >
              <span className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                {t(lang, 'weeklyShowingOf', { shown, total: items.length })}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {remaining > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => Math.min(items.length, prev + DIGEST_PAGE_SIZE))}
                      className="press text-xs font-medium rounded-full px-3 py-1 border cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, 'weeklyShowMore', { count: Math.min(DIGEST_PAGE_SIZE, remaining) })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleCount(items.length)}
                      className="press text-xs font-medium rounded-full px-3 py-1 cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {t(lang, 'weeklyShowAll', { total: items.length })}
                    </button>
                  </>
                )}
                {shown > DIGEST_PAGE_SIZE && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(DIGEST_PAGE_SIZE)}
                    className="press text-xs font-medium rounded-full px-3 py-1 border cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {t(lang, 'showLess')}
                  </button>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function WeeklyView({ changelog, loading = false, catalog, lang, bilingualDesc, onJumpToRepo }: WeeklyViewProps) {
  if (!changelog) {
    return (
      <div className="relative max-w-[1360px] mx-auto px-4 sm:px-8 py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
        <p role="status">{t(lang, loading ? 'weeklyLoading' : 'weeklyUnavailable')}</p>
      </div>
    );
  }

  const platformCount = catalog.platforms.filter((p) => p.count > 0).length || catalog.platforms.length;
  const channelCount = catalog.meta.sources.length;

  const summary = changelog.summary;
  const summaryMetrics = summary
    ? [
        {
          key: 'total',
          value: summary.total_repos,
          label: t(lang, 'weeklySummaryTotal'),
          accent: false,
        },
        ...(typeof summary.non_github_count === 'number'
          ? [
              {
                key: 'beyondGithub',
                value: summary.non_github_count,
                label: t(lang, 'weeklySummaryBeyondGithub'),
                accent: false,
              },
            ]
          : []),
        {
          key: 'new',
          value: summary.new_count,
          label: t(lang, 'weeklySummaryNew'),
          accent: true,
        },
        {
          key: 'rising',
          value: summary.rising_count,
          label: t(lang, 'weeklySummaryRising'),
          accent: true,
        },
      ]
    : [];

  return (
    <div className="relative max-w-[1360px] mx-auto px-4 sm:px-8 py-10 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">{t(lang, 'weeklyEyebrow')} · {changelog.generated_at?.slice(0, 10)}</p>
          <h2 className="font-display mt-2 text-3xl sm:text-[2.75rem] leading-tight">{t(lang, 'weeklyTitle')}</h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {t(lang, 'weeklySubtitle', { platforms: platformCount, channels: channelCount })}
          </p>
        </div>
        <a
          href={lang === 'zh' ? './feed.zh.xml' : './feed.xml'}
          target="_blank"
          rel="noopener noreferrer"
          type="application/atom+xml"
          className="press inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium shrink-0 hover:bg-[var(--accent-primary-soft)]"
          style={{
            borderColor: 'var(--border-default)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          <Rss className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />
          <span>{t(lang, 'weeklySubscribeAtom')}</span>
        </a>
      </div>

      {summaryMetrics.length > 0 && (
        <section
          aria-label={t(lang, 'weeklySummaryAria')}
          className="rounded-2xl border overflow-hidden atlas-panel"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
        >
          <div
            className={`grid grid-cols-2 ${summaryMetrics.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-px`}
            style={{ backgroundColor: 'var(--border-default)' }}
          >
            {summaryMetrics.map((metric) => (
              <div
                key={metric.key}
                className="px-5 py-3.5 flex flex-col"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <span
                  className="font-mono-num text-xl font-bold leading-snug"
                  style={{ color: metric.accent ? 'var(--accent-teal)' : 'var(--text-primary)' }}
                >
                  {metric.value.toLocaleString()}
                </span>
                <span className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {metric.label}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <DigestColumn
          title={t(lang, 'weeklyRisingSection')}
          icon={<TrendingUp className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-teal)' }} aria-hidden="true" />}
          items={changelog.rising_repos}
          catalog={catalog}
          lang={lang}
          bilingualDesc={bilingualDesc}
          emptyText={t(lang, 'noItemsThisWeek')}
          onJump={onJumpToRepo}
        />
        <DigestColumn
          title={t(lang, 'weeklyReleaseSection')}
          icon={<Tag className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />}
          items={changelog.recent_releases}
          catalog={catalog}
          lang={lang}
          bilingualDesc={bilingualDesc}
          emptyText={t(lang, 'noItemsThisWeek')}
          onJump={onJumpToRepo}
        />
        <DigestColumn
          title={t(lang, 'weeklyNicheSection')}
          icon={<Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />}
          items={changelog.niche_highlights}
          catalog={catalog}
          lang={lang}
          bilingualDesc={bilingualDesc}
          emptyText={t(lang, 'noItemsThisWeek')}
          onJump={onJumpToRepo}
        />
        <DigestColumn
          title={t(lang, 'weeklyNewSection')}
          icon={<Star className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-amber)' }} aria-hidden="true" />}
          items={changelog.new_repos}
          catalog={catalog}
          lang={lang}
          bilingualDesc={bilingualDesc}
          emptyText={t(lang, 'noItemsThisWeek')}
          onJump={onJumpToRepo}
        />
      </div>

      {changelog.sync_history?.length > 0 && (
        <div
          className="rounded-3xl border p-5 sm:p-6 atlas-panel"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
        >
          <h2 className="text-sm font-semibold mb-3 flex items-center gap-2">
            <Calendar className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} aria-hidden="true" />
            <span>{t(lang, 'syncHistoryTitle')}</span>
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left font-mono-num">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}>
                  <th className="py-2 pr-4 font-medium">{t(lang, 'syncDate')}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, 'syncMode')}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, 'syncTotal')}</th>
                  <th className="py-2 pr-4 font-medium">{t(lang, 'syncNew')}</th>
                  <th className="py-2 font-medium">{t(lang, 'syncRising')}</th>
                </tr>
              </thead>
              <tbody>
                {changelog.sync_history.map((h) => (
                  <tr key={h.date} className="border-b last:border-0" style={{ borderColor: 'var(--border-default)' }}>
                    <td className="py-2 pr-4 whitespace-nowrap">{h.date}</td>
                    <td className="py-2 pr-4">{getSyncModeLabel(h.mode, lang)}</td>
                    <td className="py-2 pr-4">{h.total_repos.toLocaleString()}</td>
                    <td className="py-2 pr-4">{h.new_count.toLocaleString()}</td>
                    <td className="py-2">{h.rising_count.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
