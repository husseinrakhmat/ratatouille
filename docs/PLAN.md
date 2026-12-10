# Ratatouille — reja

## Qarorlar (2026-12-10)
- Model: bitta restoran (filiallar keyin qo'shilishi mumkin), SaaS emas.
- Tillar: o'zbek (lotin), o'zbek (kirill), rus, ingliz.
- Arxitektura: API-first. Biznes logika NestJS'da; veb, bot va mobil ilova bitta API'ni ishlatadi.
- Narx har doim serverda hisoblanadi (mijoz yuborgan narxga ishonilmaydi).
- Kanallar ketma-ketligi: veb → Telegram bot → mobil ilova.

## Joylashuv
| Joy | Nima | Manzil |
|---|---|---|
| GitHub | Kod | `husseinrakhmat/ratatouille`, asosiy branch `main` |
| Vercel | Hosting | team `hussein-s-projects8`: `ratatouille-web` (Nuxt), `ratatouille-api` (NestJS) |
| Supabase | Baza, login, fayllar, Realtime | org `hussein rakhmat`, loyiha `ratatouille` (ID `nhdkbbosvisqpnssqybo`, Frankfurt) |

## Bosqichlar
0. **Poydevor** ✅ — monorepo, Nuxt, NestJS, Drizzle sxema, 4 til, CI.
1. **Menyu** — admin: kategoriya/taom/rasm (Supabase Storage), ommaviy menyu sahifasi.
2. **Joy band qilish** — mijoz formasi, admin tasdiqlaydi va stol biriktiradi, ikki marta band qilinishdan himoya.
3. **Onlayn buyurtma** — savat, checkout, buyurtma holati sahifasi.
4. **Oshxona ekrani (KDS)** — yangi buyurtmalar Realtime'da, holat: qabul → tayyorlanmoqda → tayyor.
5. **Auth va rollar** — telefon OTP / Telegram login; mijoz, xodim, admin.
6. **To'lov** — Click, Payme, naqd.
7. **Telegram bot** (grammY) — menyu, buyurtma, holat bildirishnomalari, keyin Mini App.
8. **Mobil ilova** (Flutter) — Swagger'dan yaratilgan API mijozi.

## G'oyalar
- QR menyu: stol ustidagi QR → shu stolga buyurtma (dine-in).
- Kunlik taom / biznes-lanch.
- Sodiqlik ballari, sharhlar.
- Admin uchun AI: taom tavsifini yozish va 4 tilga tarjima.
