import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgPolicy,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { anonRole, authenticatedRole, authUid, authUsers } from 'drizzle-orm/supabase';
import type { LocalizedText } from '@ratatouille/shared/i18n';

/*
 * Ratatouille baza sxemasi (bitta restoran).
 * Barcha jadvallarda RLS yoqilgan. NestJS API bazaga to'g'ridan-to'g'ri ulanadi
 * (postgres roli, RLS'ni chetlab o'tadi) — biznes qoidalar API'da.
 * Policy'lar faqat brauzer Supabase'ga to'g'ridan-to'g'ri murojaat qiladigan
 * joylar uchun: ommaviy menyu va oshxona ekranining Realtime obunasi.
 */

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

/** Joriy foydalanuvchi xodimmi (oshxona, ofitsiant, admin). */
const isStaff = sql`exists (select 1 from public.profiles p where p.id = ${authUid} and p.role in ('staff', 'admin'))`;

// ── Foydalanuvchilar ──────────────────────────────────────────────
export const userRole = pgEnum('user_role', ['customer', 'staff', 'admin']);

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    fullName: text('full_name'),
    phone: text('phone'),
    role: userRole('role').notNull().default('customer'),
    ...timestamps,
  },
  (t) => [
    pgPolicy('profiles: o\'zini o\'qiydi', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${t.id} = ${authUid}`,
    }),
  ],
).enableRLS();

// ── Menyu ─────────────────────────────────────────────────────────
export const menuCategories = pgTable(
  'menu_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    name: jsonb('name').$type<LocalizedText>().notNull(),
    position: integer('position').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  () => [
    pgPolicy('menu_categories: hamma o\'qiydi', {
      for: 'select',
      to: [anonRole, authenticatedRole],
      using: sql`is_active`,
    }),
  ],
).enableRLS();

export const menuItems = pgTable(
  'menu_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => menuCategories.id, { onDelete: 'restrict' }),
    slug: text('slug').notNull().unique(),
    name: jsonb('name').$type<LocalizedText>().notNull(),
    description: jsonb('description').$type<LocalizedText>(),
    /** So'mda, butun son (tiyin yo'q). */
    price: integer('price').notNull(),
    imageUrl: text('image_url'),
    /** spicy | vegetarian | new | popular */
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    /** Porsiya og'irligi, grammda (ichimliklarda — ml). */
    weight: integer('weight'),
    isAvailable: boolean('is_available').notNull().default(true),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    check('menu_items_price_positive', sql`${t.price} >= 0`),
    index('menu_items_category_idx').on(t.categoryId, t.position),
    pgPolicy('menu_items: hamma o\'qiydi', {
      for: 'select',
      to: [anonRole, authenticatedRole],
      using: sql`true`,
    }),
  ],
).enableRLS();

// ── Zal va joy band qilish ────────────────────────────────────────
export const diningTables = pgTable(
  'dining_tables',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    label: text('label').notNull().unique(), // "A1", "Teras-3"
    /** Zal xaritasidagi raqam (№3). */
    number: integer('number').unique(),
    seats: integer('seats').notNull(),
    /** Zona: window | center | sofa | terrace | private. */
    zone: text('zone').notNull().default('center'),
    shape: text('shape').notNull().default('round'),
    /** Xaritadagi joyi — pol kengligi/balandligiga nisbatan foiz. */
    posX: integer('pos_x').notNull().default(50),
    posY: integer('pos_y').notNull().default(50),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (t) => [check('dining_tables_seats_positive', sql`${t.seats} > 0`)],
).enableRLS();

export const reservationStatus = pgEnum('reservation_status', [
  'pending',
  'confirmed',
  'seated',
  'completed',
  'cancelled',
  'no_show',
]);

export const reservations = pgTable(
  'reservations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').references(() => authUsers.id, { onDelete: 'set null' }),
    tableId: uuid('table_id').references(() => diningTables.id, { onDelete: 'set null' }),
    /** Mijoz xaritada tanlagan stol (istak); xodim tasdiqlashda `tableId` ni biriktiradi. */
    preferredTableId: uuid('preferred_table_id').references(() => diningTables.id, { onDelete: 'set null' }),
    /** Kuzatish havolasidagi tasodifiy kod. */
    publicCode: text('public_code').unique(),
    guestName: text('guest_name').notNull(),
    phone: text('phone').notNull(),
    partySize: integer('party_size').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    durationMin: integer('duration_min').notNull().default(120),
    status: reservationStatus('status').notNull().default('pending'),
    note: text('note'),
    ...timestamps,
  },
  (t) => [
    check('reservations_party_size_positive', sql`${t.partySize} > 0`),
    index('reservations_starts_at_idx').on(t.startsAt),
    pgPolicy('reservations: xodimlar o\'qiydi', { for: 'select', to: authenticatedRole, using: isStaff }),
  ],
).enableRLS();

// ── Buyurtmalar ───────────────────────────────────────────────────
export const orderType = pgEnum('order_type', ['dine_in', 'pickup', 'delivery']);
export const orderStatus = pgEnum('order_status', [
  'new',
  'accepted',
  'cooking',
  'ready',
  'delivering',
  'completed',
  'cancelled',
]);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Mijozga ko'rsatiladigan qisqa raqam: #1042. */
    number: integer('number').generatedAlwaysAsIdentity({ startWith: 1001 }).notNull().unique(),
    /** Kuzatish havolasidagi tasodifiy kod (R7K2QX). Ketma-ket raqam havolada ishlatilmaydi. */
    publicCode: text('public_code').notNull().unique(),
    /** Mijoz tanlagan vaqt; null — iloji boricha tez. */
    scheduledFor: timestamp('scheduled_for', { withTimezone: true }),
    userId: uuid('user_id').references(() => authUsers.id, { onDelete: 'set null' }),
    tableId: uuid('table_id').references(() => diningTables.id, { onDelete: 'set null' }),
    type: orderType('type').notNull(),
    status: orderStatus('status').notNull().default('new'),
    customerName: text('customer_name').notNull(),
    phone: text('phone').notNull(),
    address: text('address'),
    subtotal: integer('subtotal').notNull(),
    deliveryFee: integer('delivery_fee').notNull().default(0),
    total: integer('total').notNull(),
    note: text('note'),
    ...timestamps,
  },
  (t) => [
    check('orders_total_matches', sql`${t.total} = ${t.subtotal} + ${t.deliveryFee}`),
    index('orders_status_idx').on(t.status, t.createdAt),
    // Oshxona ekrani Realtime orqali yangi buyurtmalarni shu policy bilan oladi
    pgPolicy('orders: xodimlar o\'qiydi', { for: 'select', to: authenticatedRole, using: isStaff }),
    pgPolicy('orders: mijoz o\'zinikini o\'qiydi', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${t.userId} = ${authUid}`,
    }),
  ],
).enableRLS();

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    menuItemId: uuid('menu_item_id').references(() => menuItems.id, { onDelete: 'set null' }),
    /** Buyurtma paytidagi nom va narx: menyu keyin o'zgarsa ham chek o'zgarmaydi. */
    name: jsonb('name').$type<LocalizedText>().notNull(),
    unitPrice: integer('unit_price').notNull(),
    quantity: integer('quantity').notNull(),
  },
  (t) => [
    check('order_items_quantity_positive', sql`${t.quantity} > 0`),
    index('order_items_order_idx').on(t.orderId),
    pgPolicy('order_items: buyurtmani ko\'ra oladigan ko\'radi', {
      for: 'select',
      to: authenticatedRole,
      using: sql`exists (select 1 from public.orders o where o.id = ${t.orderId})`,
    }),
  ],
).enableRLS();

