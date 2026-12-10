import { describe, expect, it } from 'vitest';
import { createOrder, createReservation } from './index.js';
import { formatPrice, pickText } from '../i18n/index.js';

const future = new Date(Date.now() + 86_400_000).toISOString();
const id = '0b6f3a8e-4c1d-4e2a-9f3b-1a2b3c4d5e6f';

describe('createReservation', () => {
  it("to'g'ri so'rovni qabul qiladi", () => {
    const r = createReservation.safeParse({ guestName: 'Ali', phone: '+998901234567', partySize: 4, startsAt: future });
    expect(r.success).toBe(true);
  });
  it("o'tgan vaqtni rad etadi", () => {
    const r = createReservation.safeParse({ guestName: 'Ali', phone: '+998901234567', partySize: 4, startsAt: '2020-01-01T10:00:00Z' });
    expect(r.success).toBe(false);
  });
  it("noto'g'ri telefonni rad etadi", () => {
    const r = createReservation.safeParse({ guestName: 'Ali', phone: '901234567', partySize: 4, startsAt: future });
    expect(r.success).toBe(false);
  });
});

describe('createOrder', () => {
  const base = { phone: '+998901234567', customerName: 'Vali', items: [{ menuItemId: id, quantity: 2 }] };
  it('yetkazishda manzil talab qiladi', () => {
    expect(createOrder.safeParse({ ...base, type: 'delivery' }).success).toBe(false);
    expect(createOrder.safeParse({ ...base, type: 'delivery', address: 'Chilonzor 5-kvartal' }).success).toBe(true);
  });
  it("olib ketishda manzil shart emas", () => {
    expect(createOrder.safeParse({ ...base, type: 'pickup' }).success).toBe(true);
  });
});

describe('i18n', () => {
  it('narxni formatlaydi', () => {
    expect(formatPrice(45000, 'uz')).toBe("45 000 so'm");
    expect(formatPrice(45000, 'en')).toBe('45,000 UZS');
  });
  it("tarjima bo'lmasa o'zbekchasini qaytaradi", () => {
    expect(pickText({ uz: 'Osh' }, 'ru')).toBe('Osh');
    expect(pickText({ uz: 'Osh', ru: 'Плов' }, 'ru')).toBe('Плов');
  });
});
