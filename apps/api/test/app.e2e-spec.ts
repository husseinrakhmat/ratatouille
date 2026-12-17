import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, StandardSchemaValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';

// Bazasiz ishlaydi: health va validatsiya tekshiriladi
describe('API (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    delete process.env.DATABASE_URL;
    process.env.SUPABASE_URL ??= 'https://example.supabase.co';
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  it('GET /admin/me tokensiz 401 qaytaradi', () => request(app.getHttpServer()).get('/admin/me').expect(401));

  it('GET /admin/summary soxta token bilan 401 qaytaradi', () =>
    request(app.getHttpServer()).get('/admin/summary').set('Authorization', 'Bearer abc.def.ghi').expect(401));

  it('GET /admin/blog tokensiz 401', () => request(app.getHttpServer()).get('/admin/blog').expect(401));

  it('PUT /admin/tables tokensiz 401', () => request(app.getHttpServer()).put('/admin/tables').send({ tables: [] }).expect(401));

  it('PATCH /admin/orders/:id/status tokensiz 401', () =>
    request(app.getHttpServer()).patch('/admin/orders/0b6f3a8e-4c1d-4e2a-9f3b-1a2b3c4d5e6f/status').send({ status: 'cooking' }).expect(401));

  it('GET /settings bazasiz standart sozlamalarni qaytaradi', async () => {
    const r = await request(app.getHttpServer()).get('/settings').expect(200);
    expect(r.body.week).toHaveLength(7);
    expect(r.body.ordering.deliveryFee).toBeGreaterThanOrEqual(0);
  });

  it('PUT /admin/settings tokensiz 401', () => request(app.getHttpServer()).put('/admin/settings').send({}).expect(401));

  it('PUT /admin/content tokensiz 401', () => request(app.getHttpServer()).put('/admin/content').send({}).expect(401));

  it('GET /admin/menu tokensiz 401', () => request(app.getHttpServer()).get('/admin/menu').expect(401));

  it('POST /admin/menu/items tokensiz 401', () =>
    request(app.getHttpServer()).post('/admin/menu/items').send({ name: { uz: 'Osh' }, price: 1 }).expect(401));

  it('GET /admin/reservations tokensiz 401', () => request(app.getHttpServer()).get('/admin/reservations').expect(401));

  it('GET /health', () =>
    request(app.getHttpServer()).get('/health').expect(200).expect({ status: 'ok', db: 'not_configured' }));

  it("POST /reservations noto'g'ri ma'lumotni 400 bilan rad etadi", () =>
    request(app.getHttpServer()).post('/reservations').send({ guestName: 'A', phone: '123' }).expect(400));

  it('GET /menu xatosi keshlanmaydi', async () => {
    const res = await request(app.getHttpServer()).get('/menu').expect(503);
    expect(res.headers['cache-control'] ?? '').not.toContain('s-maxage');
  });

  it('POST /orders bazasiz 503 qaytaradi', () =>
    request(app.getHttpServer())
      .post('/orders')
      .send({
        type: 'pickup',
        phone: '+998901234567',
        customerName: 'Vali',
        items: [{ menuItemId: '0b6f3a8e-4c1d-4e2a-9f3b-1a2b3c4d5e6f', quantity: 1 }],
      })
      .expect(503));

  afterAll(async () => {
    await app.close();
  });
});
