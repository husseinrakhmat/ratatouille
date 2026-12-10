import { describe, expect, it } from 'vitest';
import { priceOrder, PricingError, type PricedMenuItem } from './pricing.js';

const menu: PricedMenuItem[] = [
  { id: 'osh', name: { uz: 'Osh' }, price: 45000, isAvailable: true },
  { id: 'lagmon', name: { uz: "Lag'mon" }, price: 38000, isAvailable: true },
  { id: 'manti', name: { uz: 'Manti' }, price: 32000, isAvailable: false },
];

describe('priceOrder', () => {
  it('summani bazadagi narxlardan hisoblaydi', () => {
    const r = priceOrder([{ menuItemId: 'osh', quantity: 2 }, { menuItemId: 'lagmon', quantity: 1 }], menu, 15000);
    expect(r.subtotal).toBe(128000);
    expect(r.total).toBe(143000);
  });

  it('bir xil taomni birlashtiradi', () => {
    const r = priceOrder([{ menuItemId: 'osh', quantity: 1 }, { menuItemId: 'osh', quantity: 2 }], menu);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0].quantity).toBe(3);
  });

  it("mavjud bo'lmagan taomni rad etadi", () => {
    expect(() => priceOrder([{ menuItemId: 'manti', quantity: 1 }], menu)).toThrow(PricingError);
  });

  it("noma'lum taomni rad etadi", () => {
    expect(() => priceOrder([{ menuItemId: 'pizza', quantity: 1 }], menu)).toThrow(PricingError);
  });
});
