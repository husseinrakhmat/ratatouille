import { Global, Module } from '@nestjs/common';
import { StaffGuard } from '../auth/auth.guard.js';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';

@Global()
@Module({ controllers: [SettingsController], providers: [SettingsService, StaffGuard], exports: [SettingsService] })
export class SettingsModule {}
