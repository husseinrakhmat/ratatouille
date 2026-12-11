/**
 * Ta'm murvati: har bir bo'linma menyudagi bitta taomga olib boradi.
 * heat — plita olovining balandligi (0…3), glow — fondagi iliq nur rangi.
 */
export type TasteKey = 'spicy' | 'hearty' | 'doughy' | 'light' | 'veggie';
export interface Taste {
  key: TasteKey;
  slug: string;
  glow: string;
  heat: number;
}

export const TASTES: Taste[] = [
  { key: 'light', slug: 'cezar', glow: '#8fb36a', heat: 0.5 },
  { key: 'veggie', slug: 'ratatouille', glow: '#d0673f', heat: 1.1 },
  { key: 'doughy', slug: 'manti', glow: '#e3b46c', heat: 1.6 },
  { key: 'hearty', slug: 'osh', glow: '#e08a3c', heat: 2.3 },
  { key: 'spicy', slug: 'lagmon', glow: '#e2482a', heat: 3 },
];

/** Plita murvatidagidek: 240° yoyda 5 ta belgi. */
export const SWEEP = 240;
export const angleOf = (i: number) => -SWEEP / 2 + (SWEEP / (TASTES.length - 1)) * i;
