import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import { DEFAULT_SETTINGS, restaurantSettings, type RestaurantSettings } from '@ratatouille/shared';
import { InjectDb } from '../database/database.module.js';

const TTL = 10_000;

/**
 * Restoran sozlamalari. Har so'rovda bazaga bormaslik uchun 10 soniya xotirada turadi;
 * admin saqlaganda kesh darhol yangilanadi. Baza bo'lmasa yoki yozuv buzuq bo'lsa —
 * standart qiymatlar (sayt ishlashda davom etadi).
 */
@Injectable()
export class SettingsService {
  private readonly log = new Logger(SettingsService.name);
  private cache: { at: number; value: RestaurantSettings } | null = null;

  constructor(@InjectDb() private readonly db: Db | null) {}

  async get(): Promise<RestaurantSettings> {
    if (this.cache && Date.now() - this.cache.at < TTL) return this.cache.value;
    if (!this.db) return DEFAULT_SETTINGS;
    try {
      const [row] = await this.db.select().from(schema.restaurantSettings).where(eq(schema.restaurantSettings.id, 1));
      const parsed = restaurantSettings.safeParse(row?.data);
      const value = parsed.success ? parsed.data : DEFAULT_SETTINGS;
      if (row && !parsed.success) this.log.warn('restaurant_settings yozuvi sxemaga mos emas — standart qiymatlar ishlatildi');
      this.cache = { at: Date.now(), value };
      return value;
    } catch (e) {
      this.log.error(`Sozlamalarni o'qib bo'lmadi: ${(e as Error).message}`);
      return this.cache?.value ?? DEFAULT_SETTINGS;
    }
  }

  async save(value: RestaurantSettings, userId: string): Promise<RestaurantSettings> {
    if (!this.db) throw new BadRequestException('Baza ulanmagan');
    const data = { ...value, closedDates: [...new Set(value.closedDates)].sort() };
    await this.db
      .insert(schema.restaurantSettings)
      .values({ id: 1, data, updatedBy: userId })
      .onConflictDoUpdate({ target: schema.restaurantSettings.id, set: { data, updatedBy: userId, updatedAt: sql`now()` } });
    this.cache = { at: Date.now(), value: data };
    return data;
  }
}
