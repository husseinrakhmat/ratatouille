import { z } from 'zod';
import type { LocalizedText } from '../i18n/index.js';

/**
 * API shartnomasi: NestJS shu sxemalar bilan kiruvchi ma'lumotni tekshiradi,
 * Nuxt/bot esa shu tiplarni ishlatadi. Bitta qoida — barcha platformada.
 */

export const localizedText = z.object({
  uz: z.string().min(1),
  'uz-Cyrl': z.string().optional(),
  ru: z.string().optional(),
  en: z.string().optional(),
});

// Telefon: +998 XX XXX XX XX
export const uzPhone = z.string().regex(/^\+998\d{9}$/, 'Telefon +998XXXXXXXXX ko\'rinishida bo\'lsin');

export const menuTag = z.enum(['spicy', 'vegetarian', 'new', 'popular']);
export type MenuTag = z.infer<typeof menuTag>;

export const menuItem = z.object({
  id: z.uuid(),
  categoryId: z.uuid(),
  slug: z.string(),
  name: localizedText,
  description: localizedText.nullable(),
  price: z.number().int().nonnegative(), // so'mda, butun son
  imageUrl: z.url().nullable(),
  tags: z.array(menuTag),
  weight: z.number().int().positive().nullable(),
  isAvailable: z.boolean(),
});
export type MenuItem = z.infer<typeof menuItem>;

export const menuCategory = z.object({
  id: z.uuid(),
  slug: z.string(),
  name: localizedText,
  position: z.number().int(),
  items: z.array(menuItem),
});
export type MenuCategory = z.infer<typeof menuCategory>;

/** Joy band qilish so'rovi (mijozdan keladi). */
export const createReservation = z
  .object({
    guestName: z.string().trim().min(2).max(80),
    phone: uzPhone,
    partySize: z.number().int().min(1).max(30),
    startsAt: z.iso.datetime({ offset: true }),
    note: z.string().max(500).optional(),
    /** Zal xaritasida tanlangan stol raqami (istak). */
    tableNo: z.number().int().min(1).max(999).optional(),
  })
  .refine((r) => new Date(r.startsAt).getTime() > Date.now(), {
    message: "Vaqt kelajakda bo'lishi kerak",
    path: ['startsAt'],
  });
export type CreateReservation = z.infer<typeof createReservation>;

export const orderType = z.enum(['dine_in', 'pickup', 'delivery']);
export type OrderType = z.infer<typeof orderType>;

