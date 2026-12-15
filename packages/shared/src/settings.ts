/**
 * Restoran sozlamalari: ish vaqti, buyurtma va band qilish qoidalari, aloqa.
 * Bitta yozuv bazada turadi; API, mijoz sayti va admin panel shu funksiyalar bilan
 * hisoblaydi — "ochiqmi", "qaysi vaqtlar bo'sh" degan savolga hamma joyda bir xil javob.
 * Vaqt har doim Toshkent bo'yicha (UTC+5, yozgi vaqt yo'q).
 */
import { z } from 'zod';

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Vaqt HH:MM ko‘rinishida bo‘lsin');
const optUrl = z.url().max(300).nullable();

export const dayHours = z
  .object({ closed: z.boolean(), open: hhmm, close: hhmm })
  .refine((d) => d.closed || toMin(d.close) > toMin(d.open), { message: 'Yopilish vaqti ochilishdan keyin bo‘lsin', path: ['close'] });
export type DayHours = z.infer<typeof dayHours>;

export const restaurantSettings = z.object({
  /** Dushanba → yakshanba, 7 ta kun. */
  week: z.array(dayHours).length(7),
  /** Maxsus yopiq kunlar (bayram, sanitariya kuni): "YYYY-MM-DD". */
  closedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(60),
  ordering: z.object({
    /** Barcha onlayn buyurtmalarni vaqtincha to'xtatish (oshxona to'lib ketganda). */
    paused: z.boolean(),
    pickup: z.boolean(),
    delivery: z.boolean(),
    deliveryFee: z.number().int().min(0).max(1_000_000),
    minDelivery: z.number().int().min(0).max(10_000_000),
    /** Tayyorlashning eng kam vaqti, daqiqa. */
    leadMin: z.number().int().min(10).max(180),
  }),
  reservations: z.object({
    enabled: z.boolean(),
    maxParty: z.number().int().min(1).max(30),
    /** Necha kun oldindan band qilish mumkin. */
    daysAhead: z.number().int().min(1).max(60),
    /** Oxirgi stol yopilishdan necha daqiqa oldin. */
    lastSeatingMin: z.number().int().min(0).max(240),
  }),
  contact: z.object({
    /** Saytda ko'rsatiladigan raqam; null — hali kiritilmagan, ko'rsatilmaydi. */
    phone: z.string().regex(/^\+998\d{9}$/, 'Telefon +998XXXXXXXXX ko‘rinishida bo‘lsin').nullable(),
    address: z.object({ uz: z.string().trim().min(2).max(200), 'uz-Cyrl': z.string().max(200).optional(), ru: z.string().max(200).optional(), en: z.string().max(200).optional() }),
    mapUrl: optUrl,
    instagram: optUrl,
    telegram: optUrl,
  }),
});
export type RestaurantSettings = z.infer<typeof restaurantSettings>;

const day = (open = '11:00', close = '23:00'): DayHours => ({ closed: false, open, close });
/** Baza bo'sh yoki API javob bermasa ishlatiladigan qiymatlar (avvalgi doimiylar bilan bir xil). */
export const DEFAULT_SETTINGS: RestaurantSettings = {
  week: [day(), day(), day(), day(), day(), day(), day()],
  closedDates: [],
  ordering: { paused: false, pickup: true, delivery: true, deliveryFee: 15000, minDelivery: 60000, leadMin: 40 },
  reservations: { enabled: true, maxParty: 8, daysAhead: 7, lastSeatingMin: 60 },
  contact: { phone: null, address: { uz: 'Toshkent', 'uz-Cyrl': 'Тошкент', ru: 'Ташкент', en: 'Tashkent' }, mapUrl: null, instagram: null, telegram: null },
};

// ── Vaqt hisoblari ────────────────────────────────────────────────
const TZ = 5 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, '0');
export function toMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h! * 60 + m!;
}
export const minToHHMM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;

