import { createClient } from '@supabase/supabase-js';

function getConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('Configuration Supabase manquante. Vérifiez votre fichier .env.local.');
  }
  return { url, key };
}

let browserClient;
export function getSupabase() {
  if (typeof window === 'undefined') {
    const { url, key } = getConfig();
    return createClient(url, key);
  }
  if (!browserClient) {
    const { url, key } = getConfig();
    browserClient = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }
  return browserClient;
}

export async function authFrom(req) {
  const authorization = req.headers.get('authorization') || '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!token) return { sb: null, user: null };
  const { url, key } = getConfig();
  const sb = createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return { sb: null, user: null };
  return { sb, user: data.user };
}

// Alias conservé pour les composants existants.
export const supabase = {
  get auth() { return getSupabase().auth; },
  from(...args) { return getSupabase().from(...args); }
};
