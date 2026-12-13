import { locales } from '@ratatouille/shared/i18n';

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxt/ui', '@nuxtjs/i18n'],
  css: ['~/assets/css/main.css'],

  app: {
    pageTransition: { name: 'page', mode: 'out-in' },
    head: {
      htmlAttrs: { lang: 'uz' },
      meta: [{ name: 'theme-color', content: '#4a0f12' }],
      // Gidratatsiyadan oldin ishlaydi: kirish pardasi qayta ko'rinib "miltillamasligi" uchun,
      // va JS osilib qolsa ham kontent 7 soniyadan keyin ko'rinadi.
      script: [
        {
          tagPosition: 'head',
          innerHTML:
            "(function(d){var c=d.documentElement.classList;c.add('js');try{if(sessionStorage.getItem('intro-seen')==='1'||matchMedia('(prefers-reduced-motion: reduce)').matches)c.add('intro-seen')}catch(e){}setTimeout(function(){if(!c.contains('motion-ready'))c.add('reveal-fallback')},7000)})(document)",
        },
      ],
    },
  },

  // Server tarafida o'qiladi; Vercel'da NUXT_PUBLIC_API_URL bilan almashtiriladi
  runtimeConfig: {
    public: {
      apiUrl: 'http://localhost:4000',
      // Ommaviy qiymatlar (brauzerga baribir yuboriladi); Vercel'da NUXT_PUBLIC_SUPABASE_* bilan beriladi
      supabaseUrl: '',
      supabaseKey: '',
    },
  },

  // Admin panel faqat brauzerda chiziladi: sessiya brauzer xotirasida, server uni bilmaydi
  routeRules: Object.fromEntries(
    ['', '/uz-Cyrl', '/ru', '/en'].flatMap((p) => [
      [`${p}/admin`, { ssr: false, robots: false }],
      [`${p}/admin/**`, { ssr: false, robots: false }],
    ]),
  ),

  i18n: {
    strategy: 'prefix_except_default',
    defaultLocale: 'uz',
    locales: locales.map((code) => ({ code, language: code === 'uz-Cyrl' ? 'uz-Cyrl-UZ' : code })),
    vueI18n: './i18n.config.ts',
    detectBrowserLanguage: { useCookie: true, cookieKey: 'locale', redirectOn: 'root' },
  },

  typescript: { strict: true },
});
