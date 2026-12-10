import { BadRequestException, Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import type { CreateOrder } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';
import { priceOrder, PricingError } from './pricing.js';

/** Yetkazish narxi hozircha bitta; keyin zonalar jadvaliga o'tadi. */
const DELIVERY_FEE = 15000;

@Injectable()
export class OrdersService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  async create(input: CreateOrder) {
    const db = requireDb(this.db);
    const ids = [...new Set(input.items.map((i) => i.menuItemId))];
    const menu = await db.select().from(schema.menuItems).where(inArray(schema.menuItems.id, ids));

    let priced;
    try {
      priced = priceOrder(input.items, menu, input.type === 'delivery' ? DELIVERY_FEE : 0);
    } catch (e) {
      if (e instanceof PricingError) throw new BadRequestException(e.message);
      throw e;
    }

    // Buyurtma va uning qatorlari bitta tranzaksiyada: yarmi yozilib qolmaydi
    return db.transaction(async (tx) => {
      const [order] = await tx
        .insert(schema.orders)
        .values({
          type: input.type,
          customerName: input.customerName,
          phone: input.phone,
          address: input.address,
          note: input.note,
          subtotal: priced.subtotal,
          deliveryFee: priced.deliveryFee,
          total: priced.total,
        })
        .returning({ id: schema.orders.id, number: schema.orders.number, total: schema.orders.total, status: schema.orders.status });
      await tx.insert(schema.orderItems).values(priced.lines.map((l) => ({ orderId: order.id, ...l })));
      return order;
    });
  }
}
