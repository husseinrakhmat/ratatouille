import { Module } from '@nestjs/common';
import { StaffGuard } from '../auth/auth.guard.js';
import { AdminBlogController, BlogController } from './blog.controller.js';
import { BlogService } from './blog.service.js';

@Module({ controllers: [BlogController, AdminBlogController], providers: [BlogService, StaffGuard] })
export class BlogModule {}
