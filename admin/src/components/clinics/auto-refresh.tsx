"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// Тихо обновляет серверные данные страницы раз в N секунд, чтобы живой статус
// WhatsApp подтягивался сам. router.refresh() в Next 16 мёржит обновлённый
// серверный рендер, НЕ сбрасывая локальный state клиентских компонентов —
// поэтому открытый QR-диалог и его опрос не прерываются.
export function AutoRefresh({ seconds = 30 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}
