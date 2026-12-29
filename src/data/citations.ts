import { safeHttpUrl } from './safeUrl';
import type { RepoRecord } from '../types/catalog';

const PLATFORM_PREFIX_RE =
  /^(dataverse|zenodo|journal|hf|cran|pypi|npm|sshoc|academic|proghist|gitlab|ssc|sf|rsd|r-universe):/i;
const DOI_URL_RE = /^https?:\/\/(?:dx\.)?doi\.org\/(.+)$/i;
const ZENODO_RECORD_URL_RE = /^https?:\/\/(?:www\.)?zenodo\.org\/records?\/(\d+)(?:[/?#].*)?$/i;
const FORGE_HOST_RE =
  /^(?:www\.)?(?:github\.com|gitlab\.com|codeberg\.org|bitbucket\.org|framagit\.org|git\.sr\.ht|gitea\.com|huggingface\.co|gitlab\.[a-z0-9.-]+|gitea\.[a-z0-9.-]+|git\.[a-z0-9.-]+)$/i;
const FORGE_RESERVED_OWNERS = new Set([
  'explore',
  'topics',
  'orgs',
  'users',
  'projects',
  'groups',
  'search',
  'about',
  'help',
  'public',
  'api',
  'datasets',
  'spaces',
  'models',
]);
const YEAR_RE = /^(\d{4})/;
const MS_PER_DAY = 86_400_000;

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

function extractForgeOwner(url: string): string | null {
  const safe = safeHttpUrl(url);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (!FORGE_HOST_RE.test(host)) return null;
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (host.endsWith('huggingface.co') && segments.length >= 3 && /^(?:datasets|spaces|models)$/i.test(segments[0])) {
      segments.shift();
    }
    if (segments.length < 2) return null;
    const owner = decodeURIComponent(segments[0]).replace(/^~/, '').trim();
    if (!owner || FORGE_RESERVED_OWNERS.has(owner.toLowerCase())) return null;
    return owner;
  } catch {
    return null;
  }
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
    let owner = stripped.slice(0, slashIdx).trim();
    if (owner.includes(':')) {
      owner = owner.slice(owner.lastIndexOf(':') + 1).trim();
    }
    const name = stripped.slice(slashIdx + 1).trim();
    if (owner && name) {
      return { author: owner, title: name, prefix };
    }
  }

  const fallbackTitle = stripped || cleanText(repo.desc).slice(0, 120) || rawName;
  const forgeOwner = extractForgeOwner(repo.url);
  if (forgeOwner) {
    return { author: forgeOwner, title: fallbackTitle, prefix };
  }
  const platformFallback = cleanText(repo.platformNameEn) || null;
  return { author: platformFallback, title: fallbackTitle, prefix };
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
  if (match) return match[1].trim();
  const zenodoMatch = safe.match(ZENODO_RECORD_URL_RE);
  if (zenodoMatch) return `10.5281/zenodo.${zenodoMatch[1]}`;
  return null;
}

function deriveFallbackYear(pushedDays: number, nowMs: number): string | null {
  if (!Number.isFinite(pushedDays) || pushedDays < 0 || pushedDays >= 9999) {
    return null;
  }
  const approxYear = new Date(nowMs - Math.floor(pushedDays) * MS_PER_DAY).getUTCFullYear();
  return Number.isFinite(approxYear) && approxYear >= 1970 ? String(approxYear) : null;
}

export function buildRepoPermalink(fullName: string, origin: string, pathname: string): string {
  return `${origin}${pathname}?repo=${encodeURIComponent(fullName)}`;
}

export function buildEntryCitations(repo: RepoRecord, nowMs: number = Date.now()): EntryCitations {
  const { author, title, prefix } = parseEntryIdentity(repo);
  const url = safeHttpUrl(repo.url);
  const doi = extractDoi(url);
  const yearMatch = repo.createdDate ? repo.createdDate.match(YEAR_RE) : null;
  const year = yearMatch ? yearMatch[1] : deriveFallbackYear(repo.pushedDays, nowMs);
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
    const conciseDesc = desc.length > 160 ? `${desc.slice(0, 157).trimEnd()}...` : desc;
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
