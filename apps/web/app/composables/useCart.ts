/**
 * Savat (hozircha brauzerda saqlanadi). Buyurtma API'si tayyor bo'lgach
 * shu yerdan serverga yuboriladi.
 */
export interface CartLine {
  id: string;
  slug: string;
  qty: number;
  price: number;
}

const KEY = 'ratatouille-cart';

export function useCart() {
  const lines = useState<CartLine[]>('cart', () => []);

  if (import.meta.client && !useState('cart-loaded', () => false).value) {
    useState('cart-loaded').value = true;
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]') as CartLine[];
      if (Array.isArray(saved)) lines.value = saved;
    } catch {
      /* buzilgan qiymat — e'tiborsiz qoldiramiz */
    }
    watch(lines, (v) => localStorage.setItem(KEY, JSON.stringify(v)), { deep: true });
  }

  const count = computed(() => lines.value.reduce((n, l) => n + l.qty, 0));
  const total = computed(() => lines.value.reduce((n, l) => n + l.qty * l.price, 0));

  function add(item: Omit<CartLine, 'qty'>, qty = 1) {
    const line = lines.value.find((l) => l.id === item.id);
    if (line) line.qty += qty;
    else lines.value.push({ ...item, qty });
  }

  return { lines, count, total, add };
}

/** Savat belgisi tebranishi uchun signal (taom "uchib" borganda). */
export const useCartPulse = () => useState('cart-pulse', () => 0);
