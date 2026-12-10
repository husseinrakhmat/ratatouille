import { NestFactory } from '@nestjs/core';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Veb sayt, admin, bot va mobil ilova shu API'ga murojaat qiladi
  const origins = (process.env.API_CORS_ORIGINS ?? 'http://localhost:3000').split(',');
  app.enableCors({ origin: origins.map((o) => o.trim()) });

  // @Body({ schema }) dagi Zod sxemalar bilan tekshiradi (packages/shared)
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  // Swagger: /docs — Flutter va bot uchun mijoz kodi shundan yaratiladi
  const config = new DocumentBuilder()
    .setTitle('Ratatouille API')
    .setDescription('Menyu, joy band qilish va buyurtmalar')
    .setVersion('0.1.0')
    .build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config));

  await app.listen(process.env.PORT ?? 4000);
}
// await qilinmaydi: Vercel `listen`ni o'zi boshqaradi va modul yuklanishi tugashini kutadi
void bootstrap();
