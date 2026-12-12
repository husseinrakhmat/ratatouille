import { describe, expect, it } from 'vitest';
import { isPublicCode, makePublicCode, maskPhone } from './code.js';

describe('public order code', () => {
  it('is 6 unambiguous characters', () => {
    for (let i = 0; i < 200; i++) {
      const c = makePublicCode();
      expect(c).toHaveLength(6);
      expect(isPublicCode(c)).toBe(true);
      expect(c).not.toMatch(/[01OIL]/);
    }
  });
  it('rejects anything else', () => {
    expect(isPublicCode('abc123')).toBe(false);
    expect(isPublicCode('R7K2Q')).toBe(false);
    expect(isPublicCode('R7K2Q0')).toBe(false);
  });
  it('masks the phone number', () => {
    expect(maskPhone('+998901234567')).toBe('+998 •• ••• •• 67');
  });
});
