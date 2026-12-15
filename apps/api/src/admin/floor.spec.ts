import { describe, expect, it } from 'vitest';
import { saveFloor } from '@ratatouille/shared';

const t = (number: number, extra = {}) => ({ number, seats: 4, zone: 'center', shape: 'round', posX: 50, posY: 50, isActive: true, ...extra });

describe('zal xaritasini saqlash', () => {
  it("to'g'ri ro'yxatni qabul qiladi", () => {
    expect(saveFloor.safeParse({ tables: [t(1), t(2, { shape: 'rect', zone: 'terrace' })] }).success).toBe(true);
    expect(saveFloor.safeParse({ tables: [] }).success).toBe(true);
  });
  it('takror raqam, noto\'g\'ri zona va chegaradan chiqqan joyni rad etadi', () => {
    expect(saveFloor.safeParse({ tables: [t(1), t(1)] }).success).toBe(false);
    expect(saveFloor.safeParse({ tables: [t(1, { zone: 'roof' })] }).success).toBe(false);
    expect(saveFloor.safeParse({ tables: [t(1, { posX: 120 })] }).success).toBe(false);
    expect(saveFloor.safeParse({ tables: [t(1, { seats: 0 })] }).success).toBe(false);
  });
});
