"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { db, t } from "@/lib/db";
import { importStatement, type ImportResult } from "@/lib/import/pipeline";
import { partnerSplit } from "@/lib/partner-input";
import { reviewPercent, type ReviewPercent } from "@/lib/review-split";
import { MONI_PAYMENTS } from "@/lib/catalog";

export async function importAction(_prev: ImportResult | null, form: FormData): Promise<ImportResult> {
  await requireOwner();
  const accountId = String(form.get("accountId") ?? "");
  const file = form.get("file");
  if (!accountId || !(file instanceof File) || file.size === 0) {
    return { batchId: null, format: "", imported: 0, duplicates: 0, errors: ["Elegí una cuenta y un archivo"] };
  }
  const result = await importStatement({
    accountId,
    filename: file.name,
    data: Buffer.from(await file.arrayBuffer()),
  });
  revalidatePath("/revisar");
  revalidatePath("/importar");
  return result;
}

export type Decision = {
  id: string;
  entityId: string | null;
  category: string | null;
  kind: "normal" | "transfer" | "settlement" | "opening" | "excluded" | "receivable";
  paidBy?: "marco" | "moni";
  marcoPercent?: ReviewPercent;
  // Pattern to learn from this decision, e.g. "mercadona".
  rulePattern?: string;
};

export async function confirmAction(decisions: Decision[]) {
  const user = await requireOwner();
  if (!Array.isArray(decisions) || !decisions.length || decisions.length > 500 || new Set(decisions.map((d) => d.id)).size !== decisions.length) throw new Error("Elegí hasta 500 movimientos diferentes.");
  await db.transaction(async (tx) => {
    for (const d of [...decisions].sort((a, b) => a.id.localeCompare(b.id))) {
      const [movement] = await tx.select().from(t.transactions).where(eq(t.transactions.id, d.id)).for("update");
      if (!movement || movement.status === "confirmed") throw new Error("El movimiento ya fue confirmado o no existe. Actualizá la página.");
      const parts = await tx.select().from(t.transactionCategoryParts).where(eq(t.transactionCategoryParts.transactionId, d.id));
      if (parts.length && (d.entityId !== movement.entityId || d.kind !== movement.kind || d.category !== movement.category || parts.reduce((sum, part) => sum + Math.round(Number(part.amount) * 100), 0) !== Math.round(Number(movement.amount) * 100))) throw new Error("Este movimiento tiene un desglose de categorías que debe conservarse.");
      if (d.kind === "settlement") {
        // A payment with Moni moves real money from one of Marco's accounts and carries no split.
        const [entity] = d.entityId ? await tx.select().from(t.entities).where(eq(t.entities.id, d.entityId)) : [];
        if (!movement.accountId || d.marcoPercent !== undefined || !entity || !(entity.slug === MONI_PAYMENTS || (entity.kind === "household" && entity.sharedWithMoni)))
          throw new Error("Un pago con Moni necesita una cuenta y no lleva reparto.");
        await tx.delete(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, d.id));
      }
      if (d.marcoPercent !== undefined) {
        if (![0, 50, 100].includes(d.marcoPercent) || d.kind !== "normal" || !d.entityId || Number(movement.amount) >= 0) throw new Error("Elegí un reparto válido para el gasto.");
        const [entity] = await tx.select().from(t.entities).where(eq(t.entities.id, d.entityId));
        // Shared spaces split by default; a Personal expense is Marco's unless it is explicitly split with Moni.
        const personal = entity?.kind === "personal";
        if (!entity || !(personal || (entity.kind === "household" && entity.sharedWithMoni))) throw new Error("El reparto corresponde a un gasto compartido o personal.");
        const previous = await tx.select().from(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, d.id));
        if (reviewPercent(Number(movement.amount), previous) === null) throw new Error("Este gasto tiene un reparto especial que no se puede modificar acá.");
        await tx.delete(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, d.id));
        if (!(personal && d.marcoPercent === 100)) {
          const split = partnerSplit(-Number(movement.amount), d.marcoPercent);
          await tx.insert(t.transactionAllocations).values([
            { transactionId: d.id, owner: "marco", amount: split.marco },
            { transactionId: d.id, owner: "moni", amount: split.moni },
          ]);
        }
      }
    await tx
      .update(t.transactions)
      .set({
        entityId: d.kind === "transfer" || d.kind === "excluded" ? null : d.entityId,
        category: d.kind === "transfer" || d.kind === "excluded" ? null : d.category,
        kind: d.kind,
        ...(d.paidBy ? { paidBy: d.paidBy } : {}),
        status: "confirmed",
        createdBy: sql`coalesce(${t.transactions.createdBy}, ${user.id}::uuid)`,
      })
      .where(eq(t.transactions.id, d.id));

    const pattern = d.rulePattern?.trim().toLowerCase();
    if (d.kind !== "excluded" && d.kind !== "settlement" && pattern && pattern.length >= 3) {
      // The rule remembers the split chosen here, so the next matching expense arrives already split.
      const saved = d.kind === "normal" && Number(movement.amount) < 0
        ? await tx.select().from(t.transactionAllocations).where(eq(t.transactionAllocations.transactionId, d.id)) : [];
      await tx.insert(t.rules).values({
        pattern,
        accountId: movement.accountId,
        direction: Number(movement.amount) < 0 ? "out" : "in",
        entityId: d.kind === "transfer" ? null : d.entityId,
        category: d.kind === "transfer" ? null : d.category,
        kind: d.kind,
        marcoPercent: saved.length ? reviewPercent(Number(movement.amount), saved) : null,
      });
    }
    }
  });
  revalidatePath("/revisar");
  revalidatePath("/");
  revalidatePath("/moni");
}

/** Accept every suggestion at or above `minConfidence` as it is. */
export async function confirmConfidentAction(minConfidence: number) {
  await requireOwner();
  await db
    .update(t.transactions)
    .set({ status: "confirmed" })
    .where(and(eq(t.transactions.status, "suggested"), sql`${t.transactions.confidence} >= ${minConfidence}`, sql`not exists (select 1 from ${t.transactionCategoryParts} where ${t.transactionCategoryParts.transactionId} = ${t.transactions.id})`));
  revalidatePath("/revisar");
  revalidatePath("/");
}

export async function deleteBatchAction(batchId: string) {
  await requireOwner();
  // Only undo batches nobody has started reviewing.
  const confirmed = await db
    .select({ id: t.transactions.id })
    .from(t.transactions)
    .where(and(eq(t.transactions.importBatchId, batchId), eq(t.transactions.status, "confirmed")))
    .limit(1);
  if (confirmed.length) throw new Error("El lote ya tiene movimientos confirmados");
  await db.delete(t.importBatches).where(inArray(t.importBatches.id, [batchId]));
  revalidatePath("/importar");
  revalidatePath("/revisar");
}
