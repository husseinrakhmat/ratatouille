import { Body, Controller, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { saveFloor, type SaveFloor } from '@ratatouille/shared';
import { Roles, StaffGuard } from '../auth/auth.guard.js';
import { AdminFloorService } from './admin-floor.service.js';

/** Zal xaritasi — faqat restoran egasi o'zgartiradi. */
@ApiBearerAuth()
@UseGuards(StaffGuard)
@Roles('admin')
@Controller('admin/tables')
export class AdminFloorController {
  constructor(private readonly floor: AdminFloorService) {}

  @Put()
  save(@Body({ schema: saveFloor }) body: SaveFloor) {
    return this.floor.save(body);
  }
}
