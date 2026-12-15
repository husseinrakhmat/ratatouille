import { Body, Controller, Get, Header, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { restaurantSettings, type RestaurantSettings } from '@ratatouille/shared';
import { Roles, StaffGuard, type AuthUser } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { SettingsService } from './settings.service.js';

@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** Ommaviy: sayt ish vaqti, narxlar va aloqani shundan oladi. */
  @Get('settings')
  @Header('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60')
  get() {
    return this.settings.get();
  }

  @ApiBearerAuth()
  @UseGuards(StaffGuard)
  @Roles('admin')
  @Put('admin/settings')
  save(@Body({ schema: restaurantSettings }) body: RestaurantSettings, @CurrentUser() user: AuthUser) {
    return this.settings.save(body, user.id);
  }
}
