"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { addKnowledge } from "@/app/(app)/knowledge/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AddKnowledgeDialog({ tenantId }: { tenantId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addKnowledge, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      formRef.current?.reset();
      toast.success("Добавлено в базу знаний");
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" />
        Добавить материал
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новый материал</DialogTitle>
          <DialogDescription>
            Текст разобьётся на куски и проиндексируется — ИИ будет отвечать на
            его основе.
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          <div className="grid gap-2">
            <Label htmlFor="title">Заголовок</Label>
            <Input id="title" name="title" placeholder="Например, Цены и услуги" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="content">Текст</Label>
            <textarea
              id="content"
              name="content"
              required
              rows={8}
              placeholder="Чистка зубов — 15000 тг. Лечение кариеса — от 20000 тг. Адрес: Алматы, ул. Абая 1. Часы работы: 9:00–19:00. Врачи: Иванова А.К. (терапевт)…"
              className="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 min-h-32 w-full rounded-md border bg-transparent px-3 py-2 text-sm shadow-xs outline-none focus-visible:ring-[3px]"
            />
          </div>
          {state?.error && (
            <p className="text-sm text-destructive">{state.error}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Индексируем…" : "Сохранить"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
