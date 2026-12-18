import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CATEGORY_LABELS, COPY, UNIT_LABELS } from '../i18n';
import type { ActivityEvent, AppSettings, FoodCategory } from '../types';
import { formatCurrency } from '../utils/expiration';
import { CategoryIcon } from './CategoryIcon';
import { getLocale, tr } from '../utils/api';

interface StatisticsViewProps {
  events: ActivityEvent[];
  settings: AppSettings;
  onExportCsv: () => void;
}

type Period = 'week' | 'month' | 'year';

export function StatisticsView({ events, settings, onExportCsv }: StatisticsViewProps) {
  const lang = settings.language;
  const t = COPY[lang].stats;
  const [period, setPeriod] = useState<Period>('month');

  const cutoffMs = useMemo(() => {
    const days = period === 'week' ? 7 : period === 'month' ? 30 : 365;
    return Date.now() - days * 24 * 60 * 60 * 1000;
  }, [period]);

  const filteredEvents = useMemo(
    () => events.filter((e) => new Date(e.timestamp).getTime() >= cutoffMs),
    [events, cutoffMs]
  );

  const usedEvents = filteredEvents.filter((e) => e.type === 'used');
  const wastedEvents = filteredEvents.filter((e) => e.type === 'wasted');
  const savedRemindersCount = usedEvents.filter((e) => e.savedViaReminder).length;
  const moneySaved = usedEvents.reduce((acc, e) => acc + (e.cost || 0), 0);
  const moneyWasted = wastedEvents.reduce((acc, e) => acc + (e.cost || 0), 0);

  // Trend chart data
  const trendData = useMemo(() => {
    if (period === 'week') {
      return Array.from({ length: 7 }).map((_, i) => {
        const dt = new Date();
        dt.setDate(dt.getDate() - (6 - i));
        const key = dt.toISOString().slice(0, 10);
        const label = dt.toLocaleDateString(getLocale(lang), {
          day: 'numeric',
          month: 'short',
        });
        const used = usedEvents.filter((e) => e.timestamp.slice(0, 10) === key).length;
        const wasted = wastedEvents.filter((e) => e.timestamp.slice(0, 10) === key).length;
        return { label, used, wasted };
      });
    }
    if (period === 'month') {
      return Array.from({ length: 4 }).map((_, i) => {
        const start = new Date();
        start.setDate(start.getDate() - (4 - i) * 7);
        const end = new Date();
        end.setDate(end.getDate() - (3 - i) * 7);
        const label = tr(lang, `Нед ${i + 1}`, `Тиж ${i + 1}`, `W${i + 1}`);
        const used = usedEvents.filter((e) => {
          const ms = new Date(e.timestamp).getTime();
          return ms >= start.getTime() && ms < end.getTime() + 86400000;
        }).length;
        const wasted = wastedEvents.filter((e) => {
          const ms = new Date(e.timestamp).getTime();
          return ms >= start.getTime() && ms < end.getTime() + 86400000;
        }).length;
        return { label, used, wasted };
      });
    }
    return Array.from({ length: 6 }).map((_, i) => {
      const dt = new Date();
      dt.setMonth(dt.getMonth() - (5 - i));
      const ym = dt.toISOString().slice(0, 7);
      const label = dt.toLocaleDateString(getLocale(lang), { month: 'short' });
      const used = usedEvents.filter((e) => e.timestamp.slice(0, 7) === ym).length;
      const wasted = wastedEvents.filter((e) => e.timestamp.slice(0, 7) === ym).length;
      return { label, used, wasted };
    });
  }, [period, usedEvents, wastedEvents, lang]);

  // Frequently wasted categories
  const wastedByCategory = useMemo(() => {
    const counts = new Map<FoodCategory, number>();
    for (const ev of wastedEvents) {
      counts.set(ev.category, (counts.get(ev.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([cat, count]) => ({ name: CATEGORY_LABELS[lang][cat], count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
  }, [wastedEvents, lang]);

  const sortedHistory = [...filteredEvents].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white">
          {t.title}
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] border border-black/5 dark:border-white/8">
            {(['week', 'month', 'year'] as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  period === p
                    ? 'bg-white dark:bg-[#132920] text-[#0D1913] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-emerald-100/65'
                }`}
              >
                {t[p]}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={onExportCsv}
            className="min-h-[38px] px-3.5 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0C1A14] text-xs font-semibold text-[#0D1913] dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={14} />
            {t.exportCsv}
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.usedItems}</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-semibold text-[#22C55E]">
            {usedEvents.length}
          </div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.wastedItems}</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-semibold text-red-600 dark:text-red-400">
            {wastedEvents.length}
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500 dark:text-emerald-100/50">
            −{formatCurrency(moneyWasted, settings.currency)}
          </div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.moneySaved}</div>
          <div className="mt-2 font-mono tabular-nums text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white truncate">
            {formatCurrency(moneySaved, settings.currency)}
          </div>
        </div>
        <div className="p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
          <div className="text-xs text-slate-500 dark:text-emerald-100/60">{t.savedReminders}</div>
          <div className="mt-2 font-mono tabular-nums text-3xl font-semibold text-amber-600 dark:text-amber-400">
            {savedRemindersCount}
          </div>
        </div>
      </section>

      {/* Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
          <h2 className="font-display text-base font-semibold text-[#0D1913] dark:text-white mb-4">
            {t.trendTitle}
          </h2>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="nwUsedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="nwWasteGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#EF4444" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#64748B', fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  width={26}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C1A14',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '12px',
                    color: '#EEF5F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="used"
                  name={t.usedItems}
                  stroke="#22C55E"
                  strokeWidth={2.5}
                  fill="url(#nwUsedGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="wasted"
                  name={t.wastedItems}
                  stroke="#EF4444"
                  strokeWidth={2}
                  fill="url(#nwWasteGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 p-5 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8">
          <h2 className="font-display text-base font-semibold text-[#0D1913] dark:text-white mb-4">
            {t.spoiledTitle}
          </h2>
          {wastedByCategory.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center text-sm text-slate-500 dark:text-emerald-100/60">
              <p className="font-semibold text-emerald-600 dark:text-emerald-400">{t.noWasteTitle}</p>
              <p className="text-xs mt-1">{t.noWasteDesc}</p>
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wastedByCategory} layout="vertical" margin={{ left: 10 }}>
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={110}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: '#94A3B8', fontSize: 12 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0C1A14',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '12px',
                      color: '#EEF5F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name={t.wastedItems} fill="#F59E0B" radius={[0, 8, 8, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Activity History */}
      <section className="rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 overflow-hidden">
        <div className="px-5 py-4 border-b border-black/6 dark:border-white/8">
          <h2 className="font-display text-base font-semibold text-[#0D1913] dark:text-white">
            {t.historyTitle}
          </h2>
        </div>

        {sortedHistory.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-emerald-100/60">
            {t.noHistory}
          </div>
        ) : (
          <ul className="divide-y divide-black/6 dark:divide-white/6">
            {sortedHistory.slice(0, 20).map((ev) => {
              const typeLabel =
                ev.type === 'used'
                  ? tr(lang, 'Использовано', 'Використано', 'Used')
                  : ev.type === 'wasted'
                    ? tr(lang, 'Выброшено', 'Викинуто', 'Wasted')
                    : tr(lang, 'Куплено', 'Куплено', 'Purchased');
              const tone =
                ev.type === 'used'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : ev.type === 'wasted'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-sky-600 dark:text-sky-400';

              return (
                <li key={ev.id} className="px-5 py-3 flex items-center gap-3">
                  <CategoryIcon category={ev.category} size={15} containerClass="w-8 h-8 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#0D1913] dark:text-white truncate">
                      {ev.itemName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-emerald-100/55 flex flex-wrap items-center gap-x-1.5">
                      <span className={`font-medium ${tone}`}>{typeLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {ev.quantity} {UNIT_LABELS[lang][ev.unit]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{ev.timestamp.slice(0, 10)}</span>
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-xs font-medium text-slate-600 dark:text-emerald-100/70 shrink-0">
                    {formatCurrency(ev.cost || 0, settings.currency)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
