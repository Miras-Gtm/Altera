import { createBrowserClient } from "@supabase/ssr";

// Браузерный клиент Supabase (только для авторизации владельца).
// Данные приложения через него НЕ читаем — это делает сервер с service_role.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
