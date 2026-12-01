import { requireOwner } from "@/lib/auth";
import { asc, eq, isNotNull, and, sql } from "drizzle-orm";
import { connection } from "next/server";
import { Suspense } from "react";
import Link from "next/link";
import { db, t } from "@/lib/db";
import { accountImportStatuses, isStatementStale } from "@/lib/import-status";
import { formatDate, formatTimestampDate } from "@/lib/format";
import { ImportForm } from "./import-form";

export default function ImportPage({ searchParams }: PageProps<"/importar">) {
  return <div className="space-y-4"><h1 className="text-lg font-semibold">Importar extracto</h1><Suspense fallback={<p className="text-muted">Cargando cuentas…</p>}><Content searchParams={searchParams} /></Suspense></div>;
}

async function Content({ searchParams }: Pick<PageProps<"/importar">, "searchParams">) {
  await connection(); await requireOwner();
  const [accounts, batches, activity, params] = await Promise.all([
    db.select({ id: t.accounts.id, name: t.accounts.name, institution: t.accounts.institution, kind: t.accounts.kind }).from(t.accounts).where(eq(t.accounts.active, true)).orderBy(asc(t.accounts.sortOrder)),
    db.select({ id: t.importBatches.id, accountId: t.importBatches.accountId, filename: t.importBatches.filename, createdAt: t.importBatches.createdAt }).from(t.importBatches),
    db.select({ accountId: t.transactions.accountId, batchId: t.transactions.importBatchId, lastMovement: sql<string | null>`max(${t.transactions.date})::text`, count: sql<number>`count(*)::int` }).from(t.transactions)
      .where(and(isNotNull(t.transactions.accountId), isNotNull(t.transactions.importBatchId))).groupBy(t.transactions.accountId, t.transactions.importBatchId),
    searchParams,
  ]);
  const selected = typeof params.cuenta === "string" && accounts.some((a) => a.id === params.cuenta) ? params.cuenta : undefined;
  const statuses = accountImportStatuses(batches, activity);
  const now = new Date();
  const statementAccounts = accounts.filter((a) => a.kind !== "cash");
  const institutions = [...new Set(statementAccounts.map((a) => a.institution))];
  return <>
    <section className="space-y-2"><div><h2 className="font-medium">Última carga por cuenta</h2><p className="text-xs text-muted">La fecha del último movimiento no necesariamente es el cierre del extracto.</p></div>
      {institutions.map((institution) => {
        const bankAccounts = statementAccounts.filter((a) => a.institution === institution);
        const loaded = bankAccounts.flatMap((a) => statuses.get(a.id) ? [statuses.get(a.id)!] : []);
        const latest = loaded.reduce<Date | null>((date, item) => !date || item.importedAt > date ? item.importedAt : date, null);
        const staleCount = bankAccounts.filter((a) => isStatementStale(statuses.get(a.id)?.importedAt, now)).length;
        return <details key={institution} className="group overflow-hidden rounded-xl border border-line bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden"><span>{institution}<span className="block text-xs font-normal text-muted">{latest ? `Última carga: ${formatTimestampDate(latest)}` : "Sin cargas registradas"}</span></span><span className="flex shrink-0 items-center gap-2">{staleCount > 0 && <span className="rounded-full bg-warn/10 px-2 py-0.5 text-xs font-medium text-warn">{staleCount} para actualizar</span>}<span className="text-xs text-muted">{loaded.length}/{bankAccounts.length} cuentas · ▾</span></span></summary>
        <div className="divide-y divide-line border-t border-line">{bankAccounts.map((a) => {
          const status = statuses.get(a.id);
          const stale = isStatementStale(status?.importedAt, now);
          return <div key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><div className="min-w-0"><p className="flex flex-wrap items-center gap-2 font-medium">{a.name}{stale && <span className="rounded-full bg-warn/10 px-2 py-0.5 text-xs font-normal text-warn">Más de 30 días</span>}</p>{status ? <><p className="text-xs text-muted">Última carga: {formatTimestampDate(status.importedAt)}{status.lastMovement ? ` · Último movimiento: ${formatDate(status.lastMovement)}` : " · Sin movimientos nuevos"}</p><p className="truncate text-xs text-muted">{status.filename}{status.importedCount === 0 && status.lastMovement ? " · sin movimientos nuevos en esta carga" : ""}</p></> : <p className="text-xs text-muted">Sin cargas registradas</p>}</div><Link href={`/importar?cuenta=${a.id}#subir`} className="shrink-0 rounded-lg border border-line px-3 py-1.5 text-accent">Cargar</Link></div>;
        })}</div>
      </details>})}
    </section>
    <ImportForm key={selected ?? "default"} accounts={accounts} selectedAccount={selected} />
  </>;
}
