import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { z } from 'zod';
import {
  createCategory,
  createMenuItem,
  reorderIds,
  updateCategory,
  updateMenuItem,
  type CreateCategory,
  type CreateMenuItem,
  type ReorderIds,
  type UpdateCategory,
  type UpdateMenuItem,
} from '@ratatouille/shared';
import { Roles, StaffGuard } from '../auth/auth.guard.js';
import { AdminMenuService } from './admin-menu.service.js';

const availability = z.object({ ids: z.array(z.uuid()).min(1).max(500), isAvailable: z.boolean() });

/** Menyu faqat egasi (admin) tomonidan o'zgartiriladi. */
@ApiBearerAuth()
@UseGuards(StaffGuard)
@Roles('admin')
@Controller('admin/menu')
export class AdminMenuController {
  constructor(private readonly menu: AdminMenuService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  all() {
    return this.menu.menu();
  }

  @Post('categories')
  createCategory(@Body({ schema: createCategory }) body: CreateCategory) {
    return this.menu.createCategory(body);
  }

  @Put('categories/order')
  orderCategories(@Body({ schema: reorderIds }) body: ReorderIds) {
    return this.menu.orderCategories(body.ids);
  }

  @Patch('categories/:id')
  updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateCategory }) body: UpdateCategory) {
    return this.menu.updateCategory(id, body);
  }

  @Delete('categories/:id')
  deleteCategory(@Param('id', ParseUUIDPipe) id: string) {
    return this.menu.deleteCategory(id);
  }

  @Put('categories/:id/items/order')
  orderItems(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: reorderIds }) body: ReorderIds) {
    return this.menu.orderItems(id, body.ids);
  }

  @Post('items')
  createItem(@Body({ schema: createMenuItem }) body: CreateMenuItem) {
    return this.menu.createItem(body);
  }

  @Patch('items/availability')
  availability(@Body({ schema: availability }) body: z.infer<typeof availability>) {
    return this.menu.setAvailability(body.ids, body.isAvailable);
  }

  @Patch('items/:id')
  updateItem(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateMenuItem }) body: UpdateMenuItem) {
    return this.menu.updateItem(id, body);
  }

  @Delete('items/:id')
  deleteItem(@Param('id', ParseUUIDPipe) id: string) {
    return this.menu.deleteItem(id);
  }
}
