export const LICENSE_FILTER_ANY = '__licensed__';
export const LICENSE_FILTER_UNSPECIFIED = 'Unspecified';

export const NON_CODE_SCHOLARLY_PLATFORMS = new Set([
  'dataverse',
  'journals',
  'lessons',
  'registries',
  'zenodo',
  'academic-web',
]);

/**
 * Hides the catch-all "Other" language tag on non-code scholarly platforms
 * (datasets, papers, lessons, registries) while preserving real detected languages.
 */
export function getVisibleLanguage(language: string, platformId: string): string {
  if (!language) return '';
  if (language === 'Other' && NON_CODE_SCHOLARLY_PLATFORMS.has(platformId)) {
    return '';
  }
  return language;
}
