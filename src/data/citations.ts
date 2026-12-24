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

  const fallbackTitle = stripped || cleanText(repo.desc).slice(0, 120) || rawName;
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
