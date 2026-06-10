import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { Badge } from "@/components/ui/badge";
import { AiSettingsForm } from "@/components/ai/ai-settings-form";
import { CrmForm } from "@/components/ai/crm-form";

export default async function AiPage({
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
        <h1 className="text-2xl font-semibold">Настройки ИИ</h1>
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          Сначала добавь клинику на странице «Клиники».
        </div>
      </div>
    );
  }

  const selected = clinics.find((c) => c.id === sp.clinic)?.id ?? clinics[0].id;
  const { data: cfg } = await db
    .from("ai_config")
    .select("*")
    .eq("tenant_id", selected)
    .maybeSingle();
  const { data: crm } = await db
    .from("crm_credentials")
    .select("tenant_id")
    .eq("tenant_id", selected)
    .maybeSingle();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Настройки ИИ</h1>

      <div className="flex flex-wrap gap-2">
        {clinics.map((c) => (
          <Link key={c.id} href={`/ai?clinic=${c.id}`}>
            <Badge variant={c.id === selected ? "default" : "outline"}>
              {c.name}
            </Badge>
          </Link>
        ))}
      </div>

      <CrmForm tenantId={selected} connected={!!crm} />
      <AiSettingsForm tenantId={selected} config={cfg ?? null} />
    </div>
  );
}
