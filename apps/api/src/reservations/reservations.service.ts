import { Injectable } from '@nestjs/common';
import { schema, type Db } from '@ratatouille/db';
import type { CreateReservation } from '@ratatouille/shared';
import { InjectDb, requireDb } from '../database/database.module.js';

@Injectable()
export class ReservationsService {
  constructor(@InjectDb() private readonly db: Db | null) {}

  /** So'rov "pending" holatida tushadi; stolni admin tasdiqlashda biriktiradi. */
  async create(input: CreateReservation) {
    const db = requireDb(this.db);
    const [row] = await db
      .insert(schema.reservations)
      .values({
        guestName: input.guestName,
        phone: input.phone,
        partySize: input.partySize,
        startsAt: new Date(input.startsAt),
        note: input.note,
      })
      .returning({ id: schema.reservations.id, status: schema.reservations.status, startsAt: schema.reservations.startsAt });
    return row;
  }
}
