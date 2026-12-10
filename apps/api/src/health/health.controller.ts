import { Controller, Get } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import type { Db } from '@ratatouille/db';
import { InjectDb } from '../database/database.module.js';

@Controller('health')
export class HealthController {
  constructor(@InjectDb() private readonly db: Db | null) {}

  /** Deploy va monitoring uchun: API tirikmi, baza javob beryaptimi. */
  @Get()
  async check() {
    if (!this.db) return { status: 'ok', db: 'not_configured' };
    try {
      await this.db.execute(sql`select 1`);
      return { status: 'ok', db: 'ok' };
    } catch {
      return { status: 'degraded', db: 'error' };
    }
  }
}
