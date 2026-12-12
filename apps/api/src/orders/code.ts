import { randomInt } from 'node:crypto';

/** Ko'z adashtiradigan belgilarsiz (0/O, 1/I/L): telefonda aytib berish ham oson. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** 6 belgili tasodifiy kuzatish kodi, masalan `R7K2QX` (31^6 ≈ 887 mln variant). */
export function makePublicCode(length = 6): string {
  let s = '';
  for (let i = 0; i < length; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

export const isPublicCode = (v: string) => new RegExp(`^[${ALPHABET}]{6}$`).test(v);

/** +998901234567 → +998 •• ••• •• 67 */
export const maskPhone = (p: string) => `${p.slice(0, 4)} •• ••• •• ${p.slice(-2)}`;
