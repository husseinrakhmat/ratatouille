import type { Locale } from '@ratatouille/shared/i18n';

/**
 * Blog maqolalari va oshpazlar so'zi. Matn o'zbek (lotin), rus va ingliz tilida yoziladi;
 * kirill yozuvi lotindan avtomatik o'giriladi. Admin panel tayyor bo'lgach bazaga ko'chadi.
 */
type Text3 = { uz: string; ru: string; en: string };

export type BlogCategory = 'recipes' | 'secrets' | 'news';

export interface Article {
  slug: string;
  category: BlogCategory;
  dish: string; // /images/dishes/<dish>.webp va menyudagi taom
  date: string; // ISO
  minutes: number;
  author: string;
  title: Text3;
  excerpt: Text3;
  body: Text3[];
}

export interface ChefWord {
  name: string;
  role: Text3;
  dish: string;
  quote: Text3;
}

// ── Lotin → kirill (o'zbek) ─────────────────────────────────────────
const PAIRS: [string, string][] = [
  ["o'", 'ў'], ['oʻ', 'ў'], ["g'", 'ғ'], ['gʻ', 'ғ'], ['sh', 'ш'], ['ch', 'ч'], ['ng', 'нг'],
  ['yo', 'ё'], ['yu', 'ю'], ['ya', 'я'], ['ye', 'е'],
];
const SINGLE: Record<string, string> = {
  a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н',
  o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', "'": 'ъ', 'ʼ': 'ъ',
};

