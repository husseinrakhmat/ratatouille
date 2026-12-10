# Ratatouille — restoran platformasi

Bitta restoran uchun: menyu, stol band qilish, onlayn buyurtma (zalda / olib ketish / yetkazish), oshxona ekrani va admin panel. Keyinchalik Telegram bot va mobil ilova.

## Stek

| Qism | Texnologiya |
|---|---|
| Veb-sayt + admin | [Nuxt 4](https://nuxt.com) (Vue 3) + [Nuxt UI](https://ui.nuxt.com) + Tailwind 4 |
| Backend API | [NestJS 12](https://nestjs.com) + Swagger (`/docs`) |
| Baza | [Supabase](https://supabase.com) Postgres + [Drizzle ORM](https://orm.drizzle.team) |
| Validatsiya | Zod — `packages/shared`, API va frontend uchun umumiy |
| Telegram bot | [grammY](https://grammy.dev) — keyingi bosqich |
| Mobil | [Flutter](https://flutter.dev) — keyingi bosqich |
| Monorepo | pnpm workspaces + Turborepo |
| Test / CI | Vitest, Playwright, GitHub Actions |
| Hosting | Vercel (`main` ga merge → avtomatik deploy) |

## Tuzilish

```
apps/web         Nuxt: mijoz sayti, admin, oshxona ekrani
apps/api         NestJS: barcha biznes logika (veb, bot, mobil shu API'ni ishlatadi)
packages/db      Drizzle sxema + SQL migratsiyalar
packages/shared  Zod sxemalar, tiplar, 4 tilli tarjima (uz, uz-Cyrl, ru, en)
```

## Ishga tushirish

```bash
corepack enable                       # pnpm'ni yoqadi (package.json'dagi versiya)
pnpm install
cp apps/api/.env.example apps/api/.env.local     # DATABASE_URL ni to'ldiring
cp apps/web/.env.example apps/web/.env.local
pnpm dev                              # web: http://localhost:3000, API: http://localhost:4000/docs
```

`DATABASE_URL` bo'sh bo'lsa ham hammasi ishga tushadi: API bazaga muhtoj so'rovlarga 503 qaytaradi, sayt "menyu bo'sh" deydi.

## Baza

```bash
# packages/db/schema.ts ni o'zgartiring, keyin:
pnpm db:generate                      # migrations/ ga yangi SQL
pnpm db:migrate                       # bazaga qo'llash (packages/db/.env.local dagi DATABASE_URL)
```

Barcha jadvallarda RLS yoqilgan. API bazaga to'g'ridan-to'g'ri ulanadi; policy'lar faqat ommaviy menyu va oshxona ekranining Realtime obunasi uchun.

## Ish tartibi

`main` ga to'g'ridan-to'g'ri push qilinmaydi. Har bir ish: issue → `feat/…` / `fix/…` / `chore/…` branch → PR (CI yashil) → merge → branch o'chiriladi → Vercel avtomatik deploy.

Maxfiy kalitlar faqat `.env.local` (kompyuterda) va Vercel → Settings → Environment Variables'da turadi. GitHub'da hech qachon bo'lmaydi.

Reja: [docs/PLAN.md](docs/PLAN.md)
