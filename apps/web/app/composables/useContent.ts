import { DEFAULT_CONTENT, type SiteContent } from '@ratatouille/shared';

/**
 * Bosh sahifa kontenti (vitrina, ta'm g'ildiragi, akkordeon) — admin panelning
 * "Sayt kontenti" sahifasida o'zgartiriladi. API javob bermasa standart kontent ko'rsatiladi.
 */
export function useContent() {
  const config = useRuntimeConfig().public;
  const { data } = useFetch<SiteContent>('/content', { baseURL: config.apiUrl, key: 'content', default: () => DEFAULT_CONTENT, server: true });
  return computed<SiteContent>(() => data.value ?? DEFAULT_CONTENT);
}
