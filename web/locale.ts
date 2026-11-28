export const localeLabels = { en: 'English', pl: 'Polski' };
export type Locale = keyof typeof localeLabels;

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && Object.hasOwn(localeLabels, value);
}

export function initialLocale(preferred: readonly string[], saved: string | null): Locale {
  if (isLocale(saved)) return saved;
  for (const tag of preferred) {
    const language = tag.toLowerCase().split('-')[0];
    if (isLocale(language)) return language;
  }
  return 'en';
}
