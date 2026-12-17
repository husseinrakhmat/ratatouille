import { describe, expect, it } from 'vitest';
import { createBlogPost, saveChefWords, updateBlogPost } from '@ratatouille/shared';

const post = { category: 'recipes', title: { uz: 'Osh' }, excerpt: { uz: 'Qisqa' }, body: [{ uz: 'Matn' }], author: 'Akmal', minutes: 5, publishedAt: null };

describe('blog maqolasi', () => {
  it("qoralama va nashr sanasini qabul qiladi", () => {
    expect(createBlogPost.safeParse(post).success).toBe(true);
    expect(createBlogPost.safeParse({ ...post, publishedAt: '2026-12-17T10:00:00+05:00' }).success).toBe(true);
  });
  it("bo'sh matn, noto'g'ri bo'lim va havolani rad etadi", () => {
    expect(createBlogPost.safeParse({ ...post, body: [] }).success).toBe(false);
    expect(createBlogPost.safeParse({ ...post, category: 'gossip' }).success).toBe(false);
    expect(createBlogPost.safeParse({ ...post, slug: 'Osh Pilov!' }).success).toBe(false);
    expect(updateBlogPost.safeParse({}).success).toBe(false);
  });
  it("oshpazlar so'zi ro'yxati", () => {
    const c = { name: 'Akmal', role: { uz: 'Bosh oshpaz' }, quote: { uz: 'Osh — sabr' }, isActive: true };
    expect(saveChefWords.safeParse({ chefs: [c] }).success).toBe(true);
    expect(saveChefWords.safeParse({ chefs: [{ ...c, name: '' }] }).success).toBe(false);
  });
});
