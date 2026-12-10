import { Global, Inject, Module, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createDb, type Db } from '@ratatouille/db';

export const DB = Symbol('DB');

/** Servislarga bazani beradi: `@InjectDb() private db: Db | null`. */
export const InjectDb = () => Inject(DB);

/** DATABASE_URL bo'lmasa API ishga tushadi, lekin baza kerak bo'lgan so'rov 503 qaytaradi. */
export function requireDb(db: Db | null): Db {
  if (!db) throw new ServiceUnavailableException('Baza ulanmagan: DATABASE_URL sozlanmagan');
  return db;
}

@Global()
@Module({
  providers: [
    {
      provide: DB,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Db | null => {
        const url = config.get<string>('DATABASE_URL');
        return url ? createDb(url) : null;
      },
    },
  ],
  exports: [DB],
})
export class DatabaseModule {}
