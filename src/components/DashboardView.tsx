import {
  ArrowRight,
  Check,
  ChefHat,
  Plus,
  Refrigerator,
  ScanLine,
  Snowflake,
  Trash2,
  Warehouse,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ASSETS } from '../assets/map';
import { CATEGORY_LABELS, COPY, STORAGE_LABELS, UNIT_LABELS, formatDaysLeft } from '../i18n';
import type { ActivityEvent, AppSettings, FridgeItem, NavTab, StorageLocation } from '../types';
import {
  computeFridgeHealth,
  formatCurrency,
  getDaysLeft,
  getExpirationStatus,
  getUrgencyRank,
} from '../utils/expiration';
import { CategoryIcon } from './CategoryIcon';
import { ResilientImage } from './ResilientImage';
import { getLocale, tr } from '../utils/api';

interface DashboardViewProps {
  items: FridgeItem[];
  events: ActivityEvent[];
  settings: AppSettings;
  onNavigate: (tab: NavTab) => void;
  onOpenAdd: () => void;
  onOpenScanner: () => void;
  onMarkUsed: (item: FridgeItem) => void;
  onMarkWasted: (item: FridgeItem) => void;
}

export function DashboardView({
  items,
  events,
  settings,
  onNavigate,
  onOpenAdd,
  onOpenScanner,
  onMarkUsed,
  onMarkWasted,
}: DashboardViewProps) {
  const lang = settings.language;
  const t = COPY[lang].dashboard;
  const threshold = settings.notifications.reminderDaysThreshold;

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? t.greetingMorning : hour < 18 ? t.greetingDay : t.greetingEvening;

  const enriched = items.map((item) => ({
    item,
    daysLeft: getDaysLeft(item.expirationDate),
    status: getExpirationStatus(item.expirationDate, threshold),
  }));

  const expiredCount = enriched.filter((e) => e.status === 'expired').length;
  const soonCount = enriched.filter((e) => e.status === 'expiring_soon' || e.status === 'today').length;
  const totalValue = items.reduce((acc, i) => acc + (i.cost || 0), 0);
  const health = computeFridgeHealth(items, threshold);

  const healthLabel =
    health >= 78 ? t.healthOptimal : health >= 50 ? t.healthAttention : t.healthCritical;
  const healthStroke =
    health >= 78 ? '#22C55E' : health >= 50 ? '#F59E0B' : '#EF4444';

  const useFirstList = enriched
    .filter((e) => e.status === 'expired' || e.status === 'today' || e.status === 'expiring_soon')
    .sort((a, b) => {
      const rankDiff = getUrgencyRank(a.status) - getUrgencyRank(b.status);
      if (rankDiff !== 0) return rankDiff;
      return (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
    })
    .slice(0, 5);

  // Storage breakdown
  const storageCounts: Record<StorageLocation, number> = {
    fridge: 0,
    freezer: 0,
    pantry: 0,
  };
  for (const item of items) {
    storageCounts[item.storageLocation] += 1;
  }

  // Last 7 days bar chart data
  const chartData = Array.from({ length: 7 }).map((_, idx) => {
    const dt = new Date();
    dt.setDate(dt.getDate() - (6 - idx));
    const key = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString(getLocale(lang), { weekday: 'short' });
    let used = 0;
    let wasted = 0;
    for (const ev of events) {
      if (ev.timestamp.slice(0, 10) === key) {
        if (ev.type === 'used') used += 1;
        if (ev.type === 'wasted') wasted += 1;
      }
    }
    return { day: label, used, wasted };
  });

  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (health / 100) * ringCircumference;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Hero Banner with Fridge Health Ring */}
      <section className="relative overflow-hidden rounded-3xl border border-black/8 dark:border-white/10 bg-[#0C1A14]">
        <div className="absolute inset-0">
          <ResilientImage
            src={ASSETS.heroFridge}
            alt="Never Waste smart refrigerator"
            className="w-full h-full object-cover object-center opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#06100C]/95 via-[#07130E]/82 to-[#07130E]/55" />
        </div>

        <div className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-xl">
            <p className="text-xs font-medium text-emerald-400">
              {t.subtitle}
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-semibold text-white tracking-tight text-balance">
              {greeting}, {settings.userName}
            </h1>
            <p className="text-sm text-emerald-100/80 max-w-md">
              {expiredCount > 0
                ? tr(
                    lang,
                    `Проверьте ${expiredCount} просроч. поз. и ${soonCount} скоро портящихся продуктов.`,
                    `Перевірте ${expiredCount} простроч. поз. і ${soonCount} продуктів, що скоро зіпсуються.`,
                    `Check ${expiredCount} expired and ${soonCount} expiring item(s).`
                  )
                : soonCount > 0
                  ? tr(
                      lang,
                      `${soonCount} поз. требуют внимания в ближайшие дни.`,
                      `${soonCount} поз. потребують уваги найближчими днями.`,
                      `${soonCount} item(s) need attention soon.`
                    )
                  : tr(
                      lang,
                      'Все запасы в отличном состоянии. Отличный контроль!',
                      'Усі запаси в чудовому стані. Відмінний контроль!',
                      'All inventory looks fresh and well organized.'
                    )}
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={onOpenAdd}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus size={17} strokeWidth={2.4} />
                {t.quickAdd}
              </button>
              <button
                type="button"
                onClick={onOpenScanner}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white/12 hover:bg-white/20 text-white border border-white/15 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm"
              >
                <ScanLine size={16} />
                {t.aiScanner}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('recipes')}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-white/8 hover:bg-white/15 text-emerald-200 border border-white/10 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer backdrop-blur-sm"
              >
                <ChefHat size={16} />
                {t.aiRecipes}
              </button>
            </div>
          </div>

          {/* Radial Fridge Health Indicator */}
          <div className="flex items-center gap-5 bg-[#08150F]/80 backdrop-blur-md border border-white/10 rounded-2xl p-4 sm:p-5 self-start lg:self-center shrink-0">
            <div className="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="8"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke={healthStroke}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-mono tabular-nums text-xl font-semibold text-white">
                  {health}%
                </span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-xs text-emerald-100/70">{t.fridgeHealth}</div>
              <div className="font-display text-lg font-semibold text-white">{healthLabel}</div>
              <div className="text-xs text-emerald-100/60 font-mono tabular-nums">
                {items.length} {tr(lang, 'поз. дома', 'поз. вдома', 'tracked')}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4-Column KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('fridge')}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 hover:border-emerald-500/40 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.totalItems}</div>
          <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white">
            {items.length}
          </div>
          <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
            {storageCounts.fridge} {STORAGE_LABELS[lang].fridge.toLowerCase()}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fridge')}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 hover:border-amber-500/40 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.expiringSoon}</div>
          <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-amber-600 dark:text-amber-400">
            {soonCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-emerald-100/50">
            ≤ {threshold} {tr(lang, 'дн.', 'дн.', 'days')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fridge')}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 hover:border-red-500/40 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.expired}</div>
          <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-red-600 dark:text-red-400">
            {expiredCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-emerald-100/50">
            {expiredCount > 0
              ? tr(lang, 'Требуют ревизии', 'Потребують ревізії', 'Review needed')
              : tr(lang, 'Нет просрочки', 'Немає прострочки', 'All clear')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('stats')}
          className="text-left p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 hover:border-emerald-500/40 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.inventoryValue}</div>
          <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white truncate">
            {formatCurrency(totalValue, settings.currency)}
          </div>
          <div className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
            {tr(lang, 'Оценка запасов', 'Оцінка запасів', 'Estimated value')}
          </div>
        </button>
      </section>

      {/* Main Split: Use First Priority + Analytics */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Use First Queue */}
        <div className="xl:col-span-7 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 flex flex-col">
          <div className="px-5 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between gap-4">
            <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
              {t.useFirst}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('fridge')}
              className="text-xs font-medium text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.viewAll}
              <ArrowRight size={14} />
            </button>
          </div>

          {useFirstList.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-emerald-100/60 flex-1 flex flex-col items-center justify-center gap-2">
              <Check size={24} className="text-emerald-500" />
              <span>{t.useFirstEmpty}</span>
            </div>
          ) : (
            <ul className="divide-y divide-black/6 dark:divide-white/6 flex-1">
              {useFirstList.map(({ item, daysLeft, status }) => {
                const statusColor =
                  status === 'expired'
                    ? 'text-red-600 dark:text-red-400'
                    : status === 'today'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-amber-600/90 dark:text-amber-300';
                return (
                  <li
                    key={item.id}
                    className="px-5 py-3.5 flex items-center gap-3.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <CategoryIcon category={item.category} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#0D1913] dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-emerald-100/55 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-0.5">
                        <span>{CATEGORY_LABELS[lang][item.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {item.quantity} {UNIT_LABELS[lang][item.unit]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${statusColor}`}>
                          {formatDaysLeft(daysLeft, lang)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onMarkUsed(item)}
                        title={t.markUsed}
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Check size={14} />
                        <span className="hidden sm:inline">{t.markUsed}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkWasted(item)}
                        title={t.markWasted}
                        aria-label={t.markWasted}
                        className="min-h-[38px] min-w-[38px] rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Column: 7-Day Balance + Storage Split */}
        <div className="xl:col-span-5 flex flex-col gap-5">
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 flex-1 flex flex-col">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-semibold text-[#0D1913] dark:text-white">
                {t.weeklyBalance}
              </h2>
              <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-emerald-100/60">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#22C55E]" />
                  {t.used}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#EF4444]" />
                  {t.wasted}
                </span>
              </div>
            </div>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} barGap={4}>
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#64748B', fontSize: 12 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    width={24}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(34,197,94,0.08)' }}
                    contentStyle={{
                      backgroundColor: '#0C1A14',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      color: '#EEF5F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="used" name={t.used} fill="#22C55E" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="wasted" name={t.wasted} fill="#EF4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Storage Locations */}
          <div className="p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
            <h2 className="font-display text-base font-semibold text-[#0D1913] dark:text-white mb-3.5">
              {t.storageBreakdown}
            </h2>
            <div className="grid grid-cols-3 gap-3">
              {([
                { key: 'fridge' as StorageLocation, Icon: Refrigerator },
                { key: 'freezer' as StorageLocation, Icon: Snowflake },
                { key: 'pantry' as StorageLocation, Icon: Warehouse },
              ]).map(({ key, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => onNavigate('fridge')}
                  className="p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-emerald-500/10 border border-black/5 dark:border-white/6 transition-colors text-left cursor-pointer"
                >
                  <Icon size={17} className="text-emerald-600 dark:text-emerald-400" />
                  <div className="mt-2 font-mono tabular-nums text-lg font-semibold text-[#0D1913] dark:text-white">
                    {storageCounts[key]}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-emerald-100/60 truncate">
                    {STORAGE_LABELS[lang][key]}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
