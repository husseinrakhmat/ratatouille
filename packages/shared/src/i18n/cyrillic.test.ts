import { describe, expect, it } from 'vitest';
import { cyrillicTree, toCyrillic } from './cyrillic.js';

describe('toCyrillic', () => {
  it("o', g', sh, ch va so'z boshidagi e ni to'g'ri o'giradi", () => {
    expect(toCyrillic("Bo'sh g'isht")).toBe('Бўш ғишт');
    expect(toCyrillic('choy ertaga')).toBe('чой эртага');
    expect(toCyrillic("qo'ng'iroq, ming")).toBe('қўнғироқ, минг');
  });
  it("o'rinbosar, brend va telefon raqamiga tegmaydi", () => {
    expect(toCyrillic('{n} kishi')).toBe('{n} киши');
    expect(toCyrillic('Ratatouille oshxonasi')).toBe('Ratatouille ошхонаси');
    expect(toCyrillic('{phone} raqamiga')).toBe('{phone} рақамига');
  });
  it('ichma-ich obyektni o\'giradi', () => {
    expect(cyrillicTree({ a: 'osh', b: { c: 'non' } })).toEqual({ a: 'ош', b: { c: 'нон' } });
  });
});
