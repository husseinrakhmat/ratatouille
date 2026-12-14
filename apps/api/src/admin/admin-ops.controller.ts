import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { updateOrderStatus, updateReservation, type UpdateOrderStatus, type UpdateReservation } from '@ratatouille/shared';
import { StaffGuard } from '../auth/auth.guard.js';
import { ReservationsService } from '../reservations/reservations.service.js';
import { AdminOpsService } from './admin-ops.service.js';

@ApiBearerAuth()
@UseGuards(StaffGuard)
@Controller('admin')
export class AdminOpsController {
  constructor(
    private readonly ops: AdminOpsService,
    private readonly reservationsService: ReservationsService,
  ) {}

  @Get('orders')
  @Header('Cache-Control', 'no-store')
  orders(@Query('scope') scope?: string, @Query('day') day?: string) {
    return this.ops.orders(scope === 'history' ? 'history' : 'active', day);
  }

  @Patch('orders/:id/status')
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateOrderStatus }) body: UpdateOrderStatus) {
    return this.ops.setOrderStatus(id, body.status);
  }

  @Get('reservations')
  @Header('Cache-Control', 'no-store')
  reservations(@Query('from') from?: string, @Query('days') days?: string) {
    return this.ops.reservations(from, days ? Number(days) || 7 : 7);
  }

  @Patch('reservations/:id')
  updateReservation(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateReservation }) body: UpdateReservation) {
    return this.ops.updateReservation(id, body);
  }

  @Get('tables')
  @Header('Cache-Control', 'no-store')
  tables() {
    return this.reservationsService.tables(false);
  }
}
