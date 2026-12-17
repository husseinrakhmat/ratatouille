import { Body, Controller, Get, Header, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { siteContent, type SiteContent } from '@ratatouille/shared';
import { Roles, StaffGuard, type AuthUser } from '../auth/auth.guard.js';
import { CurrentUser } from '../auth/current-user.js';
import { ContentService } from './content.service.js';

@Controller()
export class ContentController {
  constructor(private readonly content: ContentService) {}

  /** Ommaviy: bosh sahifa bo'limlari shundan quriladi. */
  @Get('content')
  @Header('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60')
  get() {
    return this.content.get();
  }

  @ApiBearerAuth()
  @UseGuards(StaffGuard)
  @Roles('admin')
  @Put('admin/content')
  save(@Body({ schema: siteContent }) body: SiteContent, @CurrentUser() user: AuthUser) {
    return this.content.save(body, user.id);
  }
}
