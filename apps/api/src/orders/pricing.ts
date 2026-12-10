import type { LocalizedText } from '@ratatouille/shared/i18n';

export interface PricedMenuItem {
  id: string;
  name: LocalizedText;
  price: number;
  isAvailable: boolean;
}

export class PricingError extends Error {}

/**
 * Buyurtma summasini serverda hisoblaydi: narxlar faqat bazadan olinadi,
 * mijoz yuborgan narxga ishonilmaydi. Bir xil taom ikki marta kelsa birlashtiriladi.
 */
export function priceOrder(
  requested: { menuItemId: string; quantity: number }[],
  menu: PricedMenuItem[],
  deliveryFee = 0,
) {
  const byId = new Map(menu.map((m) => [m.id, m]));
  const merged = new Map<string, number>();
  for (const r of requested) merged.set(r.menuItemId, (merged.get(r.menuItemId) ?? 0) + r.quantity);

  const lines = [...merged].map(([id, quantity]) => {
    const item = byId.get(id);
    if (!item) throw new PricingError(`Taom topilmadi: ${id}`);
    if (!item.isAvailable) throw new PricingError(`Taom hozir mavjud emas: ${item.name.uz}`);
    return { menuItemId: id, name: item.name, unitPrice: item.price, quantity };
  });

  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  return { lines, subtotal, deliveryFee, total: subtotal + deliveryFee };
}
