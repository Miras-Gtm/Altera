import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isOwner } from "@/lib/owner";

// Мемоизированная проверка сессии в рамках одного рендера.
export const getUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user;
});

// Гард для защищённых страниц/экшенов.
export async function requireUser() {
  const user = await getUser();
  if (!user || !isOwner(user.email)) redirect("/login");
  return user;
}
