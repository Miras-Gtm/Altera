export function ComingSoon({ title, note }: { title: string; note?: string }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="rounded-lg border border-dashed p-10 text-center text-muted-foreground">
        {note ?? "Раздел появится на следующих этапах."}
      </div>
    </div>
  );
}
