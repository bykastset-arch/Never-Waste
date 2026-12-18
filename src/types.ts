export type Language = 'ru' | 'uk' | 'en';
export type ThemeMode = 'dark' | 'light';
export type NavTab = 'home' | 'fridge' | 'recipes' | 'shopping' | 'stats';

export type FoodCategory =
  | 'vegetables'
  | 'fruits'
  | 'meat'
  | 'fish'
  | 'dairy'
  | 'beverages'
  | 'grains'
  | 'frozen'
  | 'sweets'
  | 'other';

export type StorageLocation = 'fridge' | 'freezer' | 'pantry';

export type FoodUnit = 'pcs' | 'kg' | 'g' | 'l' | 'ml' | 'pack' | 'bottle' | 'box';

export type ExpirationStatus = 'expired' | 'today' | 'expiring_soon' | 'fresh' | 'unknown';

export type RecipeFilter = 'quick' | 'breakfast' | 'lunch' | 'dinner' | 'dessert' | 'vegetarian';

export type RecipeDifficulty = 'easy' | 'medium' | 'hard';

export type RecipeImageKey = 'bowl' | 'salmon' | 'pasta' | 'parfait';

export interface FamilyMember {
  id: string;
  name: string;
  role: string;
  color: string;
  initials: string;
}

export interface FridgeItem {
  id: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: FoodUnit;
  purchaseDate: string; // YYYY-MM-DD
  expirationDate: string; // YYYY-MM-DD or '' if unknown
  storageLocation: StorageLocation;
  cost: number; // approximate cost in selected currency
  notes: string;
  imageUrl?: string;
  addedByMemberId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: FoodUnit;
  estimatedCost: number;
  checked: boolean;
  fromRecipeTitle?: string;
  addedByMemberId: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  isShared: boolean;
  items: ShoppingItem[];
  createdAt: string;
}

export interface RecipeIngredientOwned {
  name: string;
  amount: string;
}

export interface RecipeIngredientMissing {
  name: string;
  quantity: number;
  unit: FoodUnit;
  category: FoodCategory;
  estimatedPrice: number;
}

export interface Recipe {
  id: string;
  title: string;
  description: string;
  prepMinutes: number;
  difficulty: RecipeDifficulty;
  servings: number;
  tags: RecipeFilter[];
  ownedIngredients: RecipeIngredientOwned[];
  missingIngredients: RecipeIngredientMissing[];
  prioritizedItems: string[];
  steps: string[];
  imageKey: RecipeImageKey;
  isFavorite: boolean;
  isGenerated?: boolean;
  createdAt: string;
}

export type ActivityEventType = 'used' | 'wasted' | 'purchased' | 'saved';

export interface ActivityEvent {
  id: string;
  type: ActivityEventType;
  itemName: string;
  category: FoodCategory;
  quantity: number;
  unit: FoodUnit;
  cost: number;
  savedViaReminder?: boolean;
  memberId: string;
  timestamp: string; // ISO date string
}

export interface NotificationSettings {
  expiringSoon: boolean;
  useToday: boolean;
  expired: boolean;
  shoppingReminder: boolean;
  fridgeCheckReminder: boolean;
  browserNotifications: boolean;
  reminderDaysThreshold: number;
  fridgeCheckTime: string; // HH:mm
}

export interface AppSettings {
  language: Language;
  theme: ThemeMode;
  currency: 'RUB' | 'UAH' | 'USD' | 'EUR';
  userName: string;
  activeMemberId: string;
  notifications: NotificationSettings;
}

export interface NeverWasteState {
  version: number;
  initialized: boolean;
  hasDemoData: boolean;
  items: FridgeItem[];
  shoppingLists: ShoppingList[];
  activeShoppingListId: string;
  recipes: Recipe[];
  events: ActivityEvent[];
  members: FamilyMember[];
  settings: AppSettings;
  dismissedNotificationIds: string[];
}

export interface ComputedNotification {
  id: string;
  type: 'expired' | 'today' | 'expiring_soon' | 'shopping' | 'fridge_check';
  title: string;
  body: string;
  severity: 'danger' | 'warn' | 'info';
  targetTab: NavTab;
  itemId?: string;
}

export interface ScannedItemDraft {
  name: string;
  category: FoodCategory;
  quantity: number;
  unit: FoodUnit;
  storageLocation: StorageLocation;
  printedExpirationDate: string;
  needsExpirationConfirmation: boolean;
  notes: string;
  cost: number;
}
