import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type Lang = 'ru' | 'uk' | 'en';

function tr(lang: Lang, ru: string, uk: string, en: string): string {
  if (lang === 'uk') return uk;
  if (lang === 'en') return en;
  return ru;
}

const CATEGORY_ENUM = [
  'vegetables',
  'fruits',
  'meat',
  'fish',
  'dairy',
  'beverages',
  'grains',
  'frozen',
  'sweets',
  'other',
] as const;

const STORAGE_ENUM = ['fridge', 'freezer', 'pantry'] as const;

const UNIT_ENUM = ['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'bottle', 'box'] as const;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiError(err: unknown, lang: Lang): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('401') || raw.includes('403')) {
    return {
      status: 403,
      message: tr(
        lang,
        'Ключ Gemini API не настроен или недействителен. Проверьте его в панели Settings > Secrets.',
        'Ключ Gemini API не налаштовано або він недійсний. Перевірте його в панелі Settings > Secrets.',
        'Gemini API key is missing or invalid. Please check it in Settings > Secrets.'
      ),
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: tr(
        lang,
        'Превышен лимит запросов Gemini API. Попробуйте снова чуть позже.',
        'Перевищено ліміт запитів Gemini API. Спробуйте знову трохи пізніше.',
        'Gemini API rate limit reached. Please try again shortly.'
      ),
    };
  }
  return {
    status: 502,
    message: tr(
      lang,
      `Не удалось получить ответ от AI: ${raw.slice(0, 140)}`,
      `Не вдалося отримати відповідь від AI: ${raw.slice(0, 140)}`,
      `Failed to reach AI service: ${raw.slice(0, 140)}`
    ),
  };
}

// Validation schemas
const ScanImageSchema = z.object({
  imageBase64: z.string().min(20).max(12_000_000),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']).default('image/jpeg'),
  lang: z.enum(['ru', 'uk', 'en']).default('ru'),
});

const ScanTextSchema = z.object({
  text: z.string().trim().min(2).max(1200),
  lang: z.enum(['ru', 'uk', 'en']).default('ru'),
});

const BarcodeSchema = z.object({
  barcode: z.string().trim().regex(/^[0-9A-Za-z-]{4,32}$/),
  lang: z.enum(['ru', 'uk', 'en']).default('ru'),
});

const RecipesRequestSchema = z.object({
  items: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        quantity: z.number().nonnegative(),
        unit: z.string().max(24),
        category: z.string().max(32),
        daysLeft: z.number().nullable(),
        status: z.enum(['expired', 'today', 'expiring_soon', 'fresh', 'unknown']),
      })
    )
    .max(120),
  filters: z
    .array(z.enum(['quick', 'breakfast', 'lunch', 'dinner', 'dessert', 'vegetarian']))
    .max(6)
    .default([]),
  lang: z.enum(['ru', 'uk', 'en']).default('ru'),
  preference: z.string().max(200).optional(),
});

function inferCategoryFromOpenFoodFacts(tags: string[] | undefined): (typeof CATEGORY_ENUM)[number] {
  if (!tags || tags.length === 0) return 'other';
  const joined = tags.join(' ').toLowerCase();
  if (/milk|dairy|yogurt|cheese|cream|butter|kefir|lait|yaourt|fromage/.test(joined)) return 'dairy';
  if (/meat|beef|pork|chicken|poultry|sausage|ham|viande/.test(joined)) return 'meat';
  if (/fish|salmon|tuna|seafood|shrimp|poisson/.test(joined)) return 'fish';
  if (/vegetable|tomato|potato|onion|carrot|legume|salad/.test(joined)) return 'vegetables';
  if (/fruit|apple|banana|berry|orange|grape/.test(joined)) return 'fruits';
  if (/beverage|drink|juice|water|tea|coffee|soda|boisson/.test(joined)) return 'beverages';
  if (/frozen|ice-cream|surgele/.test(joined)) return 'frozen';
  if (/sweet|chocolate|candy|cookie|biscuit|cake|sugar|dessert|snack/.test(joined)) return 'sweets';
  if (/cereal|grain|rice|pasta|oat|flour|bread|noodle|wheat/.test(joined)) return 'grains';
  return 'other';
}

