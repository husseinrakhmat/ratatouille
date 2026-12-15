
/**
 * Toshkent vaqti (UTC+5, yozgi vaqt yo'q) bilan ishlash. Brauzer qaysi
 * mintaqada bo'lmasin, vaqt oraliqlari restoran soati bo'yicha chiqadi.
 */
const TZ_MS = 5 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, '0');

/** ISO vaqtni Toshkent soati bilan "14:30" ko'rinishida. */
export function tashkentClock(iso: string): string {
  const t = new Date(new Date(iso).getTime() + TZ_MS);
  return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
}

/** ISO sana Toshkentda bugunmi. */
export function isTashkentToday(iso: string, now = Date.now()): boolean {
  const a = new Date(new Date(iso).getTime() + TZ_MS);
  const b = new Date(now + TZ_MS);
  return a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();
}

/** Toshkent bo'yicha kunlar farqi: 0 — bugun, 1 — ertaga, -1 — kecha. */
export function tashkentDayDiff(iso: string, now = Date.now()): number {
  const day = (ms: number) => Math.floor((ms + TZ_MS) / 86_400_000);
  return day(new Date(iso).getTime()) - day(now);
}

/** "dd.mm" ko'rinishidagi sana (Toshkent bo'yicha). */
export function tashkentDate(iso: string): string {
  const t = new Date(new Date(iso).getTime() + TZ_MS);
  return `${pad(t.getUTCDate())}.${pad(t.getUTCMonth() + 1)}`;
}

const UZ_WD = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const UZ_MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const CY_WD = ['якшанба', 'душанба', 'сешанба', 'чоршанба', 'пайшанба', 'жума', 'шанба'];
const CY_MON = ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];

/**
 * Sana nomlari: brauzerlar o'zbek oy/hafta nomlarini bilmaydi ("M12" chiqaradi),
 * shuning uchun uz va uz-Cyrl uchun o'zimizniki, ru/en uchun Intl.
 */
export function tashkentDayLabel(iso: string, locale: string): { weekday: string; date: string } {
  const t = new Date(new Date(iso).getTime() + TZ_MS);
  const wd = t.getUTCDay(), d = t.getUTCDate(), m = t.getUTCMonth();
  if (locale === 'uz') return { weekday: UZ_WD[wd]!, date: `${d}-${UZ_MON[m]}` };
  if (locale === 'uz-Cyrl') return { weekday: CY_WD[wd]!, date: `${d}-${CY_MON[m]}` };
  const tag = locale === 'ru' ? 'ru-RU' : 'en-GB';
  const o = { timeZone: 'Asia/Tashkent' } as const;
  const date = new Date(iso);
  return { weekday: date.toLocaleDateString(tag, { ...o, weekday: 'long' }), date: date.toLocaleDateString(tag, { ...o, day: 'numeric', month: 'long' }) };
}
