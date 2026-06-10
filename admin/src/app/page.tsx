import { redirect } from "next/navigation";

export default function Home() {
  // proxy.ts отправит на /login, если нет сессии
  redirect("/dashboard");
}
