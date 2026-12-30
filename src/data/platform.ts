export function isApplePlatform(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent)
  );
}

export function getSearchShortcutHint(): '⌘K' | 'Ctrl+K' {
  return isApplePlatform() ? '⌘K' : 'Ctrl+K';
}
