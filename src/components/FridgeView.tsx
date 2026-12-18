import { useMemo, useState } from 'react';
import {
  Check,
  Minus,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  COPY,
  STATUS_LABELS,
  STORAGE_LABELS,
  UNIT_LABELS,
  formatDaysLeft,
} from '../i18n';
import type {
  AppSettings,
  ExpirationStatus,
  FamilyMember,
  FoodCategory,
  FridgeItem,
  StorageLocation,
} from '../types';
import {
  formatCurrency,
  formatShortDate,
  getDaysLeft,
  getExpirationStatus,
  getFreshnessPercent,
  getUrgencyRank,
} from '../utils/expiration';
import { CategoryIcon } from './CategoryIcon';
import { tr } from '../utils/api';

interface FridgeViewProps {
  items: FridgeItem[];
  members: FamilyMember[];
  settings: AppSettings;
  onOpenAdd: () => void;
  onOpenScanner: () => void;
  onEditItem: (item: FridgeItem) => void;
  onDeleteItem: (itemId: string) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onMarkUsed: (item: FridgeItem) => void;
  onMarkWasted: (item: FridgeItem) => void;
}

type SortKey = 'urgency' | 'name' | 'value';

export function FridgeView({
  items,
  members,
  settings,
  onOpenAdd,
  onOpenScanner,
  onEditItem,
  onDeleteItem,
  onUpdateQty,
  onMarkUsed,
  onMarkWasted,
}: FridgeViewProps) {
  const lang = settings.language;
  const t = COPY[lang].fridge;
  const threshold = settings.notifications.reminderDaysThreshold;

  const [mode, setMode] = useState<'inventory' | 'tracker'>('inventory');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FoodCategory | 'all'>('all');
  const [storageFilter, setStorageFilter] = useState<StorageLocation | 'all'>('all');
  const [sortKey, setSortKey] = useState<SortKey>('urgency');

  const memberMap = useMemo(() => {
    const m = new Map<string, FamilyMember>();
    members.forEach((x) => m.set(x.id, x));
    return m;
  }, [members]);

  const enriched = useMemo(() => {
    return items
      .map((item) => ({
        item,
        daysLeft: getDaysLeft(item.expirationDate),
        status: getExpirationStatus(item.expirationDate, threshold),
        freshness: getFreshnessPercent(item.purchaseDate, item.expirationDate),
      }))
      .filter(({ item }) => {
        if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
        if (storageFilter !== 'all' && item.storageLocation !== storageFilter) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            item.name.toLowerCase().includes(q) ||
            item.notes.toLowerCase().includes(q) ||
            CATEGORY_LABELS[lang][item.category].toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortKey === 'name') return a.item.name.localeCompare(b.item.name, lang);
        if (sortKey === 'value') return (b.item.cost || 0) - (a.item.cost || 0);
        const r = getUrgencyRank(a.status) - getUrgencyRank(b.status);
        if (r !== 0) return r;
        return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
      });
  }, [items, categoryFilter, storageFilter, search, sortKey, threshold, lang]);

  const trackerGroups: Array<{
    status: ExpirationStatus;
    tone: string;
    barColor: string;
    items: typeof enriched;
  }> = [
    {
      status: 'expired',
      tone: 'text-red-600 dark:text-red-400',
      barColor: 'bg-red-500',
      items: enriched.filter((e) => e.status === 'expired'),
    },
    {
      status: 'today',
      tone: 'text-amber-600 dark:text-amber-400',
      barColor: 'bg-amber-500',
      items: enriched.filter((e) => e.status === 'today'),
    },
    {
      status: 'expiring_soon',
      tone: 'text-amber-600/90 dark:text-amber-300',
      barColor: 'bg-amber-400',
      items: enriched.filter((e) => e.status === 'expiring_soon'),
    },
    {
      status: 'fresh',
      tone: 'text-emerald-600 dark:text-emerald-400',
      barColor: 'bg-[#22C55E]',
      items: enriched.filter((e) => e.status === 'fresh' || e.status === 'unknown'),
    },
  ];

  const renderItemCard = ({ item, daysLeft, status, freshness }: (typeof enriched)[number]) => {
    const statusText = STATUS_LABELS[lang][status];
    const barClass =
      status === 'expired'
        ? 'bg-red-500'
        : status === 'today' || status === 'expiring_soon'
          ? 'bg-amber-500'
          : status === 'fresh'
            ? 'bg-[#22C55E]'
            : 'bg-slate-400';
    const textTone =
      status === 'expired'
        ? 'text-red-600 dark:text-red-400'
        : status === 'today' || status === 'expiring_soon'
          ? 'text-amber-600 dark:text-amber-400'
          : status === 'fresh'
            ? 'text-emerald-600 dark:text-emerald-400'
            : 'text-slate-500 dark:text-slate-400';
    const member = memberMap.get(item.addedByMemberId);

    return (
      <div
        key={item.id}
        className="rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 p-4 flex flex-col gap-3 hover:border-emerald-500/30 transition-colors"
      >
        <div className="flex items-start gap-3">
          <CategoryIcon category={item.category} />
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0D1913] dark:text-white leading-snug truncate">
                {item.name}
              </h3>
              <span className="font-mono tabular-nums text-xs font-medium text-slate-600 dark:text-emerald-100/75 shrink-0">
                {formatCurrency(item.cost || 0, settings.currency)}
              </span>
            </div>
            <div className="text-xs text-slate-500 dark:text-emerald-100/55 flex flex-wrap items-center gap-x-1.5 mt-0.5">
              <span>{CATEGORY_LABELS[lang][item.category]}</span>
              <span aria-hidden="true">·</span>
              <span>{STORAGE_LABELS[lang][item.storageLocation]}</span>
              {member && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{member.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Expiration progress bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className={`font-medium ${textTone}`}>
              {statusText} · {formatDaysLeft(daysLeft, lang)}
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-emerald-100/50">
              {t.expires}: {formatShortDate(item.expirationDate, lang)}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-black/8 dark:bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full ${barClass} transition-[width] duration-300`}
              style={{ width: `${Math.max(4, freshness)}%` }}
            />
          </div>
        </div>

        {item.notes && (
          <p className="text-xs text-slate-500 dark:text-emerald-100/60 line-clamp-2">
            {item.notes}
          </p>
        )}

        {/* Controls row */}
        <div className="pt-2 border-t border-black/6 dark:border-white/8 flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-black/[0.04] dark:bg-white/[0.06] rounded-xl p-0.5">
            <button
              type="button"
              onClick={() => onUpdateQty(item.id, -1)}
              aria-label="Decrease quantity"
              className="w-8 h-8 rounded-lg hover:bg-black/8 dark:hover:bg-white/10 flex items-center justify-center text-[#0D1913] dark:text-white cursor-pointer"
            >
              <Minus size={14} />
            </button>
            <span className="px-2 font-mono tabular-nums text-xs font-semibold text-[#0D1913] dark:text-white whitespace-nowrap">
              {item.quantity} {UNIT_LABELS[lang][item.unit]}
            </span>
            <button
              type="button"
              onClick={() => onUpdateQty(item.id, 1)}
              aria-label="Increase quantity"
              className="w-8 h-8 rounded-lg hover:bg-black/8 dark:hover:bg-white/10 flex items-center justify-center text-[#0D1913] dark:text-white cursor-pointer"
            >
              <Plus size={14} />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onMarkUsed(item)}
              title={t.used}
              aria-label={t.used}
              className="min-h-[36px] px-2.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            >
              <Check size={14} />
              <span className="hidden sm:inline">{t.used}</span>
            </button>
            <button
              type="button"
              onClick={() => onEditItem(item)}
              title={t.edit}
              aria-label={t.edit}
              className="w-9 h-9 rounded-xl hover:bg-black/6 dark:hover:bg-white/10 text-slate-600 dark:text-emerald-100/70 inline-flex items-center justify-center cursor-pointer"
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              onClick={() => onMarkWasted(item)}
              title={t.wasted}
              aria-label={t.wasted}
              className="w-9 h-9 rounded-xl hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 inline-flex items-center justify-center cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white">
            {t.title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-emerald-100/60 mt-1 font-mono tabular-nums">
            {items.length} {tr(lang, 'продуктов в базе', 'продуктів у базі', 'items stored')}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenScanner}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0C1A14] hover:border-emerald-500/40 text-sm font-medium text-[#0D1913] dark:text-white inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <ScanLine size={16} className="text-emerald-600 dark:text-emerald-400" />
            {t.scanItem}
          </button>
          <button
            type="button"
            onClick={onOpenAdd}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Plus size={17} strokeWidth={2.4} />
            {t.addItem}
          </button>
        </div>
      </div>

      {/* Mode Switch + Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/5 dark:border-white/8">
            <button
              type="button"
              onClick={() => setMode('inventory')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'inventory'
                  ? 'bg-white dark:bg-[#132920] text-[#0D1913] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-emerald-100/65 hover:text-[#0D1913] dark:hover:text-white'
              }`}
            >
              {t.tabInventory}
            </button>
            <button
              type="button"
              onClick={() => setMode('tracker')}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'tracker'
                  ? 'bg-white dark:bg-[#132920] text-[#0D1913] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-emerald-100/65 hover:text-[#0D1913] dark:hover:text-white'
              }`}
            >
              {t.tabTracker}
            </button>
          </div>

          {/* Storage Segmented Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(['all', 'fridge', 'freezer', 'pantry'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStorageFilter(st)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  storageFilter === st
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#0C1A14] border-black/8 dark:border-white/8 text-slate-600 dark:text-emerald-100/65 hover:border-emerald-500/25'
                }`}
              >
                {st === 'all' ? t.allStorage : STORAGE_LABELS[lang][st]}
              </button>
            ))}
          </div>
        </div>

        {/* Search + Category + Sort */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="sm:col-span-6 relative">
            <Search
              size={16}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white placeholder:text-slate-400 dark:placeholder:text-emerald-100/35"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as FoodCategory | 'all')}
            aria-label={t.allCategories}
            className="sm:col-span-3 min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white cursor-pointer"
          >
            <option value="all">{t.allCategories}</option>
            {(Object.keys(CATEGORY_LABELS[lang]) as FoodCategory[]).map((cat) => (
              <option key={cat} value={cat}>
                {CATEGORY_LABELS[lang][cat]}
              </option>
            ))}
          </select>

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Sort"
            className="sm:col-span-3 min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white cursor-pointer"
          >
            <option value="urgency">{t.sortUrgency}</option>
            <option value="name">{t.sortName}</option>
            <option value="value">{t.sortValue}</option>
          </select>
        </div>
      </div>

      {/* Empty State */}
      {enriched.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 p-12 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
            {t.emptyTitle}
          </p>
          <p className="text-sm text-slate-500 dark:text-emerald-100/60 max-w-sm mx-auto">
            {t.emptyDesc}
          </p>
          <button
            type="button"
            onClick={onOpenAdd}
            className="mt-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus size={16} />
            {t.addItem}
          </button>
        </div>
      ) : mode === 'inventory' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {enriched.map((entry) => renderItemCard(entry))}
        </div>
      ) : (
        /* Expiration Tracker Grouped View */
        <div className="space-y-6">
          {trackerGroups.map((group) => (
            <section key={group.status} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${group.barColor}`} />
                  <h2 className={`font-display text-base font-semibold ${group.tone}`}>
                    {STATUS_LABELS[lang][group.status]}
                  </h2>
                  <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-emerald-100/50">
                    {group.items.length}
                  </span>
                </div>
              </div>
              {group.items.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/10 dark:border-white/10 p-4 text-xs text-slate-500 dark:text-emerald-100/45">
                  {tr(lang, 'В этой группе сейчас нет продуктов.', 'У цій групі зараз немає продуктів.', 'No items in this bucket.')}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {group.items.map((entry) => renderItemCard(entry))}
                </div>
              )}
            </section>
          ))}
          {/* Subtle quick delete option reminder */}
          {items.length > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const expired = enriched.filter((e) => e.status === 'expired');
                  expired.forEach((e) => onDeleteItem(e.item.id));
                }}
                disabled={!enriched.some((e) => e.status === 'expired')}
                className="text-xs font-medium text-red-600 dark:text-red-400 disabled:opacity-40 hover:underline cursor-pointer disabled:cursor-not-allowed"
              >
                {tr(lang, 'Удалить все просроченные записи', 'Видалити всі прострочені записи', 'Remove all expired records')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
