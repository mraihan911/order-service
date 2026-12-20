import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { ProductClientModule } from '../product-client/product-client.module';

@Module({
  imports: [ProductClientModule],
  controllers: [HealthController],
})
export class HealthModule { }
