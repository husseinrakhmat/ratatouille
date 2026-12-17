import { toCyrillic, type Locale, type LocalizedText } from '@ratatouille/shared/i18n';

/**
 * Blog yordamchilari. Maqolalar va oshpazlar so'zi bazadan keladi (`useBlog`, admin: /admin/blog).
 * Kirill yozuvi kiritilmagan bo'lsa lotindan avtomatik o'giriladi.
 */
export const tr = (t: LocalizedText, lang: Locale) => (lang === 'uz-Cyrl' ? t['uz-Cyrl'] || toCyrillic(t.uz) : t[lang] || t.uz);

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
