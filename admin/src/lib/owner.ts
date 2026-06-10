// Белый список email владельцев панели. Доступ к админке — только им,
// даже если кто-то умудрится завести аккаунт в Supabase.
export const OWNER_EMAILS = (process.env.OWNER_EMAILS ?? "")
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

export function isOwner(email?: string | null): boolean {
  if (!email) return false;
  // Если список не задан — не блокируем (чтобы случайно не закрыть вход).
  if (OWNER_EMAILS.length === 0) return true;
  return OWNER_EMAILS.includes(email.toLowerCase());
}
