import { requireOwner } from "@/lib/auth";
import { asc, eq, inArray, ne, sql } from "drizzle-orm";
import { connection } from "next/server";
import { Suspense } from "react";
import { CATEGORIES } from "@/lib/catalog";
import { db, t } from "@/lib/db";
import { Inbox } from "./inbox";
import { reviewPercent } from "@/lib/review-split";
import { formatDate, formatMoney } from "@/lib/format";

export default function ReviewPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-semibold">Revisar movimientos</h1>
      <Suspense fallback={<p className="text-muted">Cargando…</p>}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await connection();
  await requireOwner();
  const [rows, entities, counts, savedParts] = await Promise.all([
    db
      .select({ tx: t.transactions, account: t.accounts.name })
      .from(t.transactions)
      .leftJoin(t.accounts, eq(t.accounts.id, t.transactions.accountId))
      .where(ne(t.transactions.status, "confirmed"))
      .orderBy(sql`case when ${t.transactions.date} >= '2026-08-10' then 0 else 1 end`, asc(t.transactions.date), asc(t.transactions.confidence))
      .limit(500),
    db.select().from(t.entities).where(eq(t.entities.active, true)).orderBy(asc(t.entities.sortOrder)),
    db.select({ n: sql<number>`count(*)::int` }).from(t.transactions).where(ne(t.transactions.status, "confirmed")),
    db.select({ id: t.transactions.id, date: t.transactions.date, description: t.transactions.description, currency: t.transactions.currency, category: t.transactionCategoryParts.category, amount: t.transactionCategoryParts.amount })
      .from(t.transactionCategoryParts).innerJoin(t.transactions, eq(t.transactions.id, t.transactionCategoryParts.transactionId))
      .where(eq(t.transactions.status, "confirmed")).orderBy(asc(t.transactions.date), asc(t.transactionCategoryParts.category)),
  ]);
  const allocations = rows.length ? await db.select().from(t.transactionAllocations).where(inArray(t.transactionAllocations.transactionId, rows.map(({ tx }) => tx.id))) : [];
  const parts = rows.length ? await db.select().from(t.transactionCategoryParts).where(inArray(t.transactionCategoryParts.transactionId, rows.map(({ tx }) => tx.id))) : [];
  const savedGroups = new Map<string, typeof savedParts>();
  for (const part of savedParts) savedGroups.set(part.id, [...(savedGroups.get(part.id) ?? []), part]);
  return <>
    <Inbox
      totalCount={counts[0].n}
      rows={rows.map(({ tx, account }) => ({
        id: tx.id,
        date: tx.date,
        description: tx.description,
        amount: Number(tx.amount),
        currency: tx.currency,
        amountUsd: tx.amountUsd == null ? null : Number(tx.amountUsd),
        account: account ?? "A mano",
        kind: tx.kind,
        entityId: tx.entityId,
        category: tx.category,
        confidence: tx.confidence,
        suggestedBy: tx.suggestedBy,
        marcoPercent: reviewPercent(Number(tx.amount), allocations.filter((a) => a.transactionId === tx.id)),
        hasSplit: allocations.some((a) => a.transactionId === tx.id),
        splitChanged: false,
        dirty: false,
        categoryParts: parts.filter((p) => p.transactionId === tx.id).map((p) => ({ category: p.category, amount: Number(p.amount) })),
      }))}
      entities={entities.map((e) => ({ id: e.id, slug: e.slug, name: e.name, kind: e.kind, shortcut: e.shortcut, categories: CATEGORIES[e.kind] ?? [] }))}
    />
    {savedGroups.size > 0 && <section className="space-y-2 rounded-xl border border-line bg-card p-4 text-sm"><h2 className="font-medium">Desgloses confirmados</h2>{[...savedGroups.values()].map((group) => <div key={group[0].id} className="border-t border-line pt-2"><p>{formatDate(group[0].date)} · {group[0].description}</p><p className="text-xs text-muted">{group.map((part) => `${part.category} ${formatMoney(Math.abs(Number(part.amount)), part.currency)}`).join(" · ")}</p></div>)}</section>}
  </>;
}
