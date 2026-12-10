const uz = {
  currency: "so'm",
  nav: { menu: 'Menyu', reserve: 'Joy band qilish', order: 'Buyurtma', about: 'Biz haqimizda' },
  home: {
    title: 'Ratatouille',
    tagline: "Har bir taomda oshpazning qalbi bor",
    reserveCta: 'Stol band qilish',
    menuCta: "Menyuni ko'rish",
  },
  menu: { empty: "Menyu hali qo'shilmagan", unavailable: 'Hozir mavjud emas' },
} as const;

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
export type Messages = Shape<typeof uz>;

const uzCyrl: Messages = {
  currency: 'сўм',
  nav: { menu: 'Меню', reserve: 'Жой банд қилиш', order: 'Буюртма', about: 'Биз ҳақимизда' },
  home: {
    title: 'Ratatouille',
    tagline: 'Ҳар бир таомда ошпазнинг қалби бор',
    reserveCta: 'Стол банд қилиш',
    menuCta: 'Менюни кўриш',
  },
  menu: { empty: 'Меню ҳали қўшилмаган', unavailable: 'Ҳозир мавжуд эмас' },
};

const ru: Messages = {
  currency: 'сум',
  nav: { menu: 'Меню', reserve: 'Бронь', order: 'Заказ', about: 'О нас' },
  home: {
    title: 'Ratatouille',
    tagline: 'В каждом блюде — душа шеф-повара',
    reserveCta: 'Забронировать стол',
    menuCta: 'Смотреть меню',
  },
  menu: { empty: 'Меню пока пустое', unavailable: 'Сейчас недоступно' },
};

const en: Messages = {
  currency: 'UZS',
  nav: { menu: 'Menu', reserve: 'Reserve', order: 'Order', about: 'About' },
  home: {
    title: 'Ratatouille',
    tagline: "Every dish carries the chef's heart",
    reserveCta: 'Book a table',
    menuCta: 'See the menu',
  },
  menu: { empty: 'The menu is empty for now', unavailable: 'Not available right now' },
};

export const messages = { uz, 'uz-Cyrl': uzCyrl, ru, en } satisfies Record<string, Messages>;
