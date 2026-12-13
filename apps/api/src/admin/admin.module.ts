import { Module } from '@nestjs/common';
import { StaffGuard } from '../auth/auth.guard.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';

@Module({ controllers: [AdminController], providers: [AdminService, StaffGuard] })
export class AdminModule {}
