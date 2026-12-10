# Ratatouille — mijoz sayti va API spetsifikatsiyasi

Kelishilgan: 2026-12-10. Admin paneldan **oldin** mijoz sayti quriladi.

## Qarorlar
| Mavzu | Qaror | Keyinroq |
|---|---|---|
| Login | Loginsiz: ism + telefon (`+998XXXXXXXXX`), kuzatish havolasi beriladi | Telegram login (buyurtmalar tarixi) |
| To'lov | Naqd / joyida (olib ketishda, yetkazilganda, zalda) | Click, Payme |
| Joy band qilish | So'rov `pending` holatida tushadi, xodim tasdiqlaydi yoki rad etadi | Avtomatik tasdiq, stol biriktirish |
| Dizayn | Iliq premium: to'q fon, amber/oltin aksent, Playfair Display sarlavhalar, Inter matn, katta taom suratlari | — |

## Sahifalar (`apps/web`)
| Yo'l | Vazifa |
|---|---|
| `/` | Hero, mashhur taomlar, "Joy band qilish" CTA, ish vaqti, manzil |
| `/menu` | Kategoriya tablari, qidiruv, taom kartochkasi → tafsilot oynasi (savatga qo'shish) |
| Savat (yon panel) | Har sahifadan ochiladi; son, jami summa (`/orders/quote` orqali) |
| `/checkout` | Turi (olib ketish / yetkazish / zalda), ism, telefon, manzil (yetkazishda), vaqt, izoh |
| `/order/[kod]` | Holat jonli: qabul qilindi → tayyorlanmoqda → tayyor → yo'lda → yetkazildi |
| `/reserve` | Sana, vaqt, mehmonlar soni, ism, telefon, izoh |
| `/reservation/[kod]` | Holat (kutilmoqda / tasdiqlandi / rad etildi), bekor qilish |
| `/about` | Biz haqimizda, kontaktlar, xarita |

Barcha sahifalar 4 tilda (`uz`, `uz-Cyrl`, `ru`, `en`), 375px dan boshlab mobilga mos.

## API (`apps/api`)
| Endpoint | Vazifa |
|---|---|
| `GET /menu` | Faol kategoriyalar va taomlar (mavjud) |
| `GET /menu/items/:id` | Bitta taom |
| `GET /settings` | Ish vaqti, yetkazish narxi, minimal buyurtma, kontaktlar |
| `POST /orders/quote` | Savat narxini server hisoblaydi (mijoz narxiga ishonilmaydi) |
| `POST /orders` | Buyurtma berish → `{ code }` |
| `GET /orders/:code` | Buyurtma holati |
| `GET /reservations/availability?date=&guests=` | Bo'sh vaqt oraliqlari |
| `POST /reservations` | Band qilish → `{ code }` |
| `GET /reservations/:code` | Band qilish holati |
| `POST /reservations/:code/cancel` | Mijoz bekor qiladi |

## Baza o'zgarishlari (`packages/db`)
- `restaurant_settings` (bitta qator): ish vaqti (hafta kunlari bo'yicha), yetkazish narxi, minimal buyurtma, telefon, manzil, koordinatalar.
- `menu_items`: `image_url`, `tags` (`spicy`, `vegetarian`, `new`, `popular`).
- `orders` va `reservations`: tasodifiy `public_code` (6 belgi, masalan `R7K2QX`), unique. Ketma-ket raqam havolada ishlatilmaydi — begona buyurtmani ko'rib bo'lmasligi uchun.
- Mijoz uchun holat kuzatuvi API orqali (kod bo'yicha); Realtime kanal xodim ekranlari uchun.

## Bajarish tartibi (har biri alohida PR)
1. Baza: settings, rasm/teglar, public_code + seed.
2. API: settings, quote, orders/reservations kod bo'yicha, availability.
3. Dizayn tizimi + layout (header, footer, savat paneli) + bosh sahifa.
4. Menyu sahifasi + taom oynasi + savat.
5. Checkout + buyurtma holati sahifasi.
6. Joy band qilish + holat sahifasi.
7. About + SEO/OG + Playwright e2e.
