import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { schema, type Db } from '@ratatouille/db';
import { reservationProblem, type CreateReservation, type DiningTable, type PublicReservation } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';
import { SettingsService } from '../settings/settings.service.js';
import { isPublicCode, makePublicCode, maskPhone } from '../orders/code.js';

type TableRow = typeof schema.diningTables.$inferSelect;
export const toTable = (t: TableRow): DiningTable => ({
  id: t.id,
  label: t.label,
  number: t.number,
  seats: t.seats,
  zone: t.zone,
  shape: t.shape === 'rect' ? 'rect' : 'round',
  posX: t.posX,
  posY: t.posY,
  isActive: t.isActive,
});

@Injectable()
export class ReservationsService {
  constructor(
    @InjectDb() private readonly db: Db | null,
    private readonly settings: SettingsService,
  ) {}

  /** So'rov "pending" holatida tushadi; stolni xodim tasdiqlashda biriktiradi. */
  async create(input: CreateReservation) {
    const db = requireDb(this.db);
    const problem = reservationProblem(await this.settings.get(), input.startsAt, input.partySize, Date.now());
    if (problem) throw new BadRequestException(problem);
    let preferredTableId: string | null = null;
    if (input.tableNo) {
      const [t] = await db.select().from(schema.diningTables).where(eq(schema.diningTables.number, input.tableNo)).limit(1);
      if (t?.isActive) preferredTableId = t.id;
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = makePublicCode();
      try {
        const [row] = await db
          .insert(schema.reservations)
          .values({
            publicCode: code,
            guestName: input.guestName,
            phone: input.phone,
            partySize: input.partySize,
            startsAt: new Date(input.startsAt),
            note: input.note,
            preferredTableId,
          })
          .returning({ status: schema.reservations.status, startsAt: schema.reservations.startsAt });
        return { code, status: row!.status, startsAt: row!.startsAt };
      } catch (e) {
        if (attempt < 4 && String((e as { code?: string }).code ?? (e as Error).message).match(/23505|public_code/)) continue;
        throw e;
      }
    }
    throw new BadRequestException("Kod yaratib bo'lmadi, qayta urinib ko'ring");
  }

  async byCode(code: string): Promise<PublicReservation> {
    const c = code.toUpperCase();
    if (!isPublicCode(c)) throw new NotFoundException();
    const db = requireDb(this.db);
    const [r] = await db.select().from(schema.reservations).where(eq(schema.reservations.publicCode, c)).limit(1);
    if (!r) throw new NotFoundException();
    const tables = await this.tables(false);
    const pick = (id: string | null) => {
      const t = id ? tables.find((x) => x.id === id) : undefined;
      return t ? { label: t.label, zone: t.zone } : null;
    };
    return {
      code: c,
      guestName: r.guestName.split(' ')[0] ?? r.guestName,
      phoneMasked: maskPhone(r.phone),
      partySize: r.partySize,
      startsAt: r.startsAt.toISOString(),
      status: r.status,
      table: pick(r.tableId),
      preferredTable: pick(r.preferredTableId),
    };
  }

  async tables(onlyActive = true): Promise<DiningTable[]> {
    const db = requireDb(this.db);
    const rows = await db.select().from(schema.diningTables).orderBy(asc(schema.diningTables.number));
    return rows.filter((t) => !onlyActive || t.isActive).map(toTable);
  }
}
