/** Foni olib tashlangan (likopcha shaklidagi) taom rasmlari — public/images/dishes ichida. */
const CUTOUTS = new Set(['osh', 'ratatouille', 'lagmon', 'manti', 'cezar']);

export const isCutout = (slug: string) => CUTOUTS.has(slug);

/**
 * Taom rasmi: avval tayyor kesilgan rasm, keyin admin yuklagan surat, bo'lmasa bo'sh likopcha.
 * Kesilmagan suratlar komponentlarda doira qilib kesib ko'rsatiladi (`isCutout`).
 */
export const dishImage = (slug: string, small = false, url?: string | null) =>
  CUTOUTS.has(slug) ? `/images/dishes/${slug}${small ? '-sm' : ''}.webp` : (url ?? '/images/home/plate.webp');
