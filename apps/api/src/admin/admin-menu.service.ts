import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq, inArray, like, sql } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import {
  slugify,
  type AdminMenuCategory,
  type CreateCategory,
  type CreateMenuItem,
  type MenuItem,
  type MenuTag,
  type UpdateCategory,
  type UpdateMenuItem,
} from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';

const { menuCategories, menuItems, orderItems } = schema;
type ItemRow = typeof menuItems.$inferSelect;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Bo'sh tarjimalarni olib tashlaydi: jsonb'da faqat to'ldirilgan tillar qoladi. */
const clean = <T extends Record<string, string | undefined>>(t: T) =>
  Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v.trim() !== '').map(([k, v]) => [k, v!.trim()])) as { uz: string };

export const toItem = (i: ItemRow): MenuItem => ({
  id: i.id,
  categoryId: i.categoryId,
  slug: i.slug,
  name: i.name,
  description: i.description,
  price: i.price,
  imageUrl: i.imageUrl,
  tags: i.tags as MenuTag[],
  weight: i.weight,
  isAvailable: i.isAvailable,
});

@Injectable()
export class AdminMenuService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  /** Admin uchun to'liq menyu: o'chirilgan kategoriyalar va stop-listdagi taomlar ham. */
  async menu(): Promise<AdminMenuCategory[]> {
    const db = requireDb(this.db);
    const [cats, items] = await Promise.all([
      db.select().from(menuCategories).orderBy(asc(menuCategories.position), asc(menuCategories.createdAt)),
      db.select().from(menuItems).orderBy(asc(menuItems.position), asc(menuItems.createdAt)),
    ]);
    return cats.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      position: c.position,
      isActive: c.isActive,
      items: items.filter((i) => i.categoryId === c.id).map(toItem),
    }));
  }

  /** Bazada band bo'lmagan slug: "osh", "osh-2", "osh-3"... */
  private async freeSlug(tx: Tx | Db, table: typeof menuItems | typeof menuCategories, base: string, exceptId?: string) {
    const root = slugify(base);
    const taken = new Set(
      (await tx.select({ slug: table.slug, id: table.id }).from(table).where(like(table.slug, `${root}%`)))
        .filter((r) => r.id !== exceptId)
        .map((r) => r.slug),
    );
    if (!taken.has(root)) return root;
    for (let n = 2; ; n++) if (!taken.has(`${root}-${n}`)) return `${root}-${n}`;
  }

  async createCategory(body: CreateCategory) {
    const db = requireDb(this.db);
    return db.transaction(async (tx) => {
      const [{ max }] = await tx.select({ max: sql<number>`coalesce(max(${menuCategories.position}), -1)::int` }).from(menuCategories);
      const [row] = await tx
        .insert(menuCategories)
        .values({ name: clean(body.name), slug: await this.freeSlug(tx, menuCategories, body.name.uz), position: max + 1, isActive: body.isActive ?? true })
        .returning();
      return { id: row!.id, slug: row!.slug, name: row!.name, position: row!.position, isActive: row!.isActive, items: [] } satisfies AdminMenuCategory;
    });
  }

  async updateCategory(id: string, body: UpdateCategory) {
    const db = requireDb(this.db);
    const [row] = await db
      .update(menuCategories)
      .set({ ...(body.name && { name: clean(body.name) }), ...(body.isActive !== undefined && { isActive: body.isActive }), updatedAt: new Date() })
      .where(eq(menuCategories.id, id))
      .returning();
    if (!row) throw new NotFoundException('Kategoriya topilmadi');
    return { id: row.id, slug: row.slug, name: row.name, position: row.position, isActive: row.isActive };
  }

  async deleteCategory(id: string) {
    const db = requireDb(this.db);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(menuItems).where(eq(menuItems.categoryId, id));
    if (n > 0) throw new ConflictException("Kategoriyada taomlar bor — avval ularni ko'chiring yoki o'chiring");
    const del = await db.delete(menuCategories).where(eq(menuCategories.id, id)).returning({ id: menuCategories.id });
    if (!del.length) throw new NotFoundException('Kategoriya topilmadi');
    return { ok: true };
  }

  /** Berilgan tartibda position = 0, 1, 2… Ro'yxat to'liq bo'lishi shart. */
  private async reorder(tx: Tx, table: typeof menuItems | typeof menuCategories, ids: string[], all: string[]) {
    if (new Set(ids).size !== ids.length || ids.length !== all.length || ids.some((x) => !all.includes(x)))
      throw new BadRequestException("Tartib ro'yxati to'liq emas — sahifani yangilang");
    for (const [i, id] of ids.entries()) await tx.update(table).set({ position: i }).where(eq(table.id, id));
  }

  async orderCategories(ids: string[]) {
    const db = requireDb(this.db);
    await db.transaction(async (tx) => this.reorder(tx, menuCategories, ids, (await tx.select({ id: menuCategories.id }).from(menuCategories)).map((r) => r.id)));
    return { ok: true };
  }

  async orderItems(categoryId: string, ids: string[]) {
    const db = requireDb(this.db);
    await db.transaction(async (tx) =>
      this.reorder(tx, menuItems, ids, (await tx.select({ id: menuItems.id }).from(menuItems).where(eq(menuItems.categoryId, categoryId))).map((r) => r.id)),
    );
    return { ok: true };
  }

  private async assertCategory(db: Db | Tx, id: string) {
    const [c] = await db.select({ id: menuCategories.id }).from(menuCategories).where(eq(menuCategories.id, id));
    if (!c) throw new BadRequestException('Bunday kategoriya yo\'q');
  }

  async createItem(body: CreateMenuItem) {
    const db = requireDb(this.db);
    return db.transaction(async (tx) => {
      await this.assertCategory(tx, body.categoryId);
      const [{ max }] = await tx
        .select({ max: sql<number>`coalesce(max(${menuItems.position}), -1)::int` })
        .from(menuItems)
        .where(eq(menuItems.categoryId, body.categoryId));
      const [row] = await tx
        .insert(menuItems)
        .values({
          categoryId: body.categoryId,
          slug: await this.freeSlug(tx, menuItems, body.name.uz),
          name: clean(body.name),
          description: body.description ? clean(body.description) : null,
          price: body.price,
          imageUrl: body.imageUrl ?? null,
          tags: body.tags ?? [],
          weight: body.weight ?? null,
          isAvailable: body.isAvailable ?? true,
          position: max + 1,
        })
        .returning();
      return toItem(row!);
    });
  }

  async updateItem(id: string, body: UpdateMenuItem) {
    const db = requireDb(this.db);
    return db.transaction(async (tx) => {
      const [cur] = await tx.select().from(menuItems).where(eq(menuItems.id, id));
      if (!cur) throw new NotFoundException('Taom topilmadi');
      const patch: Partial<typeof menuItems.$inferInsert> = { updatedAt: new Date() };
      if (body.categoryId && body.categoryId !== cur.categoryId) {
        await this.assertCategory(tx, body.categoryId);
        const [{ max }] = await tx
          .select({ max: sql<number>`coalesce(max(${menuItems.position}), -1)::int` })
          .from(menuItems)
          .where(eq(menuItems.categoryId, body.categoryId));
        patch.categoryId = body.categoryId;
        patch.position = max + 1;
      }
      if (body.name) patch.name = clean(body.name);
      if (body.description !== undefined) patch.description = body.description ? clean(body.description) : null;
      if (body.price !== undefined) patch.price = body.price;
      if (body.imageUrl !== undefined) patch.imageUrl = body.imageUrl;
      if (body.tags) patch.tags = [...new Set(body.tags)];
      if (body.weight !== undefined) patch.weight = body.weight;
      if (body.isAvailable !== undefined) patch.isAvailable = body.isAvailable;
      const [row] = await tx.update(menuItems).set(patch).where(eq(menuItems.id, id)).returning();
      return toItem(row!);
    });
  }

  /** O'chirish: eski cheklarda nom va narx saqlanib qoladi (order_items.menu_item_id → null). */
  async deleteItem(id: string) {
    const db = requireDb(this.db);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(orderItems).where(eq(orderItems.menuItemId, id));
    const del = await db.delete(menuItems).where(eq(menuItems.id, id)).returning({ id: menuItems.id, imageUrl: menuItems.imageUrl });
    if (!del.length) throw new NotFoundException('Taom topilmadi');
    return { ok: true, pastOrders: n, imageUrl: del[0]!.imageUrl };
  }

  /** Bir nechta taomni bir yo'la stop-listga qo'yish yoki chiqarish. */
  async setAvailability(ids: string[], isAvailable: boolean) {
    const db = requireDb(this.db);
    const rows = await db.update(menuItems).set({ isAvailable, updatedAt: new Date() }).where(inArray(menuItems.id, ids)).returning();
    return rows.map(toItem);
  }
}
