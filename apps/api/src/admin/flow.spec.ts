import { describe, expect, it } from 'vitest';
import { canMoveOrder, RESERVATION_FLOW } from '@ratatouille/shared';

describe('buyurtma holat oqimi', () => {
  it('oddiy yo\'l: yangi → oshxona → tayyor → topshirildi', () => {
    expect(canMoveOrder('pickup', 'new', 'cooking')).toBe(true);
    expect(canMoveOrder('pickup', 'cooking', 'ready')).toBe(true);
    expect(canMoveOrder('pickup', 'ready', 'completed')).toBe(true);
  });
  it("olib ketish buyurtmasi \"yo'lda\" bo'lmaydi, yetkazish esa yo'ldan o'tadi", () => {
    expect(canMoveOrder('pickup', 'ready', 'delivering')).toBe(false);
    expect(canMoveOrder('delivery', 'ready', 'completed')).toBe(false);
    expect(canMoveOrder('delivery', 'ready', 'delivering')).toBe(true);
  });
  it('orqaga va yakunlangandan keyin o\'tib bo\'lmaydi', () => {
    expect(canMoveOrder('pickup', 'ready', 'cooking')).toBe(false);
    expect(canMoveOrder('pickup', 'completed', 'cancelled')).toBe(false);
  });
  it('band qilish: kutilmoqda → tasdiqlandi → keldi → yakunlandi', () => {
    expect(RESERVATION_FLOW.pending).toContain('confirmed');
    expect(RESERVATION_FLOW.confirmed).toContain('seated');
    expect(RESERVATION_FLOW.seated).toEqual(['completed']);
  });
});
