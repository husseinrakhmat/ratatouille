import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { StaffGuard, type AuthUser } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { AdminService } from './admin.service.js';

@ApiBearerAuth()
@UseGuards(StaffGuard)
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  /** Kim kirgan va qaysi rolda — panel menyusini shunga qarab ko'rsatadi. */
  @Get('me')
  @Header('Cache-Control', 'no-store')
  me(@CurrentUser() user: AuthUser) {
    return user;
  }

  @Get('summary')
  @Header('Cache-Control', 'no-store')
  summary() {
    return this.admin.summary();
  }
}
