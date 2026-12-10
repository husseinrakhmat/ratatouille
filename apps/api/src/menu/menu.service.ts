import { Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import type { MenuCategory } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';

const { menuCategories, menuItems } = schema;

@Injectable()
export class MenuService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  /** Faol kategoriyalar va ularning taomlari, tartib bo'yicha. */
  async getMenu(): Promise<MenuCategory[]> {
    const db = requireDb(this.db);
    const [categories, items] = await Promise.all([
      db.select().from(menuCategories).where(eq(menuCategories.isActive, true)).orderBy(asc(menuCategories.position)),
      db.select().from(menuItems).orderBy(asc(menuItems.position)),
    ]);
    return categories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: c.name,
      position: c.position,
      items: items
        .filter((i) => i.categoryId === c.id)
        .map((i) => ({
          id: i.id,
          categoryId: i.categoryId,
          slug: i.slug,
          name: i.name,
          description: i.description,
          price: i.price,
          imageUrl: i.imageUrl,
          isAvailable: i.isAvailable,
        })),
    }));
  }
}
