import {
  Apple,
  Beef,
  Candy,
  Carrot,
  Coffee,
  Fish,
  Milk,
  Package,
  Snowflake,
  Wheat,
} from 'lucide-react';
import type { FoodCategory } from '../types';

const CATEGORY_STYLE: Record<FoodCategory, { color: string; bg: string }> = {
  vegetables: { color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/12' },
  fruits: { color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/12' },
  meat: { color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/12' },
  fish: { color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-500/12' },
  dairy: { color: 'text-cyan-700 dark:text-cyan-300', bg: 'bg-cyan-500/12' },
  beverages: { color: 'text-indigo-600 dark:text-indigo-300', bg: 'bg-indigo-500/12' },
  grains: { color: 'text-yellow-700 dark:text-yellow-400', bg: 'bg-yellow-500/12' },
  frozen: { color: 'text-blue-600 dark:text-blue-300', bg: 'bg-blue-500/12' },
  sweets: { color: 'text-pink-600 dark:text-pink-400', bg: 'bg-pink-500/12' },
  other: { color: 'text-slate-600 dark:text-slate-300', bg: 'bg-slate-500/12' },
};

export function CategoryIcon({
  category,
  size = 18,
  containerClass = 'w-10 h-10 rounded-xl',
}: {
  category: FoodCategory;
  size?: number;
  containerClass?: string;
}) {
  const style = CATEGORY_STYLE[category] || CATEGORY_STYLE.other;
  const Icon =
    category === 'vegetables'
      ? Carrot
      : category === 'fruits'
        ? Apple
        : category === 'meat'
          ? Beef
          : category === 'fish'
            ? Fish
            : category === 'dairy'
              ? Milk
              : category === 'beverages'
                ? Coffee
                : category === 'grains'
                  ? Wheat
                  : category === 'frozen'
                    ? Snowflake
                    : category === 'sweets'
                      ? Candy
                      : Package;

  return (
    <div className={`${containerClass} ${style.bg} ${style.color} flex items-center justify-center shrink-0`}>
      <Icon size={size} strokeWidth={1.85} />
    </div>
  );
}
