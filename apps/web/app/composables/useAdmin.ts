import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface AdminUser {
  id: string;
  email: string | null;
  role: 'staff' | 'admin';
  fullName: string | null;
}

let client: SupabaseClient | null = null;

/** Supabase mijozi (faqat brauzerda). Sessiya localStorage'da saqlanadi va o'zi yangilanadi. */
export function useSupabase(): SupabaseClient {
  if (!client) {
    const { public: c } = useRuntimeConfig();
    if (!c.supabaseUrl || !c.supabaseKey) throw new Error('Supabase sozlanmagan (NUXT_PUBLIC_SUPABASE_URL/KEY)');
    client = createClient(c.supabaseUrl, c.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'rt-admin' } });
  }
  return client;
}

/**
 * Admin sessiyasi: kirish, chiqish, joriy foydalanuvchi va API'ga tokenli so'rov.
 * Rolni server hal qiladi (`/admin/me`): mijoz akkaunti bilan kirib bo'lmaydi.
 */
export function useAdmin() {
  const me = useState<AdminUser | null>('admin-me', () => null);
  const { public: config } = useRuntimeConfig();

  async function token() {
    const { data } = await useSupabase().auth.getSession();
    return data.session?.access_token ?? null;
  }

  async function api<T>(path: string, opts: Parameters<typeof $fetch>[1] = {}): Promise<T> {
    const tk = await token();
    if (!tk) throw Object.assign(new Error('no-session'), { statusCode: 401 });
    return $fetch<T>(path, { baseURL: config.apiUrl, ...opts, headers: { ...(opts.headers as Record<string, string>), Authorization: `Bearer ${tk}` } }) as Promise<T>;
  }

  async function loadMe() {
    me.value = await api<AdminUser>('/admin/me');
    return me.value;
  }

  /** 'ok' | 'invalid' (email/parol) | 'forbidden' (xodim emas) | 'network' */
  async function signIn(email: string, password: string): Promise<'ok' | 'invalid' | 'forbidden' | 'network'> {
    const { error } = await useSupabase().auth.signInWithPassword({ email, password });
    if (error) return error.status && error.status < 500 ? 'invalid' : 'network';
    try {
      await loadMe();
      return 'ok';
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      await useSupabase().auth.signOut();
      return code === 403 ? 'forbidden' : 'network';
    }
  }

  async function signOut() {
    await useSupabase().auth.signOut();
    me.value = null;
  }

  return { me, api, loadMe, signIn, signOut };
}
