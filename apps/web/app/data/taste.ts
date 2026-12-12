/**
 * Ta'm g'ildiragi: har bir so'z menyudagi bitta taomga olib boradi.
 * heat — achchiqlik/qizg'inlik darajasi (0…3), glow — fondagi iliq nur rangi.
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
