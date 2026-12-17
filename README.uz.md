<div align="center">

# Ratatouille

**Bitta o'zbek va Yevropa restorani uchun to'liq platforma.** Unda ikki qism bor: mijozlar uchun kinematografik sayt va restoranni boshqaradigan admin panel. Ikkalasi bitta API va bitta bazaga ulangan.

[Jonli sayt](https://ratatouille-web.vercel.app) · [API hujjatlari (Swagger)](https://ratatouille-api.vercel.app/docs) · [English](README.md)

![Bosh sahifa: scroll bilan boshqariladigan hikoya](docs/screenshots/home-hero.webp)

</div>

## Nima qiladi

**Mehmonlar uchun**

- Menyuni ko'rish: 6 ta bo'limda 25 ta taom. Ularni "mashhur", "yangi", "achchiq" va "vegetarian" bo'yicha saralash mumkin. Kartani bosganda taomning batafsil oynasi ochiladi.
- Ro'yxatdan o'tmasdan, ism va telefon bilan buyurtma berish. Buyurtma uch xil bo'ladi: zalda, olib ketish yoki yetkazib berish. Har buyurtmaga qisqa kod va jonli kuzatish sahifasi beriladi (`/order/<kod>`).
- Zal xaritasidan stol tanlab, band qilish so'rovini yuborish. So'rovni restoran tasdiqlaydi, mehmon uni `/reservation/<kod>` sahifasida kuzatadi.
- Blog o'qish: hikoyalar, retseptlar va oshpazlar so'zi.
- Saytdan 4 tilda foydalanish: o'zbek (lotin va kirill), rus va ingliz.

**Restoran egasi uchun** (`/admin`: email va parol bilan kiriladi, kim nima qila olishi rolga qarab belgilanadi)

| Bo'lim | Nima qilinadi |
|---|---|
| Buyurtmalar | Kanban doska: yangi → pishmoqda → tayyor → yo'lda. Har 8 soniyada yangilanadi. |
| Band qilishlar | Barcha stollar bo'yicha kunlik vaqt chizig'i: tasdiqlash, o'tqazish, "kelmadi" deb belgilash. |
| Menyu | Bo'lim va taomlar 4 tilda, narx, teglar, mavjudlik. Surat Supabase Storage'ga yuklanadi. |
| Zal xaritasi | Stollarni sudrab joylashtirish, o'rindiqlar soni va shaklini tanlash. Saytdagi zal xaritasi ham yangilanadi. |
| Sayt kontenti | Bosh sahifadagi vitrina, ta'm g'ildiragi va menyu akkordeonini tanlash va tartiblash. Har biri jonli ko'rinish bilan. |
| Blog | 4 tilda maqolalar: qoralama, rejalashtirilgan yoki nashr qilingan. "Oshpazlar so'zi" bo'limi ham shu yerda. |
| Sozlamalar | Haftalik ish vaqti (chiziqni sudrab o'zgartiriladi), bayram kunlari, "oshxona to'ldi" pauzasi, yetkazish narxi va minimal summa, aloqa. |

Saytda qattiq yozilgan ma'lumot yo'q. Taomlar, stollar, maqolalar, ish vaqti va bosh sahifa bo'limlarining hammasi API'dan keladi. Shuning uchun admin panelda nima o'zgartirilsa, saytda ham o'zgaradi.

Skrinshotlar va arxitektura sxemasi: [README.md](README.md#screenshots).

## Stek

| Qatlam | Texnologiya |
|---|---|
| Frontend | Nuxt 4 (Vue 3, SSR), Nuxt UI 4, Tailwind CSS 4, `@nuxtjs/i18n` |
| Animatsiya | GSAP (ScrollTrigger, Flip) va Lenis. Bosh sahifa videosi canvas'da kadrma-kadr, scroll'ga qarab o'ynaydi. |
| Backend | NestJS 12, REST API, Swagger (`/docs`) |
| Baza | Supabase Postgres, Drizzle ORM va SQL migratsiyalar. Suratlar Supabase Storage'da. |
| Kirish | Supabase Auth. API tokenni Supabase'ning ochiq JWKS kalitlari bilan (`jose`) tekshiradi va rolni ko'radi (`admin` / `staff`). |
| Validatsiya | Zod 4. Sxemalar `packages/shared`da turadi va API bilan frontendda birga ishlatiladi. |
| Monorepo | pnpm workspaces va Turborepo |
| Sifat | TypeScript strict, ESLint, Vitest (unit va e2e), Playwright, GitHub Actions CI |
| Hosting | Vercel'da ikki loyiha: web va API. `main`ga merge qilinganda avtomatik deploy bo'ladi, har PR uchun preview yaratiladi. |

## Tuzilish

```
apps/web         Nuxt: mijoz sayti va admin panel (/admin)
apps/api         NestJS: butun biznes logika (menyu, buyurtma, band qilish, admin, blog, kontent)
packages/db      Drizzle sxema (11 jadval) va SQL migratsiyalar
packages/shared  Zod sxemalar, tiplar, tarjimalar (uz, uz-Cyrl, ru, en)
docs/            Spetsifikatsiya (SPEC.md), reja (PLAN.md), skrinshotlar
```

## Ishga tushirish

```bash
corepack enable
pnpm install
cp apps/api/.env.example apps/api/.env.local   # DATABASE_URL, SUPABASE_URL
cp apps/web/.env.example apps/web/.env.local   # NUXT_PUBLIC_SUPABASE_URL / _KEY
pnpm dev                                       # web: http://localhost:3000 · API: http://localhost:4000/docs
```

`DATABASE_URL` bo'sh bo'lsa ham API ishga tushadi. Bunda bazaga bog'liq so'rovlar 503 qaytaradi, sayt esa zaxira holatini ko'rsatadi.

```bash
pnpm build && pnpm lint && pnpm typecheck && pnpm test   # CI shuni ishlatadi
pnpm --filter @ratatouille/api test:e2e                  # API e2e testlari
pnpm db:generate                                         # packages/db/src/schema.ts dan yangi migratsiya
```

Barcha jadvallarda RLS yoqilgan. API bazaga to'g'ridan-to'g'ri ulanadi, ommaviy o'qish policy'lari faqat sayt ko'rsatadigan ma'lumotlar uchun.

## Ish tartibi

`main`ga to'g'ridan-to'g'ri push qilinmaydi. Har bir ish shu yo'ldan o'tadi: issue → `feat/…` / `fix/…` / `docs/…` branch → PR. PR'da CI ishlaydi (build, lint, tiplar, unit va e2e testlar) va Vercel preview yaratiladi. Merge qilingach, production avtomatik deploy bo'ladi.

Maxfiy kalitlar faqat ikki joyda turadi: kompyuterdagi `.env.local` va Vercel → Settings → Environment Variables. GitHub'da ular hech qachon bo'lmaydi.

Reja: [docs/PLAN.md](docs/PLAN.md) · Spetsifikatsiya: [docs/SPEC.md](docs/SPEC.md)
