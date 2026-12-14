import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, lt, notInArray } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import {
  canMoveOrder,
  RESERVATION_FLOW,
  type AdminOrder,
  type AdminReservation,
  type OrderStatus,
  type UpdateReservation,
} from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';
import { tashkentDayStart } from './admin.service.js';

type OrderRow = typeof schema.orders.$inferSelect;
type ResRow = typeof schema.reservations.$inferSelect;

const toRes = (r: ResRow): AdminReservation => ({
  id: r.id,
  code: r.publicCode,
  guestName: r.guestName,
  phone: r.phone,
  partySize: r.partySize,
  startsAt: r.startsAt.toISOString(),
  durationMin: r.durationMin,
  status: r.status,
  note: r.note,
  tableId: r.tableId,
  preferredTableId: r.preferredTableId,
  createdAt: r.createdAt.toISOString(),
});

/** Buyurtma va band qilishlarni xodimlar boshqaradi. Holat o'tishlari shared'dagi qoidalar bilan tekshiriladi. */
@Injectable()
export class AdminOpsService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  private async withItems(rows: OrderRow[]): Promise<AdminOrder[]> {
    const db = requireDb(this.db);
    const ids = rows.map((r) => r.id);
    const items = ids.length
      ? await db.select().from(schema.orderItems).where(inArray(schema.orderItems.orderId, ids)).orderBy(asc(schema.orderItems.id))
      : [];
    return rows.map((o) => ({
      id: o.id,
      code: o.publicCode,
      number: o.number,
      type: o.type,
      status: o.status,
      customerName: o.customerName,
      phone: o.phone,
      address: o.address,
      note: o.note,
      scheduledFor: o.scheduledFor?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items: items
        .filter((i) => i.orderId === o.id)
        .map((i) => ({ menuItemId: i.menuItemId, name: i.name, unitPrice: i.unitPrice, quantity: i.quantity })),
      subtotal: o.subtotal,
      deliveryFee: o.deliveryFee,
      total: o.total,
    }));
  }

  /** active — yakunlanmaganlar (sanadan qat'i nazar); history — tanlangan kunning yakunlanganlari. */
  async orders(scope: 'active' | 'history', day?: string): Promise<AdminOrder[]> {
    const db = requireDb(this.db);
    const { orders } = schema;
    const done: OrderStatus[] = ['completed', 'cancelled'];
    if (scope === 'active') {
      const rows = await db.select().from(orders).where(notInArray(orders.status, done)).orderBy(asc(orders.createdAt)).limit(200);
      return this.withItems(rows);
    }
    const from = day ? new Date(`${day}T00:00:00+05:00`) : tashkentDayStart();
    if (Number.isNaN(from.getTime())) throw new BadRequestException("Sana noto'g'ri");
    const to = new Date(from.getTime() + 86_400_000);
    const rows = await db
      .select()
      .from(orders)
      .where(and(inArray(orders.status, done), gte(orders.createdAt, from), lt(orders.createdAt, to)))
      .orderBy(desc(orders.updatedAt))
      .limit(300);
    return this.withItems(rows);
  }

  async setOrderStatus(id: string, status: OrderStatus): Promise<AdminOrder> {
    const db = requireDb(this.db);
    const [o] = await db.select().from(schema.orders).where(eq(schema.orders.id, id)).limit(1);
    if (!o) throw new NotFoundException();
    if (!canMoveOrder(o.type, o.status, status)) {
      throw new BadRequestException(`"${o.status}" holatidan "${status}" ga o'tib bo'lmaydi`);
    }
    // Ikki xodim bir vaqtda bossa — faqat birinchisi o'tadi
    const [u] = await db
      .update(schema.orders)
      .set({ status })
      .where(and(eq(schema.orders.id, id), eq(schema.orders.status, o.status)))
      .returning();
    if (!u) throw new BadRequestException('Buyurtma holati boshqa xodim tomonidan o\'zgartirildi — ro\'yxat yangilandi');
    return (await this.withItems([u]))[0]!;
  }

  /** Kunlar oralig'idagi band qilishlar + sanadan qat'i nazar barcha kutayotganlar. */
  async reservations(fromDay?: string, days = 7): Promise<AdminReservation[]> {
    const db = requireDb(this.db);
    const { reservations: r } = schema;
    const from = fromDay ? new Date(`${fromDay}T00:00:00+05:00`) : tashkentDayStart();
    if (Number.isNaN(from.getTime())) throw new BadRequestException("Sana noto'g'ri");
    const to = new Date(from.getTime() + Math.min(Math.max(days, 1), 31) * 86_400_000);
    const [inRange, pending] = await Promise.all([
      db.select().from(r).where(and(gte(r.startsAt, from), lt(r.startsAt, to))).orderBy(asc(r.startsAt)),
      db.select().from(r).where(and(eq(r.status, 'pending'), gte(r.startsAt, new Date(Date.now() - 6 * 3_600_000)))).orderBy(asc(r.startsAt)),
    ]);
    const seen = new Set<string>();
    return [...pending, ...inRange].filter((x) => !seen.has(x.id) && seen.add(x.id)).map(toRes);
  }

  async updateReservation(id: string, input: UpdateReservation): Promise<AdminReservation> {
    const db = requireDb(this.db);
    const [r] = await db.select().from(schema.reservations).where(eq(schema.reservations.id, id)).limit(1);
    if (!r) throw new NotFoundException();
    const patch: Partial<ResRow> = {};
    if (input.status && input.status !== r.status) {
      if (!RESERVATION_FLOW[r.status].includes(input.status)) {
        throw new BadRequestException(`"${r.status}" holatidan "${input.status}" ga o'tib bo'lmaydi`);
      }
      patch.status = input.status;
    }
    if (input.tableId !== undefined) {
      if (input.tableId) {
        const [t] = await db.select().from(schema.diningTables).where(eq(schema.diningTables.id, input.tableId)).limit(1);
        if (!t || !t.isActive) throw new BadRequestException('Stol topilmadi');
        if (t.seats < r.partySize) throw new BadRequestException(`${t.label} stolga ${r.partySize} kishi sig'maydi`);
        // Shu vaqt oralig'ida stol band emasligini tekshiramiz
        const start = r.startsAt.getTime();
        const end = start + r.durationMin * 60_000;
        const clash = await db
          .select()
          .from(schema.reservations)
          .where(and(eq(schema.reservations.tableId, t.id), inArray(schema.reservations.status, ['confirmed', 'seated'])));
        const busy = clash.find((c) => c.id !== r.id && c.startsAt.getTime() < end && c.startsAt.getTime() + c.durationMin * 60_000 > start);
        if (busy) throw new BadRequestException(`${t.label} shu vaqtda band (${busy.guestName})`);
      }
      patch.tableId = input.tableId;
    }
    if (!Object.keys(patch).length) return toRes(r);
    const [u] = await db.update(schema.reservations).set(patch).where(eq(schema.reservations.id, id)).returning();
    return toRes(u!);
  }
}
