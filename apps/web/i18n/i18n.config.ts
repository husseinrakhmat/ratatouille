import { messages } from '@ratatouille/shared/i18n/messages';

// Tarjimalar packages/shared'da: bot va mobil ilova ham shularni ishlatadi
export default defineI18nConfig(() => ({
  legacy: false,
  fallbackLocale: 'uz',
  messages,
}));
