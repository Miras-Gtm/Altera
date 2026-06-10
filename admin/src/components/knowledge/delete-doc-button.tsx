"use client";

import { Trash2 } from "lucide-react";
import { deleteKnowledge } from "@/app/(app)/knowledge/actions";
import { Button } from "@/components/ui/button";

export function DeleteDocButton({ id, title }: { id: string; title: string }) {
  return (
    <form
      action={deleteKnowledge}
      onSubmit={(e) => {
        if (!confirm(`Удалить «${title}» из базы знаний?`)) e.preventDefault();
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
