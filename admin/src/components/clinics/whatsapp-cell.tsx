"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  ensureWhatsapp,
  whatsappQr,
  whatsappStatus,
  disconnectWhatsapp,
} from "@/app/(app)/clinics/whatsapp-actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

export function WhatsAppCell({
  tenantId,
  status,
  liveState,
  phone,
}: {
  tenantId: string;
  status: string | null;
  liveState: string;
  phone: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [state, setState] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const tick = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const qrRef = useRef<string | null>(null);

  // Истина о подключении — ЖИВОЙ статус из Evolution, а не сохранённое поле в БД.
  const isConnected = liveState === "open";
  const connecting = liveState === "connecting";
  // в БД помечено "connected", но Evolution коннекта не видит → сессия реально потеряна
  const lost = status === "connected" && !isConnected && !connecting;
  const justConnected = state === "open";

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  const start = useCallback(async () => {
    setBusy(true);
    setQr(null);
    setState("");
    tick.current = 0;
    try {
      const { base64 } = await ensureWhatsapp(tenantId);
      setQr(base64);
      qrRef.current = base64;
      stop();
      timer.current = setInterval(async () => {
        tick.current += 1;
        const s = await whatsappStatus(tenantId);
        setState(s.state);
        if (s.state === "open") {
          stop();
          toast.success("WhatsApp подключён");
          return;
        }
        // если QR ещё нет — тянем каждый тик; иначе обновляем раз в ~12с
        if (!qrRef.current || tick.current % 4 === 0) {
          const q = await whatsappQr(tenantId);
          setQr(q.base64);
          qrRef.current = q.base64;
        }
      }, 3000);
    } finally {
      setBusy(false);
    }
  }, [tenantId, stop]);

  useEffect(() => {
    if (open && !isConnected) start();
    if (!open) stop();
    return () => stop();
  }, [open, isConnected, start, stop]);

  async function onDisconnect() {
    setBusy(true);
    try {
      await disconnectWhatsapp(tenantId);
      toast.success("WhatsApp отключён");
      setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Badge
        variant={isConnected ? "default" : lost ? "destructive" : "secondary"}
      >
        {isConnected
          ? `подключён${phone ? " · " + phone : ""}`
          : connecting
            ? "подключается…"
            : lost
              ? "⚠ соединение потеряно"
              : "не подключён"}
      </Badge>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger
          render={
            <Button size="sm" variant={isConnected ? "outline" : "default"} />
          }
        >
          {isConnected ? "Управление" : lost ? "Переподключить" : "Подключить"}
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>WhatsApp</DialogTitle>
            <DialogDescription>
              {isConnected
                ? "Номер подключён к этой клинике."
                : "Открой WhatsApp → Связанные устройства → Привязать устройство и отсканируй QR."}
            </DialogDescription>
          </DialogHeader>

          <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 py-2">
            {isConnected ? (
              <>
                <p className="font-medium text-green-600">
                  ✓ Подключено{phone ? ` · ${phone}` : ""}
                </p>
                <Button
                  variant="destructive"
                  onClick={onDisconnect}
                  disabled={busy}
                >
                  Отключить
                </Button>
              </>
            ) : justConnected ? (
              <p className="font-medium text-green-600">✓ Подключено</p>
            ) : qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qr}
                alt="QR-код WhatsApp"
                width={272}
                height={272}
                className="rounded-md border"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <Loader2 className="size-6 animate-spin" />
                <span>Генерируем QR…</span>
              </div>
            )}
            {!isConnected && (
              <p className="text-xs text-muted-foreground">
                Статус: {state || "ожидание"} · QR обновляется автоматически
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