export function toCyrillic(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const rest = text.slice(i).toLowerCase();
    const pair = PAIRS.find(([lat]) => rest.startsWith(lat));
    const upper = text[i] !== text[i]!.toLowerCase();
    let cyr: string;
    let len: number;
    if (pair) {
      cyr = pair[1];
      len = pair[0].length;
    } else if (rest[0] === 'e' && (i === 0 || /[\s("«—-]/.test(text[i - 1]!))) {
      cyr = 'э'; // so'z boshidagi "e"
      len = 1;
    } else {
      cyr = SINGLE[rest[0]!] ?? text[i]!;
      len = 1;
    }
    out += upper ? cyr.charAt(0).toUpperCase() + cyr.slice(1) : cyr;
    i += len;
  }
  return out;
}

export const tr = (t: Text3, lang: Locale) => (lang === 'uz-Cyrl' ? toCyrillic(t.uz) : t[lang]);

// ── Maqolalar ───────────────────────────────────────────────────────
export const ARTICLES: Article[] = [
  {
    slug: 'lagmon-ugra',
    category: 'recipes',
    dish: 'lagmon',
    date: '2026-12-02',
    minutes: 6,
    author: 'Dilshod Karimov',
    title: { uz: "Uyda haqiqiy lag'mon: ugrani qo'lda cho'zish sirlari", ru: 'Настоящий лагман дома: секреты тянутой лапши', en: 'Real lagman at home: the secret of hand-pulled noodles' },
    excerpt: { uz: "Xamirning dam olishi, tuzli suv va sabr — ugra uzilmasligi uchun uchta qoida.", ru: 'Отдых теста, солёная вода и терпение — три правила, чтобы лапша не рвалась.', en: 'Resting dough, salted water and patience — three rules for noodles that never snap.' },
    body: [
      { uz: "Lag'monning yuragi — ugra. Xamirni qattiq qorib, kamida bir soat dam berasiz: shu vaqtda kleykovina bo'shashadi va xamir cho'ziluvchan bo'ladi.", ru: 'Сердце лагмана — лапша. Замесите крутое тесто и дайте ему отдохнуть хотя бы час: клейковина расслабится, тесто станет тянуться.', en: 'The heart of lagman is the noodle. Knead a firm dough and let it rest for at least an hour so the gluten relaxes and the dough stretches.' },
      { uz: "Cho'zishdan oldin xamirni tuzli suv va ozgina moy bilan yog'lang. Ugrani silkitib, stolga urib cho'zing — shoshilsangiz uziladi.", ru: 'Перед вытягиванием смажьте тесто солёной водой с каплей масла. Тяните, встряхивая и ударяя о стол — поспешите, и лапша порвётся.', en: 'Before pulling, brush the dough with salted water and a little oil. Stretch it by swinging and slapping it on the table — rush it and it tears.' },
      { uz: "Vaju uchun go'shtni baland olovda tez qovuring, sabzavotlarni esa oxirida qo'shing: ular qarsillab turishi kerak.", ru: 'Для соуса быстро обжарьте мясо на сильном огне, а овощи добавьте в конце — они должны остаться хрустящими.', en: 'For the sauce, sear the meat fast over high heat and add the vegetables last — they should stay crisp.' },
    ],
  },
  {
    slug: 'toshkent-oshi',
    category: 'recipes',
    dish: 'osh',
    date: '2026-11-24',
    minutes: 8,
    author: 'Akmal Yusupov',
    title: { uz: 'Toshkent oshi: qozon, zirvak va sabr', ru: 'Ташкентский плов: казан, зирвак и терпение', en: 'Tashkent plov: the kazan, the zirvak and patience' },
    excerpt: { uz: "Nega guruchni zirvak tayyor bo'lgandagina solamiz va nega qopqoqni ochmaymiz.", ru: 'Почему рис кладут только когда готов зирвак и почему крышку не открывают.', en: 'Why the rice goes in only when the zirvak is ready, and why the lid stays shut.' },
    body: [
      { uz: "Osh qozondan boshlanadi: qalin devorli qozon issiqlikni bir tekis ushlaydi. Moyni tutun chiqquncha qizdirib, go'shtni bo'lak-bo'lak qilib qovuramiz.", ru: 'Плов начинается с казана: толстые стенки держат жар равномерно. Раскаляем масло до дымка и обжариваем мясо кусками.', en: 'Plov starts with the kazan: thick walls hold heat evenly. Heat the oil until it smokes and sear the meat in pieces.' },
      { uz: "Zirvak — sabzi, piyoz va go'shtdan iborat asos. Sabzini somon qilib to'g'raymiz va u yumshaguncha shoshmaymiz.", ru: 'Зирвак — основа из моркови, лука и мяса. Морковь режем соломкой и не торопимся, пока она не станет мягкой.', en: 'Zirvak is the base of carrot, onion and meat. Cut the carrot into thin batons and take your time until it softens.' },
      { uz: "Guruch solingach, suv bug'languncha olovni baland tuting, keyin qopqoqni yopib 25 daqiqa dam bering. Qopqoqni ochmang — bug' ishini qilsin.", ru: 'После риса держите сильный огонь, пока вода не уйдёт, затем закройте крышку на 25 минут. Не открывайте — пусть работает пар.', en: 'After adding the rice keep the heat high until the water is gone, then cover for 25 minutes. Do not lift the lid — let the steam work.' },
    ],
  },
  {
    slug: 'manti-xamiri',
    category: 'secrets',
    dish: 'manti',
    date: '2026-11-18',
    minutes: 5,
    author: 'Nodira Rahimova',
    title: { uz: "Manti xamiri nega yupqa bo'lishi kerak", ru: 'Почему тесто для мантов должно быть тонким', en: 'Why manti dough must be paper-thin' },
    excerpt: { uz: "Yupqa xamir sharbatni ushlaydi, qalin xamir esa ta'mni yashiradi.", ru: 'Тонкое тесто держит сок, а толстое прячет вкус.', en: 'Thin dough holds the juices; thick dough hides the flavour.' },
    body: [
      { uz: "Yaxshi mantida xamir orqali qiyma ko'rinib turadi. Xamirni tuxumsiz, iliq suvda qoramiz — shunda u cho'zilib, yirtilmaydi.", ru: 'У хороших мантов начинка просвечивает сквозь тесто. Месим без яиц, на тёплой воде — так оно тянется и не рвётся.', en: 'In good manti you can see the filling through the dough. Knead it without egg, with warm water, so it stretches without tearing.' },
      { uz: "Qiymani pichoqda to'g'raymiz, go'sht maydalagichda emas: bo'laklar sharbatni ichida saqlaydi.", ru: 'Начинку рубим ножом, а не в мясорубке: кусочки удерживают сок внутри.', en: 'Chop the filling with a knife, not a grinder: small pieces keep the juice inside.' },
    ],
  },
  {
    slug: 'ratatuy-spiral',
    category: 'secrets',
    dish: 'ratatouille',
    date: '2026-11-09',
    minutes: 4,
    author: 'Kamila Ergasheva',
    title: { uz: "Ratatuy: sabzavotlarni spiral qilib terish", ru: 'Рататуй: как выложить овощи спиралью', en: 'Ratatouille: laying vegetables in a spiral' },
    excerpt: { uz: "Bir xil qalinlik, bir xil diametr va pastdagi sous — chiroyli spiralning uch sharti.", ru: 'Одинаковая толщина, одинаковый диаметр и соус снизу — три условия красивой спирали.', en: 'Even thickness, matching diameters and sauce underneath — three rules for a perfect spiral.' },
    body: [
      { uz: "Qovoqcha, baqlajon va pomidorni diametri bir xil bo'ladigan qilib tanlang va 2 mm qilib kesing.", ru: 'Подберите цукини, баклажан и томаты одного диаметра и нарежьте по 2 мм.', en: 'Pick zucchini, eggplant and tomatoes of the same diameter and slice them 2 mm thin.' },
      { uz: "Pastga qizil qalampir sousini yoying, ustidan bo'laklarni navbatma-navbat spiral qilib tering va pergament bilan yopib pishiring.", ru: 'Распределите на дне соус из перца, выложите ломтики по очереди спиралью и запекайте под пергаментом.', en: 'Spread red pepper sauce on the base, layer the slices alternately in a spiral and bake under parchment.' },
    ],
  },
  {
    slug: 'yangi-sezar',
    category: 'news',
    dish: 'cezar',
    date: '2026-12-06',
    minutes: 3,
    author: 'Timur Saidov',
    title: { uz: 'Yangi menyu: Sezar salatining bizdagi talqini', ru: 'Новое меню: наш взгляд на салат Цезарь', en: 'New on the menu: our take on the Caesar salad' },
    excerpt: { uz: "Grilda tovuq, uyda pishgan krutonlar va sousni har kuni o'zimiz tayyorlaymiz.", ru: 'Курица гриль, домашние крутоны и соус, который мы готовим каждый день.', en: 'Grilled chicken, house-baked croutons and a dressing we make fresh every day.' },
    body: [
      { uz: "Sezar sousini har kuni ertalab tayyorlaymiz: tuxum sarig'i, limon, sarimsoq va parmezan.", ru: 'Соус Цезарь готовим каждое утро: желток, лимон, чеснок и пармезан.', en: 'We make the Caesar dressing every morning: egg yolk, lemon, garlic and parmesan.' },
      { uz: "Krutonlar kechagi nonimizdan, zaytun moyi va tog' rayhoni bilan pechda quritiladi.", ru: 'Крутоны — из вчерашнего хлеба, подсушенного в печи с оливковым маслом и тимьяном.', en: "The croutons come from yesterday's bread, dried in the oven with olive oil and thyme." },
    ],
  },
  {
    slug: 'oshpazlar-bilan',
    category: 'news',
    dish: 'osh',
    date: '2026-11-30',
    minutes: 4,
    author: 'Ratatouille',
    title: { uz: 'Oshpazlarimiz bilan tanishing', ru: 'Знакомьтесь: наши повара', en: 'Meet our chefs' },
    excerpt: { uz: "Besh oshpaz, ikki oshxona an'anasi va bitta umumiy qoida: mahsulot har kuni yangi.", ru: 'Пять поваров, две кухонные традиции и одно общее правило: продукты всегда свежие.', en: 'Five chefs, two kitchen traditions and one shared rule: produce is fresh every day.' },
    body: [
      { uz: "Oshxonamizda milliy taomlar va Yevropa oshxonasi yonma-yon pishadi. Har bir oshpaz o'z taomiga javob beradi.", ru: 'На нашей кухне национальные блюда и европейская кухня готовятся бок о бок. Каждый повар отвечает за своё блюдо.', en: 'In our kitchen Uzbek classics and European dishes are cooked side by side. Every chef owns their dish.' },
      { uz: "Ertalab bozordan kelgan mahsulot kechqurun likopchada bo'ladi — bizning yagona qat'iy qoidamiz shu.", ru: 'Продукты, утром привезённые с базара, вечером уже на тарелке — это наше единственное строгое правило.', en: 'What arrives from the bazaar in the morning is on the plate by evening — our one strict rule.' },
    ],
  },
];

// ── Oshpazlar so'zi ─────────────────────────────────────────────────
export const CHEFS: ChefWord[] = [
  {
    name: 'Akmal Yusupov',
    role: { uz: 'Bosh oshpaz · osh ustasi', ru: 'Шеф-повар · мастер плова', en: 'Head chef · plov master' },
    dish: 'osh',
    quote: { uz: "Osh — shoshilmaydiganlarning taomi. Qozon oldida turganimda soatga emas, sabziga qarayman: u qachon tayyor bo'lsa, o'shanda guruch solinadi.", ru: 'Плов — блюдо для тех, кто не спешит. У казана я смотрю не на часы, а на морковь: рис идёт тогда, когда готова она.', en: 'Plov is food for people who do not rush. At the kazan I watch the carrots, not the clock: the rice goes in when they are ready.' },
  },
  {
    name: 'Dilshod Karimov',
    role: { uz: "Lag'mon ustasi", ru: 'Мастер лагмана', en: 'Lagman master' },
    dish: 'lagmon',
    quote: { uz: "Ugrani har kuni ertalab qo'lda cho'zamiz. Mehmon birinchi qoshiqdayoq farqni sezadi — buni hech qanday mashina bera olmaydi.", ru: 'Лапшу мы тянем руками каждое утро. Гость чувствует разницу с первой ложки — этого не даст ни одна машина.', en: 'We pull the noodles by hand every morning. Guests feel the difference from the first bite — no machine can give you that.' },
  },
  {
    name: 'Nodira Rahimova',
    role: { uz: 'Xamir ustasi', ru: 'Мастер теста', en: 'Pastry and dough chef' },
    dish: 'manti',
    quote: { uz: "Mantining siri — onamning qo'li. Xamirni yupqa yoyaman, qiymani pichoqda to'g'rayman va har birini o'zim tugaman.", ru: 'Секрет мантов — мамины руки. Раскатываю тесто тонко, рублю начинку ножом и защипываю каждый сама.', en: "The secret of manti is my mother's hands. I roll the dough thin, chop the filling by knife and pinch every one myself." },
  },
];

// ── Sana: "2 dekabr" — Intl'ning o'zbekcha natijasi server va brauzerda farq qiladi, shuning uchun o'zimiz ──
const MONTHS: Record<Locale, string[]> = {
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
  'uz-Cyrl': ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентабр', 'октабр', 'ноябр', 'декабр'],
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};
export function formatDay(iso: string, lang: Locale) {
  const [, m, d] = iso.split('-').map(Number);
  const month = MONTHS[lang][m! - 1];
  return lang === 'en' ? `${month} ${d}` : `${d} ${month}`;
}
