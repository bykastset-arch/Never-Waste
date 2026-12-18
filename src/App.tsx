import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bell,
  ChefHat,
  Home,
  Leaf,
  Refrigerator,
  ScanLine,
  Settings,
  ShoppingCart,
  WifiOff,
} from 'lucide-react';
import { AIScannerModal } from './components/AIScannerModal';
import { DashboardView } from './components/DashboardView';
import { FridgeView } from './components/FridgeView';
import { ItemFormModal } from './components/ItemFormModal';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { RecipesView } from './components/RecipesView';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ShoppingView } from './components/ShoppingView';
import { StatisticsView } from './components/StatisticsView';
import { createDemoEvents, createDemoItems, createDemoRecipes, createDemoShoppingLists, createInitialState } from './data/demoData';
import { COPY } from './i18n';
import {
  exportEventsToCSV,
  exportFullBackupJSON,
  generateNotifications,
  loadAppState,
  saveAppState,
} from './store/storage';
import type {
  ActivityEvent,
  AppSettings,
  FamilyMember,
  FridgeItem,
  NavTab,
  NeverWasteState,
  NotificationSettings,
  Recipe,
  RecipeIngredientMissing,
  ShoppingItem,
  StorageLocation,
} from './types';
import { getExpirationStatus, getTodayISO } from './utils/expiration';
import { tr } from './utils/api';

const MEMBER_COLORS = ['#22C55E', '#38BDF8', '#F59E0B', '#A78BFA', '#FB7185', '#2DD4BF'];

