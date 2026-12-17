import { z } from 'zod';
import { localizedInput } from './schemas/index.js';

/**
 * Bosh sahifa kontenti (bitta yozuv): "Bugun stolimizda" vitrinasi, ta'm g'ildiragi va
 * menyu bo'limlari akkordioni. Restoran egasi admin panelning "Sayt kontenti" sahifasida o'zgartiradi.
 * Nom, narx va rasm menyudan olinadi — bu yerda faqat vitrina tafsilotlari.
 */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Rang #RRGGBB ko\'rinishida');
const slug = z.string().trim().min(1).max(80);

export const showcaseDetail = z.object({
  accent: hex,
  ring: hex,
  chef: z.string().trim().max(80),
  minutes: z.number().int().min(0).max(600),
  grams: z.number().int().min(0).max(5000),
  spice: z.number().int().min(0).max(3),
  kcal: z.number().int().min(0).max(5000),
  protein: z.number().int().min(0).max(500),
  fat: z.number().int().min(0).max(500),
  carbs: z.number().int().min(0).max(500),
  ingredients: z.array(z.object({ name: localizedInput, allergen: z.boolean() })).max(20),
});
export type ShowcaseDetail = z.infer<typeof showcaseDetail>;

export const TASTE_KEYS = ['light', 'veggie', 'doughy', 'hearty', 'spicy'] as const;
export const tasteEntry = z.object({ key: z.enum(TASTE_KEYS), slug, glow: hex, heat: z.number().min(0).max(3) });

export const siteContent = z.object({
  highlights: z.object({
    slugs: z
      .array(slug)
      .min(1, 'Vitrinada kamida bitta taom bo\'lsin')
      .max(12)
      .refine((a) => new Set(a).size === a.length, { message: 'Vitrinada bir taom ikki marta turmaydi' }),
    details: z.record(z.string(), showcaseDetail),
  }),
  taste: z
    .array(tasteEntry)
    .length(TASTE_KEYS.length)
    .refine((a) => TASTE_KEYS.every((k, i) => a[i]?.key === k), { message: "Ta'm g'ildiragi tartibi o'zgarmaydi" }),
  accordion: z.object({
    slugs: z
      .array(slug)
      .length(5, "Akkordeonda aynan 5 ta taom bo'ladi")
      .refine((a) => new Set(a).size === a.length, { message: 'Akkordeonda taomlar takrorlanmaydi' }),
  }),
});
export type SiteContent = z.infer<typeof siteContent>;

/** Vitrinadagi taom uchun bo'sh tafsilot (admin yangi taom qo'shganda). */
export const blankDetail = (): ShowcaseDetail => ({ accent: '#a0613a', ring: '#e8d3bd', chef: '', minutes: 0, grams: 0, spice: 0, kcal: 0, protein: 0, fat: 0, carbs: 0, ingredients: [] });

