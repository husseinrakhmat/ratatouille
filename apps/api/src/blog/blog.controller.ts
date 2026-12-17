import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { createBlogPost, saveChefWords, updateBlogPost, type CreateBlogPost, type SaveChefWords, type UpdateBlogPost } from '@ratatouille/shared';
import { Roles, StaffGuard } from '../auth/auth.guard.js';
import { BlogService } from './blog.service.js';

@Controller()
export class BlogController {
  constructor(private readonly blog: BlogService) {}

  /** Sayt: nashr qilingan maqolalar va oshpazlar so'zi. */
  @Get('blog')
  @Header('Cache-Control', 'public, s-maxage=15, stale-while-revalidate=60')
  feed() {
    return this.blog.feed();
  }
}

/** Blog muharriri — faqat restoran egasi. */
@ApiBearerAuth()
@UseGuards(StaffGuard)
@Roles('admin')
@Controller('admin/blog')
export class AdminBlogController {
  constructor(private readonly blog: BlogService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  all() {
    return this.blog.all();
  }

  @Post('posts')
  create(@Body({ schema: createBlogPost }) body: CreateBlogPost) {
    return this.blog.create(body);
  }

  @Patch('posts/:id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body({ schema: updateBlogPost }) body: UpdateBlogPost) {
    return this.blog.update(id, body);
  }

  @Delete('posts/:id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.blog.remove(id);
  }

  @Put('chefs')
  saveChefs(@Body({ schema: saveChefWords }) body: SaveChefWords) {
    return this.blog.saveChefs(body);
  }
}
