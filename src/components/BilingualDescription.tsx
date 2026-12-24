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

const OTHER_SCRIPT_RE = /[\u0370-\u05ff\u0600-\u06ff\u0900-\u0e7f\u10a0-\u10ff]/g;

/**
 * Some 400 original descriptions are neither English nor Chinese. Korean and Japanese can be told from their
 * letters; for the rest (Russian or Ukrainian, Arabic or Persian) '' says "unknown", which is better than a wrong name.
 */
export function detectForeignLang(text: string): 'ko' | 'ja' | '' | null {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters === 0) return null;
  const share = (re: RegExp) => (text.match(re)?.length ?? 0) / letters;
  if (share(/[\uac00-\ud7af]/g) > 0.3) return 'ko';
  if (share(/[\u3041-\u3096\u30a1-\u30fa]/g) > 0.2) return 'ja';
  if (share(OTHER_SCRIPT_RE) > 0.3) return '';
  return null;
}

/** The lang attribute for one description line: undefined when it is simply the page language. */
export function lineLangAttr(line: DisplayDescriptionLine | null, pageLang: Lang): string | undefined {
  if (!line) return undefined;
  const foreign = line.isSynthetic ? null : detectForeignLang(line.text);
  if (foreign !== null) return foreign;
  const own = detectDisplayLineLang(line, pageLang);
  return own === pageLang ? undefined : toBcp47(own);
}

/** The badge in front of a line: "EN" would be wrong on a Korean or Russian description. */
export function lineTag(line: DisplayDescriptionLine, pageLang: Lang): string | null {
  const foreign = line.isSynthetic ? null : detectForeignLang(line.text);
  if (foreign === null) return line.tag;
  return foreign ? foreign.toUpperCase() : t(pageLang, 'originalLangBadge');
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

  const primaryTag = primary && lineTag(primary, lang);
  const secondaryTag = secondary && lineTag(secondary, lang);

  const fallbackNode =
    emptyFallback !== undefined ? (
      emptyFallback
    ) : (
      <span className="italic opacity-60">{t(lang, 'noDescription')}</span>
    );

  const content = (
    <>
      <p lang={lineLangAttr(primary, lang)} className={primaryClassName} style={{ color: 'var(--text-primary)' }}>
        {primary ? (
          <>
            {showBadge && primaryTag && (
              <DescTag tag={primaryTag} isSynthetic={primary.isSynthetic} />
            )}
            {renderText(primary.text)}
          </>
        ) : (
          fallbackNode
        )}
      </p>
      {secondary && (
        <p lang={lineLangAttr(secondary, lang)} className={secondaryClassName} style={{ color: 'var(--text-muted)' }}>
          {showBadge && secondaryTag && (
            <DescTag tag={secondaryTag} isSynthetic={secondary.isSynthetic} />
          )}
          {renderText(secondary.text)}
        </p>
      )}
    </>
  );

  return className ? <div className={className}>{content}</div> : content;
}
