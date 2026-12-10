import { defineConfig } from 'drizzle-kit';

// DATABASE_URL: Supabase → Connect → "Transaction pooler" (6543-port) manzili.
export default defineConfig({
  schema: './src/schema.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
  // Supabase o'zining auth/storage sxemalariga tegmaymiz
  schemaFilter: ['public'],
  entities: { roles: { provider: 'supabase' } },
  strict: true,
  verbose: true,
});