/** Toshkent bo'yicha sana kaliti va kun daqiqasi. */
export function tashkentParts(ms: number) {
  const t = new Date(ms + TZ);
  return { date: t.toISOString().slice(0, 10), minutes: t.getUTCHours() * 60 + t.getUTCMinutes(), weekday: (t.getUTCDay() + 6) % 7 };
}
export const shiftDate = (key: string, d: number) => new Date(Date.parse(`${key}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);
/** "YYYY-MM-DD" + "HH:MM" (Toshkent) → epoch ms. */
export const tashkentMs = (date: string, time: string) => Date.parse(`${date}T${time}:00+05:00`);

/** Shu kunning ish vaqti; yopiq bo'lsa null. */
export function hoursOn(s: RestaurantSettings, date: string): { open: number; close: number } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || s.closedDates.includes(date)) return null;
  const wd = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  const d = s.week[wd];
  return !d || d.closed ? null : { open: toMin(d.open), close: toMin(d.close) };
}

/** Hozir restoran ochiqmi (zal uchun). */
export function isOpenAt(s: RestaurantSettings, ms: number): boolean {
  const p = tashkentParts(ms);
  const h = hoursOn(s, p.date);
  return !!h && p.minutes >= h.open && p.minutes < h.close;
}

/** Keyingi ochilish: bugun keyinroq yoki keyingi ochiq kun. */
export function nextOpening(s: RestaurantSettings, ms: number): { date: string; time: string } | null {
  const p = tashkentParts(ms);
  for (let i = 0; i < 14; i++) {
    const date = shiftDate(p.date, i);
    const h = hoursOn(s, date);
    if (h && (i > 0 || p.minutes < h.open)) return { date, time: minToHHMM(h.open) };
  }
  return null;
}

export interface OrderSlot {
  iso: string;
  label: string;
  day: 'today' | 'tomorrow';
}
const STEP = 15;
/** Buyurtma uchun 15 daqiqalik vaqtlar: bugun (qolgani) va ertaga. */
export function orderSlots(s: RestaurantSettings, ms: number): OrderSlot[] {
  const out: OrderSlot[] = [];
  const p = tashkentParts(ms);
  const push = (date: string, from: number, d: OrderSlot['day']) => {
    const h = hoursOn(s, date);
    if (!h) return;
    const first = Math.max(h.open + 30, from);
    for (let m = Math.ceil(first / STEP) * STEP; m <= h.close - 30; m += STEP) out.push({ iso: new Date(tashkentMs(date, minToHHMM(m))).toISOString(), label: minToHHMM(m), day: d });
  };
  push(p.date, p.minutes + s.ordering.leadMin, 'today');
  push(shiftDate(p.date, 1), 0, 'tomorrow');
  return out;
}

/** "Iloji boricha tez" buyurtma hozir qabul qilinadimi. */
export function canOrderNow(s: RestaurantSettings, ms: number): boolean {
  const p = tashkentParts(ms);
  const h = hoursOn(s, p.date);
  return !!h && p.minutes >= h.open && p.minutes + s.ordering.leadMin <= h.close;
}

/** Band qilish vaqtlari (30 daqiqa qadam) berilgan kun uchun. */
export function reservationSlots(s: RestaurantSettings, date: string): string[] {
  const h = hoursOn(s, date);
  if (!h) return [];
  const out: string[] = [];
  for (let m = Math.ceil(h.open / 30) * 30; m <= h.close - s.reservations.lastSeatingMin; m += 30) out.push(minToHHMM(m));
  return out;
}

/**
 * Server tekshiruvi: buyurtmani qabul qilish mumkinmi. Xato bo'lsa sabab matnini qaytaradi.
 * `scheduledFor` bo'lmasa — iloji boricha tez.
 */
export function orderProblem(s: RestaurantSettings, type: 'pickup' | 'delivery' | 'dine_in', scheduledFor: string | undefined, now: number): string | null {
  if (s.ordering.paused) return 'Onlayn buyurtma vaqtincha to‘xtatilgan';
  if (type === 'delivery' && !s.ordering.delivery) return 'Yetkazib berish hozir ishlamayapti';
  if (type === 'pickup' && !s.ordering.pickup) return 'Olib ketish hozir ishlamayapti';
  if (!scheduledFor) return canOrderNow(s, now) ? null : 'Restoran hozir buyurtma qabul qilmaydi';
  const ms = Date.parse(scheduledFor);
  if (ms < now + (s.ordering.leadMin - 5) * 60_000) return 'Bu vaqtga tayyorlab ulgurmaymiz';
  if (ms > now + 3 * 86_400_000) return 'Juda uzoq vaqt tanlangan';
  const p = tashkentParts(ms);
  const h = hoursOn(s, p.date);
  if (!h || p.minutes < h.open || p.minutes > h.close - 15) return 'Bu vaqtda restoran yopiq';
  return null;
}

/** Server tekshiruvi: band qilish so'rovi. */
export function reservationProblem(s: RestaurantSettings, startsAt: string, partySize: number, now: number): string | null {
  if (!s.reservations.enabled) return 'Onlayn band qilish vaqtincha yopiq';
  if (partySize > s.reservations.maxParty) return `Onlayn ${s.reservations.maxParty} kishigacha band qilinadi — kattaroq davra uchun qo‘ng‘iroq qiling`;
  const ms = Date.parse(startsAt);
  const p = tashkentParts(ms);
  if (p.date > shiftDate(tashkentParts(now).date, s.reservations.daysAhead)) return 'Bu sana uchun hali band qilib bo‘lmaydi';
  const h = hoursOn(s, p.date);
  if (!h || p.minutes < h.open || p.minutes > h.close - s.reservations.lastSeatingMin) return 'Bu vaqtda restoran yopiq';
  return null;
}
