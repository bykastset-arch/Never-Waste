import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChefHat,
  Clock,
  Heart,
  Loader2,
  ShoppingBag,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { ASSETS } from '../assets/map';
import { COPY, DIFFICULTY_LABELS, RECIPE_FILTER_LABELS, UNIT_LABELS } from '../i18n';
import type {
  AppSettings,
  FridgeItem,
  Recipe,
  RecipeFilter,
  RecipeIngredientMissing,
} from '../types';
import { formatCurrency, getDaysLeft, getExpirationStatus } from '../utils/expiration';
import { ResilientImage } from './ResilientImage';
import { apiUrl, tr } from '../utils/api';

interface RecipesViewProps {
  items: FridgeItem[];
  recipes: Recipe[];
  settings: AppSettings;
  onAddGeneratedRecipes: (newRecipes: Recipe[]) => void;
  onToggleFavorite: (recipeId: string) => void;
  onAddMissingToShopping: (missing: RecipeIngredientMissing[], recipeTitle: string) => void;
  onCookRecipe: (recipe: Recipe) => void;
}

const ALL_FILTERS: RecipeFilter[] = [
  'quick',
  'breakfast',
  'lunch',
  'dinner',
  'dessert',
  'vegetarian',
];

export function RecipesView({
  items,
  recipes,
  settings,
  onAddGeneratedRecipes,
  onToggleFavorite,
  onAddMissingToShopping,
  onCookRecipe,
}: RecipesViewProps) {
  const lang = settings.language;
  const t = COPY[lang].recipes;
  const threshold = settings.notifications.reminderDaysThreshold;

  const [activeFilter, setActiveFilter] = useState<'all' | 'favorites' | RecipeFilter>('all');
  const [preference, setPreference] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedRecipe, setSelectedRecipe] = useState<Recipe | null>(null);
  const [addedRecipeIds, setAddedRecipeIds] = useState<Record<string, boolean>>({});
  const [cookedRecipeIds, setCookedRecipeIds] = useState<Record<string, boolean>>({});

  const urgentItems = items.filter((item) => {
    const st = getExpirationStatus(item.expirationDate, threshold);
    return st === 'today' || st === 'expiring_soon';
  });

  const filtered = recipes.filter((r) => {
    if (activeFilter === 'all') return true;
    if (activeFilter === 'favorites') return r.isFavorite;
    return r.tags.includes(activeFilter);
  });

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const payload = {
        items: items.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          category: item.category,
          daysLeft: getDaysLeft(item.expirationDate),
          status: getExpirationStatus(item.expirationDate, threshold),
        })),
        filters:
          activeFilter !== 'all' && activeFilter !== 'favorites' ? [activeFilter] : [],
        lang,
        preference: preference.trim() || undefined,
      };
      const res = await fetch(apiUrl('/api/recipes/generate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Generation failed');
        return;
      }
      const rawRecipes = Array.isArray(data.recipes) ? data.recipes : [];
      if (rawRecipes.length === 0) {
        setError(
          tr(
            lang,
            'AI не вернул рецепты. Попробуйте изменить фильтры.',
            'AI не повернув рецепти. Спробуйте змінити фільтри.',
            'No recipes were returned. Try adjusting your filters.'
          )
        );
        return;
      }
      const now = new Date().toISOString();
      const created: Recipe[] = rawRecipes.map((r: Omit<Recipe, 'id' | 'isFavorite' | 'createdAt'>, idx: number) => ({
        ...r,
        id: `ai-rec-${Date.now()}-${idx}`,
        isFavorite: false,
        isGenerated: true,
        createdAt: now,
      }));
      onAddGeneratedRecipes(created);
    } catch {
      setError(
        tr(
          lang,
          'Не удалось связаться с AI-сервером. Проверьте подключение к интернету.',
          'Не вдалося звʼязатися з AI-сервером. Перевірте підключення до інтернету.',
          'Unable to reach AI recipe service. Check your internet connection.'
        )
      );
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header & Generator Bar */}
      <div className="rounded-3xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0D1913] dark:text-white">
              {t.title}
            </h1>
            <p className="text-sm text-slate-500 dark:text-emerald-100/65 mt-1">
              {t.subtitle}
            </p>
            {urgentItems.length > 0 && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1.5">
                {tr(
                  lang,
                  `В приоритете: ${urgentItems.slice(0, 4).map((i) => i.name).join(', ')}`,
                  `У пріоритеті: ${urgentItems.slice(0, 4).map((i) => i.name).join(', ')}`,
                  `Prioritizing: ${urgentItems.slice(0, 4).map((i) => i.name).join(', ')}`
                )}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-60 text-[#05110B] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {generating ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
            {generating ? t.generating : t.generateBtn}
          </button>
        </div>

        <input
          type="text"
          value={preference}
          onChange={(e) => setPreference(e.target.value)}
          placeholder={t.preferencePlaceholder}
          className="w-full min-h-[42px] px-4 rounded-xl bg-black/[0.03] dark:bg-white/[0.05] border border-black/10 dark:border-white/10 text-sm text-[#0D1913] dark:text-white placeholder:text-slate-400 dark:placeholder:text-emerald-100/35"
        />

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-700 dark:text-red-300">
            <AlertTriangle size={15} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {(['all', 'favorites', ...ALL_FILTERS] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setActiveFilter(f)}
            className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
              activeFilter === f
                ? 'bg-[#22C55E] border-[#22C55E] text-[#05110B]'
                : 'bg-white dark:bg-[#0C1A14] border-black/8 dark:border-white/8 text-slate-600 dark:text-emerald-100/70 hover:border-emerald-500/35'
            }`}
          >
            {f === 'favorites' && <Heart size={13} />}
            {f === 'all' ? t.all : f === 'favorites' ? t.favorites : RECIPE_FILTER_LABELS[lang][f]}
          </button>
        ))}
      </div>

      {/* Recipe Cards */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 p-12 text-center space-y-2">
          <ChefHat size={28} className="mx-auto text-emerald-500/60" />
          <h2 className="font-display text-lg font-semibold text-[#0D1913] dark:text-white">
            {t.emptyTitle}
          </h2>
          <p className="text-sm text-slate-500 dark:text-emerald-100/60">{t.emptyDesc}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((recipe) => {
            const imgSrc = ASSETS.recipes[recipe.imageKey] || ASSETS.recipes.bowl;
            const added = addedRecipeIds[recipe.id];
            const cooked = cookedRecipeIds[recipe.id];

            return (
              <article
                key={recipe.id}
                className="rounded-3xl bg-white dark:bg-[#0C1A14] border border-black/8 dark:border-white/8 overflow-hidden flex flex-col hover:border-emerald-500/35 transition-colors"
              >
                <div
                  className="relative aspect-[16/10] cursor-pointer overflow-hidden"
                  onClick={() => setSelectedRecipe(recipe)}
                >
                  <ResilientImage
                    src={imgSrc}
                    alt={recipe.title}
                    fallbackTitle={recipe.title}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(recipe.id);
                    }}
                    aria-label="Favorite"
                    className={`absolute top-3.5 right-3.5 w-10 h-10 rounded-full backdrop-blur-md flex items-center justify-center transition-colors cursor-pointer ${
                      recipe.isFavorite
                        ? 'bg-rose-500 text-white'
                        : 'bg-black/45 text-white hover:bg-black/65'
                    }`}
                  >
                    <Heart size={17} fill={recipe.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                  <div className="absolute bottom-3.5 left-4 right-4 text-white">
                    <h2 className="font-display text-lg font-semibold leading-snug line-clamp-2">
                      {recipe.title}
                    </h2>
                    <div className="mt-1 flex items-center gap-2 text-xs text-white/85 font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> {recipe.prepMinutes} {t.minutes}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{DIFFICULTY_LABELS[lang][recipe.difficulty]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Users size={12} /> {recipe.servings} {t.servings}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col gap-3.5">
                  <p className="text-sm text-slate-600 dark:text-emerald-100/70 line-clamp-2">
                    {recipe.description}
                  </p>

                  {recipe.prioritizedItems.length > 0 && (
                    <div className="text-xs text-emerald-700 dark:text-emerald-400">
                      {t.rescues}:{' '}
                      <span className="font-semibold">{recipe.prioritizedItems.join(', ')}</span>
                    </div>
                  )}

                  <div className="text-xs text-slate-500 dark:text-emerald-100/60 flex items-center gap-2">
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                      {t.owned}: {recipe.ownedIngredients.length}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={recipe.missingIngredients.length > 0 ? 'text-amber-600 dark:text-amber-400 font-medium' : ''}>
                      {t.missing}: {recipe.missingIngredients.length}
                    </span>
                  </div>

                  <div className="mt-auto pt-3 border-t border-black/6 dark:border-white/8 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRecipe(recipe)}
                      className="min-h-[38px] px-3.5 rounded-xl bg-black/[0.05] dark:bg-white/[0.08] hover:bg-black/10 dark:hover:bg-white/14 text-xs font-semibold text-[#0D1913] dark:text-white cursor-pointer"
                    >
                      {t.steps}
                    </button>

                    {recipe.missingIngredients.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddMissingToShopping(recipe.missingIngredients, recipe.title);
                          setAddedRecipeIds((prev) => ({ ...prev, [recipe.id]: true }));
                        }}
                        disabled={added}
                        className="min-h-[38px] px-3 rounded-xl bg-amber-500/12 hover:bg-amber-500/22 text-amber-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-70"
                      >
                        {added ? <Check size={13} /> : <ShoppingBag size={13} />}
                        {added ? t.addedMissing : t.addMissing}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onCookRecipe(recipe);
                        setCookedRecipeIds((prev) => ({ ...prev, [recipe.id]: true }));
                      }}
                      disabled={cooked}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ml-auto disabled:opacity-65"
                    >
                      <Check size={13} />
                      {cooked ? t.cookedToast.split(' ')[0] : tr(lang, 'Приготовил', 'Приготував', 'Cooked')}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Recipe Detail Modal */}
      {selectedRecipe && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setSelectedRecipe(null)}
        >
          <div
            className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#0C1A14] border border-black/10 dark:border-white/10 max-h-[90vh] overflow-y-auto animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/9]">
              <ResilientImage
                src={ASSETS.recipes[selectedRecipe.imageKey] || ASSETS.recipes.bowl}
                alt={selectedRecipe.title}
                fallbackTitle={selectedRecipe.title}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedRecipe(null)}
                aria-label={COPY[lang].common.close}
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
              >
                <X size={18} />
              </button>
              <div className="absolute bottom-4 left-6 right-6 text-white">
                <h2 className="font-display text-2xl font-semibold">{selectedRecipe.title}</h2>
                <div className="mt-1 text-xs text-white/85 font-mono tabular-nums">
                  {selectedRecipe.prepMinutes} {t.minutes} ·{' '}
                  {DIFFICULTY_LABELS[lang][selectedRecipe.difficulty]} · {selectedRecipe.servings}{' '}
                  {t.servings}
                </div>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <p className="text-sm text-slate-600 dark:text-emerald-100/75">
                {selectedRecipe.description}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mb-2">
                    {t.owned}
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#0D1913] dark:text-emerald-50">
                    {selectedRecipe.ownedIngredients.map((ing, i) => (
                      <li key={i} className="flex justify-between gap-2 py-1 border-b border-black/5 dark:border-white/6">
                        <span>{ing.name}</span>
                        <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-emerald-100/60">
                          {ing.amount}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-amber-600 dark:text-amber-400 mb-2">
                    {t.missing}
                  </h3>
                  {selectedRecipe.missingIngredients.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-emerald-100/60">
                      {tr(lang, 'Все ингредиенты уже дома!', 'Усі інгредієнти вже вдома!', 'All ingredients available!')}
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-sm text-[#0D1913] dark:text-emerald-50">
                      {selectedRecipe.missingIngredients.map((ing, i) => (
                        <li key={i} className="flex justify-between gap-2 py-1 border-b border-black/5 dark:border-white/6">
                          <span>{ing.name}</span>
                          <span className="font-mono tabular-nums text-xs text-slate-500 dark:text-emerald-100/60">
                            {ing.quantity} {UNIT_LABELS[lang][ing.unit]} ·{' '}
                            {formatCurrency(ing.estimatedPrice, settings.currency)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-display text-base font-semibold text-[#0D1913] dark:text-white mb-3">
                  {t.steps}
                </h3>
                <ol className="space-y-3">
                  {selectedRecipe.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-3 text-sm text-slate-700 dark:text-emerald-50/90">
                      <span className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-black/6 dark:border-white/8">
                {selectedRecipe.missingIngredients.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onAddMissingToShopping(selectedRecipe.missingIngredients, selectedRecipe.title);
                      setAddedRecipeIds((prev) => ({ ...prev, [selectedRecipe.id]: true }));
                    }}
                    className="min-h-[42px] px-4 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ShoppingBag size={16} />
                    {addedRecipeIds[selectedRecipe.id] ? t.addedMissing : t.addMissing}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onCookRecipe(selectedRecipe);
                    setCookedRecipeIds((prev) => ({ ...prev, [selectedRecipe.id]: true }));
                    setSelectedRecipe(null);
                  }}
                  className="min-h-[42px] px-5 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-[#05110B] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer ml-auto"
                >
                  <Check size={16} />
                  {t.cookNow}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
