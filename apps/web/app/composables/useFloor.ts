import type { DiningTable } from '@ratatouille/shared';
import type { FloorTable, Zone } from '~/data/tables';

/**
 * Zal xaritasidagi stollar — admin panelning "Zal" sahifasida joylashtiriladi.
 * Server ham, brauzer ham bir xil ro'yxatni ko'radi (SSR payload orqali).
 */
export function useFloor() {
  const { public: config } = useRuntimeConfig();
  const { data, status } = useFetch<DiningTable[]>('/tables', { baseURL: config.apiUrl, key: 'floor', default: () => [] });
  const tables = computed<FloorTable[]>(() =>
    (data.value ?? [])
      .filter((t) => t.isActive && t.number !== null)
      .map((t) => ({ id: t.id, no: t.number!, zone: t.zone as Zone, seats: t.seats, x: t.posX, y: t.posY, shape: t.shape })),
  );
  return { tables, status };
}
