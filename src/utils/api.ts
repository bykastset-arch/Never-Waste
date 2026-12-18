import type { Language } from '../types';

/**
 * Helper to select localized string cleanly across Russian, Ukrainian, and English.
 */
export function tr(lang: Language, ru: string, uk: string, en: string): string {
  if (lang === 'uk') return uk;
  if (lang === 'en') return en;
  return ru;
}

export function getLocale(lang: Language): string {
  if (lang === 'uk') return 'uk-UA';
  if (lang === 'en') return 'en-US';
  return 'ru-RU';
}

/**
 * Builds API URLs. In web/dev mode uses relative '/api/...'.
 * In standalone Android APK builds, set VITE_API_BASE_URL in GitHub Secrets/env
 * to point to your deployed Express backend server.
 */
export function apiUrl(path: string): string {
  const base = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
  return `${base}${path}`;
}
