import { Module } from '@nestjs/common';
import { StaffGuard } from '../auth/auth.guard.js';
import { ReservationsModule } from '../reservations/reservations.module.js';
import { AdminFloorController } from './admin-floor.controller.js';
import { AdminFloorService } from './admin-floor.service.js';
import { AdminMenuController } from './admin-menu.controller.js';
import { AdminMenuService } from './admin-menu.service.js';
import { AdminOpsController } from './admin-ops.controller.js';
import { AdminOpsService } from './admin-ops.service.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({
  imports: [ReservationsModule],
  controllers: [AdminController, AdminOpsController, AdminMenuController, AdminFloorController],
  providers: [AdminService, AdminOpsService, AdminMenuService, AdminFloorService, StaffGuard],
})
export class AdminModule {}
