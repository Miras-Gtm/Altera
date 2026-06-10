"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { addKnowledgeFromPdf } from "@/app/(app)/knowledge/actions";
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

export function UploadPdfButton({ tenantId }: { tenantId: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(addKnowledgeFromPdf, undefined);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      setOpen(false);
      ref.current?.reset();
      toast.success("PDF загружен и проиндексирован");
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Upload className="size-4" />
        Загрузить PDF
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Загрузить PDF</DialogTitle>
          <DialogDescription>
            Из PDF извлечётся текст, разобьётся на куски и проиндексируется для
            ИИ. Сканы-картинки без текстового слоя не подойдут.
          </DialogDescription>
        </DialogHeader>
        <form ref={ref} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="tenantId" value={tenantId} />
          <div className="grid gap-2">
            <Label htmlFor="file">PDF-файл</Label>
            <Input
              id="file"
              name="file"
              type="file"
              accept="application/pdf,.pdf"
              required
            />
          </div>
          {state?.error && (
            <p className="text-sm text-destructive">{state.error}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending ? "Обработка…" : "Загрузить"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
