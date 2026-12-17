import { Module } from '@nestjs/common';
import { StaffGuard } from '../auth/auth.guard.js';
import { ContentController } from './content.controller.js';
import { ContentService } from './content.service.js';

@Module({ controllers: [ContentController], providers: [ContentService, StaffGuard] })
export class ContentModule {}
