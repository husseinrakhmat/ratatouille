/**
 * Taom surati: bazadagi `image_url`, bo'lmasa loyihadagi tayyor surat.
 * Hech biri bo'lmasa `null` — komponent nafis "surat tez orada" likopchasini chizadi.
 * Haqiqiy suratlar kelganda admin paneldan `image_url` to'ldiriladi.
 */
const LOCAL = new Set(['osh', 'lagmon', 'manti', 'ratatouille', 'cezar']);

export function menuImage(item: { slug: string; imageUrl: string | null }, small = false): string | null {
  if (item.imageUrl) return item.imageUrl;
  return LOCAL.has(item.slug) ? `/images/dishes/${item.slug}${small ? '-sm' : ''}.webp` : null;
}
