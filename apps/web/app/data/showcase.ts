import type { Locale } from '@ratatouille/shared/i18n';

/**
 * "Bugun stolimizda" vitrinasi uchun qo'shimcha ma'lumot (rasm, rang, oshpaz,
 * tarkib, ozuqaviy qiymat). Nomi, narxi va tavsifi API'dan keladi.
 * Admin panel tayyor bo'lgach bu ma'lumotlar bazaga ko'chiriladi.
 */
type T = Record<Locale, string>;

export interface Ingredient {
  name: T;
  allergen?: boolean;
}

export interface Showcase {
  accent: string; // reyting nishoni va fon halqasi rangi
  ring: string; // fondagi katta halqa (och) rangi
  rating: number;
  votes: number;
  likes: number;
  chef: string;
  minutes: number;
  grams: number;
  spice: 0 | 1 | 2 | 3;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  ingredients: Ingredient[];
}

const i = (uz: string, uzCyrl: string, ru: string, en: string, allergen = false): Ingredient => ({
  name: { uz, 'uz-Cyrl': uzCyrl, ru, en },
  allergen,
});

export const SHOWCASE: Record<string, Showcase> = {
  osh: {
    accent: '#e08a3c',
    ring: '#f1c9a3',
    rating: 4.9,
    votes: 312,
    likes: 184,
    chef: 'Akmal Yusupov',
    minutes: 25,
    grams: 380,
    spice: 0,
    kcal: 690,
    protein: 24,
    fat: 31,
    carbs: 78,
    ingredients: [
      i('Devzira guruch', 'Девзира гуруч', 'Рис девзира', 'Devzira rice'),
      i('Sariq sabzi', 'Сариқ сабзи', 'Жёлтая морковь', 'Yellow carrot'),
      i("Qo'y go'shti", 'Қўй гўшти', 'Баранина', 'Lamb'),
      i('Qazi', 'Қази', 'Казы', 'Kazi sausage'),
      i('Bedana tuxumi', 'Бедана тухуми', 'Перепелиные яйца', 'Quail eggs', true),
      i("No'xat", 'Нўхат', 'Нут', 'Chickpeas'),
      i('Sarimsoq', 'Саримсоқ', 'Чеснок', 'Garlic'),
    ],
  },
  lagmon: {
    accent: '#c8443a',
    ring: '#efb7a8',
    rating: 4.8,
    votes: 264,
    likes: 151,
    chef: 'Dilshod Karimov',
    minutes: 20,
    grams: 420,
    spice: 2,
    kcal: 610,
    protein: 29,
    fat: 18,
    carbs: 82,
    ingredients: [
      i("Qo'lda cho'zilgan ugra", 'Қўлда чўзилган угра', 'Тянутая лапша', 'Hand-pulled noodles', true),
      i("Mol go'shti", 'Мол гўшти', 'Говядина', 'Beef'),
      i("Bulg'or qalampiri", 'Булғор қалампири', 'Болгарский перец', 'Bell pepper'),
      i('Pomidor', 'Помидор', 'Томаты', 'Tomato'),
      i('Sarimsoq', 'Саримсоқ', 'Чеснок', 'Garlic'),
      i("Ko'katlar", 'Кўкатлар', 'Зелень', 'Fresh herbs'),
    ],
  },
  manti: {
    accent: '#8a9a6b',
    ring: '#d6dcc0',
    rating: 4.7,
    votes: 198,
    likes: 122,
    chef: 'Nodira Rahimova',
    minutes: 35,
    grams: 330,
    spice: 1,
    kcal: 540,
    protein: 26,
    fat: 24,
    carbs: 52,
    ingredients: [
      i('Yupqa xamir', 'Юпқа хамир', 'Тонкое тесто', 'Thin dough', true),
      i("Qo'y go'shti", 'Қўй гўшти', 'Баранина', 'Lamb'),
      i('Piyoz', 'Пиёз', 'Лук', 'Onion'),
      i('Dumba yog\'i', 'Думба ёғи', 'Курдючный жир', 'Tail fat'),
      i('Qaymoq', 'Қаймоқ', 'Сметана', 'Sour cream', true),
      i('Zira', 'Зира', 'Зира', 'Cumin'),
    ],
  },
  ratatouille: {
    accent: '#b5762e',
    ring: '#ead2a8',
    rating: 4.9,
    votes: 141,
    likes: 97,
    chef: 'Kamila Ergasheva',
    minutes: 30,
    grams: 300,
    spice: 0,
    kcal: 320,
    protein: 7,
    fat: 16,
    carbs: 34,
    ingredients: [
      i('Qovoqcha', 'Қовоқча', 'Цукини', 'Zucchini'),
      i('Baqlajon', 'Бақлажон', 'Баклажан', 'Eggplant'),
      i('Pomidor', 'Помидор', 'Томаты', 'Tomato'),
      i('Qizil qalampir sousi', 'Қизил қалампир соуси', 'Соус из перца', 'Red pepper sauce'),
      i('Zaytun moyi', 'Зайтун мойи', 'Оливковое масло', 'Olive oil'),
      i('Tog\' rayhoni', 'Тоғ райҳони', 'Тимьян', 'Thyme'),
    ],
  },
  cezar: {
    accent: '#7f9c4a',
    ring: '#d9e3b8',
    rating: 4.6,
    votes: 176,
    likes: 88,
    chef: 'Timur Saidov',
    minutes: 15,
    grams: 280,
    spice: 0,
    kcal: 430,
    protein: 31,
    fat: 25,
    carbs: 18,
    ingredients: [
      i('Romen salati', 'Ромен салати', 'Салат ромэн', 'Romaine'),
      i('Grilda tovuq', 'Грилда товуқ', 'Курица гриль', 'Grilled chicken'),
      i('Parmezan', 'Пармезан', 'Пармезан', 'Parmesan', true),
      i('Krutonlar', 'Крутонлар', 'Крутоны', 'Croutons', true),
      i('Cherri pomidor', 'Черри помидор', 'Томаты черри', 'Cherry tomatoes'),
      i('Sezar sousi', 'Сезар соуси', 'Соус цезарь', 'Caesar dressing', true),
    ],
  },
};

export const FALLBACK: Showcase = {
  accent: '#a0613a',
  ring: '#e8d3bd',
  rating: 4.7,
  votes: 0,
  likes: 0,
  chef: 'Ratatouille',
  minutes: 25,
  grams: 350,
  spice: 0,
  kcal: 500,
  protein: 20,
  fat: 20,
  carbs: 50,
  ingredients: [],
};

export const dishImage = (slug: string, small = false) =>
  SHOWCASE[slug] ? `/images/dishes/${slug}${small ? '-sm' : ''}.webp` : '/images/home/plate.webp';
