import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { CreateOrderDto } from './dto/create-order.dto';
import { ProductClientService } from '../product-client/product-client.service';

export interface Order {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  status: 'CREATED';
  createdAt: Date;
}

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);
  private orders: Order[] = [];
  private nextId = 1;

  constructor(private readonly productClient: ProductClientService) { }

  findAll(): Order[] {
    return this.orders;
  }

  findOne(id: number): Order {
    const order = this.orders.find(o => o.id === id);
    if (!order) {
      throw new NotFoundException(`Order dengan ID ${id} tidak ditemukan`);
    }
    return order;
  }

  /**
   * Alur pembuatan order:
   *  1. Ambil data produk dari Product Service (404 jika tidak ada, 503/504 jika service bermasalah)
   *  2. Validasi stok mencukupi (400 jika kurang)
   *  3. Kurangi stok lewat Product Service
   *  4. Simpan order
   */
  async create(dto: CreateOrderDto): Promise<Order> {
    this.logger.log(`Membuat order: produk ${dto.productId} x ${dto.quantity}`);

    const product = await this.productClient.getAvailability(dto.productId);

    if (product.stock < dto.quantity) {
      throw new BadRequestException(
        `Stok tidak cukup. Tersedia: ${product.stock}, diminta: ${dto.quantity}`,
      );
    }

    await this.productClient.reduceStock(dto.productId, dto.quantity);

    const order: Order = {
      id: this.nextId++,
      productId: product.id,
      productName: product.name,
      quantity: dto.quantity,
      unitPrice: product.price,
      totalPrice: product.price * dto.quantity,
      status: 'CREATED',
      createdAt: new Date(),
    };
    this.orders.push(order);
    this.logger.log(`Order #${order.id} berhasil dibuat, total ${order.totalPrice}`);
    return order;
  }
}
