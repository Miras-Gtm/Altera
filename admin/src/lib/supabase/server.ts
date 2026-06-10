import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Серверный SSR-клиент для проверки сессии владельца (auth).
// cookies() в Next 16 асинхронный.
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Вызвано из Server Component — запись cookie там запрещена.
            // Это нормально: сессию обновляет proxy.ts на каждом запросе.
          }
        },
      },
    },
  );
}
