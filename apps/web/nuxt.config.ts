import { locales } from '@ratatouille/shared/i18n';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxt/ui', '@nuxtjs/i18n'],
  css: ['~/assets/css/main.css'],

  // Server tarafida o'qiladi; Vercel'da NUXT_PUBLIC_API_URL bilan almashtiriladi
  runtimeConfig: {
    public: { apiUrl: 'http://localhost:4000' },
  },

  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: 'uz',
    locales: locales.map((code) => ({ code, language: code === 'uz-Cyrl' ? 'uz-Cyrl-UZ' : code })),
    vueI18n: './i18n.config.ts',
    detectBrowserLanguage: { useCookie: true, cookieKey: 'locale', redirectOn: 'root' },
  },

  typescript: { strict: true },
});
