import { Body, Controller, Get, Header, Param, Post } from '@nestjs/common';
import { createOrder, quoteOrder, type CreateOrder, type QuoteOrder } from '@ratatouille/shared';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Savat narxi (mijoz narxiga ishonilmaydi). */
  @Post('quote')
  quote(@Body({ schema: quoteOrder }) body: QuoteOrder) {
    return this.orders.quote(body);
  }

  @Post()
  create(@Body({ schema: createOrder }) body: CreateOrder) {
    return this.orders.create(body);
  }

  /** Kuzatish sahifasi: holat jonli bo'lishi uchun keshlanmaydi. */
  @Get(':code')
  @Header('Cache-Control', 'no-store')
  byCode(@Param('code') code: string) {
    return this.orders.byCode(code);
  }
}
