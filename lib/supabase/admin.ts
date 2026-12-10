// lib/supabase/admin.ts
import { createClient } from '@supabase/supabase-js';

let client: ReturnType<typeof createClient> | undefined;

// Initialize only when a server request actually needs database access.
export function getSupabaseAdmin() {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url) throw new Error('NEXT_PUBLIC_SUPABASE_URL belum tersedia.');
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY belum tersedia.');
  client = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return client;
}

// Preserve existing server-side consumers without initializing at import time.
export const supabaseAdmin = new Proxy({} as ReturnType<typeof createClient>, {
  get(_target, property) {
    const instance = getSupabaseAdmin();
    const value = Reflect.get(instance, property, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});
