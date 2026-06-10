"use client";

import { Trash2 } from "lucide-react";
import { deleteClinic } from "@/app/(app)/clinics/actions";
import { Button } from "@/components/ui/button";

export function DeleteClinicButton({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  return (
    <form
      action={deleteClinic}
      onSubmit={(e) => {
        if (
          !confirm(`Удалить клинику «${name}»? Все её данные будут удалены.`)
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button
        variant="ghost"
        size="icon"
        type="submit"
        className="text-destructive hover:text-destructive"
        aria-label="Удалить"
      >
        <Trash2 className="size-4" />
      </Button>
    </form>
  );
}
