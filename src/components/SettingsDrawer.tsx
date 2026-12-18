import { useState, type FormEvent } from 'react';
import {
  Bell,
  Download,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { COPY } from '../i18n';
import type { AppSettings, FamilyMember, NeverWasteState, NotificationSettings } from '../types';
import { tr } from '../utils/api';

interface SettingsDrawerProps {
  open: boolean;
  state: NeverWasteState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateNotifications: (patch: Partial<NotificationSettings>) => void;
  onAddMember: (name: string) => void;
  onRemoveMember: (memberId: string) => void;
  onSelectMember: (member: FamilyMember) => void;
  onExportBackup: () => void;
  onImportBackup: (data: NeverWasteState) => void;
  onRestoreDemo: () => void;
  onClearDemo: () => void;
  onClearAll: () => void;
  onNotifyToast: (msg: string) => void;
}

export function SettingsDrawer({
  open,
  state,
  onClose,
  onUpdateSettings,
  onUpdateNotifications,
  onAddMember,
  onRemoveMember,
  onSelectMember,
  onExportBackup,
  onImportBackup,
  onRestoreDemo,
  onClearDemo,
  onClearAll,
  onNotifyToast,
}: SettingsDrawerProps) {
  const { settings, members, hasDemoData } = state;
  const lang = settings.language;
  const t = COPY[lang].settings;

  const [newMemberName, setNewMemberName] = useState('');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  if (!open) return null;

  const handleAddMember = (e: FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    onAddMember(newMemberName.trim());
    setNewMemberName('');
  };

  const handleRequestPush = async () => {
    if (!('Notification' in window)) {
      onNotifyToast(
        tr(
          lang,
          'Браузер не поддерживает системные уведомления.',
          'Браузер не підтримує системні сповіщення.',
          'System notifications are not supported in this browser.'
        )
      );
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      onUpdateNotifications({ browserNotifications: perm === 'granted' });
      onNotifyToast(
        perm === 'granted'
          ? tr(lang, 'Уведомления включены', 'Сповіщення увімкнено', 'Notifications enabled')
          : tr(lang, 'Доступ к уведомлениям отклонён', 'Доступ до сповіщень відхилено', 'Notifications permission denied')
      );
    } catch {
      onUpdateNotifications({ browserNotifications: false });
    }
  };

  const handleImportFile = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as NeverWasteState;
      if (!parsed || !Array.isArray(parsed.items)) {
        onNotifyToast(
          tr(
            lang,
            'Неверный формат файла резервной копии.',
            'Невірний формат файлу резервної копії.',
            'Invalid backup file.'
          )
        );
        return;
      }
      onImportBackup(parsed);
      onNotifyToast(tr(lang, 'Резервная копия восстановлена.', 'Резервну копію відновлено.', 'Backup restored.'));
    } catch {
      onNotifyToast(tr(lang, 'Не удалось прочитать JSON-файл.', 'Не вдалося прочитати JSON-файл.', 'Failed to read JSON file.'));
    }
  };

  const notifToggles: Array<{ key: keyof NotificationSettings; label: string }> = [
    { key: 'expiringSoon', label: t.expiringSoon },
    { key: 'useToday', label: t.useToday },
    { key: 'expired', label: t.expired },
    { key: 'shoppingReminder', label: t.shoppingReminder },
    { key: 'fridgeCheckReminder', label: t.fridgeCheck },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-md h-full bg-white dark:bg-[#091510] border-l border-black/10 dark:border-white/10 flex flex-col animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between shrink-0">
          <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
            {t.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={COPY[lang].common.close}
            className="w-9 h-9 rounded-xl hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-emerald-100/70 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-7">
          {/* Family Fridge Members */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-[#0D1913] dark:text-white">
              {t.profileSection}
            </h3>
            <div className="space-y-2">
              {members.map((m) => {
                const isActive = m.id === settings.activeMemberId;
                return (
                  <div
                    key={m.id}
                    className={`p-3 rounded-2xl border flex items-center gap-3 transition-colors ${
                      isActive
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/6 dark:border-white/8'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectMember(m)}
                      className="flex items-center gap-3 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className="w-9 h-9 rounded-xl text-xs font-semibold text-[#05110B] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#0D1913] dark:text-white truncate">
                          {m.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-emerald-100/55">
                          {isActive ? t.activeUser : m.role}
                        </div>
                      </div>
                    </button>
                    {members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onRemoveMember(m.id)}
                        aria-label="Remove member"
                        className="w-8 h-8 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <form onSubmit={handleAddMember} className="flex gap-2">
              <input
                type="text"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                placeholder={t.addMemberPlaceholder}
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
              />
              <button
                type="submit"
                className="min-h-[40px] px-3.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <UserPlus size={14} />
                {t.addMember}
              </button>
            </form>
          </section>

          {/* Theme, Language & Currency */}
          <section className="space-y-3 pt-4 border-t border-black/6 dark:border-white/8">
            <h3 className="font-display text-sm font-semibold text-[#0D1913] dark:text-white">
              {t.themeSection}
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'dark' })}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                    : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/8 dark:border-white/8 text-slate-600 dark:text-emerald-100/70'
                }`}
              >
                <Moon size={15} />
                {t.darkTheme}
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ theme: 'light' })}
                className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer ${
                  settings.theme === 'light'
                    ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300'
                    : 'bg-black/[0.02] dark:bg-white/[0.03] border-black/8 dark:border-white/8 text-slate-600 dark:text-emerald-100/70'
                }`}
              >
                <Sun size={15} />
                {t.lightTheme}
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="inline-flex w-full p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] gap-1">
                {([
                  { code: 'ru' as const, label: 'Русский' },
                  { code: 'uk' as const, label: 'Українська' },
                  { code: 'en' as const, label: 'English' },
                ]).map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => onUpdateSettings({ language: l.code })}
                    className={`flex-1 py-2 px-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      settings.language === l.code
                        ? 'bg-white dark:bg-[#132920] text-[#0D1913] dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-emerald-100/60'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <select
                value={settings.currency}
                onChange={(e) =>
                  onUpdateSettings({ currency: e.target.value as 'RUB' | 'UAH' | 'USD' | 'EUR' })
                }
                aria-label={t.currency}
                className="w-full min-h-[40px] px-3 rounded-xl bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-xs font-semibold text-[#0D1913] dark:text-white"
              >
                <option value="RUB">RUB (₽)</option>
                <option value="UAH">UAH (₴)</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
          </section>

          {/* Smart Notifications */}
          <section className="space-y-3 pt-4 border-t border-black/6 dark:border-white/8">
            <h3 className="font-display text-sm font-semibold text-[#0D1913] dark:text-white">
              {t.notificationsSection}
            </h3>

            <div className="space-y-2.5">
              {notifToggles.map(({ key, label }) => {
                const enabled = Boolean(settings.notifications[key]);
                return (
                  <label
                    key={key}
                    className="flex items-center justify-between gap-3 py-1 cursor-pointer"
                  >
                    <span className="text-sm text-slate-700 dark:text-emerald-50/90">{label}</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      onClick={() => onUpdateNotifications({ [key]: !enabled })}
                      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 cursor-pointer ${
                        enabled ? 'bg-[#22C55E]' : 'bg-slate-300 dark:bg-white/15'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow absolute top-0.5 transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </label>
                );
              })}

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500 dark:text-emerald-100/65">
                  {t.thresholdDays}
                </span>
                <select
                  value={settings.notifications.reminderDaysThreshold}
                  onChange={(e) =>
                    onUpdateNotifications({ reminderDaysThreshold: Number(e.target.value) })
                  }
                  className="min-h-[36px] px-2.5 rounded-lg bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 font-mono text-xs text-[#0D1913] dark:text-white"
                >
                  {[1, 2, 3, 5, 7].map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500 dark:text-emerald-100/65 flex items-center gap-1.5">
                  <Bell size={13} />
                  {t.browserPush}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRequestPush()}
                  className="min-h-[34px] px-3 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
                >
                  {settings.notifications.browserNotifications ? t.pushEnabled : t.enablePush}
                </button>
              </div>
            </div>
          </section>

          {/* Data & Backup */}
          <section className="space-y-2.5 pt-4 border-t border-black/6 dark:border-white/8">
            <h3 className="font-display text-sm font-semibold text-[#0D1913] dark:text-white">
              {t.dataSection}
            </h3>
            <p className="text-xs text-slate-500 dark:text-emerald-100/60">{t.offlineNotice}</p>

            <button
              type="button"
              onClick={onExportBackup}
              className="w-full min-h-[42px] px-4 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-white/[0.04] hover:border-emerald-500/35 text-xs font-semibold text-[#0D1913] dark:text-white inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download size={14} />
              {t.exportBackup}
            </button>

            <label className="w-full min-h-[42px] px-4 rounded-xl border border-black/10 dark:border-white/12 bg-black/[0.02] dark:bg-white/[0.04] hover:border-emerald-500/35 text-xs font-semibold text-[#0D1913] dark:text-white inline-flex items-center justify-center gap-2 cursor-pointer">
              <Upload size={14} />
              {t.importBackup}
              <input
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImportFile(f);
                  e.target.value = '';
                }}
              />
            </label>

            {hasDemoData ? (
              <button
                type="button"
                onClick={onClearDemo}
                className="w-full min-h-[42px] px-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Trash2 size={14} />
                {t.clearDemo}
              </button>
            ) : (
              <button
                type="button"
                onClick={onRestoreDemo}
                className="w-full min-h-[42px] px-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw size={14} />
                {t.restoreDemo}
              </button>
            )}

            {!confirmClearAll ? (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="w-full min-h-[40px] px-4 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                {t.clearAll}
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClearAll();
                    setConfirmClearAll(false);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {tr(lang, 'Подтвердить очистку', 'Підтвердити очищення', 'Confirm wipe')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-black/10 dark:border-white/12 text-xs text-[#0D1913] dark:text-white cursor-pointer"
                >
                  {COPY[lang].common.cancel}
                </button>
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
