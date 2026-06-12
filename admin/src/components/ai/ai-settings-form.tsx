"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { saveAiConfig } from "@/app/(app)/ai/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";

const MODELS = [
  "gpt-4o-mini",
  "gpt-4.1-mini",
  "gpt-4.1-nano",
  "gpt-5-mini",
  "gpt-5-nano",
];

const inputCls =
  "border-input focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs outline-none focus-visible:ring-[3px]";

export type AiCfg = {
  system_prompt?: string | null;
  model?: string;
  temperature?: number;
  debounce_seconds?: number;
  memory_messages?: number;
  typing_min_ms?: number;
  typing_max_ms?: number;
  enabled?: boolean;
  test_number?: string | null;
} | null;

export function AiSettingsForm({
  tenantId,
  config,
}: {
  tenantId: string;
  config: AiCfg;
}) {
  const [state, action, pending] = useActionState(saveAiConfig, undefined);
  useEffect(() => {
    if (state?.ok) toast.success("Сохранено");
  }, [state]);

  const c = config ?? {};
  return (
    <Card>
      <CardContent className="pt-6">
        <form action={action} className="flex flex-col gap-5">
          <input type="hidden" name="tenantId" value={tenantId} />

          <div className="grid gap-2">
            <Label htmlFor="system_prompt">
              Системный промпт — характер и правила ИИ для этой клиники
            </Label>
            <textarea
              id="system_prompt"
              name="system_prompt"
              rows={7}
              defaultValue={c.system_prompt ?? ""}
              placeholder="Например: Ты — вежливый администратор стоматологии «Улыбка» в Алматы. Отвечай кратко и дружелюбно, помогай узнать цены и записаться на приём. Если не знаешь точную информацию — не выдумывай."
              className="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 min-h-32 w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
            />
            <p className="text-xs text-muted-foreground">
              Если пусто — используется стандартный промпт стоматологии.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="model">Модель</Label>
              <select
                id="model"
                name="model"
                defaultValue={c.model ?? "gpt-4o-mini"}
                className={inputCls}
              >
                {MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                gpt-4o-mini — дёшево и надёжно (рекоменд.). nano — дешевле, но
                хуже с записью.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="temperature">Температура (0–1)</Label>
              <Input
                id="temperature"
                name="temperature"
                type="number"
                step="0.1"
                min="0"
                max="1"
                defaultValue={c.temperature ?? 0.3}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="debounce_seconds">Пауза перед ответом, сек</Label>
              <Input
                id="debounce_seconds"
                name="debounce_seconds"
                type="number"
                min="1"
                defaultValue={c.debounce_seconds ?? 6}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="memory_messages">Память ИИ, сообщений</Label>
              <Input
                id="memory_messages"
                name="memory_messages"
                type="number"
                min="2"
                max="50"
                defaultValue={c.memory_messages ?? 15}
              />
              <p className="text-xs text-muted-foreground">
                Сколько последних сообщений диалога видит ИИ. Меньше — дешевле, но
                в длинной записи может забыть врача/дату. Рекоменд. 12–15.
              </p>
            </div>
            <div className="grid gap-2">
              <Label>Имитация печати, мс (мин / макс)</Label>
              <div className="flex gap-2">
                <Input
                  name="typing_min_ms"
                  type="number"
                  defaultValue={c.typing_min_ms ?? 1500}
                />
                <Input
                  name="typing_max_ms"
                  type="number"
                  defaultValue={c.typing_max_ms ?? 4500}
                />
              </div>
            </div>
          </div>

          <div className="grid gap-2 rounded-md border border-dashed p-3">
            <Label htmlFor="test_number">
              Тестовый номер (режим проверки клиники)
            </Label>
            <Input
              id="test_number"
              name="test_number"
              defaultValue={c.test_number ?? ""}
              placeholder="напр. 77781074207"
            />
            <p className="text-xs text-muted-foreground">
              Пока номер указан — бот отвечает <b>только ему</b> (проверка перед
              запуском). Очистите поле → <b>боевой режим</b> (отвечает всем
              клиентам клиники).
            </p>
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="enabled"
              defaultChecked={c.enabled ?? true}
              className="size-4"
            />
            ИИ включён для этой клиники
          </label>

          {state?.error && (
            <p className="text-sm text-destructive">{state.error}</p>
          )}
          <Button type="submit" disabled={pending} className="w-fit">
            {pending ? "Сохранение…" : "Сохранить"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
