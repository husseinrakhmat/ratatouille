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
1. **Mijoz sayti** — menyu, savat, checkout (naqd), buyurtma holati, joy band qilish. Batafsil: [SPEC.md](./SPEC.md).
2. **Admin panel** — menyu boshqaruvi (kategoriya/taom/rasm, Supabase Storage), band qilishlarni tasdiqlash va stol biriktirish.
3. **Oshxona ekrani (KDS)** — yangi buyurtmalar Realtime'da, holat: qabul → tayyorlanmoqda → tayyor.
4. **Xodimlar logini va rollar** — xodim, admin.
5. **Mijoz logini** — Telegram login, buyurtmalar tarixi.
6. **To'lov** — Click, Payme, naqd.
7. **Telegram bot** (grammY) — menyu, buyurtma, holat bildirishnomalari, keyin Mini App.
8. **Mobil ilova** (Flutter) — Swagger'dan yaratilgan API mijozi.

## G'oyalar
- QR menyu: stol ustidagi QR → shu stolga buyurtma (dine-in).
- Kunlik taom / biznes-lanch.
- Sodiqlik ballari, sharhlar.
- Admin uchun AI: taom tavsifini yozish va 4 tilga tarjima.
