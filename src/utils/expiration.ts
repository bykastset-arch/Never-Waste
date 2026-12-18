import type { ExpirationStatus, FridgeItem } from '../types';

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(offsetDays: number, baseDateStr?: string): string {
  const base = baseDateStr ? parseLocalDate(baseDateStr) : getLocalMidnight(new Date());
  base.setDate(base.getDate() + offsetDays);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMidnight(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function parseLocalDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getDaysLeft(expirationDate: string): number | null {
  if (!expirationDate || !/^\d{4}-\d{2}-\d{2}$/.test(expirationDate)) {
    return null;
  }
  const today = getLocalMidnight(new Date());
  const target = parseLocalDate(expirationDate);
  const diffMs = target.getTime() - today.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function getExpirationStatus(expirationDate: string, soonThreshold = 3): ExpirationStatus {
  const days = getDaysLeft(expirationDate);
  if (days === null) return 'unknown';
  if (days < 0) return 'expired';
  if (days === 0) return 'today';
  if (days <= soonThreshold) return 'expiring_soon';
  return 'fresh';
}

export function getFreshnessPercent(purchaseDate: string, expirationDate: string): number {
  const daysLeft = getDaysLeft(expirationDate);
  if (daysLeft === null) return 65;
  if (daysLeft < 0) return 0;
  if (daysLeft === 0) return 8;
  const start = purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ? parseLocalDate(purchaseDate) : null;
  const end = parseLocalDate(expirationDate);
  if (!start || end <= start) {
    return Math.min(100, Math.max(15, daysLeft * 15));
  }
  const total = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
  return Math.min(100, Math.max(6, Math.round((daysLeft / total) * 100)));
}

export function getUrgencyRank(status: ExpirationStatus): number {
  switch (status) {
    case 'expired':
      return 0;
    case 'today':
      return 1;
    case 'expiring_soon':
      return 2;
    case 'fresh':
      return 3;
    case 'unknown':
    default:
      return 4;
  }
}

export function computeFridgeHealth(items: FridgeItem[], soonThreshold = 3): number {
  if (items.length === 0) return 100;
  let score = 0;
  for (const item of items) {
    const status = getExpirationStatus(item.expirationDate, soonThreshold);
    if (status === 'fresh') score += 100;
    else if (status === 'unknown') score += 85;
    else if (status === 'expiring_soon') score += 62;
    else if (status === 'today') score += 35;
    else score += 0;
  }
  return Math.round(score / items.length);
}

export function formatShortDate(dateStr: string, lang: 'ru' | 'uk' | 'en'): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '—';
  const d = parseLocalDate(dateStr);
  const locale = lang === 'uk' ? 'uk-UA' : lang === 'en' ? 'en-US' : 'ru-RU';
  return d.toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
  });
}

export function formatCurrency(amount: number, currency: 'RUB' | 'UAH' | 'USD' | 'EUR'): string {
  const symbol = currency === 'RUB' ? '₽' : currency === 'UAH' ? '₴' : currency === 'EUR' ? '€' : '$';
  const rounded = Math.round(amount);
  const formatted = rounded.toLocaleString(currency === 'UAH' ? 'uk-UA' : 'ru-RU');
  return currency === 'RUB' || currency === 'UAH' ? `${formatted} ${symbol}` : `${symbol}${formatted}`;
}
