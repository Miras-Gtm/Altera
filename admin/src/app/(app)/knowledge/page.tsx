import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { Badge } from "@/components/ui/badge";
import { AddKnowledgeDialog } from "@/components/knowledge/add-knowledge-dialog";
import { UploadPdfButton } from "@/components/knowledge/upload-pdf-button";
import { DeleteDocButton } from "@/components/knowledge/delete-doc-button";

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<{ clinic?: string }>;
}) {
  await requireUser();
  const sp = await searchParams;
  const db = createServiceClient();

  const { data: clinics } = await db
    .from("tenants")
    .select("id,name")
    .order("created_at", { ascending: true });

  if (!clinics?.length) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-semibold">База знаний</h1>
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          Сначала добавь клинику на странице «Клиники».
        </div>
      </div>
    );
  }

  const selected = clinics.find((c) => c.id === sp.clinic)?.id ?? clinics[0].id;

  const { data: docs } = await db
    .from("knowledge_documents")
    .select("id,title,source,created_at")
    .eq("tenant_id", selected)
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">База знаний</h1>
        <div className="flex items-center gap-2">
          <UploadPdfButton tenantId={selected} />
          <AddKnowledgeDialog tenantId={selected} />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {clinics.map((c) => (
          <Link key={c.id} href={`/knowledge?clinic=${c.id}`}>
            <Badge variant={c.id === selected ? "default" : "outline"}>
              {c.name}
            </Badge>
          </Link>
        ))}
      </div>

      {!docs?.length ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          Нет материалов. Добавь цены, услуги, адрес, часы работы — ИИ будет
          отвечать на их основе.
        </div>
      ) : (
        <div className="grid gap-3">
          {docs.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between rounded-lg border p-4"
            >
              <div>
                <div className="font-medium">{d.title}</div>
                <div className="text-xs text-muted-foreground">
                  {new Date(d.created_at).toLocaleString("ru-RU")}
                </div>
              </div>
              <DeleteDocButton id={d.id} title={d.title} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
