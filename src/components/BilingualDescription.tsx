import type { ReactNode } from 'react';
import {
  resolveDisplayDescription,
  resolveFallbackDescription,
  type BilingualDesc,
  type DisplayDescriptionLine,
} from '../data/bilingualDesc';
import type { LoadedCatalog } from '../data/loadCatalog';
import { extractHighlightTerms } from '../data/searchEngine';
import { t, toBcp47 } from '../i18n/translations';
import type { Lang, RepoRecord } from '../types/catalog';
import { DescTag } from './DescTag';

export function highlightText(text: string, query: string): ReactNode {
  const terms = extractHighlightTerms(query);
  if (terms.length === 0 || !text) return text;
  const escaped = terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const re = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(re);
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark
        key={idx}
        className="px-0.5 rounded-sm"
        style={{ backgroundColor: 'var(--highlight-bg)', color: 'var(--highlight-text)' }}
      >
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export interface ResolvedBilingualDescription {
  primary: { text: string; lang: Lang } | null;
  secondary: { text: string; lang: Lang; tag: 'EN' | '中' } | null;
}

export function resolveBilingualDescription(
  biDesc: Pick<BilingualDesc, 'zh' | 'en'>,
  lang: Lang,
  showSecondary: boolean
): ResolvedBilingualDescription {
  const zh = biDesc.zh.trim();
  const en = biDesc.en.trim();

  if (lang === 'zh') {
    if (zh) {
      const secondary =
        showSecondary && en && en !== zh
          ? { text: en, lang: 'en' as const, tag: 'EN' as const }
          : null;
      return { primary: { text: zh, lang: 'zh' }, secondary };
    }
    if (en) {
      return { primary: { text: en, lang: 'en' }, secondary: null };
    }
    return { primary: null, secondary: null };
  }

  if (en) {
    const secondary =
      showSecondary && zh && zh !== en
        ? { text: zh, lang: 'zh' as const, tag: '中' as const }
        : null;
    return { primary: { text: en, lang: 'en' }, secondary };
  }
  if (zh) {
    return { primary: { text: zh, lang: 'zh' }, secondary: null };
  }
  return { primary: null, secondary: null };
}

export function detectDisplayLineLang(line: DisplayDescriptionLine, pageLang: Lang): Lang {
  if (line.tag === 'EN') return 'en';
  if (line.tag === '中') return 'zh';
  return pageLang;
}

export interface BilingualDescriptionProps {
  repo?: RepoRecord;
  fallbackDesc?: string;
  catalog: LoadedCatalog;
  lang: Lang;
  bilingualDesc: boolean;
  query?: string;
  showBadge?: boolean;
  emptyFallback?: ReactNode;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
}

export function BilingualDescription({
  repo,
  fallbackDesc,
  catalog,
  lang,
  bilingualDesc,
  query = '',
  showBadge = true,
  emptyFallback,
  className,
  primaryClassName = 'mt-1.5 text-[13px] sm:text-sm leading-relaxed break-words [overflow-wrap:anywhere]',
  secondaryClassName = 'mt-1 text-[11px] sm:text-xs leading-relaxed break-words [overflow-wrap:anywhere]',
}: BilingualDescriptionProps) {
  const { primary, secondary } = repo
    ? resolveDisplayDescription(repo, catalog, lang, bilingualDesc)
    : resolveFallbackDescription(fallbackDesc, lang);
  const renderText = (text: string) => (query ? highlightText(text, query) : text);

  const primaryLang = primary ? detectDisplayLineLang(primary, lang) : lang;
  const secondaryLang = secondary ? detectDisplayLineLang(secondary, lang) : lang;
  const primaryLangAttr = primary && primaryLang !== lang ? toBcp47(primaryLang) : undefined;
  const secondaryLangAttr = secondary && secondaryLang !== lang ? toBcp47(secondaryLang) : undefined;

  const fallbackNode =
    emptyFallback !== undefined ? (
      emptyFallback
    ) : (
      <span className="italic opacity-60">{t(lang, 'noDescription')}</span>
    );

  const content = (
    <>
      <p lang={primaryLangAttr} className={primaryClassName} style={{ color: 'var(--text-primary)' }}>
        {primary ? (
          <>
            {showBadge && primary.tag && (
              <DescTag tag={primary.tag} isSynthetic={primary.isSynthetic} />
            )}
            {renderText(primary.text)}
          </>
        ) : (
          fallbackNode
        )}
      </p>
      {secondary && (
        <p lang={secondaryLangAttr} className={secondaryClassName} style={{ color: 'var(--text-muted)' }}>
          {showBadge && secondary.tag && (
            <DescTag tag={secondary.tag} isSynthetic={secondary.isSynthetic} />
          )}
          {renderText(secondary.text)}
        </p>
      )}
    </>
  );

  return className ? <div className={className}>{content}</div> : content;
}
