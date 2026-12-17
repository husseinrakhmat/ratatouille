import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNotNull, like, lte, notInArray } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import { slugify, type BlogCategory, type BlogFeed, type BlogPost, type ChefWord, type CreateBlogPost, type SaveChefWords, type UpdateBlogPost } from '@ratatouille/shared';
import type { LocalizedText } from '@ratatouille/shared/i18n';
import { InjectDb, requireDb } from '../database/database.module.js';

const { blogPosts, chefWords } = schema;
type PostRow = typeof blogPosts.$inferSelect;
type ChefRow = typeof chefWords.$inferSelect;

/** Bo'sh tarjimalarni olib tashlaydi: jsonb'da faqat to'ldirilgan tillar qoladi. */
const clean = (t: Record<string, string | undefined>) =>
  Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v.trim() !== '').map(([k, v]) => [k, v!.trim()])) as LocalizedText;

export const toPost = (p: PostRow): BlogPost => ({
  id: p.id,
  slug: p.slug,
  category: p.category as BlogCategory,
  title: p.title,
  excerpt: p.excerpt,
  body: p.body,
  author: p.author,
  minutes: p.minutes,
  imageUrl: p.imageUrl,
  dishSlug: p.dishSlug,
  publishedAt: p.publishedAt?.toISOString() ?? null,
});
export const toChef = (c: ChefRow): ChefWord => ({ id: c.id, name: c.name, role: c.role, quote: c.quote, imageUrl: c.imageUrl, dishSlug: c.dishSlug, isActive: c.isActive });

@Injectable()
export class BlogService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  /** Saytdagi blog: faqat vaqti kelgan nashrlar, eng yangisi birinchi. */
  async feed(): Promise<BlogFeed> {
    const db = requireDb(this.db);
    const [posts, chefs] = await Promise.all([
      db.select().from(blogPosts).where(and(isNotNull(blogPosts.publishedAt), lte(blogPosts.publishedAt, new Date()))).orderBy(desc(blogPosts.publishedAt)),
      db.select().from(chefWords).where(eq(chefWords.isActive, true)).orderBy(asc(chefWords.position)),
    ]);
    return { posts: posts.map(toPost), chefs: chefs.map(toChef) };
  }

  /** Admin: qoralamalar ham, yashirin iqtiboslar ham. */
  async all(): Promise<BlogFeed> {
    const db = requireDb(this.db);
    const [posts, chefs] = await Promise.all([
      db.select().from(blogPosts).orderBy(desc(blogPosts.updatedAt)),
      db.select().from(chefWords).orderBy(asc(chefWords.position)),
    ]);
    return { posts: posts.map(toPost), chefs: chefs.map(toChef) };
  }

  private async freeSlug(base: string, except?: string) {
    const db = requireDb(this.db);
    const root = slugify(base).slice(0, 70) || 'maqola';
    const taken = new Set((await db.select({ slug: blogPosts.slug, id: blogPosts.id }).from(blogPosts).where(like(blogPosts.slug, `${root}%`))).filter((r) => r.id !== except).map((r) => r.slug));
    let s = root;
    for (let i = 2; taken.has(s); i++) s = `${root}-${i}`;
    return s;
  }

  private values(input: Partial<CreateBlogPost>) {
    const v: Partial<typeof blogPosts.$inferInsert> = {};
    if (input.category) v.category = input.category;
    if (input.title) v.title = clean(input.title);
    if (input.excerpt) v.excerpt = clean(input.excerpt);
    if (input.body) v.body = input.body.map(clean);
    if (input.author !== undefined) v.author = input.author.trim();
    if (input.minutes !== undefined) v.minutes = input.minutes;
    if (input.imageUrl !== undefined) v.imageUrl = input.imageUrl;
    if (input.dishSlug !== undefined) v.dishSlug = input.dishSlug || null;
    if (input.publishedAt !== undefined) v.publishedAt = input.publishedAt ? new Date(input.publishedAt) : null;
    return v;
  }

  async create(input: CreateBlogPost): Promise<BlogPost> {
    const db = requireDb(this.db);
    const slug = await this.freeSlug(input.slug || input.title.uz);
    const [row] = await db
      .insert(blogPosts)
      .values({ ...(this.values(input) as typeof blogPosts.$inferInsert), slug })
      .returning();
    return toPost(row!);
  }

  async update(id: string, input: UpdateBlogPost): Promise<BlogPost> {
    const db = requireDb(this.db);
    const v = this.values(input);
    if (input.slug) {
      const [clash] = await db.select({ id: blogPosts.id }).from(blogPosts).where(eq(blogPosts.slug, input.slug));
      if (clash && clash.id !== id) throw new ConflictException('Bu havola boshqa maqolada band');
      v.slug = input.slug;
    }
    const [row] = await db.update(blogPosts).set({ ...v, updatedAt: new Date() }).where(eq(blogPosts.id, id)).returning();
    if (!row) throw new NotFoundException('Maqola topilmadi');
    return toPost(row);
  }

  async remove(id: string) {
    const db = requireDb(this.db);
    const [row] = await db.delete(blogPosts).where(eq(blogPosts.id, id)).returning({ id: blogPosts.id, imageUrl: blogPosts.imageUrl });
    if (!row) throw new NotFoundException('Maqola topilmadi');
    return { ok: true, imageUrl: row.imageUrl };
  }

  /** Oshpazlar so'zi butun ro'yxat bo'lib saqlanadi: tartib — ro'yxatdagi o'rni. */
  async saveChefs(input: SaveChefWords): Promise<ChefWord[]> {
    const db = requireDb(this.db);
    return db.transaction(async (tx) => {
      const existing = new Set((await tx.select({ id: chefWords.id }).from(chefWords)).map((r) => r.id));
      const keep = input.chefs.map((c) => c.id).filter((id): id is string => !!id && existing.has(id));
      await tx.delete(chefWords).where(keep.length ? notInArray(chefWords.id, keep) : undefined);
      for (const [i, c] of input.chefs.entries()) {
        const row = { name: c.name.trim(), role: clean(c.role), quote: clean(c.quote), imageUrl: c.imageUrl ?? null, dishSlug: c.dishSlug || null, isActive: c.isActive, position: i };
        if (c.id && existing.has(c.id)) await tx.update(chefWords).set({ ...row, updatedAt: new Date() }).where(inArray(chefWords.id, [c.id]));
        else await tx.insert(chefWords).values(row);
      }
      return (await tx.select().from(chefWords).orderBy(asc(chefWords.position))).map(toChef);
    });
  }
}
