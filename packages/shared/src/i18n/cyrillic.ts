/**
 * O'zbek lotin → kirill. Kirill matnni qo'lda yozib, ikki yozuv bir-biridan
 * ajralib ketmasligi uchun lotin asl nusxadan avtomatik olinadi.
 * {n} kabi o'rinbosarlar va "Ratatouille" kabi brend so'zlari o'zgarmaydi.
 */
const PAIRS: [string, string][] = [
  ["o'", 'ў'], ['oʻ', 'ў'], ["g'", 'ғ'], ['gʻ', 'ғ'], ['sh', 'ш'], ['ch', 'ч'],
  ['yo', 'ё'], ['yu', 'ю'], ['ya', 'я'], ['ye', 'е'],
];
const SINGLE: Record<string, string> = {
  a: 'а', b: 'б', d: 'д', e: 'е', f: 'ф', g: 'г', h: 'ҳ', i: 'и', j: 'ж', k: 'к', l: 'л', m: 'м', n: 'н',
  o: 'о', p: 'п', q: 'қ', r: 'р', s: 'с', t: 'т', u: 'у', v: 'в', x: 'х', y: 'й', z: 'з', "'": 'ъ', 'ʼ': 'ъ',
};
const KEEP = /(\{[^}]*\}|Ratatouille|\+998[\d\s]*)/;

function word(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; ) {
    const rest = text.slice(i).toLowerCase();
    const pair = PAIRS.find(([lat]) => rest.startsWith(lat));
    const upper = text[i] !== text[i]!.toLowerCase();
    let cyr: string;
    let len: number;
    if (pair) {
      cyr = pair[1];
      len = pair[0].length;
    } else if (rest[0] === 'e' && (i === 0 || /[\s("«—\n-]/.test(text[i - 1]!))) {
      cyr = 'э'; // so'z boshidagi "e"
      len = 1;
    } else {
      cyr = SINGLE[rest[0]!] ?? text[i]!;
      len = 1;
    }
    out += upper ? cyr.charAt(0).toUpperCase() + cyr.slice(1) : cyr;
    i += len;
  }
  return out;
}

export function toCyrillic(text: string): string {
  return text
    .split(KEEP)
    .map((part, i) => (i % 2 ? part : word(part)))
    .join('');
}

type Deep<T> = { [K in keyof T]: T[K] extends string ? string : Deep<T[K]> };

/** Butun tarjima bo'limini (ichma-ich obyekt) kirillga o'giradi. */
export function cyrillicTree<T extends object>(tree: T): Deep<T> {
  return Object.fromEntries(
    Object.entries(tree).map(([k, v]) => [k, typeof v === 'string' ? toCyrillic(v) : cyrillicTree(v as object)]),
  ) as Deep<T>;
}
