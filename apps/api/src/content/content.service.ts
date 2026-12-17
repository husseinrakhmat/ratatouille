import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import { DEFAULT_CONTENT, siteContent, type SiteContent } from '@ratatouille/shared';
import { InjectDb } from '../database/database.module.js';

const TTL = 10_000;

/**
 * Bosh sahifa bo'limlari (Bugun stolimizda, Ta'm g'ildiragi, Akkordeon).
 * Sozlamalar kabi 10 soniya keshda turadi; baza bo'lmasa — standart kontent.
 */
@Injectable()
export class ContentService {
  private readonly log = new Logger(ContentService.name);
  private cache: { at: number; value: SiteContent } | null = null;

  constructor(@InjectDb() private readonly db: Db | null) {}

  async get(): Promise<SiteContent> {
    if (this.cache && Date.now() - this.cache.at < TTL) return this.cache.value;
    if (!this.db) return DEFAULT_CONTENT;
    try {
      const [row] = await this.db.select().from(schema.siteContent).where(eq(schema.siteContent.id, 1));
      const parsed = siteContent.safeParse(row?.data);
      const value = parsed.success ? parsed.data : DEFAULT_CONTENT;
      if (row && !parsed.success) this.log.warn('site_content yozuvi sxemaga mos emas — standart kontent ishlatildi');
      this.cache = { at: Date.now(), value };
      return value;
    } catch (e) {
      this.log.error(`Kontentni o'qib bo'lmadi: ${(e as Error).message}`);
      return this.cache?.value ?? DEFAULT_CONTENT;
    }
  }

  async save(value: SiteContent, userId: string): Promise<SiteContent> {
    if (!this.db) throw new BadRequestException('Baza ulanmagan');
    // Faqat tanlangan taomlarning tafsilotlari saqlanadi — eskilari yig'ilib qolmasin.
    const details = Object.fromEntries(
      value.highlights.slugs.filter((s) => value.highlights.details[s]).map((s) => [s, value.highlights.details[s]!]),
    );
    const data: SiteContent = { ...value, highlights: { slugs: value.highlights.slugs, details } };
    await this.db
      .insert(schema.siteContent)
      .values({ id: 1, data, updatedBy: userId })
      .onConflictDoUpdate({ target: schema.siteContent.id, set: { data, updatedBy: userId, updatedAt: sql`now()` } });
    this.cache = { at: Date.now(), value: data };
    return data;
  }
}
