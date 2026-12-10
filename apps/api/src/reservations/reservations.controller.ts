import { Body, Controller, Post } from '@nestjs/common';
import { createReservation, type CreateReservation } from '@ratatouille/shared';
import { ReservationsService } from './reservations.service.js';

@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  @Post()
  create(@Body({ schema: createReservation }) body: CreateReservation) {
    return this.reservations.create(body);
  }
}
