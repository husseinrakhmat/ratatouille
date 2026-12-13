import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, ne, sum } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import type { AdminSummary } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';

/** Toshkent kunining boshi (UTC+5) — "bugun" ko'rsatkichlari restoran soati bo'yicha. */
export function tashkentDayStart(now = Date.now()): Date {
  const tz = 5 * 3_600_000;
  return new Date(Math.floor((now + tz) / 86_400_000) * 86_400_000 - tz);
}

@Injectable()
export class AdminService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  async summary(): Promise<AdminSummary> {
    const db = requireDb(this.db);
    const { orders, reservations, menuItems } = schema;
    const since = tashkentDayStart();
    const today = and(gte(orders.createdAt, since), ne(orders.status, 'cancelled'));

    const [[o], [pending], [active], [live], recent] = await Promise.all([
      db.select({ n: count(), revenue: sum(orders.total) }).from(orders).where(today),
      db.select({ n: count() }).from(reservations).where(eq(reservations.status, 'pending')),
      db.select({ n: count() }).from(menuItems).where(eq(menuItems.isAvailable, true)),
      db
        .select({ n: count() })
        .from(orders)
        .where(and(gte(orders.createdAt, since), ne(orders.status, 'cancelled'), ne(orders.status, 'completed'))),
      db
        .select({
          code: orders.publicCode,
          number: orders.number,
          type: orders.type,
          status: orders.status,
          customerName: orders.customerName,
          total: orders.total,
          createdAt: orders.createdAt,
        })
        .from(orders)
        .orderBy(desc(orders.createdAt))
        .limit(8),
    ]);

    return {
      ordersToday: o?.n ?? 0,
      revenueToday: Number(o?.revenue ?? 0),
      activeOrders: live?.n ?? 0,
      pendingReservations: pending?.n ?? 0,
      dishesAvailable: active?.n ?? 0,
      recent: recent.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    };
  }
}
