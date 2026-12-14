import { Body, Controller, Get, Header, Param, Post } from '@nestjs/common';
import { createReservation, type CreateReservation } from '@ratatouille/shared';
import { ReservationsService } from './reservations.service.js';

@Controller()
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Post('reservations')
  create(@Body({ schema: createReservation }) body: CreateReservation) {
    return this.reservations.create(body);
  }

  /** Mijozning band qilish holati: xodim tasdiqlashi bilan shu yerda ko'rinadi. */
  @Get('reservations/:code')
  @Header('Cache-Control', 'no-store')
  byCode(@Param('code') code: string) {
    return this.reservations.byCode(code);
  }

  /** Zal xaritasi uchun faol stollar. */
  @Get('tables')
  @Header('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300')
  tables() {
    return this.reservations.tables();
  }
}
