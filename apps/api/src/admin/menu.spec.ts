import { describe, expect, it } from 'vitest';
import { createMenuItem, slugify, updateMenuItem } from '@ratatouille/shared';

describe('slugify', () => {
  it('keeps latin letters and drops apostrophes', () => {
    expect(slugify("Qo'y go'shtli lag'mon")).toBe('qoy-goshtli-lagmon');
    expect(slugify('  Шурва  ')).toBe('taom');
    expect(slugify('Plov №2!')).toBe('plov-2');
  });
});

describe('menu item validation', () => {
  const cat = '2309dac0-3d73-4e81-852a-d2525fcca511';
  it('requires uz name and non-negative integer price', () => {
    expect(createMenuItem.safeParse({ categoryId: cat, name: { uz: 'Osh' }, price: 45000 }).success).toBe(true);
    expect(createMenuItem.safeParse({ categoryId: cat, name: { uz: '' }, price: 45000 }).success).toBe(false);
    expect(createMenuItem.safeParse({ categoryId: cat, name: { uz: 'Osh' }, price: -1 }).success).toBe(false);
    expect(createMenuItem.safeParse({ categoryId: cat, name: { uz: 'Osh' }, price: 1.5 }).success).toBe(false);
  });
  it('rejects empty update and unknown tags', () => {
    expect(updateMenuItem.safeParse({}).success).toBe(false);
    expect(updateMenuItem.safeParse({ tags: ['spicy', 'cheap'] }).success).toBe(false);
    expect(updateMenuItem.safeParse({ isAvailable: false }).success).toBe(true);
  });
});
