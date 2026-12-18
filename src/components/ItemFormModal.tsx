import { useEffect, useState, type FormEvent } from 'react';
import { Trash2, X } from 'lucide-react';
import { CATEGORY_LABELS, COPY, STORAGE_LABELS, UNIT_LABELS } from '../i18n';
import type { FoodCategory, FoodUnit, FridgeItem, Language, StorageLocation } from '../types';
import { getTodayISO } from '../utils/expiration';
import { tr } from '../utils/api';

interface ItemFormModalProps {
  open: boolean;
  editingItem: FridgeItem | null;
  lang: Language;
  currency: 'RUB' | 'UAH' | 'USD' | 'EUR';
  activeMemberId: string;
  onClose: () => void;
  onSave: (item: FridgeItem) => void;
  onDelete?: (itemId: string) => void;
}

export function ItemFormModal({
  open,
  editingItem,
  lang,
  currency,
  activeMemberId,
  onClose,
  onSave,
  onDelete,
}: ItemFormModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('vegetables');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<FoodUnit>('pcs');
  const [purchaseDate, setPurchaseDate] = useState(getTodayISO());
  const [expirationDate, setExpirationDate] = useState('');
  const [storageLocation, setStorageLocation] = useState<StorageLocation>('fridge');
  const [cost, setCost] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingItem) {
      setName(editingItem.name);
      setCategory(editingItem.category);
      setQuantity(String(editingItem.quantity));
      setUnit(editingItem.unit);
      setPurchaseDate(editingItem.purchaseDate);
      setExpirationDate(editingItem.expirationDate);
      setStorageLocation(editingItem.storageLocation);
      setCost(editingItem.cost ? String(editingItem.cost) : '');
      setNotes(editingItem.notes || '');
    } else {
      setName('');
      setCategory('vegetables');
      setQuantity('1');
      setUnit('pcs');
      setPurchaseDate(getTodayISO());
      setExpirationDate('');
      setStorageLocation('fridge');
      setCost('');
      setNotes('');
    }
  }, [open, editingItem]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const now = new Date().toISOString();
    onSave({
      id: editingItem?.id || `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      category,
      quantity: Math.max(0.1, Number(quantity) || 1),
      unit,
      purchaseDate: purchaseDate || getTodayISO(),
      expirationDate,
      storageLocation,
      cost: Math.max(0, Number(cost) || 0),
      notes: notes.trim(),
      addedByMemberId: editingItem?.addedByMemberId || activeMemberId,
      createdAt: editingItem?.createdAt || now,
      updatedAt: now,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 max-h-[92vh] overflow-y-auto animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-[#0C1A14]/95 backdrop-blur-md z-10">
          <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
            {editingItem
              ? tr(lang, 'Редактировать продукт', 'Редагувати продукт', 'Edit item')
              : tr(lang, 'Новый продукт', 'Новий продукт', 'Add new item')}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
              {tr(lang, 'Название продукта *', 'Назва продукту *', 'Product name *')}
            </label>
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr(lang, 'Например: Авокадо Хасс', 'Наприклад: Авокадо Хасс', 'e.g. Hass Avocado')}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, 'Категория', 'Категорія', 'Category')}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FoodCategory)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
              >
                {(Object.keys(CATEGORY_LABELS[lang]) as FoodCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_LABELS[lang][cat]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, 'Место хранения', 'Місце зберігання', 'Storage')}
              </label>
              <select
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value as StorageLocation)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
              >
                {(Object.keys(STORAGE_LABELS[lang]) as StorageLocation[]).map((st) => (
                  <option key={st} value={st}>
                    {STORAGE_LABELS[lang][st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, 'Кол-во', 'К-сть', 'Qty')}
              </label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono tabular-nums text-sm text-[#0D1913] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, 'Ед. изм.', 'Од. вим.', 'Unit')}
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as FoodUnit)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
              >
                {(Object.keys(UNIT_LABELS[lang]) as FoodUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {UNIT_LABELS[lang][u]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, `Цена (${currency})`, `Ціна (${currency})`, `Cost (${currency})`)}
              </label>
              <input
                type="number"
                step="1"
                min="0"
                value={cost}
                onChange={(e) => setCost(e.target.value)}
                placeholder="0"
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono tabular-nums text-sm text-[#0D1913] dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, 'Дата покупки', 'Дата покупки', 'Purchase date')}
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono tabular-nums text-sm text-[#0D1913] dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
                {tr(lang, 'Срок годности', 'Термін придатності', 'Expiration date')}
              </label>
              <input
                type="date"
                value={expirationDate}
                onChange={(e) => setExpirationDate(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono tabular-nums text-sm text-[#0D1913] dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-emerald-100/70 mb-1.5">
              {tr(lang, 'Заметки', 'Нотатки', 'Notes')}
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={tr(
                lang,
                'Например: открыта упаковка, использовать для салата',
                'Наприклад: відкрита упаковка, використати для салату',
                'e.g. opened pack, great for salad'
              )}
              className="w-full p-3 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-between gap-3">
            {editingItem && onDelete ? (
              <button
                type="button"
                onClick={() => {
                  onDelete(editingItem.id);
                  onClose();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 size={15} />
                {tr(lang, 'Удалить', 'Видалити', 'Delete')}
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-xl border border-black/10 dark:border-white/12 text-sm font-medium text-[#0D1913] dark:text-white cursor-pointer"
              >
                {COPY[lang].common.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold cursor-pointer"
              >
                {COPY[lang].common.save}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
