import type { MenuCategory } from '@ratatouille/shared';

/** Menyuni NestJS API'dan oladi (SSR'da serverda, keyin keshdan). */
export function useMenu() {
  const { public: config } = useRuntimeConfig();
  return useFetch<MenuCategory[]>('/menu', { baseURL: config.apiUrl, key: 'menu', default: () => [] });
}
