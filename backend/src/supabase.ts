import { createClient } from "@supabase/supabase-js";
import { config } from "./config";

// service_role — обходит RLS. Только серверная сторона.
export const supabase = createClient(
  config.supabaseUrl,
  config.supabaseServiceKey,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
