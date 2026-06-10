"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createClinic } from "@/app/(app)/clinics/actions";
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

export function AddClinicDialog() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(createClinic, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      formRef.current?.reset();
      toast.success("Клиника добавлена");
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <Plus className="size-4" />
        Добавить клинику
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Новая клиника</DialogTitle>
          <DialogDescription>
            WhatsApp и MacDent подключим на следующих шагах.
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} action={action} className="flex flex-col gap-4">
          <div className="grid gap-2">
            <Label htmlFor="name">Название клиники</Label>
            <Input
              id="name"
              name="name"
              required
              placeholder="Например, Дентал Люкс"
            />
          </div>
          {state?.error && (
            <p className="text-sm text-destructive">{state.error}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Сохранение…" : "Сохранить"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