function suggestStorageFromCategory(category: (typeof CATEGORY_ENUM)[number]): (typeof STORAGE_ENUM)[number] {
  if (category === 'frozen') return 'freezer';
  if (category === 'grains' || category === 'sweets' || category === 'other') return 'pantry';
  return 'fridge';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Allow Capacitor Android WebView origins to access hosted API endpoints
  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (origin && (origin === 'https://localhost' || origin === 'capacitor://localhost' || origin === 'http://localhost')) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, aiConfigured: hasGemini });
  });

  // 1. AI Image Recognition (STRICTLY never invent expiration dates!)
  app.post('/api/scan/image', async (req: Request, res: Response) => {
    const parsed = ScanImageSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid image payload.' });
      return;
    }
    const { imageBase64, mimeType, lang } = parsed.data;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: tr(
          lang,
          'AI-распознавание недоступно: не задан ключ GEMINI_API_KEY в Settings > Secrets. Вы можете добавить продукт вручную.',
          'AI-розпізнавання недоступне: не задано ключ GEMINI_API_KEY у Settings > Secrets. Ви можете додати продукт вручну.',
          'AI recognition unavailable: GEMINI_API_KEY is not configured in Settings > Secrets. You can still add items manually.'
        ),
      });
      return;
    }

    const base64Data = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    const prompt = tr(
      lang,
      'Определи все видимые на фото продукты питания. Для каждого укажи название на русском языке, наиболее подходящую категорию, примерное количество и единицу измерения, рекомендуемое место хранения. КРИТИЧЕСКИ ВАЖНО: НИКОГДА не выдумывай и не оценивай срок годности! Возвращай printedExpirationDate только если дата окончания срока годности отчётливо и однозначно читается на упаковке (YYYY-MM-DD); во всех остальных случаях ставь пустую строку "". Если дата прочитана с упаковки, установи needsExpirationConfirmation: true.',
      'Визнач усі видимі на фото продукти харчування. Для кожного вкажи назву українською мовою, найкращу категорію, орієнтовну кількість та одиницю виміру, рекомендоване місце зберігання. КРИТИЧНО ВАЖЛИВО: НІКОЛИ не вигадуй і не оцінюй термін придатності! Повертай printedExpirationDate лише якщо дата закінчення терміну чітко й однозначно читається на упаковці (YYYY-MM-DD); в усіх інших випадках залишай порожній рядок "". Якщо дату прочитано з упаковки, встанови needsExpirationConfirmation: true.',
      'Identify all visible food items in this photo. For each item provide name in English, best category, estimated quantity and unit, and suggested storage. CRITICALLY IMPORTANT: NEVER invent or estimate expiration dates! Only populate printedExpirationDate if an expiration/best-before date is clearly and unmistakably printed on the packaging (YYYY-MM-DD); otherwise return "". Set needsExpirationConfirmation: true whenever a printed date is detected.'
    );

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You are a precise grocery recognition assistant for the Never Waste app. Strictly never fabricate expiration dates.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    category: { type: 'string', enum: [...CATEGORY_ENUM] },
                    quantity: { type: 'number' },
                    unit: { type: 'string', enum: [...UNIT_ENUM] },
                    storageLocation: { type: 'string', enum: [...STORAGE_ENUM] },
                    printedExpirationDate: {
                      type: 'string',
                      description: 'YYYY-MM-DD ONLY if clearly readable on packaging, otherwise empty string.',
                    },
                    needsExpirationConfirmation: { type: 'boolean' },
                    notes: { type: 'string' },
                  },
                  required: [
                    'name',
                    'category',
                    'quantity',
                    'unit',
                    'storageLocation',
                    'printedExpirationDate',
                    'needsExpirationConfirmation',
                    'notes',
                  ],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{"items":[]}';
      const data = JSON.parse(rawText) as { items: Array<Record<string, unknown>> };
      res.json({ items: Array.isArray(data.items) ? data.items : [] });
    } catch (err) {
      const mapped = mapGeminiError(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 2. Smart Text Parse
  app.post('/api/scan/text', async (req: Request, res: Response) => {
    const parsed = ScanTextSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid text input.' });
      return;
    }
    const { text, lang } = parsed.data;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: tr(
          lang,
          'AI-разбор недоступен: не задан GEMINI_API_KEY в Settings > Secrets.',
          'AI-розбір недоступний: не задано GEMINI_API_KEY у Settings > Secrets.',
          'AI parsing unavailable: GEMINI_API_KEY is not configured in Settings > Secrets.'
        ),
      });
      return;
    }

    const prompt = tr(
      lang,
      `Разбери список покупок или описание продуктов: "${text}". Определи название (на русском), категорию, количество, единицу измерения и место хранения. КРИТИЧЕСКИ ВАЖНО: НИКОГДА не выдумывай срок годности. Заполняй printedExpirationDate (YYYY-MM-DD) ТОЛЬКО если пользователь явно указал дату в тексте, иначе оставь "".`,
      `Розбери список покупок або опис продуктів: "${text}". Визнач назву (українською), категорію, кількість, одиницю виміру та місце зберігання. КРИТИЧНО ВАЖЛИВО: НІКОЛИ не вигадуй термін придатності. Заповнюй printedExpirationDate (YYYY-MM-DD) ЛИШЕ якщо користувач явно вказав дату в тексті, інакше залиш "".`,
      `Parse this grocery description: "${text}". Identify name, category, quantity, unit, and storage location. CRITICALLY IMPORTANT: NEVER invent expiration dates. Only fill printedExpirationDate (YYYY-MM-DD) if explicitly stated by the user; otherwise leave "".`
    );

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: 'You parse grocery text into structured items. Never fabricate expiration dates.',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    category: { type: 'string', enum: [...CATEGORY_ENUM] },
                    quantity: { type: 'number' },
                    unit: { type: 'string', enum: [...UNIT_ENUM] },
                    storageLocation: { type: 'string', enum: [...STORAGE_ENUM] },
                    printedExpirationDate: { type: 'string' },
                    needsExpirationConfirmation: { type: 'boolean' },
                    notes: { type: 'string' },
                  },
                  required: [
                    'name',
                    'category',
                    'quantity',
                    'unit',
                    'storageLocation',
                    'printedExpirationDate',
                    'needsExpirationConfirmation',
                    'notes',
                  ],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{"items":[]}';
      const data = JSON.parse(rawText) as { items: Array<Record<string, unknown>> };
      res.json({ items: Array.isArray(data.items) ? data.items : [] });
    } catch (err) {
      const mapped = mapGeminiError(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // 3. Real OpenFoodFacts Barcode Lookup
  app.post('/api/scan/barcode', async (req: Request, res: Response) => {
    const parsed = BarcodeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid barcode format.' });
      return;
    }
    const { barcode, lang } = parsed.data;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,product_name_ru,product_name_uk,product_name_en,brands,quantity,categories_tags,serving_size`;
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { 'User-Agent': 'NeverWasteApp/1.0 (https://example.local)' },
      });
      clearTimeout(timeout);

      if (!response.ok) {
        res.status(404).json({
          found: false,
          barcode,
          message: tr(
            lang,
            'Товар с таким штрихкодом не найден в базе. Введите данные вручную.',
            'Товар із таким штрихкодом не знайдено в базі. Введіть дані вручну.',
            'Product not found for this barcode. Please enter details manually.'
          ),
        });
        return;
      }

      const json = (await response.json()) as {
        status?: number;
        product?: {
          product_name?: string;
          product_name_ru?: string;
          product_name_uk?: string;
          product_name_en?: string;
          brands?: string;
          quantity?: string;
          categories_tags?: string[];
        };
      };

      if (json.status !== 1 || !json.product) {
        res.json({
          found: false,
          barcode,
          message: tr(
            lang,
            'Штрихкод не найден в Open Food Facts. Введите название и срок годности вручную.',
            'Штрихкод не знайдено в Open Food Facts. Введіть назву і термін придатності вручну.',
            'Barcode not found in Open Food Facts. Please enter name and expiration date manually.'
          ),
        });
        return;
      }

      const p = json.product;
      const nameRaw =
        (lang === 'uk'
          ? p.product_name_uk || p.product_name || p.product_name_ru
          : lang === 'ru'
            ? p.product_name_ru || p.product_name
            : p.product_name_en || p.product_name) ||
        p.brands ||
        barcode;
      const brandPrefix = p.brands && !nameRaw.toLowerCase().includes(p.brands.toLowerCase()) ? ` (${p.brands})` : '';
      const category = inferCategoryFromOpenFoodFacts(p.categories_tags);
      const storageLocation = suggestStorageFromCategory(category);

      res.json({
        found: true,
        item: {
          name: `${nameRaw}${brandPrefix}`.trim(),
          category,
          quantity: 1,
          unit: 'pack',
          storageLocation,
          printedExpirationDate: '',
          needsExpirationConfirmation: false,
          notes: p.quantity
            ? tr(
                lang,
                `Фасовка: ${p.quantity}. Штрихкод: ${barcode}`,
                `Фасування: ${p.quantity}. Штрихкод: ${barcode}`,
                `Size: ${p.quantity}. Barcode: ${barcode}`
              )
            : `Barcode: ${barcode}`,
        },
      });
    } catch {
      res.status(503).json({
        found: false,
        barcode,
        error: tr(
          lang,
          'Нет соединения с базой штрихкодов Open Food Facts. Вы можете заполнить продукт вручную.',
          'Немає зʼєднання з базою штрихкодів Open Food Facts. Ви можете заповнити продукт вручну.',
          'Unable to reach Open Food Facts barcode database. You can fill in the product manually.'
        ),
      });
    }
  });

  // 4. AI Recipe Generator (prioritizing expiring soon & today items)
  app.post('/api/recipes/generate', async (req: Request, res: Response) => {
    const parsed = RecipesRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid recipe request.' });
      return;
    }
    const { items, filters, lang, preference } = parsed.data;
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: tr(
          lang,
          'AI-генератор рецептов недоступен: не задан ключ GEMINI_API_KEY в Settings > Secrets.',
          'AI-генератор рецептів недоступний: не задано ключ GEMINI_API_KEY у Settings > Secrets.',
          'AI recipe generator unavailable: GEMINI_API_KEY is not configured in Settings > Secrets.'
        ),
      });
      return;
    }

    const activeItems = items.filter((i) => i.status !== 'expired' && i.quantity > 0);
    const prioritized = [...activeItems].sort((a, b) => {
      const order: Record<string, number> = { today: 0, expiring_soon: 1, fresh: 2, unknown: 3 };
      return (order[a.status] ?? 4) - (order[b.status] ?? 4);
    });

    const inventoryText =
      prioritized.length > 0
        ? prioritized
            .map(
              (i) =>
                `- ${i.name}: ${i.quantity} ${i.unit} [status: ${i.status}${
                  i.daysLeft !== null ? `, daysLeft: ${i.daysLeft}` : ''
                }]`
            )
            .join('\n')
        : tr(
            lang,
            'Холодильник пока пуст. Предложи простые базовые рецепты.',
            'Холодильник поки порожній. Запропонуй прості базові рецепти.',
            'Fridge is currently empty. Suggest simple pantry recipes.'
          );

    const filterText = filters.length > 0 ? filters.join(', ') : tr(lang, 'любые', 'будь-які', 'any');

    const prompt = tr(
      lang,
      `Ты — шеф-повар приложения Never Waste, который помогает спасать продукты.
Продукты дома (отсортированы по срочности):
${inventoryText}

Выбранные фильтры: ${filterText}
${preference ? `Пожелания: ${preference}` : ''}

Предложи ровно 3 реалистичных, вкусных рецепта на русском языке. ОБЯЗАТЕЛЬНО отдавай приоритет продуктам со статусом "today" и "expiring_soon".
Для каждого рецепта укажи title, description, prepMinutes, difficulty ("easy"|"medium"|"hard"), servings, tags (из quick/breakfast/lunch/dinner/dessert/vegetarian), ownedIngredients, missingIngredients (единицы из ${UNIT_ENUM.join('/')}, категории из ${CATEGORY_ENUM.join('/')}, estimatedPrice в рублях), prioritizedItems, steps (4-6 шагов), imageKey ("bowl"|"salmon"|"pasta"|"parfait").`,
      `Ти — шеф-кухар додатку Never Waste, який допомагає рятувати продукти.
Продукти вдома (відсортовані за терміновістю):
${inventoryText}

Обрані фільтри: ${filterText}
${preference ? `Побажання: ${preference}` : ''}

Запропонуй рівно 3 реалістичні, смачні рецепти українською мовою. ОБОВʼЯЗКОВО віддавай пріоритет продуктам зі статусом "today" та "expiring_soon".
Для кожного рецепта вкажи title, description, prepMinutes, difficulty ("easy"|"medium"|"hard"), servings, tags (з quick/breakfast/lunch/dinner/dessert/vegetarian), ownedIngredients, missingIngredients (одиниці з ${UNIT_ENUM.join('/')}, категорії з ${CATEGORY_ENUM.join('/')}, estimatedPrice у гривнях/валюті), prioritizedItems, steps (4-6 кроків), imageKey ("bowl"|"salmon"|"pasta"|"parfait").`,
      `You are the chef for the Never Waste app helping rescue food before it spoils.
Home inventory (sorted by urgency):
${inventoryText}

Selected filters: ${filterText}
${preference ? `Extra note: ${preference}` : ''}

Suggest exactly 3 practical, delicious recipes in English. STRONGLY prioritize items with status "today" and "expiring_soon".
For each recipe include title, description, prepMinutes, difficulty ("easy"|"medium"|"hard"), servings, tags (from quick/breakfast/lunch/dinner/dessert/vegetarian), ownedIngredients, missingIngredients (name, quantity, unit, category, estimatedPrice), prioritizedItems, steps (4-6 clear steps), and imageKey ("bowl"|"salmon"|"pasta"|"parfait").`
    );

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction: 'Return strictly valid JSON following the schema. Prioritize reducing food waste.',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              recipes: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    description: { type: 'string' },
                    prepMinutes: { type: 'integer' },
                    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                    servings: { type: 'integer' },
                    tags: {
                      type: 'array',
                      items: {
                        type: 'string',
                        enum: ['quick', 'breakfast', 'lunch', 'dinner', 'dessert', 'vegetarian'],
                      },
                    },
                    ownedIngredients: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          name: { type: 'string' },
                          amount: { type: 'string' },
                        },
                        required: ['name', 'amount'],
                      },
                    },
                    missingIngredients: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          name: { type: 'string' },
                          quantity: { type: 'number' },
                          unit: { type: 'string', enum: [...UNIT_ENUM] },
                          category: { type: 'string', enum: [...CATEGORY_ENUM] },
                          estimatedPrice: { type: 'number' },
                        },
                        required: ['name', 'quantity', 'unit', 'category', 'estimatedPrice'],
                      },
                    },
                    prioritizedItems: { type: 'array', items: { type: 'string' } },
                    steps: { type: 'array', items: { type: 'string' } },
                    imageKey: { type: 'string', enum: ['bowl', 'salmon', 'pasta', 'parfait'] },
                  },
                  required: [
                    'title',
                    'description',
                    'prepMinutes',
                    'difficulty',
                    'servings',
                    'tags',
                    'ownedIngredients',
                    'missingIngredients',
                    'prioritizedItems',
                    'steps',
                    'imageKey',
                  ],
                },
              },
            },
            required: ['recipes'],
          },
        },
      });

      const rawText = interaction.output_text?.trim() || '{"recipes":[]}';
      const data = JSON.parse(rawText) as { recipes: Array<Record<string, unknown>> };
      res.json({ recipes: Array.isArray(data.recipes) ? data.recipes : [] });
    } catch (err) {
      const mapped = mapGeminiError(err, lang);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Vite middleware in dev, static serving in prod
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Never Waste server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
