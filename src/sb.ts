import { createClient } from '@supabase/supabase-js';
/* Loaded on demand (see getSb in lib.ts) so the first paint does not wait on the Supabase bundle. */
export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY);
