import { ConflictException, Injectable } from '@nestjs/common';
import { and, asc, gte, inArray, notInArray, sql } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import type { DiningTable, SaveFloor } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';
import { toTable } from '../reservations/reservations.service.js';

const { diningTables, reservations } = schema;

@Injectable()
export class AdminFloorService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  /**
   * Butun zalni bitta tranzaksiyada saqlaydi: yangi stollar qo'shiladi, borlari yangilanadi,
   * ro'yxatda yo'qlari o'chiriladi. Kelajakdagi faol band qilishi bor stolni o'chirib bo'lmaydi.
   */
  async save(input: SaveFloor): Promise<DiningTable[]> {
    const db = requireDb(this.db);
    return db.transaction(async (tx) => {
      const existing = await tx.select({ id: diningTables.id }).from(diningTables);
      const known = new Set(existing.map((r) => r.id));
      const keep = input.tables.filter((t) => t.id && known.has(t.id)).map((t) => t.id!);
      const gone = existing.map((r) => r.id).filter((id) => !keep.includes(id));

      if (gone.length) {
        const busy = await tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(
            and(
              inArray(reservations.tableId, gone),
              inArray(reservations.status, ['pending', 'confirmed']),
              gte(reservations.startsAt, new Date()),
            ),
          )
          .limit(1);
        if (busy.length) throw new ConflictException("O'chirilayotgan stolda kelajakdagi band qilish bor — avval uni boshqa stolga o'tkazing yoki stolni yashiring");
        await tx.delete(diningTables).where(inArray(diningTables.id, gone));
      }

      // Raqamlar almashtirilsa (1 ↔ 2) unique cheklovi to'qnashmasligi uchun avval vaqtinchalik qiymat
      if (keep.length)
        await tx
          .update(diningTables)
          .set({ number: sql`-${diningTables.number} - 100000`, label: sql`'tmp-' || ${diningTables.id}` })
          .where(inArray(diningTables.id, keep));

      for (const t of input.tables) {
        const row = { number: t.number, label: `№${t.number}`, seats: t.seats, zone: t.zone, shape: t.shape, posX: t.posX, posY: t.posY, isActive: t.isActive };
        if (t.id && known.has(t.id)) await tx.update(diningTables).set({ ...row, updatedAt: new Date() }).where(inArray(diningTables.id, [t.id]));
        else await tx.insert(diningTables).values(row);
      }
      const rows = await tx.select().from(diningTables).where(notInArray(diningTables.id, gone.length ? gone : ['00000000-0000-0000-0000-000000000000'])).orderBy(asc(diningTables.number));
      return rows.map(toTable);
    });
  }
}
