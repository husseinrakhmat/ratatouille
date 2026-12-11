import { messages, type Messages } from './messages.js';

export { toCyrillic, cyrillicTree } from './cyrillic.js';

/** Sayt, bot va ilova bir xil tillarni ishlatadi. */
export const locales = ['uz', 'uz-Cyrl', 'ru', 'en'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'uz';

export const localeNames: Record<Locale, string> = {
  uz: "O'zbekcha",
  'uz-Cyrl': 'Ўзбекча',
  ru: 'Русский',
  en: 'English',
};

export const isLocale = (v: string): v is Locale => (locales as readonly string[]).includes(v);
export const getMessages = (locale: Locale): Messages => messages[locale];

/** Bazadagi ko'p tilli matn: { uz: "...", ru: "..." }. Tarjima bo'lmasa o'zbekchasi qaytadi. */
export type LocalizedText = Partial<Record<Locale, string>> & { uz: string };
export const pickText = (text: LocalizedText, locale: Locale): string => text[locale] ?? text.uz;

/**
 * Narxni so'mda formatlash. Intl o'rniga qo'lda: Node va brauzer ICU'si "uz" uchun
 * turlicha natija berib, server va mijoz HTML'i mos kelmay qoladi.
 */
export const formatPrice = (amount: number, locale: Locale): string =>
  `${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'en' ? ',' : ' ')} ${messages[locale].currency}`;

export type { Messages };
