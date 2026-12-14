import { formatPrice, pickText, type LocalizedText } from '@ratatouille/shared/i18n';

/** Admin paneli uchun formatlar: hamma vaqt Toshkent soati bo'yicha, til — o'zbekcha. */
const TZ = 5 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, '0');

export const hhmm = (iso: string | Date) => {
  const t = new Date(new Date(iso).getTime() + TZ);
  return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
};
/** Toshkent bo'yicha "YYYY-MM-DD". */
export const dayKey = (iso: string | Date | number) => new Date(new Date(iso).getTime() + TZ).toISOString().slice(0, 10);
/** Toshkent kunining boshidan beri o'tgan daqiqalar. */
export const minuteOfDay = (iso: string) => {
  const t = new Date(new Date(iso).getTime() + TZ);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
};
export const sum = (v: number) => formatPrice(v, 'uz');
export const dish = (n: LocalizedText) => pickText(n, 'uz');
export const minutesSince = (iso: string, now = Date.now()) => Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
export const shiftDay = (key: string, d: number) => new Date(Date.parse(`${key}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10);

const WD = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
export const dayParts = (key: string) => {
  const d = new Date(`${key}T00:00:00Z`);
  return { wd: WD[d.getUTCDay()]!, d: d.getUTCDate(), m: MON[d.getUTCMonth()]! };
};
/** "+998 90 123 45 67" */
export const prettyPhone = (p: string) => p.replace(/^\+998(\d{2})(\d{3})(\d{2})(\d{2})$/, '+998 $1 $2 $3 $4');
