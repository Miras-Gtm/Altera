import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { AddClinicDialog } from "@/components/clinics/add-clinic-dialog";
import { DeleteClinicButton } from "@/components/clinics/delete-clinic-button";
import { WhatsAppCell } from "@/components/clinics/whatsapp-cell";
import { AutoRefresh } from "@/components/clinics/auto-refresh";
import { fetchAllStates, instanceNameForTenant } from "@/lib/evolution";

export default async function ClinicsPage() {
  await requireUser();
  const db = createServiceClient();
  const { data: clinics } = await db
    .from("tenants")
    .select("id,name,status,niche,created_at")
    .order("created_at", { ascending: false });
  const { data: instances } = await db
    .from("whatsapp_instances")
    .select("tenant_id,status,phone_number");
  const waByTenant = new Map(
    (instances ?? []).map((i) => [i.tenant_id as string, i]),
  );
  // живые статусы из Evolution — один запрос на все клиники
  const liveStates = await fetchAllStates();

  return (
    <div className="space-y-6">
      <AutoRefresh seconds={30} />
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Клиники</h1>
        <AddClinicDialog />
      </div>

      {!clinics?.length ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
          Пока нет клиник. Нажми «Добавить клинику», чтобы подключить первую.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Название</TableHead>
                <TableHead>Ниша</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead>WhatsApp</TableHead>
                <TableHead>Добавлена</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {clinics.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>{c.niche}</TableCell>
                  <TableCell>
                    <Badge
                      variant={c.status === "active" ? "default" : "secondary"}
                    >
                      {c.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <WhatsAppCell
                      tenantId={c.id}
                      status={(waByTenant.get(c.id)?.status as string) ?? null}
                      liveState={
                        liveStates.get(instanceNameForTenant(c.id)) ?? "unknown"
                      }
                      phone={
                        (waByTenant.get(c.id)?.phone_number as string) ?? null
                      }
                    />
                  </TableCell>
                  <TableCell>
                    {new Date(c.created_at).toLocaleDateString("ru-RU")}
                  </TableCell>
                  <TableCell>
                    <DeleteClinicButton id={c.id} name={c.name} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
