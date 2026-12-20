import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ProductClientService } from '../product-client/product-client.service';

/** Health check Order Service, sekaligus memeriksa koneksi ke Product Service. */
@Controller('health')
export class HealthController {
  constructor(private readonly productClient: ProductClientService) { }

  @Get()
  async check() {
    const productService = await this.productClient.checkHealth();
    const body = {
      status: productService.status === 'up' ? 'ok' : 'degraded',
      service: 'order-service',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      dependencies: { productService },
    };
    if (productService.status === 'down') {
      throw new ServiceUnavailableException(body);
    }
    return body;
  }
}
