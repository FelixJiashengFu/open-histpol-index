import { safeHttpUrl } from './safeUrl';
import type { RepoRecord } from '../types/catalog';

const PLATFORM_PREFIX_RE =
  /^(dataverse|zenodo|journal|hf|cran|pypi|npm|sshoc|academic|proghist|gitlab|ssc|sf|rsd|r-universe):/i;
const DOI_URL_RE = /^https?:\/\/(?:dx\.)?doi\.org\/(.+)$/i;
const YEAR_RE = /^(\d{4})/;

export interface EntryCitations {
  bibtex: string;
  apa: string;
  doi: string | null;
  url: string;
}

function escapeBibtex(raw: string): string {
  return raw
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([{}%$&_#])/g, '\\$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

const TERMINAL_RE = /[.!?。！？…]["'”’)\]}」』】》）]*$/;
const ASCII_SENT_RE = /([.!?])(["'”’)\]}]*)(?=\s|$)/g;
const CJK_SENT_RE = /([。！？])([”’」』】》）"')]*)/g;
const ABBREV_WORDS = new Set([
  'e.g', 'i.e', 'vs', 'etc', 'dr', 'mr', 'mrs', 'ms', 'prof',
  'fig', 'vol', 'no', 'al', 'st', 'cf', 'approx', 'ed', 'eds', 'pp', 'p',
]);
const TRAILING_URL_RE = /(?:\s+|^)(?:https?:\/\/\S*|www\.\S*|https?:?\/?\/?)$/i;
const TRAILING_PUNCT_RE = /[\s,;:\-–—/\\|([{"'‘“、，；：—（【《「『&+·•]+$/;
const TRAILING_CONNECTORS = new Set([
  'a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into',
  'of', 'on', 'or', 'the', 'to', 'via', 'with',
]);

function isCjkChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0x3040 && code <= 0x30ff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xff00 && code <= 0xffef)
  );
}

function findSentenceEnd(text: string, minPos: number, maxPos: number): number | null {
  let best: number | null = null;
  const window = text.slice(0, maxPos + 1);

  ASCII_SENT_RE.lastIndex = 0;
  for (let m = ASCII_SENT_RE.exec(window); m !== null; m = ASCII_SENT_RE.exec(window)) {
    const end = m.index + m[0].length;
    if (end < minPos || end > maxPos) continue;
    if (m[1] === '.') {
      const before = window.slice(0, m.index).trimEnd();
      const tokens = before.split(/[\s(["'/]+/);
      const lastTok = (tokens[tokens.length - 1] || '').toLowerCase();
      if (ABBREV_WORDS.has(lastTok)) continue;
    }
    if (best === null || end > best) best = end;
  }

  CJK_SENT_RE.lastIndex = 0;
  for (let m = CJK_SENT_RE.exec(window); m !== null; m = CJK_SENT_RE.exec(window)) {
    const end = m.index + m[0].length;
    if (end >= minPos && end <= maxPos && (best === null || end > best)) {
      best = end;
    }
  }

  return best;
}

export function truncateAtWordBoundary(raw: string, maxLen: number): string {
  const s = cleanText(raw);
  if (!s || maxLen <= 0) return '';
  if (s.length <= maxLen) return s;
  if (maxLen === 1) return '…';

  const sentEnd = findSentenceEnd(s, Math.floor(maxLen * 0.6), maxLen);
  if (sentEnd !== null) {
    return s.slice(0, sentEnd).trimEnd();
  }

  const budget = maxLen - 1;
  let cut = s.slice(0, budget);
  const nextCh = s[budget];

  if (!/\s/.test(nextCh) && !isCjkChar(nextCh) && cut.length > 0 && !isCjkChar(cut[cut.length - 1])) {
    const lastSpace = cut.lastIndexOf(' ');
    let lastCjk = -1;
    for (let i = cut.length - 1; i >= 0; i--) {
      if (isCjkChar(cut[i])) {
        lastCjk = i;
        break;
      }
    }
    if (lastCjk > lastSpace) {
      cut = cut.slice(0, lastCjk + 1);
    } else if (lastSpace > 0) {
      cut = cut.slice(0, lastSpace);
    }
  }

  let stem = cut.trimEnd();
  const withoutUrl = stem.replace(TRAILING_URL_RE, '').trimEnd();
  if (withoutUrl) stem = withoutUrl;

  const minKeep = Math.max(1, Math.floor(maxLen * 0.4));
  while (stem) {
    const stripped = stem.replace(TRAILING_PUNCT_RE, '');
    if (stripped !== stem) {
      stem = stripped;
      continue;
    }
    const m = stem.match(/\s+([A-Za-z]+)$/);
    if (m && m.index !== undefined && TRAILING_CONNECTORS.has(m[1].toLowerCase()) && m.index >= minKeep) {
      stem = stem.slice(0, m.index).trimEnd();
      continue;
    }
    break;
  }

  if (!stem) {
    stem = s.slice(0, budget).replace(TRAILING_PUNCT_RE, '');
  }
  if (TERMINAL_RE.test(stem)) {
    return stem.slice(0, maxLen).trimEnd();
  }
  if (stem.endsWith('...')) {
    stem = stem.slice(0, -3).replace(TRAILING_PUNCT_RE, '');
  }
  if (stem.length >= maxLen) {
    stem = stem.slice(0, maxLen - 1).replace(TRAILING_PUNCT_RE, '');
  }
  return stem ? `${stem}…` : '…';
}

function parseEntryIdentity(repo: RepoRecord): {
  author: string | null;
  title: string;
  prefix: string;
} {
  const rawName = cleanText(repo.fullName);
  const prefixMatch = rawName.match(PLATFORM_PREFIX_RE);
  const prefix = prefixMatch ? prefixMatch[1].toLowerCase() : repo.platformId || 'entry';
  const stripped = prefixMatch ? cleanText(rawName.slice(prefixMatch[0].length)) : rawName;

  // Preserve owner/repo semantics for GitHub, GitLab, and Hugging Face slugs
  if (
    (!repo.isNonGithub || repo.platformId === 'gitlab' || repo.platformId === 'huggingface') &&
    stripped.includes('/')
  ) {
    const slashIdx = stripped.indexOf('/');
    const owner = stripped.slice(0, slashIdx).trim();
    const name = stripped.slice(slashIdx + 1).trim();
    if (owner && name) {
      return { author: owner, title: name, prefix };
    }
  }

  const fallbackTitle = stripped || truncateAtWordBoundary(repo.desc, 120) || rawName;
  return { author: null, title: fallbackTitle, prefix };
}

/** Short, stable fingerprint (FNV-1a) of the full entry name. */
function nameHash(fullName: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < fullName.length; i++) h = Math.imul(h ^ fullName.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

/** Readable start plus the fingerprint: "wabarc/wayback" and "JamieMagee/wayback" must not share a key in one .bib file. */
function buildBibtexKey(prefix: string, title: string, year: string | null, fullName: string): string {
  const tokens = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3);
  const safePrefix = prefix.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'entry';
  const parts = [safePrefix, ...tokens];
  if (year) parts.push(year);
  return `${parts.join('_').replace(/_+/g, '_').slice(0, 48)}_${nameHash(fullName)}`;
}

export function extractDoi(url: string): string | null {
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  const match = safe.match(DOI_URL_RE);
  return match ? match[1].trim() : null;
}

export function buildRepoPermalink(fullName: string, origin: string, pathname: string): string {
  return `${origin}${pathname}?repo=${encodeURIComponent(fullName)}`;
}

export function buildEntryCitations(repo: RepoRecord): EntryCitations {
  const { author, title, prefix } = parseEntryIdentity(repo);
  const url = safeHttpUrl(repo.url);
  const doi = extractDoi(url);
  const yearMatch = repo.createdDate ? repo.createdDate.match(YEAR_RE) : null;
  const year = yearMatch ? yearMatch[1] : null;
  const version = cleanText(repo.releaseTag);
  const platform = cleanText(repo.platformNameEn) || 'OpenHistPolIndex';
  const desc = cleanText(repo.desc);

  // Deterministic BibTeX entry
  const citeKey = buildBibtexKey(prefix, title, year, repo.fullNameLower);
  const bibFields: string[] = [];
  if (author) {
    bibFields.push(`author = {${escapeBibtex(author)}}`);
  }
  bibFields.push(`title = {{${escapeBibtex(title)}}}`);
  bibFields.push(`publisher = {${escapeBibtex(platform)}}`);
  if (version) {
    bibFields.push(`version = {${escapeBibtex(version)}}`);
  }
  if (year) {
    bibFields.push(`year = {${year}}`);
  }
  if (doi) {
    bibFields.push(`doi = {${escapeBibtex(doi)}}`);
  }
  if (url) {
    bibFields.push(`url = {${url}}`);
  }
  if (desc && desc.toLowerCase() !== title.toLowerCase()) {
    const conciseDesc = truncateAtWordBoundary(desc, 160);
    bibFields.push(`note = {${escapeBibtex(conciseDesc)}}`);
  }
  const bibtex = `@misc{${citeKey}, ${bibFields.join(', ')}}`;

  // Deterministic APA 7th-style reference
  const apaParts: string[] = [];
  const titleWithVersion = version ? `${title} (Version ${version})` : title;
  if (author) {
    apaParts.push(`${author}.`);
    apaParts.push(`(${year || 'n.d.'}).`);
    apaParts.push(`${titleWithVersion}.`);
  } else {
    apaParts.push(`${titleWithVersion}.`);
    if (year) {
      apaParts.push(`(${year}).`);
    }
  }
  apaParts.push(`${platform}.`);
  if (url) {
    apaParts.push(url);
  }
  const apa = apaParts.join(' ');

  return { bibtex, apa, doi, url };
}
