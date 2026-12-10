import { Body, Controller, Post } from '@nestjs/common';
import { createOrder, type CreateOrder } from '@ratatouille/shared';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post()
  create(@Body({ schema: createOrder }) body: CreateOrder) {
    return this.orders.create(body);
  }
}
