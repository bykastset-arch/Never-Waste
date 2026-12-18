import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Check,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS, COPY, STORAGE_LABELS, UNIT_LABELS } from '../i18n';
import type {
  AppSettings,
  FoodCategory,
  FoodUnit,
  ShoppingItem,
  ShoppingList,
  StorageLocation,
} from '../types';
import { formatCurrency } from '../utils/expiration';
import { CategoryIcon } from './CategoryIcon';
import { tr } from '../utils/api';

interface ShoppingViewProps {
  lists: ShoppingList[];
  activeListId: string;
  settings: AppSettings;
  onSelectList: (listId: string) => void;
  onCreateList: (name: string) => void;
  onDeleteList: (listId: string) => void;
  onAddItem: (listId: string, item: Omit<ShoppingItem, 'id' | 'checked' | 'addedByMemberId'>) => void;
  onToggleItem: (listId: string, itemId: string) => void;
  onDeleteItem: (listId: string, itemId: string) => void;
  onTransferBought: (
    listId: string,
    payload: Array<{ item: ShoppingItem; expirationDate: string; storageLocation: StorageLocation }>
  ) => void;
}

export function ShoppingView({
  lists,
  activeListId,
  settings,
  onSelectList,
  onCreateList,
  onDeleteList,
  onAddItem,
  onToggleItem,
  onDeleteItem,
  onTransferBought,
}: ShoppingViewProps) {
  const lang = settings.language;
  const t = COPY[lang].shopping;

  const activeList = lists.find((l) => l.id === activeListId) || lists[0];

  const [newListName, setNewListName] = useState('');
  const [showNewList, setShowNewList] = useState(false);

  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('vegetables');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState<FoodUnit>('pcs');
  const [estimatedCost, setEstimatedCost] = useState('');

  // Transfer bought items modal
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferMeta, setTransferMeta] = useState<
    Record<string, { expirationDate: string; storageLocation: StorageLocation }>
  >({});

  const grouped = useMemo(() => {
    if (!activeList) return [];
    const map = new Map<FoodCategory, ShoppingItem[]>();
    for (const item of activeList.items) {
      const arr = map.get(item.category) || [];
      arr.push(item);
      map.set(item.category, arr);
    }
    return Array.from(map.entries());
  }, [activeList]);

  const boughtItems = activeList?.items.filter((i) => i.checked) || [];
  const totalEstimated = activeList?.items.reduce((acc, i) => acc + (i.estimatedCost || 0), 0) || 0;

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    if (!activeList || !itemName.trim()) return;
    onAddItem(activeList.id, {
      name: itemName.trim(),
      category,
      quantity: Math.max(0.1, Number(quantity) || 1),
      unit,
      estimatedCost: Math.max(0, Number(estimatedCost) || 0),
    });
    setItemName('');
    setQuantity('1');
    setEstimatedCost('');
  };

  const handleCreateList = (e: FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    onCreateList(newListName.trim());
    setNewListName('');
    setShowNewList(false);
  };

  const openTransferModal = () => {
    const initial: Record<string, { expirationDate: string; storageLocation: StorageLocation }> = {};
    for (const it of boughtItems) {
      initial[it.id] = {
        expirationDate: '',
        storageLocation:
          it.category === 'frozen'
            ? 'freezer'
            : it.category === 'grains' || it.category === 'sweets' || it.category === 'other'
              ? 'pantry'
              : 'fridge',
      };
    }
    setTransferMeta(initial);
    setTransferOpen(true);
  };

  const confirmTransfer = () => {
    if (!activeList) return;
    onTransferBought(
      activeList.id,
      boughtItems.map((it) => ({
        item: it,
        expirationDate: transferMeta[it.id]?.expirationDate || '',
        storageLocation: transferMeta[it.id]?.storageLocation || 'fridge',
      }))
    );
    setTransferOpen(false);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header & List Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white">
            {t.title}
          </h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-emerald-100/60">
            <Users size={13} className="text-emerald-500" />
            <span>{t.sharedLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {t.boughtCount}: {boughtItems.length}/{activeList?.items.length || 0}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right mr-2">
            <div className="text-[11px] text-slate-500 dark:text-emerald-100/55">{t.estimatedTotal}</div>
            <div className="font-mono tabular-nums text-lg font-semibold text-[#0D1913] dark:text-white">
              {formatCurrency(totalEstimated, settings.currency)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowNewList((v) => !v)}
            className="min-h-[42px] px-3.5 rounded-xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0C1A14] text-xs font-semibold text-[#0D1913] dark:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus size={15} />
            {t.newList}
          </button>
        </div>
      </div>

      {/* Create New List Inline */}
      {showNewList && (
        <form onSubmit={handleCreateList} className="flex gap-2">
          <input
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder={tr(lang, 'Название списка (напр. Пикник)', 'Назва списку (напр. Пікнік)', 'List name (e.g. Weekend)')}
            className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
          />
          <button
            type="submit"
            className="min-h-[42px] px-4 rounded-xl bg-[#22C55E] text-[#05110B] text-sm font-semibold cursor-pointer"
          >
            {t.addBtn}
          </button>
        </form>
      )}

      {/* List Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {lists.map((list) => (
          <div key={list.id} className="inline-flex items-center shrink-0">
            <button
              type="button"
              onClick={() => onSelectList(list.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap inline-flex items-center gap-2 cursor-pointer ${
                activeList?.id === list.id
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white dark:bg-[#0C1A14] border-black/8 dark:border-white/8 text-slate-600 dark:text-emerald-100/70'
              }`}
            >
              <span>{list.name}</span>
              <span className="font-mono tabular-nums opacity-70">{list.items.length}</span>
            </button>
            {lists.length > 1 && activeList?.id === list.id && (
              <button
                type="button"
                onClick={() => onDeleteList(list.id)}
                aria-label="Delete list"
                className="ml-1 w-8 h-8 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-500 flex items-center justify-center cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}
      </div>

      {/* Add Item Form */}
      <form
        onSubmit={handleAdd}
        className="p-4 rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 grid grid-cols-1 sm:grid-cols-12 gap-2.5"
      >
        <input
          type="text"
          value={itemName}
          onChange={(e) => setItemName(e.target.value)}
          placeholder={t.addPlaceholder}
          className="sm:col-span-4 min-h-[42px] px-3.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as FoodCategory)}
          className="sm:col-span-3 min-h-[42px] px-3 rounded-xl bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white"
        >
          {(Object.keys(CATEGORY_LABELS[lang]) as FoodCategory[]).map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[lang][c]}
            </option>
          ))}
        </select>
        <div className="sm:col-span-2 flex gap-1.5">
          <input
            type="number"
            step="0.1"
            min="0.1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-1/2 min-h-[42px] px-2 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono text-sm text-[#0D1913] dark:text-white"
          />
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as FoodUnit)}
            className="w-1/2 min-h-[42px] px-1.5 rounded-xl bg-black/[0.03] dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-xs text-[#0D1913] dark:text-white"
          >
            {(Object.keys(UNIT_LABELS[lang]) as FoodUnit[]).map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[lang][u]}
              </option>
            ))}
          </select>
        </div>
        <input
          type="number"
          min="0"
          value={estimatedCost}
          onChange={(e) => setEstimatedCost(e.target.value)}
          placeholder={settings.currency}
          className="sm:col-span-1 min-h-[42px] px-2.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 font-mono text-sm text-[#0D1913] dark:text-white"
        />
        <button
          type="submit"
          className="sm:col-span-2 min-h-[42px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus size={16} />
          {t.addBtn}
        </button>
      </form>

      {/* Transfer Bought Banner */}
      {boughtItems.length > 0 && (
        <div className="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm font-medium text-emerald-900 dark:text-emerald-200">
            {tr(
              lang,
              `Отмечено купленных позиций: ${boughtItems.length}`,
              `Позначено куплених позицій: ${boughtItems.length}`,
              `${boughtItems.length} item(s) checked as bought`
            )}
          </div>
          <button
            type="button"
            onClick={openTransferModal}
            className="min-h-[40px] px-4 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            {t.transferBought}
            <ArrowRight size={14} />
          </button>
        </div>
      )}

      {/* Items Grouped by Category */}
      {!activeList || activeList.items.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 p-10 text-center text-sm text-slate-500 dark:text-emerald-100/60">
          {t.emptyList}
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(([cat, listItems]) => (
            <section
              key={cat}
              className="rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 overflow-hidden"
            >
              <div className="px-5 py-3 border-b border-black/6 dark:border-white/8 flex items-center gap-2.5">
                <CategoryIcon category={cat} size={15} containerClass="w-7 h-7 rounded-lg" />
                <h2 className="text-xs font-semibold text-[#0D1913] dark:text-white">
                  {CATEGORY_LABELS[lang][cat]}
                </h2>
                <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-emerald-100/50">
                  {listItems.length}
                </span>
              </div>

              <ul className="divide-y divide-black/6 dark:divide-white/6">
                {listItems.map((it) => (
                  <li
                    key={it.id}
                    className="px-5 py-3.5 flex items-center gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onToggleItem(activeList.id, it.id)}
                      aria-label="Toggle bought"
                      className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        it.checked
                          ? 'bg-[#22C55E] border-[#22C55E] text-[#05110B]'
                          : 'border-slate-300 dark:border-white/25 hover:border-[#22C55E]'
                      }`}
                    >
                      {it.checked && <Check size={14} strokeWidth={2.8} />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-medium truncate ${
                          it.checked
                            ? 'line-through text-slate-400 dark:text-emerald-100/40'
                            : 'text-[#0D1913] dark:text-white'
                        }`}
                      >
                        {it.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-emerald-100/50 flex flex-wrap items-center gap-x-1.5">
                        <span className="font-mono tabular-nums">
                          {it.quantity} {UNIT_LABELS[lang][it.unit]}
                        </span>
                        {it.fromRecipeTitle && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[200px]">{it.fromRecipeTitle}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums text-xs text-slate-600 dark:text-emerald-100/70">
                        {formatCurrency(it.estimatedCost || 0, settings.currency)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(activeList.id, it.id)}
                        aria-label="Delete item"
                        className="w-8 h-8 rounded-lg hover:bg-red-500/15 text-slate-400 hover:text-red-500 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Transfer Bought Items Modal */}
      {transferOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setTransferOpen(false)}
        >
          <div
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 max-h-[88vh] flex flex-col overflow-hidden animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-black/6 dark:border-white/8 flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
                {t.transferModalTitle}
              </h2>
              <button
                type="button"
                onClick={() => setTransferOpen(false)}
                className="w-9 h-9 rounded-xl hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              <p className="text-xs text-slate-500 dark:text-emerald-100/65">{t.transferModalHint}</p>
              {boughtItems.map((it) => (
                <div
                  key={it.id}
                  className="p-3.5 rounded-2xl bg-black/[0.02] dark:bg-white/[0.04] border border-black/8 dark:border-white/8 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-sm font-semibold text-[#0D1913] dark:text-white">
                    <span>{it.name}</span>
                    <span className="font-mono tabular-nums text-xs text-slate-500">
                      {it.quantity} {UNIT_LABELS[lang][it.unit]}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={transferMeta[it.id]?.storageLocation || 'fridge'}
                      onChange={(e) =>
                        setTransferMeta((prev) => ({
                          ...prev,
                          [it.id]: {
                            ...prev[it.id],
                            storageLocation: e.target.value as StorageLocation,
                          },
                        }))
                      }
                      className="min-h-[38px] px-2.5 rounded-xl bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 text-xs text-[#0D1913] dark:text-white"
                    >
                      {(Object.keys(STORAGE_LABELS[lang]) as StorageLocation[]).map((s) => (
                        <option key={s} value={s}>
                          {STORAGE_LABELS[lang][s]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={transferMeta[it.id]?.expirationDate || ''}
                      onChange={(e) =>
                        setTransferMeta((prev) => ({
                          ...prev,
                          [it.id]: {
                            ...prev[it.id],
                            expirationDate: e.target.value,
                          },
                        }))
                      }
                      className="min-h-[38px] px-2.5 rounded-xl bg-white dark:bg-[#11241B] border border-black/10 dark:border-white/10 font-mono text-xs text-[#0D1913] dark:text-white"
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="px-6 py-4 border-t border-black/6 dark:border-white/8 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferOpen(false)}
                className="min-h-[42px] px-4 rounded-xl border border-black/10 dark:border-white/12 text-sm font-medium text-[#0D1913] dark:text-white cursor-pointer"
              >
                {COPY[lang].common.cancel}
              </button>
              <button
                type="button"
                onClick={confirmTransfer}
                className="min-h-[42px] px-5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold cursor-pointer"
              >
                {t.confirmTransfer}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
