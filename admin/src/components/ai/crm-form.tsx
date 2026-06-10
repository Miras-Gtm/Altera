"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { saveCrmCredentials } from "@/app/(app)/ai/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function CrmForm({
  tenantId,
  connected,
}: {
  tenantId: string;
  connected: boolean;
}) {
  const [state, action, pending] = useActionState(saveCrmCredentials, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      ref.current?.reset();
      toast.success("CRM сохранена");
    }
  }, [state]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Подключение MacDent (CRM)</CardTitle>
        <CardDescription>
          {connected
            ? "✓ Ключ подключён — ИИ может записывать пациентов. Введите новый ключ, чтобы заменить."
            : "Введите ключ доступа MacDent (access_token) этой клиники — тогда ИИ сможет проверять слоты и записывать на приём."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form ref={ref} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          <div className="grid gap-2">
            <Label htmlFor="access_token">Ключ доступа MacDent</Label>
            <Input
              id="access_token"
              name="access_token"
              type="password"
              autoComplete="off"
              placeholder={
                connected
                  ? "•••••• (оставьте пусто, чтобы не менять)"
                  : "например 1196:1:..."
              }
            />
          </div>
          {state?.error && (
            <p className="text-sm text-destructive">{state.error}</p>
          )}
          <Button type="submit" disabled={pending} className="w-fit">
            {pending ? "Сохранение…" : "Сохранить ключ"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
