import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq, inArray } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import { orderProblem, type CreateOrder, type OrderQuote, type PublicOrder, type QuoteOrder } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';
import { SettingsService } from '../settings/settings.service.js';
import { isPublicCode, makePublicCode, maskPhone } from './code.js';
import { priceOrder, PricingError } from './pricing.js';

@Injectable()
export class OrdersService {
  constructor(
    @InjectDb() private readonly db: Db | null,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Savat narxi. Topilmagan yoki hozir mavjud bo'lmagan taomlar xato emas —
   * ular `unavailable` ro'yxatida qaytadi, sayt ularni savatdan olib tashlaydi.
   */
  async quote(input: QuoteOrder): Promise<OrderQuote> {
    const db = requireDb(this.db);
    const ids = [...new Set(input.items.map((i) => i.menuItemId))];
    const menu = ids.length ? await db.select().from(schema.menuItems).where(inArray(schema.menuItems.id, ids)) : [];
    const ok = new Set(menu.filter((m) => m.isAvailable).map((m) => m.id));
    const unavailable = ids.filter((id) => !ok.has(id));
    const items = input.items.filter((i) => ok.has(i.menuItemId));
    const { ordering } = await this.settings.get();
    const priced = priceOrder(items, menu, input.type === 'delivery' && items.length ? ordering.deliveryFee : 0);
    return { lines: priced.lines, unavailable, subtotal: priced.subtotal, deliveryFee: priced.deliveryFee, total: priced.total, minDelivery: ordering.minDelivery };
  }

  async create(input: CreateOrder) {
    const db = requireDb(this.db);
    const ids = [...new Set(input.items.map((i) => i.menuItemId))];
    const settings = await this.settings.get();
    const problem = orderProblem(settings, input.type, input.scheduledFor, Date.now());
    if (problem) throw new BadRequestException(problem);
    const menu = await db.select().from(schema.menuItems).where(inArray(schema.menuItems.id, ids));

    let priced;
    try {
      priced = priceOrder(input.items, menu, input.type === 'delivery' ? settings.ordering.deliveryFee : 0);
    } catch (e) {
      if (e instanceof PricingError) throw new BadRequestException(e.message);
      throw e;
    }
    if (input.type === 'delivery' && priced.subtotal < settings.ordering.minDelivery) {
      throw new BadRequestException(`Yetkazib berish uchun minimal summa: ${settings.ordering.minDelivery}`);
    }

    // Kod unikal; to'qnashuv ehtimoli juda kichik, lekin bo'lsa yangisini olamiz
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makePublicCode();
      try {
        // Buyurtma va uning qatorlari bitta tranzaksiyada: yarmi yozilib qolmaydi
        return await db.transaction(async (tx) => {
          const [order] = await tx
            .insert(schema.orders)
            .values({
              publicCode: code,
              type: input.type,
              customerName: input.customerName,
              phone: input.phone,
              address: input.type === 'delivery' ? input.address : null,
              note: input.note,
              scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null,
              subtotal: priced.subtotal,
              deliveryFee: priced.deliveryFee,
              total: priced.total,
            })
            .returning({ id: schema.orders.id, number: schema.orders.number, total: schema.orders.total, status: schema.orders.status });
          await tx.insert(schema.orderItems).values(priced.lines.map((l) => ({ orderId: order!.id, ...l })));
          return { code, number: order!.number, total: order!.total, status: order!.status };
        });
      } catch (e) {
        if (attempt < 4 && String((e as { code?: string }).code ?? (e as Error).message).match(/23505|public_code/)) continue;
        throw e;
      }
    }
    throw new BadRequestException('Kod yaratib bo\'lmadi, qayta urinib ko\'ring');
  }

  /** Kod bo'yicha holat. Kod — yagona kalit, shuning uchun telefon yashiriladi. */
  async byCode(code: string): Promise<PublicOrder> {
    const c = code.toUpperCase();
    if (!isPublicCode(c)) throw new NotFoundException();
    const db = requireDb(this.db);
    const [o] = await db.select().from(schema.orders).where(eq(schema.orders.publicCode, c)).limit(1);
    if (!o) throw new NotFoundException();
    const items = await db
      .select({ menuItemId: schema.orderItems.menuItemId, name: schema.orderItems.name, unitPrice: schema.orderItems.unitPrice, quantity: schema.orderItems.quantity })
      .from(schema.orderItems)
      .where(eq(schema.orderItems.orderId, o.id))
      .orderBy(asc(schema.orderItems.id));
    return {
      code: o.publicCode,
      number: o.number,
      type: o.type,
      status: o.status,
      customerName: o.customerName.split(' ')[0] ?? o.customerName,
      phoneMasked: maskPhone(o.phone),
      address: o.address,
      scheduledFor: o.scheduledFor?.toISOString() ?? null,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
      items,
      subtotal: o.subtotal,
      deliveryFee: o.deliveryFee,
      total: o.total,
    };
  }
}
