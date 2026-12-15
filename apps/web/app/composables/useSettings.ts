import { DEFAULT_SETTINGS, hoursOn, isOpenAt, nextOpening, tashkentParts, type RestaurantSettings } from '@ratatouille/shared';
import { pickText, type Locale } from '@ratatouille/shared/i18n';

/**
 * Restoran sozlamalari (ish vaqti, narxlar, aloqa) — admin panelda o'zgartiriladi.
 * API javob bermasa standart qiymatlar bilan ishlaydi, sayt hech qachon bo'sh qolmaydi.
 */
export function useSettings() {
  const config = useRuntimeConfig().public;
  const { data } = useFetch<RestaurantSettings>('/settings', { baseURL: config.apiUrl, key: 'settings', default: () => DEFAULT_SETTINGS, server: true });
  const settings = computed<RestaurantSettings>(() => data.value ?? DEFAULT_SETTINGS);
  return settings;
}

/** "Har kuni 11:00 – 23:00" yoki "Dush–Jum 11:00 – 23:00 · Shan–Yak 12:00 – 00:00". */
export function hoursSummary(s: RestaurantSettings, t: (k: string, p?: Record<string, unknown>) => string): string {
  const names = t('hours.wd').split(',');
  const key = (i: number) => (s.week[i]!.closed ? 'off' : `${s.week[i]!.open}-${s.week[i]!.close}`);
  if (new Set(s.week.map((_, i) => key(i))).size === 1 && !s.week[0]!.closed) return t('hours.daily', { from: s.week[0]!.open, to: s.week[0]!.close });
  const groups: { a: number; b: number; k: string }[] = [];
  s.week.forEach((_, i) => {
    const last = groups.at(-1);
    if (last && last.k === key(i)) last.b = i;
    else groups.push({ a: i, b: i, k: key(i) });
  });
  return groups
    .map((g) => {
      const days = g.a === g.b ? names[g.a] : `${names[g.a]}–${names[g.b]}`;
      const d = s.week[g.a]!;
      return d.closed ? t('hours.off', { days }) : t('hours.span', { days, from: d.open, to: d.close });
    })
    .join(' · ');
}

/** Hozirgi holat: ochiq (qachongacha) yoki yopiq (qachon ochiladi: "11:00" yoki "Dush 11:00"). Faqat brauzerda. */
export function openState(s: RestaurantSettings, t: (k: string) => string, now = Date.now()) {
  const p = tashkentParts(now);
  if (isOpenAt(s, now)) {
    const c = hoursOn(s, p.date)!.close;
    return { open: true, time: `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}` };
  }
  const n = nextOpening(s, now);
  if (!n) return { open: false, time: '' };
  const wd = t('hours.wd').split(',')[(new Date(`${n.date}T00:00:00Z`).getUTCDay() + 6) % 7];
  return { open: false, time: n.date === p.date ? n.time : `${wd} ${n.time}` };
}

export const addressOf = (s: RestaurantSettings, lang: Locale) => pickText(s.contact.address, lang);
export const telHref = (phone: string) => `tel:${phone}`;
export const prettyTel = (p: string) => p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');
