import { AlertTriangle, Bell, Check, Clock, ShoppingBag, X } from 'lucide-react';
import { COPY } from '../i18n';
import type { ComputedNotification, Language, NavTab } from '../types';

interface NotificationsDrawerProps {
  open: boolean;
  lang: Language;
  notifications: ComputedNotification[];
  hasDismissed: boolean;
  onClose: () => void;
  onDismiss: (id: string) => void;
  onRestoreAll: () => void;
  onOpenTab: (tab: NavTab) => void;
}

export function NotificationsDrawer({
  open,
  lang,
  notifications,
  hasDismissed,
  onClose,
  onDismiss,
  onRestoreAll,
  onOpenTab,
}: NotificationsDrawerProps) {
  if (!open) return null;
  const t = COPY[lang].common;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-sm h-full bg-white dark:bg-[#091510] border-l border-black/10 dark:border-white/10 flex flex-col animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell size={17} className="text-emerald-500" />
            <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
              {t.notifications}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="w-9 h-9 rounded-xl hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {notifications.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-emerald-100/60 space-y-2">
              <Check size={24} className="mx-auto text-emerald-500" />
              <p>{t.noNotifications}</p>
            </div>
          ) : (
            notifications.map((n) => {
              const Icon =
                n.severity === 'danger'
                  ? AlertTriangle
                  : n.type === 'shopping'
                    ? ShoppingBag
                    : Clock;
              const tone =
                n.severity === 'danger'
                  ? 'text-red-500 bg-red-500/12'
                  : n.severity === 'warn'
                    ? 'text-amber-500 bg-amber-500/12'
                    : 'text-emerald-500 bg-emerald-500/12';

              return (
                <div
                  key={n.id}
                  className="p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 flex items-start gap-3"
                >
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${tone}`}>
                    <Icon size={16} />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenTab(n.targetTab);
                      onClose();
                    }}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-[#0D1913] dark:text-white leading-snug">
                      {n.title}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-emerald-100/65 mt-0.5 leading-relaxed">
                      {n.body}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDismiss(n.id)}
                    aria-label="Dismiss"
                    className="w-7 h-7 rounded-lg hover:bg-black/8 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 shrink-0 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {hasDismissed && (
          <div className="p-4 border-t border-black/6 dark:border-white/8">
            <button
              type="button"
              onClick={onRestoreAll}
              className="w-full min-h-[40px] rounded-xl border border-black/10 dark:border-white/12 text-xs font-semibold text-[#0D1913] dark:text-white cursor-pointer"
            >
              {t.clearDismissed}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
