import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

export { schema };

/**
 * Bazaga ulanish. Supabase "Transaction pooler" (6543) bilan prepared statement
 * ishlamaydi, shuning uchun prepare: false.
 */
export function createDb(url: string) {
  const client = postgres(url, { prepare: false, max: 5 });
  return drizzle(client, { schema, casing: 'snake_case' });
}

export type Db = ReturnType<typeof createDb>;
