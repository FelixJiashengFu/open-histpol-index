import type { RepoRecord } from '../types/catalog';
import { safeGitCloneUrl, safeInstallCmd } from './safeUrl';

export interface EntryCommand {
  kind: 'git' | 'gh' | 'install';
  cmd: string;
}

/**
 * Clone / install commands offered in the detail drawer. Every command passes the allowlist in
 * safeUrl.ts, so crawled metadata can never put a second shell command on the clipboard.
 */
export function buildEntryCommands(repo: RepoRecord): EntryCommand[] {
  const out: EntryCommand[] = [];
  const install = safeInstallCmd(repo.installCmd);
  if (!repo.isNonGithub) {
    const clone = safeInstallCmd(`git clone https://github.com/${repo.fullName}.git`);
    if (clone) out.push({ kind: 'git', cmd: clone });
    if (/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo.fullName)) {
      out.push({ kind: 'gh', cmd: `gh repo clone ${repo.fullName}` });
    }
    if (install) out.push({ kind: 'install', cmd: install });
  } else if (install) {
    out.push({ kind: 'install', cmd: install });
  } else if (repo.platformId === 'gitlab' && repo.url) {
    const cloneUrl = safeGitCloneUrl(repo.url);
    const clone = cloneUrl ? safeInstallCmd(`git clone ${cloneUrl}`) : '';
    if (clone) out.push({ kind: 'git', cmd: clone });
  }
  return out;
}