// ── Restoran sozlamalari (bitta yozuv) ───────────────────────────
export const restaurantSettings = pgTable(
  'restaurant_settings',
  {
    id: integer('id').primaryKey().default(1),
    /** @ratatouille/shared `restaurantSettings` sxemasi bo'yicha tekshirilgan JSON. */
    data: jsonb('data').notNull(),
    updatedBy: uuid('updated_by').references(() => authUsers.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    check('restaurant_settings_single_row', sql`${t.id} = 1`),
    pgPolicy("restaurant_settings: hamma o'qiydi", { for: 'select', to: [anonRole, authenticatedRole], using: sql`true` }),
  ],
).enableRLS();

// ── Blog: maqolalar va oshpazlar so'zi ─────────────────────────────
export const blogPosts = pgTable(
  'blog_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique(),
    /** recipes | secrets | news */
    category: text('category').notNull().default('news'),
    title: jsonb('title').$type<LocalizedText>().notNull(),
    excerpt: jsonb('excerpt').$type<LocalizedText>().notNull(),
    /** Xatboshilar ro'yxati, har biri 4 tilda. */
    body: jsonb('body').$type<LocalizedText[]>().notNull().default(sql`'[]'::jsonb`),
    author: text('author').notNull(),
    minutes: integer('minutes').notNull().default(4),
    /** Yuklangan muqova (yumaloq likopcha); bo'lmasa menyudagi taom rasmi. */
    imageUrl: text('image_url'),
    dishSlug: text('dish_slug'),
    /** null — qoralama; sana kelgach saytda chiqadi. */
    publishedAt: timestamp('published_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index('blog_posts_published_idx').on(t.publishedAt),
    pgPolicy("blog_posts: nashr qilinganini hamma o'qiydi", { for: 'select', to: [anonRole, authenticatedRole], using: sql`${t.publishedAt} is not null and ${t.publishedAt} <= now()` }),
  ],
).enableRLS();

export const chefWords = pgTable(
  'chef_words',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    role: jsonb('role').$type<LocalizedText>().notNull(),
    quote: jsonb('quote').$type<LocalizedText>().notNull(),
    imageUrl: text('image_url'),
    dishSlug: text('dish_slug'),
    position: integer('position').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (t) => [pgPolicy("chef_words: hamma o'qiydi", { for: 'select', to: [anonRole, authenticatedRole], using: sql`${t.isActive}` })],
).enableRLS();

// ── Bosh sahifa kontenti (bitta yozuv) ─────────────────────────────
export const siteContent = pgTable(
  'site_content',
  {
    id: integer('id').primaryKey().default(1),
    /** @ratatouille/shared `siteContent` sxemasi bo'yicha tekshirilgan JSON. */
    data: jsonb('data').notNull(),
    updatedBy: uuid('updated_by').references(() => authUsers.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    check('site_content_single_row', sql`${t.id} = 1`),
    pgPolicy("site_content: hamma o'qiydi", { for: 'select', to: [anonRole, authenticatedRole], using: sql`true` }),
  ],
).enableRLS();
