import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Building2,
  Smartphone,
  MessageSquare,
  CalendarCheck,
} from "lucide-react";

export default async function DashboardPage() {
  await requireUser();
  const db = createServiceClient();

  const [clinics, wa, convs, books] = await Promise.all([
    db.from("tenants").select("*", { count: "exact", head: true }),
    db
      .from("whatsapp_instances")
      .select("*", { count: "exact", head: true })
      .eq("status", "connected"),
    db.from("conversations").select("*", { count: "exact", head: true }),
    db.from("bookings").select("*", { count: "exact", head: true }),
  ]);

  const stats = [
    { label: "Клиники", value: clinics.count ?? 0, icon: Building2 },
    { label: "WhatsApp подключено", value: wa.count ?? 0, icon: Smartphone },
    { label: "Диалоги", value: convs.count ?? 0, icon: MessageSquare },
    { label: "Записи на приём", value: books.count ?? 0, icon: CalendarCheck },
  ];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Дашборд</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <Card key={s.label}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {s.label}
              </CardTitle>
              <s.icon className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{s.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
