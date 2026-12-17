import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SettingsModule } from './settings/settings.module.js';
import { BlogModule } from './blog/blog.module.js';
import { ContentModule } from './content/content.module.js';
import { AdminModule } from './admin/admin.module.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { MenuModule } from './menu/menu.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: ['.env.local', '.env'] }),
    DatabaseModule,
    SettingsModule,
    MenuModule,
    ReservationsModule,
    OrdersModule,
    AdminModule,
    BlogModule,
    ContentModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
