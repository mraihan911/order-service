import {
  Controller, Get, Post, Param, Body,
  HttpCode, HttpStatus, UseInterceptors, ParseIntPipe,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import type { Order } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { TransformInterceptor } from '../common/interceptors/transform.interceptor';

@Controller('orders')
@UseInterceptors(TransformInterceptor)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) { }

  @Get()
  findAll(): Order[] {
    return this.ordersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number): Order {
    return this.ordersService.findOne(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Body() dto: CreateOrderDto): Promise<Order> {
    return this.ordersService.create(dto);
  }
}