export default function App() {
  const [state, setState] = useState<NeverWasteState>(() => loadAppState());
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Modals & Drawers
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<FridgeItem | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const lang = state.settings.language;
  const navCopy = COPY[lang].nav;

  // Sync dark/light class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = state.settings.language;
  }, [state.settings.theme, state.settings.language]);

  // Persist every state change to localStorage
  useEffect(() => {
    saveAppState(state);
  }, [state]);

  // Track online/offline connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const notifications = useMemo(() => generateNotifications(state), [state]);

  const activeMember =
    state.members.find((m) => m.id === state.settings.activeMemberId) || state.members[0];

  // Inventory actions
  const handleSaveItem = (item: FridgeItem) => {
    setState((prev) => {
      const exists = prev.items.some((i) => i.id === item.id);
      const nextItems = exists
        ? prev.items.map((i) => (i.id === item.id ? item : i))
        : [item, ...prev.items];
      const nextEvents: ActivityEvent[] = exists
        ? prev.events
        : [
            {
              id: `ev-${Date.now()}`,
              type: 'purchased',
              itemName: item.name,
              category: item.category,
              quantity: item.quantity,
              unit: item.unit,
              cost: item.cost,
              memberId: prev.settings.activeMemberId,
              timestamp: new Date().toISOString(),
            },
            ...prev.events,
          ];
      return { ...prev, items: nextItems, events: nextEvents };
    });
    showToast(tr(lang, `Сохранено: ${item.name}`, `Збережено: ${item.name}`, `Saved: ${item.name}`));
  };

  const handleSaveScannedItems = (newItems: FridgeItem[]) => {
    if (newItems.length === 0) return;
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      items: [...newItems, ...prev.items],
      events: [
        ...newItems.map((item, idx) => ({
          id: `ev-scan-${Date.now()}-${idx}`,
          type: 'purchased' as const,
          itemName: item.name,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          cost: item.cost,
          memberId: prev.settings.activeMemberId,
          timestamp: now,
        })),
        ...prev.events,
      ],
    }));
    showToast(
      tr(
        lang,
        `Добавлено продуктов: ${newItems.length}`,
        `Додано продуктів: ${newItems.length}`,
        `Added ${newItems.length} item(s)`
      )
    );
  };

  const handleDeleteItem = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
    }));
  };

  const handleUpdateQty = (itemId: string, delta: number) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const step = item.unit === 'g' || item.unit === 'ml' ? 50 : 1;
        const nextQty = Math.max(0.1, Number((item.quantity + delta * step).toFixed(1)));
        return { ...item, quantity: nextQty, updatedAt: new Date().toISOString() };
      }),
    }));
  };

  const handleMarkUsed = (item: FridgeItem) => {
    const status = getExpirationStatus(
      item.expirationDate,
      state.settings.notifications.reminderDaysThreshold
    );
    const savedViaReminder = status === 'today' || status === 'expiring_soon';
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== item.id),
      events: [
        {
          id: `ev-used-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type: 'used',
          itemName: item.name,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          cost: item.cost,
          savedViaReminder,
          memberId: prev.settings.activeMemberId,
          timestamp: new Date().toISOString(),
        },
        ...prev.events,
      ],
    }));
    showToast(
      tr(
        lang,
        savedViaReminder ? `Спасено: ${item.name}` : `Использовано: ${item.name}`,
        savedViaReminder ? `Врятовано: ${item.name}` : `Використано: ${item.name}`,
        `Marked used: ${item.name}`
      )
    );
  };

  const handleMarkWasted = (item: FridgeItem) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== item.id),
      events: [
        {
          id: `ev-waste-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          type: 'wasted',
          itemName: item.name,
          category: item.category,
          quantity: item.quantity,
          unit: item.unit,
          cost: item.cost,
          memberId: prev.settings.activeMemberId,
          timestamp: new Date().toISOString(),
        },
        ...prev.events,
      ],
    }));
    showToast(tr(lang, `Списано: ${item.name}`, `Списано: ${item.name}`, `Discarded: ${item.name}`));
  };

  // Recipe actions
  const handleAddGeneratedRecipes = (newRecipes: Recipe[]) => {
    setState((prev) => ({ ...prev, recipes: [...newRecipes, ...prev.recipes] }));
    showToast(
      tr(
        lang,
        `Сгенерировано рецептов: ${newRecipes.length}`,
        `Згенеровано рецептів: ${newRecipes.length}`,
        `Generated ${newRecipes.length} recipe(s)`
      )
    );
  };

  const handleToggleFavorite = (recipeId: string) => {
    setState((prev) => ({
      ...prev,
      recipes: prev.recipes.map((r) =>
        r.id === recipeId ? { ...r, isFavorite: !r.isFavorite } : r
      ),
    }));
  };

  const handleAddMissingToShopping = (missing: RecipeIngredientMissing[], recipeTitle: string) => {
    if (missing.length === 0) return;
    setState((prev) => {
      const targetId = prev.activeShoppingListId || prev.shoppingLists[0]?.id;
      const newItems: ShoppingItem[] = missing.map((m, idx) => ({
        id: `shop-rec-${Date.now()}-${idx}`,
        name: m.name,
        category: m.category,
        quantity: m.quantity || 1,
        unit: m.unit || 'pcs',
        estimatedCost: m.estimatedPrice || 0,
        checked: false,
        fromRecipeTitle: recipeTitle,
        addedByMemberId: prev.settings.activeMemberId,
      }));
      return {
        ...prev,
        shoppingLists: prev.shoppingLists.map((list) =>
          list.id === targetId ? { ...list, items: [...newItems, ...list.items] } : list
        ),
      };
    });
    showToast(
      tr(
        lang,
        `Добавлено в покупки: ${missing.length}`,
        `Додано в покупки: ${missing.length}`,
        `Added ${missing.length} missing item(s)`
      )
    );
  };

  const handleCookRecipe = (recipe: Recipe) => {
    const ownedNames = recipe.ownedIngredients.map((o) => o.name.toLowerCase());
    setState((prev) => {
      const matched = prev.items.filter((it) =>
        ownedNames.some((n) => it.name.toLowerCase().includes(n) || n.includes(it.name.toLowerCase()))
      );
      const matchedIds = new Set(matched.map((m) => m.id));
      const now = new Date().toISOString();
      const newEvents: ActivityEvent[] = matched.map((m, idx) => ({
        id: `ev-cook-${Date.now()}-${idx}`,
        type: 'used',
        itemName: m.name,
        category: m.category,
        quantity: m.quantity,
        unit: m.unit,
        cost: m.cost,
        savedViaReminder:
          getExpirationStatus(m.expirationDate, prev.settings.notifications.reminderDaysThreshold) !==
          'fresh',
        memberId: prev.settings.activeMemberId,
        timestamp: now,
      }));
      return {
        ...prev,
        items: prev.items.filter((it) => !matchedIds.has(it.id)),
        events: [...newEvents, ...prev.events],
      };
    });
    showToast(COPY[lang].recipes.cookedToast);
  };

  // Shopping list actions
  const handleCreateList = (name: string) => {
    const id = `list-${Date.now()}`;
    setState((prev) => ({
      ...prev,
      activeShoppingListId: id,
      shoppingLists: [
        ...prev.shoppingLists,
        { id, name, isShared: true, items: [], createdAt: new Date().toISOString() },
      ],
    }));
  };

  const handleDeleteList = (listId: string) => {
    setState((prev) => {
      if (prev.shoppingLists.length <= 1) return prev;
      const next = prev.shoppingLists.filter((l) => l.id !== listId);
      return {
        ...prev,
        shoppingLists: next,
        activeShoppingListId:
          prev.activeShoppingListId === listId ? next[0].id : prev.activeShoppingListId,
      };
    });
  };

  const handleAddShoppingItem = (
    listId: string,
    item: Omit<ShoppingItem, 'id' | 'checked' | 'addedByMemberId'>
  ) => {
    setState((prev) => ({
      ...prev,
      shoppingLists: prev.shoppingLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              items: [
                {
                  ...item,
                  id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                  checked: false,
                  addedByMemberId: prev.settings.activeMemberId,
                },
                ...list.items,
              ],
            }
          : list
      ),
    }));
  };

  const handleToggleShoppingItem = (listId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      shoppingLists: prev.shoppingLists.map((list) =>
        list.id === listId
          ? {
              ...list,
              items: list.items.map((it) =>
                it.id === itemId ? { ...it, checked: !it.checked } : it
              ),
            }
          : list
      ),
    }));
  };

  const handleDeleteShoppingItem = (listId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      shoppingLists: prev.shoppingLists.map((list) =>
        list.id === listId
          ? { ...list, items: list.items.filter((it) => it.id !== itemId) }
          : list
      ),
    }));
  };

  const handleTransferBought = (
    listId: string,
    payload: Array<{ item: ShoppingItem; expirationDate: string; storageLocation: StorageLocation }>
  ) => {
    if (payload.length === 0) return;
    const now = new Date().toISOString();
    const today = getTodayISO();
    const transferredIds = new Set(payload.map((p) => p.item.id));
    const newFridgeItems: FridgeItem[] = payload.map((p, idx) => ({
      id: `item-tr-${Date.now()}-${idx}`,
      name: p.item.name,
      category: p.item.category,
      quantity: p.item.quantity,
      unit: p.item.unit,
      purchaseDate: today,
      expirationDate: p.expirationDate || '',
      storageLocation: p.storageLocation,
      cost: p.item.estimatedCost || 0,
      notes: p.item.fromRecipeTitle ? `Recipe: ${p.item.fromRecipeTitle}` : '',
      addedByMemberId: state.settings.activeMemberId,
      createdAt: now,
      updatedAt: now,
    }));

    setState((prev) => ({
      ...prev,
      items: [...newFridgeItems, ...prev.items],
      shoppingLists: prev.shoppingLists.map((list) =>
        list.id === listId
          ? { ...list, items: list.items.filter((it) => !transferredIds.has(it.id)) }
          : list
      ),
      events: [
        ...newFridgeItems.map((it, idx) => ({
          id: `ev-tr-${Date.now()}-${idx}`,
          type: 'purchased' as const,
          itemName: it.name,
          category: it.category,
          quantity: it.quantity,
          unit: it.unit,
          cost: it.cost,
          memberId: prev.settings.activeMemberId,
          timestamp: now,
        })),
        ...prev.events,
      ],
    }));

    showToast(
      tr(
        lang,
        `Перенесено в холодильник: ${newFridgeItems.length}`,
        `Перенесено в холодильник: ${newFridgeItems.length}`,
        `Moved ${newFridgeItems.length} item(s) to Fridge`
      )
    );
  };

  // Settings & Family actions
  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
  };

  const handleUpdateNotifications = (patch: Partial<NotificationSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        notifications: { ...prev.settings.notifications, ...patch },
      },
    }));
  };

  const handleAddMember = (name: string) => {
    const color = MEMBER_COLORS[state.members.length % MEMBER_COLORS.length];
    const initials = name.slice(0, 2).toUpperCase();
    const member: FamilyMember = {
      id: `member-${Date.now()}`,
      name,
      role: tr(lang, 'Семья', 'Родина', 'Family'),
      color,
      initials,
    };
    setState((prev) => ({ ...prev, members: [...prev.members, member] }));
  };

  const handleRemoveMember = (memberId: string) => {
    setState((prev) => {
      if (prev.members.length <= 1) return prev;
      const next = prev.members.filter((m) => m.id !== memberId);
      const nextActive =
        prev.settings.activeMemberId === memberId ? next[0] : prev.members.find((m) => m.id === prev.settings.activeMemberId) || next[0];
      return {
        ...prev,
        members: next,
        settings: {
          ...prev.settings,
          activeMemberId: nextActive.id,
          userName: nextActive.name,
        },
      };
    });
  };

  const handleSelectMember = (member: FamilyMember) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        activeMemberId: member.id,
        userName: member.name,
      },
    }));
  };

  const handleClearDemo = () => {
    setState((prev) => ({
      ...prev,
      hasDemoData: false,
      items: prev.items.filter((i) => !i.id.startsWith('demo-')),
      recipes: prev.recipes.filter((r) => !r.id.startsWith('demo-rec-')),
      events: prev.events.filter((e) => !e.id.startsWith('ev-')),
    }));
    showToast(tr(lang, 'Демо-данные удалены', 'Демо-дані видалено', 'Demo data removed'));
  };

  const handleRestoreDemo = () => {
    setState((prev) => ({
      ...prev,
      hasDemoData: true,
      items: createDemoItems(),
      recipes: createDemoRecipes(),
      shoppingLists: createDemoShoppingLists(),
      activeShoppingListId: 'list-main',
      events: createDemoEvents(),
    }));
    showToast(tr(lang, 'Демо-данные загружены', 'Демо-дані завантажено', 'Demo data loaded'));
  };

  const handleClearAll = () => {
    const fresh = createInitialState();
    setState({
      ...fresh,
      hasDemoData: false,
      items: [],
      recipes: [],
      events: [],
      shoppingLists: [
        {
          id: 'list-default',
          name: tr(lang, 'Список покупок', 'Список покупок', 'Shopping List'),
          isShared: true,
          items: [],
          createdAt: new Date().toISOString(),
        },
      ],
      activeShoppingListId: 'list-default',
      settings: state.settings,
      members: state.members,
    });
    showToast(tr(lang, 'Все данные очищены', 'Усі дані очищено', 'All data cleared'));
  };

  const navItems: Array<{ id: NavTab; label: string; Icon: typeof Home }> = [
    { id: 'home', label: navCopy.home, Icon: Home },
    { id: 'fridge', label: navCopy.fridge, Icon: Refrigerator },
    { id: 'recipes', label: navCopy.recipes, Icon: ChefHat },
    { id: 'shopping', label: navCopy.shopping, Icon: ShoppingCart },
    { id: 'stats', label: navCopy.stats, Icon: BarChart3 },
  ];

  return (
    <div className="min-h-screen bg-[#F2F5F3] dark:bg-[#07110D] text-[#0D1913] dark:text-[#EEF5F0] flex flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen bg-white dark:bg-[#091510] border-r border-black/8 dark:border-white/8 p-5 justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-2.5 px-2">
            <div className="w-9 h-9 rounded-xl bg-[#22C55E] flex items-center justify-center text-[#05110B] shrink-0">
              <Leaf size={19} strokeWidth={2.3} />
            </div>
            <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap">
              Never Waste
            </span>
          </div>

          <nav className="space-y-1.5" aria-label="Main navigation">
            {navItems.map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#22C55E]/14 text-emerald-700 dark:text-[#22C55E]'
                      : 'text-slate-600 dark:text-emerald-100/65 hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#0D1913] dark:hover:text-white'
                  }`}
                >
                  <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ScanLine size={17} />
            {COPY[lang].dashboard.aiScanner}
          </button>
        </div>

        {/* Bottom Profile Button */}
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="w-full p-2.5 rounded-2xl bg-black/[0.03] dark:bg-white/[0.04] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] flex items-center gap-3 transition-colors cursor-pointer"
        >
          <span
            className="w-9 h-9 rounded-xl text-xs font-semibold text-[#05110B] flex items-center justify-center shrink-0"
            style={{ backgroundColor: activeMember?.color || '#22C55E' }}
          >
            {activeMember?.initials || 'NW'}
          </span>
          <div className="min-w-0 flex-1 text-left">
            <div className="text-sm font-semibold truncate">{activeMember?.name || state.settings.userName}</div>
            <div className="text-xs text-slate-500 dark:text-emerald-100/55 truncate">
              {COPY[lang].settings.title}
            </div>
          </div>
          <Settings size={16} className="text-slate-400 shrink-0" />
        </button>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Top Bar */}
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 bg-[#F2F5F3]/90 dark:bg-[#07110D]/90 backdrop-blur-md border-b border-black/6 dark:border-white/8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-8 h-8 rounded-lg bg-[#22C55E] flex items-center justify-center text-[#05110B] shrink-0">
              <Leaf size={17} strokeWidth={2.3} />
            </div>
            <span className="font-display text-base font-bold tracking-tight md:hidden whitespace-nowrap">
              Never Waste
            </span>
            <span className="hidden md:block font-display text-sm font-semibold text-slate-500 dark:text-emerald-100/65 whitespace-nowrap">
              {navItems.find((n) => n.id === activeTab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isOnline && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400 mr-1">
                <WifiOff size={14} />
                <span className="hidden sm:inline">{COPY[lang].common.offline}</span>
              </span>
            )}

            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={COPY[lang].common.notifications}
              className="relative w-10 h-10 rounded-xl hover:bg-black/6 dark:hover:bg-white/10 flex items-center justify-center text-[#0D1913] dark:text-white cursor-pointer"
            >
              <Bell size={18} />
              {notifications.length > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EF4444] text-white font-mono text-[10px] font-bold flex items-center justify-center">
                  {notifications.length > 9 ? '9+' : notifications.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label={COPY[lang].settings.title}
              className="w-9 h-9 rounded-xl text-xs font-bold text-[#05110B] flex items-center justify-center shrink-0 cursor-pointer"
              style={{ backgroundColor: activeMember?.color || '#22C55E' }}
            >
              {activeMember?.initials || 'NW'}
            </button>
          </div>
        </header>

        {/* Scrollable View Body */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 pb-24 md:pb-8">
          {activeTab === 'home' && (
            <DashboardView
              items={state.items}
              events={state.events}
              settings={state.settings}
              onNavigate={setActiveTab}
              onOpenAdd={() => {
                setEditingItem(null);
                setItemModalOpen(true);
              }}
              onOpenScanner={() => setScannerOpen(true)}
              onMarkUsed={handleMarkUsed}
              onMarkWasted={handleMarkWasted}
            />
          )}

          {activeTab === 'fridge' && (
            <FridgeView
              items={state.items}
              members={state.members}
              settings={state.settings}
              onOpenAdd={() => {
                setEditingItem(null);
                setItemModalOpen(true);
              }}
              onOpenScanner={() => setScannerOpen(true)}
              onEditItem={(item) => {
                setEditingItem(item);
                setItemModalOpen(true);
              }}
              onDeleteItem={handleDeleteItem}
              onUpdateQty={handleUpdateQty}
              onMarkUsed={handleMarkUsed}
              onMarkWasted={handleMarkWasted}
            />
          )}

          {activeTab === 'recipes' && (
            <RecipesView
              items={state.items}
              recipes={state.recipes}
              settings={state.settings}
              onAddGeneratedRecipes={handleAddGeneratedRecipes}
              onToggleFavorite={handleToggleFavorite}
              onAddMissingToShopping={handleAddMissingToShopping}
              onCookRecipe={handleCookRecipe}
            />
          )}

          {activeTab === 'shopping' && (
            <ShoppingView
              lists={state.shoppingLists}
              activeListId={state.activeShoppingListId}
              settings={state.settings}
              onSelectList={(id) =>
                setState((prev) => ({ ...prev, activeShoppingListId: id }))
              }
              onCreateList={handleCreateList}
              onDeleteList={handleDeleteList}
              onAddItem={handleAddShoppingItem}
              onToggleItem={handleToggleShoppingItem}
              onDeleteItem={handleDeleteShoppingItem}
              onTransferBought={handleTransferBought}
            />
          )}

          {activeTab === 'stats' && (
            <StatisticsView
              events={state.events}
              settings={state.settings}
              onExportCsv={() => exportEventsToCSV(state)}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#091510]/95 backdrop-blur-md border-t border-black/8 dark:border-white/10 pb-safe"
      >
        <div className="grid grid-cols-5 h-16">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-emerald-600 dark:text-[#22C55E]'
                    : 'text-slate-500 dark:text-emerald-100/55'
                }`}
              >
                <Icon size={20} strokeWidth={active ? 2.4 : 1.8} />
                <span className="truncate max-w-[68px]">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals & Drawers */}
      <ItemFormModal
        open={itemModalOpen}
        editingItem={editingItem}
        lang={lang}
        currency={state.settings.currency}
        activeMemberId={state.settings.activeMemberId}
        onClose={() => {
          setItemModalOpen(false);
          setEditingItem(null);
        }}
        onSave={handleSaveItem}
        onDelete={handleDeleteItem}
      />

      <AIScannerModal
        open={scannerOpen}
        lang={lang}
        activeMemberId={state.settings.activeMemberId}
        onClose={() => setScannerOpen(false)}
        onSaveItems={handleSaveScannedItems}
      />

      <SettingsDrawer
        open={settingsOpen}
        state={state}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onUpdateNotifications={handleUpdateNotifications}
        onAddMember={handleAddMember}
        onRemoveMember={handleRemoveMember}
        onSelectMember={handleSelectMember}
        onExportBackup={() => exportFullBackupJSON(state)}
        onImportBackup={(data) => setState(data)}
        onRestoreDemo={handleRestoreDemo}
        onClearDemo={handleClearDemo}
        onClearAll={handleClearAll}
        onNotifyToast={showToast}
      />

      <NotificationsDrawer
        open={notificationsOpen}
        lang={lang}
        notifications={notifications}
        hasDismissed={state.dismissedNotificationIds.length > 0}
        onClose={() => setNotificationsOpen(false)}
        onDismiss={(id) =>
          setState((prev) => ({
            ...prev,
            dismissedNotificationIds: [...prev.dismissedNotificationIds, id],
          }))
        }
        onRestoreAll={() =>
          setState((prev) => ({ ...prev, dismissedNotificationIds: [] }))
        }
        onOpenTab={(tab) => setActiveTab(tab)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-xl bg-[#0D1913] dark:bg-[#EEF5F0] text-white dark:text-[#07110D] text-xs font-semibold shadow-lg whitespace-nowrap animate-fade-up"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