export const DEFAULT_CONTENT: SiteContent = {
  "highlights": {
    "slugs": [
      "osh",
      "ratatouille",
      "lagmon",
      "manti",
      "cezar"
    ],
    "details": {
      "osh": {
        "accent": "#e08a3c",
        "ring": "#f1c9a3",
        "chef": "Akmal Yusupov",
        "minutes": 25,
        "grams": 380,
        "spice": 0,
        "kcal": 690,
        "protein": 24,
        "fat": 31,
        "carbs": 78,
        "ingredients": [
          {
            "name": {
              "uz": "Devzira guruch",
              "ru": "Рис девзира",
              "en": "Devzira rice",
              "uz-Cyrl": "Девзира гуруч"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Sariq sabzi",
              "ru": "Жёлтая морковь",
              "en": "Yellow carrot",
              "uz-Cyrl": "Сариқ сабзи"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Qo'y go'shti",
              "ru": "Баранина",
              "en": "Lamb",
              "uz-Cyrl": "Қўй гўшти"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Qazi",
              "ru": "Казы",
              "en": "Kazi sausage",
              "uz-Cyrl": "Қази"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Bedana tuxumi",
              "ru": "Перепелиные яйца",
              "en": "Quail eggs",
              "uz-Cyrl": "Бедана тухуми"
            },
            "allergen": true
          },
          {
            "name": {
              "uz": "No'xat",
              "ru": "Нут",
              "en": "Chickpeas",
              "uz-Cyrl": "Нўхат"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Sarimsoq",
              "ru": "Чеснок",
              "en": "Garlic",
              "uz-Cyrl": "Саримсоқ"
            },
            "allergen": false
          }
        ]
      },
      "lagmon": {
        "accent": "#c8443a",
        "ring": "#efb7a8",
        "chef": "Dilshod Karimov",
        "minutes": 20,
        "grams": 420,
        "spice": 2,
        "kcal": 610,
        "protein": 29,
        "fat": 18,
        "carbs": 82,
        "ingredients": [
          {
            "name": {
              "uz": "Qo'lda cho'zilgan ugra",
              "ru": "Тянутая лапша",
              "en": "Hand-pulled noodles",
              "uz-Cyrl": "Қўлда чўзилган угра"
            },
            "allergen": true
          },
          {
            "name": {
              "uz": "Mol go'shti",
              "ru": "Говядина",
              "en": "Beef",
              "uz-Cyrl": "Мол гўшти"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Bulg'or qalampiri",
              "ru": "Болгарский перец",
              "en": "Bell pepper",
              "uz-Cyrl": "Булғор қалампири"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Pomidor",
              "ru": "Томаты",
              "en": "Tomato",
              "uz-Cyrl": "Помидор"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Sarimsoq",
              "ru": "Чеснок",
              "en": "Garlic",
              "uz-Cyrl": "Саримсоқ"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Ko'katlar",
              "ru": "Зелень",
              "en": "Fresh herbs",
              "uz-Cyrl": "Кўкатлар"
            },
            "allergen": false
          }
        ]
      },
      "manti": {
        "accent": "#8a9a6b",
        "ring": "#d6dcc0",
        "chef": "Nodira Rahimova",
        "minutes": 35,
        "grams": 330,
        "spice": 1,
        "kcal": 540,
        "protein": 26,
        "fat": 24,
        "carbs": 52,
        "ingredients": [
          {
            "name": {
              "uz": "Yupqa xamir",
              "ru": "Тонкое тесто",
              "en": "Thin dough",
              "uz-Cyrl": "Юпқа хамир"
            },
            "allergen": true
          },
          {
            "name": {
              "uz": "Qo'y go'shti",
              "ru": "Баранина",
              "en": "Lamb",
              "uz-Cyrl": "Қўй гўшти"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Piyoz",
              "ru": "Лук",
              "en": "Onion",
              "uz-Cyrl": "Пиёз"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Dumba yog'i",
              "ru": "Курдючный жир",
              "en": "Tail fat",
              "uz-Cyrl": "Думба ёғи"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Qaymoq",
              "ru": "Сметана",
              "en": "Sour cream",
              "uz-Cyrl": "Қаймоқ"
            },
            "allergen": true
          },
          {
            "name": {
              "uz": "Zira",
              "ru": "Зира",
              "en": "Cumin",
              "uz-Cyrl": "Зира"
            },
            "allergen": false
          }
        ]
      },
      "ratatouille": {
        "accent": "#b5762e",
        "ring": "#ead2a8",
        "chef": "Kamila Ergasheva",
        "minutes": 30,
        "grams": 300,
        "spice": 0,
        "kcal": 320,
        "protein": 7,
        "fat": 16,
        "carbs": 34,
        "ingredients": [
          {
            "name": {
              "uz": "Qovoqcha",
              "ru": "Цукини",
              "en": "Zucchini",
              "uz-Cyrl": "Қовоқча"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Baqlajon",
              "ru": "Баклажан",
              "en": "Eggplant",
              "uz-Cyrl": "Бақлажон"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Pomidor",
              "ru": "Томаты",
              "en": "Tomato",
              "uz-Cyrl": "Помидор"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Qizil qalampir sousi",
              "ru": "Соус из перца",
              "en": "Red pepper sauce",
              "uz-Cyrl": "Қизил қалампир соуси"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Zaytun moyi",
              "ru": "Оливковое масло",
              "en": "Olive oil",
              "uz-Cyrl": "Зайтун мойи"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Tog' rayhoni",
              "ru": "Тимьян",
              "en": "Thyme",
              "uz-Cyrl": "Тоғ райҳони"
            },
            "allergen": false
          }
        ]
      },
      "cezar": {
        "accent": "#7f9c4a",
        "ring": "#d9e3b8",
        "chef": "Timur Saidov",
        "minutes": 15,
        "grams": 280,
        "spice": 0,
        "kcal": 430,
        "protein": 31,
        "fat": 25,
        "carbs": 18,
        "ingredients": [
          {
            "name": {
              "uz": "Romen salati",
              "ru": "Салат ромэн",
              "en": "Romaine",
              "uz-Cyrl": "Ромен салати"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Grilda tovuq",
              "ru": "Курица гриль",
              "en": "Grilled chicken",
              "uz-Cyrl": "Грилда товуқ"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Parmezan",
              "ru": "Пармезан",
              "en": "Parmesan",
              "uz-Cyrl": "Пармезан"
            },
            "allergen": true
          },
          {
            "name": {
              "uz": "Krutonlar",
              "ru": "Крутоны",
              "en": "Croutons",
              "uz-Cyrl": "Крутонлар"
            },
            "allergen": true
          },
          {
            "name": {
              "uz": "Cherri pomidor",
              "ru": "Томаты черри",
              "en": "Cherry tomatoes",
              "uz-Cyrl": "Черри помидор"
            },
            "allergen": false
          },
          {
            "name": {
              "uz": "Sezar sousi",
              "ru": "Соус цезарь",
              "en": "Caesar dressing",
              "uz-Cyrl": "Сезар соуси"
            },
            "allergen": true
          }
        ]
      }
    }
  },
  "taste": [
    {
      "key": "light",
      "slug": "cezar",
      "glow": "#8fb36a",
      "heat": 0.5
    },
    {
      "key": "veggie",
      "slug": "ratatouille",
      "glow": "#d0673f",
      "heat": 1.1
    },
    {
      "key": "doughy",
      "slug": "manti",
      "glow": "#e3b46c",
      "heat": 1.6
    },
    {
      "key": "hearty",
      "slug": "osh",
      "glow": "#e08a3c",
      "heat": 2.3
    },
    {
      "key": "spicy",
      "slug": "lagmon",
      "glow": "#e2482a",
      "heat": 3
    }
  ],
  "accordion": {
    "slugs": [
      "osh",
      "lagmon",
      "manti",
      "ratatouille",
      "cezar"
    ]
  }
};