/** Onlayn buyurtma so'rovi. Narxni mijoz yubormaydi — server bazadan hisoblaydi. */
export const createOrder = z
  .object({
    type: orderType,
    phone: uzPhone,
    customerName: z.string().trim().min(2).max(80),
    address: z.string().trim().min(5).max(300).optional(),
    items: z
      .array(z.object({ menuItemId: z.uuid(), quantity: z.number().int().min(1).max(50) }))
      .min(1),
    note: z.string().max(500).optional(),
    /** Ixtiyoriy: ma'lum vaqtga; bo'lmasa iloji boricha tez. */
    scheduledFor: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((o) => o.type !== 'delivery' || Boolean(o.address), {
    message: 'Yetkazib berish uchun manzil kerak',
    path: ['address'],
  })
  .refine((o) => !o.scheduledFor || new Date(o.scheduledFor).getTime() > Date.now() - 60_000, {
    message: "Vaqt kelajakda bo'lishi kerak",
    path: ['scheduledFor'],
  });
export type CreateOrder = z.infer<typeof createOrder>;

/** Savat narxini so'rash: server bazadagi narx bilan hisoblaydi. */
export const quoteOrder = z.object({
  type: orderType,
  items: z.array(z.object({ menuItemId: z.uuid(), quantity: z.number().int().min(1).max(50) })).max(60),
});
export type QuoteOrder = z.infer<typeof quoteOrder>;

export const orderStatus = z.enum(['new', 'accepted', 'cooking', 'ready', 'delivering', 'completed', 'cancelled']);
export type OrderStatus = z.infer<typeof orderStatus>;

export interface OrderQuoteLine {
  menuItemId: string;
  name: LocalizedText;
  unitPrice: number;
  quantity: number;
}
export interface OrderQuote {
  lines: OrderQuoteLine[];
  /** Topilmagan yoki hozir mavjud bo'lmagan taomlar (savatdan olib tashlash kerak). */
  unavailable: string[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  minDelivery: number;
}
/** Kuzatish sahifasi uchun ommaviy ko'rinish: telefon yashiriladi. */
export interface PublicOrder {
  code: string;
  number: number;
  type: OrderType;
  status: OrderStatus;
  customerName: string;
  phoneMasked: string;
  address: string | null;
  scheduledFor: string | null;
  createdAt: string;
  updatedAt: string;
  items: { menuItemId: string | null; name: LocalizedText; unitPrice: number; quantity: number }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

/** Admin bosh sahifasi ko'rsatkichlari (Toshkent kuni bo'yicha). */
export interface AdminSummary {
  ordersToday: number;
  revenueToday: number;
  activeOrders: number;
  pendingReservations: number;
  dishesAvailable: number;
  recent: { code: string; number: number; type: OrderType; status: OrderStatus; customerName: string; total: number; createdAt: string }[];
}

// ── Admin: buyurtmalar ─────────────────────────────────────────────
/** Holatdan qaysi holatlarga o'tish mumkin (server ham, panel ham shu bilan ishlaydi). */
export const ORDER_FLOW: Record<OrderStatus, OrderStatus[]> = {
  new: ['accepted', 'cooking', 'cancelled'],
  accepted: ['cooking', 'cancelled'],
  cooking: ['ready', 'cancelled'],
  ready: ['delivering', 'completed', 'cancelled'],
  delivering: ['completed', 'cancelled'],
  completed: [],
  cancelled: [],
};
/** Yetkazib berilmaydigan buyurtma "yo'lda" holatiga o'tmaydi. */
export function canMoveOrder(type: OrderType, from: OrderStatus, to: OrderStatus): boolean {
  if (to === 'delivering' && type !== 'delivery') return false;
  if (from === 'ready' && to === 'completed' && type === 'delivery') return false;
  return ORDER_FLOW[from].includes(to);
}

export const updateOrderStatus = z.object({ status: orderStatus });
export type UpdateOrderStatus = z.infer<typeof updateOrderStatus>;

export interface AdminOrder {
  id: string;
  code: string;
  number: number;
  type: OrderType;
  status: OrderStatus;
  customerName: string;
  phone: string;
  address: string | null;
  note: string | null;
  scheduledFor: string | null;
  createdAt: string;
  updatedAt: string;
  items: { menuItemId: string | null; name: LocalizedText; unitPrice: number; quantity: number }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
}

// ── Admin: band qilishlar ──────────────────────────────────────────
export const reservationStatus = z.enum(['pending', 'confirmed', 'seated', 'completed', 'cancelled', 'no_show']);
export type ReservationStatus = z.infer<typeof reservationStatus>;

export const RESERVATION_FLOW: Record<ReservationStatus, ReservationStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['seated', 'cancelled', 'no_show'],
  seated: ['completed'],
  completed: [],
  cancelled: [],
  no_show: [],
};

export const updateReservation = z
  .object({ status: reservationStatus.optional(), tableId: z.uuid().nullable().optional() })
  .refine((v) => v.status !== undefined || v.tableId !== undefined, { message: "O'zgarish yo'q" });
export type UpdateReservation = z.infer<typeof updateReservation>;

export interface DiningTable {
  id: string;
  label: string;
  number: number | null;
  seats: number;
  zone: string;
  shape: 'round' | 'rect';
  posX: number;
  posY: number;
  isActive: boolean;
}

export interface AdminReservation {
  id: string;
  code: string | null;
  guestName: string;
  phone: string;
  partySize: number;
  startsAt: string;
  durationMin: number;
  status: ReservationStatus;
  note: string | null;
  tableId: string | null;
  preferredTableId: string | null;
  createdAt: string;
}

/** Mijozga ko'rsatiladigan band qilish: telefon yashiriladi. */
export interface PublicReservation {
  code: string;
  guestName: string;
  phoneMasked: string;
  partySize: number;
  startsAt: string;
  status: ReservationStatus;
  table: { label: string; zone: string } | null;
  preferredTable: { label: string; zone: string } | null;
}

// ── Admin: menyu ───────────────────────────────────────────────────
const optText = z.string().trim().max(400).optional();
/** Tahrirlash formasidan keladigan 4 tilli matn: o'zbekcha majburiy, qolgani ixtiyoriy. */
export const localizedInput = z.object({
  uz: z.string().trim().min(1).max(400),
  'uz-Cyrl': optText,
  ru: optText,
  en: optText,
});

export const createCategory = z.object({ name: localizedInput, isActive: z.boolean().optional() });
export type CreateCategory = z.infer<typeof createCategory>;
export const updateCategory = z
  .object({ name: localizedInput.optional(), isActive: z.boolean().optional() })
  .refine((v) => v.name !== undefined || v.isActive !== undefined, { message: "O'zgarish yo'q" });
export type UpdateCategory = z.infer<typeof updateCategory>;

const itemFields = {
  categoryId: z.uuid(),
  name: localizedInput,
  description: localizedInput.nullable().optional(),
  price: z.number().int().min(0).max(100_000_000),
  imageUrl: z.url().max(600).nullable().optional(),
  tags: z.array(menuTag).max(4).optional(),
  weight: z.number().int().positive().max(100_000).nullable().optional(),
  isAvailable: z.boolean().optional(),
};
export const createMenuItem = z.object(itemFields);
export type CreateMenuItem = z.infer<typeof createMenuItem>;
export const updateMenuItem = z
  .object(itemFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: "O'zgarish yo'q" });
export type UpdateMenuItem = z.infer<typeof updateMenuItem>;

/** Tartib: kategoriyalar yoki bitta kategoriya ichidagi taomlar, yuqoridan pastga. */
export const reorderIds = z.object({ ids: z.array(z.uuid()).min(1).max(500) });
export type ReorderIds = z.infer<typeof reorderIds>;

export interface AdminMenuCategory extends Omit<MenuCategory, 'items'> {
  isActive: boolean;
  items: MenuItem[];
}

/** Slug: o'zbekcha nomdan lotin harflari, raqamlar va chiziqcha. */
export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[ʻʼ'`‘’№]/g, '')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'taom'
  );
}

// ── Zal xaritasi (admin) ────────────────────────────────────────────
export const TABLE_ZONES = ['window', 'center', 'sofa', 'terrace', 'private'] as const;
export const floorTable = z.object({
  id: z.uuid().optional(),
  number: z.number().int().min(1, 'Stol raqami 1 dan boshlanadi').max(999),
  seats: z.number().int().min(1, "Kamida 1 o'rin").max(30, "Ko'pi bilan 30 o'rin"),
  zone: z.enum(TABLE_ZONES),
  shape: z.enum(['round', 'rect']),
  posX: z.number().int().min(0).max(100),
  posY: z.number().int().min(0).max(100),
  isActive: z.boolean(),
});
export type FloorTableInput = z.infer<typeof floorTable>;
/** Butun zal bir martada saqlanadi: ro'yxatda yo'q stollar o'chiriladi. */
export const saveFloor = z
  .object({ tables: z.array(floorTable).max(120) })
  .refine((v) => new Set(v.tables.map((t) => t.number)).size === v.tables.length, { message: 'Stol raqamlari takrorlanmasligi kerak', path: ['tables'] });
export type SaveFloor = z.infer<typeof saveFloor>;

// ── Blog ───────────────────────────────────────────────────────────
export const BLOG_CATEGORIES = ['recipes', 'secrets', 'news'] as const;
export type BlogCategory = (typeof BLOG_CATEGORIES)[number];
const longText = z.string().trim().max(3000).optional();
export const localizedLong = z.object({ uz: z.string().trim().min(1, "Xatboshi bo'sh").max(3000), 'uz-Cyrl': longText, ru: longText, en: longText });
const blogPostFields = {
  slug: z.string().trim().regex(/^[a-z0-9-]{2,80}$/, 'Havola faqat lotin harflari, raqam va chiziqchadan iborat').optional(),
  category: z.enum(BLOG_CATEGORIES),
  title: localizedInput,
  excerpt: localizedInput,
  body: z.array(localizedLong).min(1, 'Kamida bitta xatboshi yozing').max(30),
  author: z.string().trim().min(1, 'Muallifni yozing').max(80),
  minutes: z.number().int().min(1).max(60),
  imageUrl: z.url().nullable().optional(),
  dishSlug: z.string().trim().max(80).nullable().optional(),
  /** null — qoralama. */
  publishedAt: z.iso.datetime({ offset: true }).nullable(),
};
export const createBlogPost = z.object(blogPostFields);
export type CreateBlogPost = z.infer<typeof createBlogPost>;
export const updateBlogPost = z.object(blogPostFields).partial().refine((v) => Object.keys(v).length > 0, { message: "O'zgarish yo'q" });
export type UpdateBlogPost = z.infer<typeof updateBlogPost>;

export const chefWordInput = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, 'Oshpaz ismini yozing').max(80),
  role: localizedInput,
  quote: localizedLong,
  imageUrl: z.url().nullable().optional(),
  dishSlug: z.string().trim().max(80).nullable().optional(),
  isActive: z.boolean(),
});
export const saveChefWords = z.object({ chefs: z.array(chefWordInput).max(20) });
export type SaveChefWords = z.infer<typeof saveChefWords>;

export interface BlogPost {
  id: string;
  slug: string;
  category: BlogCategory;
  title: LocalizedText;
  excerpt: LocalizedText;
  body: LocalizedText[];
  author: string;
  minutes: number;
  imageUrl: string | null;
  dishSlug: string | null;
  publishedAt: string | null;
}
export interface ChefWord {
  id: string;
  name: string;
  role: LocalizedText;
  quote: LocalizedText;
  imageUrl: string | null;
  dishSlug: string | null;
  isActive: boolean;
}
export interface BlogFeed {
  posts: BlogPost[];
  chefs: ChefWord[];
}
