import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { OrdersModule } from './orders/orders.module';
import { ProductClientModule } from './product-client/product-client.module';
import { HealthModule } from './health/health.module';

@Module({
  imports: [OrdersModule, ProductClientModule, HealthModule],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
