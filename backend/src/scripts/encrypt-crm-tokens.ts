// Разовая миграция: шифрует существующие plaintext CRM-токены в crm_credentials.
// Запуск в контейнере backend: node dist/scripts/encrypt-crm-tokens.js
// Идемпотентно: уже зашифрованные (enc:v1:) пропускаются.
import { supabase } from "../supabase";
import { encryptSecret, isEncrypted } from "../crypto";

async function main(): Promise<void> {
  const { data, error } = await supabase
    .from("crm_credentials")
    .select("tenant_id, access_token_encrypted");
  if (error) throw new Error(error.message);

  let encrypted = 0;
  let skipped = 0;
  for (const row of data ?? []) {
    const cur = (row.access_token_encrypted as string | null) ?? null;
    if (!cur || isEncrypted(cur)) {
      skipped++;
      continue;
    }
    const enc = encryptSecret(cur);
    const { error: ue } = await supabase
      .from("crm_credentials")
      .update({ access_token_encrypted: enc })
      .eq("tenant_id", row.tenant_id as string);
    if (ue) throw new Error(`update ${row.tenant_id}: ${ue.message}`);
    encrypted++;
  }
  console.log(`done: encrypted=${encrypted} skipped=${skipped}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
