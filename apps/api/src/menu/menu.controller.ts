import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { MenuService } from './menu.service.js';

@Controller('menu')
export class MenuController {
  constructor(private readonly menu: MenuService) {}

  @Get()
  async getMenu(@Res({ passthrough: true }) res: Response) {
    const menu = await this.menu.getMenu();
    // Faqat muvaffaqiyatli javob keshlanadi: @Header() xato (503) javobga ham
    // qo'yilardi va CDN xatoni bir necha daqiqa ko'rsatib turardi
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return menu;
  }
}
