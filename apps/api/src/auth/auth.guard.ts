import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { schema, type Db } from '@ratatouille/db';
import { InjectDb, requireDb } from '../database/database.module.js';

export type StaffRole = 'staff' | 'admin';
export interface AuthUser {
  id: string;
  email: string | null;
  role: StaffRole;
  fullName: string | null;
}

const ROLES = 'roles';
/** Endpoint qaysi rollarga ochiq. Bo'sh bo'lsa — har qanday xodim (staff yoki admin). */
export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES, roles);

/** Bearer tokendan rol tekshirish uchun sof funksiya (test qilinadi). */
export function allowed(role: string | undefined, need: StaffRole[]): role is StaffRole {
  if (role !== 'staff' && role !== 'admin') return false;
  if (!need.length) return true;
  return role === 'admin' || need.includes(role);
}

/**
 * Supabase Auth tokenini tekshiradi: imzo loyihaning ochiq JWKS kalitlari bilan
 * (maxfiy kalit kerak emas), keyin rol bazadagi `profiles` jadvalidan olinadi —
 * tokendagi da'voga ishonilmaydi, rol olib qo'yilsa darhol kuchga kiradi.
 */
@Injectable()
export class StaffGuard implements CanActivate {
  private jwks?: JWTVerifyGetKey;
  private issuer?: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    @InjectDb() private readonly db: Db | null,
  ) {}

  private keys() {
    if (!this.jwks) {
      const base = this.config.get<string>('SUPABASE_URL');
      if (!base) throw new UnauthorizedException('Auth sozlanmagan: SUPABASE_URL yo\'q');
      this.issuer = `${base.replace(/\/$/, '')}/auth/v1`;
      this.jwks = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));
    }
    return this.jwks;
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<{ headers: Record<string, string | undefined>; user?: AuthUser }>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) throw new UnauthorizedException('Kirish talab qilinadi');

    let sub: string;
    let email: string | null = null;
    try {
      const { payload } = await jwtVerify(token, this.keys(), { issuer: this.issuer, audience: 'authenticated' });
      sub = String(payload.sub);
      email = typeof payload.email === 'string' ? payload.email : null;
    } catch {
      throw new UnauthorizedException('Sessiya yaroqsiz yoki muddati tugagan');
    }

    const db = requireDb(this.db);
    const [p] = await db.select().from(schema.profiles).where(eq(schema.profiles.id, sub)).limit(1);
    const need = this.reflector.getAllAndOverride<StaffRole[]>(ROLES, [ctx.getHandler(), ctx.getClass()]) ?? [];
    if (!allowed(p?.role, need)) throw new ForbiddenException('Bu bo\'lim uchun ruxsat yo\'q');
    req.user = { id: sub, email, role: p!.role as StaffRole, fullName: p!.fullName };
    return true;
  }
}
