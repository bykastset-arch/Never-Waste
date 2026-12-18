import { createInitialState } from '../data/demoData';
import type { ComputedNotification, NeverWasteState } from '../types';
import { getDaysLeft, getExpirationStatus } from '../utils/expiration';
import { tr } from '../utils/api';

const STORAGE_KEY = 'never_waste_state_v1';

export function loadAppState(): NeverWasteState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialState();
      saveAppState(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<NeverWasteState>;
    const fallback = createInitialState();
    return {
      ...fallback,
      ...parsed,
      settings: {
        ...fallback.settings,
        ...(parsed.settings || {}),
        notifications: {
          ...fallback.settings.notifications,
          ...(parsed.settings?.notifications || {}),
        },
      },
      items: Array.isArray(parsed.items) ? parsed.items : fallback.items,
      shoppingLists: Array.isArray(parsed.shoppingLists) && parsed.shoppingLists.length > 0 ? parsed.shoppingLists : fallback.shoppingLists,
      recipes: Array.isArray(parsed.recipes) ? parsed.recipes : fallback.recipes,
      events: Array.isArray(parsed.events) ? parsed.events : fallback.events,
      members: Array.isArray(parsed.members) && parsed.members.length > 0 ? parsed.members : fallback.members,
      dismissedNotificationIds: Array.isArray(parsed.dismissedNotificationIds) ? parsed.dismissedNotificationIds : [],
    };
  } catch {
    return createInitialState();
  }
}

export function saveAppState(state: NeverWasteState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function generateNotifications(state: NeverWasteState): ComputedNotification[] {
  const { settings, items, shoppingLists, dismissedNotificationIds } = state;
  const lang = settings.language;
  const cfg = settings.notifications;
  const alerts: ComputedNotification[] = [];

  for (const item of items) {
    const status = getExpirationStatus(item.expirationDate, cfg.reminderDaysThreshold);
    const days = getDaysLeft(item.expirationDate);
    if (status === 'expired' && cfg.expired) {
      alerts.push({
        id: `exp-${item.id}-${item.expirationDate}`,
        type: 'expired',
        severity: 'danger',
        targetTab: 'fridge',
        itemId: item.id,
        title: tr(lang, `Просрочено: ${item.name}`, `Прострочено: ${item.name}`, `Expired: ${item.name}`),
        body: tr(
          lang,
          `Срок вышел ${Math.abs(days ?? 0)} дн. назад. Проверьте продукт и обновите запасы.`,
          `Термін вийшов ${Math.abs(days ?? 0)} дн. тому. Перевірте продукт і оновіть запаси.`,
          `Expired ${Math.abs(days ?? 0)}d ago. Check and update inventory.`
        ),
      });
    } else if (status === 'today' && cfg.useToday) {
      alerts.push({
        id: `tod-${item.id}-${item.expirationDate}`,
        type: 'today',
        severity: 'warn',
        targetTab: 'fridge',
        itemId: item.id,
        title: tr(lang, `Использовать сегодня: ${item.name}`, `Використати сьогодні: ${item.name}`, `Use today: ${item.name}`),
        body: tr(
          lang,
          'Сегодня последний день свежести — подберите рецепт в AI-генераторе.',
          'Сьогодні останній день свіжості — підберіть рецепт в AI-генераторі.',
          'Last day of freshness — check AI recipes to use it today.'
        ),
      });
    } else if (status === 'expiring_soon' && cfg.expiringSoon) {
      alerts.push({
        id: `soon-${item.id}-${item.expirationDate}`,
        type: 'expiring_soon',
        severity: 'warn',
        targetTab: 'fridge',
        itemId: item.id,
        title: tr(lang, `Скоро испортится: ${item.name}`, `Скоро зіпсується: ${item.name}`, `Expiring soon: ${item.name}`),
        body: tr(
          lang,
          `Осталось ${days ?? 0} дн. Не забудьте использовать вовремя.`,
          `Залишилось ${days ?? 0} дн. Не забудьте використати вчасно.`,
          `${days ?? 0} day(s) left. Plan a meal soon.`
        ),
      });
    }
  }

  if (cfg.shoppingReminder) {
    const uncheckedTotal = shoppingLists.reduce(
      (acc, l) => acc + l.items.filter((i) => !i.checked).length,
      0
    );
    if (uncheckedTotal > 0) {
      alerts.push({
        id: `shop-rem-${uncheckedTotal}`,
        type: 'shopping',
        severity: 'info',
        targetTab: 'shopping',
        title: tr(
          lang,
          `Незавершённые покупки (${uncheckedTotal})`,
          `Незавершені покупки (${uncheckedTotal})`,
          `Unfinished shopping list (${uncheckedTotal})`
        ),
        body: tr(
          lang,
          'Отметьте купленные позиции и перенесите их в холодильник.',
          'Позначте куплені позиції та перенесіть їх у холодильник.',
          'Check off bought items and move them to your fridge.'
        ),
      });
    }
  }

  if (cfg.fridgeCheckReminder && items.length > 0) {
    alerts.push({
      id: `fridge-check-${new Date().toISOString().slice(0, 10)}`,
      type: 'fridge_check',
      severity: 'info',
      targetTab: 'fridge',
      title: tr(lang, 'Напоминание проверить холодильник', 'Нагадування перевірити холодильник', 'Daily fridge check reminder'),
      body: tr(
        lang,
        `Рекомендуемое время ревизии: ${cfg.fridgeCheckTime}. Всего позиций: ${items.length}.`,
        `Рекомендований час ревізії: ${cfg.fridgeCheckTime}. Усього позицій: ${items.length}.`,
        `Scheduled check time: ${cfg.fridgeCheckTime}. Currently tracking ${items.length} items.`
      ),
    });
  }

  return alerts.filter((a) => !dismissedNotificationIds.includes(a.id));
}

export function exportEventsToCSV(state: NeverWasteState): void {
  const header = ['Date', 'Type', 'Item', 'Category', 'Quantity', 'Unit', 'Cost', 'SavedViaReminder'];
  const rows = state.events.map((e) => [
    e.timestamp.slice(0, 10),
    e.type,
    `"${e.itemName.replace(/"/g, '""')}"`,
    e.category,
    String(e.quantity),
    e.unit,
    String(e.cost),
    e.savedViaReminder ? 'yes' : 'no',
  ]);
  const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `never-waste-stats-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportFullBackupJSON(state: NeverWasteState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `never-waste-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
