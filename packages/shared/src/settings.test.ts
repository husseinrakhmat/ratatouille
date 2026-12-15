import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, canOrderNow, hoursOn, isOpenAt, nextOpening, orderProblem, orderSlots, reservationProblem, reservationSlots, restaurantSettings, tashkentMs, type RestaurantSettings } from './settings.js';

const S: RestaurantSettings = structuredClone(DEFAULT_SETTINGS);
S.week[6] = { closed: true, open: '11:00', close: '23:00' }; // yakshanba yopiq
S.closedDates = ['2026-12-31'];
const at = (d: string, t: string) => tashkentMs(d, t);

describe('restaurant settings', () => {
  it('validates the default and rejects bad hours', () => {
    expect(restaurantSettings.safeParse(DEFAULT_SETTINGS).success).toBe(true);
    const bad = structuredClone(DEFAULT_SETTINGS);
    bad.week[0] = { closed: false, open: '23:00', close: '11:00' };
    expect(restaurantSettings.safeParse(bad).success).toBe(false);
  });
  it('knows open days, closed weekdays and special dates', () => {
    expect(hoursOn(S, '2026-12-14')).toEqual({ open: 660, close: 1380 }); // dushanba
    expect(hoursOn(S, '2026-12-20')).toBeNull(); // yakshanba
    expect(hoursOn(S, '2026-12-31')).toBeNull();
    expect(isOpenAt(S, at('2026-12-14', '12:00'))).toBe(true);
    expect(isOpenAt(S, at('2026-12-14', '23:00'))).toBe(false);
    expect(nextOpening(S, at('2026-12-19', '23:30'))).toEqual({ date: '2026-12-21', time: '11:00' });
  });
  it('builds order slots and accepts or rejects orders', () => {
    const now = at('2026-12-14', '21:50');
    expect(canOrderNow(S, now)).toBe(true);
    expect(canOrderNow(S, at('2026-12-14', '22:30'))).toBe(false);
    const slots = orderSlots(S, now);
    expect(slots[0]).toMatchObject({ day: 'today', label: '22:30' });
    expect(slots.at(-1)).toMatchObject({ day: 'tomorrow', label: '22:30' });
    expect(orderProblem(S, 'delivery', undefined, now)).toBeNull();
    expect(orderProblem({ ...S, ordering: { ...S.ordering, paused: true } }, 'pickup', undefined, now)).toMatch(/to‘xtatilgan/);
    expect(orderProblem(S, 'pickup', new Date(at('2026-12-20', '13:00')).toISOString(), at('2026-12-19', '12:00'))).toMatch(/yopiq/);
  });
  it('limits reservations by hours, party size and days ahead', () => {
    expect(reservationSlots(S, '2026-12-14')).toHaveLength(23); // 11:00…22:00
    expect(reservationSlots(S, '2026-12-20')).toEqual([]);
    const now = at('2026-12-14', '10:00');
    expect(reservationProblem(S, '2026-12-15T19:00:00+05:00', 4, now)).toBeNull();
    expect(reservationProblem(S, '2026-12-15T22:30:00+05:00', 4, now)).toMatch(/yopiq/);
    expect(reservationProblem(S, '2026-12-15T19:00:00+05:00', 12, now)).toMatch(/kishigacha/);
    expect(reservationProblem(S, '2026-12-30T19:00:00+05:00', 2, now)).toMatch(/hali/);
  });
});

describe('hoursOn himoyasi', () => {
  it("bo'sh yoki noto'g'ri sanada yiqilmaydi", () => {
    expect(hoursOn(DEFAULT_SETTINGS, '')).toBeNull();
    expect(hoursOn(DEFAULT_SETTINGS, 'x')).toBeNull();
    expect(reservationSlots(DEFAULT_SETTINGS, '')).toEqual([]);
  });
});
