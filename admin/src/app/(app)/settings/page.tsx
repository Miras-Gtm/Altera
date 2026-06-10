import { requireUser } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/settings/change-password-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function SettingsPage() {
  const user = await requireUser();
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">Настройки</h1>
      <Card>
        <CardHeader>
          <CardTitle>Аккаунт владельца</CardTitle>
          <CardDescription>{user.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
