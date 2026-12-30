import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { resolveDisplayDescription } from '../data/bilingualDesc';
import type { LoadedCatalog } from '../data/loadCatalog';
import { t } from '../i18n/translations';
import type { Guide, Lang } from '../types/catalog';
import { lineLangAttr } from './BilingualDescription';
import { Column } from './Frame';
import { PlatformBadge } from './PlatformBadge';
import { SaveButton } from './SaveButton';

interface GuidesViewProps {
  catalog: LoadedCatalog;
  lang: Lang;
  isHydratingFull: boolean;
  loadFailed?: boolean;
  selected: string;
  savedNames: ReadonlySet<string>;
  onSelect: (id: string) => void;
  onInspect: (fullName: string) => void;
  onToggleSaved: (nameLower: string) => void;
}

type LoadState = { status: 'loading' | 'error'; guides: Guide[] } | { status: 'ready'; guides: Guide[] };

let cachedGuides: Guide[] | null = null;

export function GuidesView({
  catalog,
  lang,
  isHydratingFull,
  loadFailed = false,
  selected,
  savedNames,
  onSelect,
  onInspect,
  onToggleSaved,
}: GuidesViewProps) {
  const [state, setState] = useState<LoadState>(() =>
    cachedGuides ? { status: 'ready', guides: cachedGuides } : { status: 'loading', guides: [] }
  );
  const [attempt, setAttempt] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const pendingFocusRef = useRef(false);

  useEffect(() => {
    if (cachedGuides) {
      setState({ status: 'ready', guides: cachedGuides });
      return;
    }
    const ctl = new AbortController();
    fetch('./data/guides.json', { signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { guides: Guide[] }) => {
        if (!Array.isArray(d?.guides)) {
          throw new Error('Invalid guides payload');
        }
        cachedGuides = d.guides;
        setState({ status: 'ready', guides: d.guides });
      })
      .catch(() => {
        if (!ctl.signal.aborted) setState({ status: 'error', guides: [] });
      });
    return () => ctl.abort();
  }, [attempt]);

  useEffect(() => {
    if (!pendingFocusRef.current || state.status !== 'ready') return;
    pendingFocusRef.current = false;
    headingRef.current?.focus({ preventScroll: true });
  }, [selected, state.status]);

  const zh = lang === 'zh';
  const guide = state.guides.find((g) => g.id === selected);
  const domainName = useMemo(() => {
    const m = new Map(catalog.meta.domains.map((d) => [d.id, zh ? d.name_zh : d.name_en]));
    return (id: string) => m.get(id) ?? id;
  }, [catalog, zh]);

  const open = (id: string) => {
    if (id === selected) {
      headingRef.current?.focus({ preventScroll: true });
    } else {
      pendingFocusRef.current = true;
      onSelect(id);
    }
    document.getElementById('main-content')?.scrollIntoView({ block: 'start' });
  };

  if (state.status !== 'ready') {
    return (
      <Column className="py-16 text-center text-sm">
        <p role="status" style={{ color: 'var(--text-muted)' }}>
          {state.status === 'loading' ? t(lang, 'guidesLoading') : t(lang, 'guidesError')}
        </p>
        {state.status === 'error' && (
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading', guides: [] });
              setAttempt((n) => n + 1);
            }}
            className="press mt-4 rounded-full border px-4 py-2 text-[13px] font-medium cursor-pointer"
            style={{ borderColor: 'var(--border-control)', color: 'var(--text-primary)' }}
          >
            {t(lang, 'retry')}
          </button>
        )}
      </Column>
    );
  }

  if (!guide) {
    return (
      <Column className="py-10">
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-3xl sm:text-4xl" style={{ color: 'var(--text-primary)' }}>
          {t(lang, 'guidesTitle')}
        </h2>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {t(lang, 'guidesIntro', { count: state.guides.length })}
        </p>
        <ul className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {state.guides.map((g) => (
            <li key={g.id} className="min-w-0">
              <button
                type="button"
                onClick={() => open(g.id)}
                className="press group flex h-full w-full flex-col rounded-3xl border p-5 text-left cursor-pointer atlas-panel hover:border-[var(--border-strong)]"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
              >
                <span className="text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
                  {domainName(g.domain)}
                </span>
                <span className="mt-1.5 text-[17px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  {zh ? g.title_zh : g.title_en}
                </span>
                <span className="mt-2 text-[13px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {zh ? g.summary_zh : g.summary_en}
                </span>
                <span className="mt-auto pt-4 text-[12px]" style={{ color: 'var(--text-muted)' }}>
                  {t(lang, 'guideStepsCount', {
                    steps: g.steps.length,
                    items: g.steps.reduce((n, s) => n + s.items.length, 0),
                  })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Column>
    );
  }

  const idx = state.guides.indexOf(guide);
  const next = state.guides[(idx + 1) % state.guides.length];

  return (
    <Column className="py-10">
      <article className="mx-auto max-w-3xl">
        <button
          type="button"
          onClick={() => open('')}
          className="press inline-flex items-center gap-1.5 text-[13px] font-medium cursor-pointer hover:underline underline-offset-4"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          {t(lang, 'guidesAll')}
        </button>
        <h2 ref={headingRef} tabIndex={-1} className="mt-5 font-display text-3xl sm:text-4xl" style={{ color: 'var(--text-primary)' }}>
          {zh ? guide.title_zh : guide.title_en}
        </h2>
        <p className="mt-3 text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {zh ? guide.summary_zh : guide.summary_en}
        </p>

        <ol className="mt-10 space-y-10">
          {guide.steps.map((step, i) => (
            <li key={step.title_en} className="grid grid-cols-[2rem_1fr] gap-x-3 sm:gap-x-5">
              <span className="font-display text-2xl leading-8" style={{ color: 'var(--text-muted)' }} aria-hidden="true">
                {i + 1}
              </span>
              <div className="min-w-0">
                <h3 className="text-[17px] font-semibold leading-8" style={{ color: 'var(--text-primary)' }}>
                  {zh ? step.title_zh : step.title_en}
                </h3>
                <p className="mt-1 text-[14px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {zh ? step.note_zh : step.note_en}
                </p>
                <ul className="mt-4 divide-y rounded-2xl border" style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}>
                  {step.items.map((name) => {
                    const repo = catalog.repoByNameLower.get(name.toLowerCase());
                    const line = repo ? resolveDisplayDescription(repo, catalog, lang, false).primary : null;
                    const desc = line?.text ?? '';
                    const fallbackText = !repo
                      ? isHydratingFull
                        ? t(lang, 'hydratingFullCount')
                        : loadFailed
                          ? t(lang, 'guideItemLoadFailed')
                          : t(lang, 'guideItemUnavailable')
                      : '';
                    const subtext = desc || fallbackText;
                    return (
                      <li key={name} className="flex items-start gap-2 px-4 py-3" style={{ borderColor: 'var(--border-default)' }}>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <button
                              type="button"
                              disabled={!repo}
                              onClick={() => onInspect(name)}
                              className="text-left text-[14px] font-semibold break-words [overflow-wrap:anywhere] cursor-pointer hover:underline underline-offset-4 disabled:cursor-default disabled:no-underline"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {name.replace(/^(academic|proghist):/, '')}
                            </button>
                            {repo?.isNonGithub && (
                              <PlatformBadge platformId={repo.platformId} nameZh={repo.platformNameZh} nameEn={repo.platformNameEn} lang={lang} />
                            )}
                          </div>
                          {subtext && (
                            <p
                              lang={desc ? lineLangAttr(line, lang) : undefined}
                              className="mt-0.5 text-[13px] leading-relaxed line-clamp-2"
                              style={{ color: desc ? 'var(--text-secondary)' : 'var(--text-muted)' }}
                            >
                              {subtext}
                            </p>
                          )}
                        </div>
                        {repo && (
                          <SaveButton saved={savedNames.has(repo.fullNameLower)} name={repo.fullName} lang={lang} onToggle={() => onToggleSaved(repo.fullNameLower)} />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </li>
          ))}
        </ol>

        <button
          type="button"
          onClick={() => open(next.id)}
          className="press mt-12 flex w-full items-center justify-between gap-4 rounded-2xl border px-5 py-4 text-left cursor-pointer hover:border-[var(--border-strong)]"
          style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-surface)' }}
        >
          <span>
            <span className="block text-[12px]" style={{ color: 'var(--text-muted)' }}>
              {t(lang, 'guideNext')}
            </span>
            <span className="mt-0.5 block text-[15px] font-semibold" style={{ color: 'var(--text-primary)' }}>
              {zh ? next.title_zh : next.title_en}
            </span>
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} aria-hidden="true" />
        </button>
      </article>
    </Column>
  );
}
