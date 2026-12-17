import { describe, expect, it } from 'vitest';
import { DEFAULT_CONTENT, siteContent } from '@ratatouille/shared';

const clone = () => structuredClone(DEFAULT_CONTENT);

describe('sayt kontenti', () => {
  it('standart kontent sxemaga mos', () => {
    expect(siteContent.safeParse(DEFAULT_CONTENT).success).toBe(true);
  });
  it("takror taom, noto'g'ri rang va ta'm tartibini rad etadi", () => {
    const a = clone();
    a.highlights.slugs.push('osh');
    expect(siteContent.safeParse(a).success).toBe(false);
    const b = clone();
    b.taste[0]!.glow = 'qizil';
    expect(siteContent.safeParse(b).success).toBe(false);
    const c = clone();
    c.taste.reverse();
    expect(siteContent.safeParse(c).success).toBe(false);
  });
  it('akkordeonda aynan 5 ta har xil taom', () => {
    const a = clone();
    a.accordion.slugs = a.accordion.slugs.slice(0, 4);
    expect(siteContent.safeParse(a).success).toBe(false);
    const b = clone();
    b.accordion.slugs[4] = 'osh';
    expect(siteContent.safeParse(b).success).toBe(false);
  });
});
