import { describe, expect, it } from 'vitest';
import { allowed } from './auth.guard.js';

describe('allowed', () => {
  it('mijozni hech qayerga kiritmaydi', () => {
    expect(allowed('customer', [])).toBe(false);
    expect(allowed(undefined, [])).toBe(false);
  });
  it('xodim umumiy va xodim bo\'limlariga kiradi, admin bo\'limiga emas', () => {
    expect(allowed('staff', [])).toBe(true);
    expect(allowed('staff', ['staff'])).toBe(true);
    expect(allowed('staff', ['admin'])).toBe(false);
  });
  it('admin hamma joyga kiradi', () => {
    expect(allowed('admin', ['admin'])).toBe(true);
    expect(allowed('admin', ['staff'])).toBe(true);
  });
});
