"use server";

import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, lte } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { db, t } from "@/lib/db";
import { ensureRates } from "@/lib/fx";
import { partnerSplit, validIsoDate } from "@/lib/partner-input";

export type CashResult = { ok: boolean; message: string; requestId: string };
const AREAS: Record<string, string> = { personal: "personal", brasil: "hogar-brasil", cabarete: "hogar-cabarete", europa: "hogar-europa" };

export async function addCashExpense(_previous: CashResult | null, form: FormData): Promise<CashResult> {
  const user = await requireOwner();
  const requestId = String(form.get("requestId") ?? "");
  try {
    const date = String(form.get("date") ?? "");
    const description = String(form.get("description") ?? "").trim();
    const amountText = String(form.get("amount") ?? "").trim().replace(",", ".");
    const currency = String(form.get("currency") ?? "");
    const area = String(form.get("area") ?? "");
    const percent = Number(form.get("percent"));
    if (!/^[0-9a-f-]{36}$/i.test(requestId) || !validIsoDate(date) || !description || description.length > 250 || !/^\d+(?:\.\d{1,2})?$/.test(amountText) || !["USD", "EUR"].includes(currency) || !Object.hasOwn(AREAS, area) || ![0, 50, 100].includes(percent)) throw new Error("Revisá la descripción, fecha, monto, moneda y reparto.");
    const amount = Number(amountText);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1_000_000_000) throw new Error("Ingresá un monto válido.");
    const key = `cash-manual:${createHash("sha256").update(`${user.id}:${requestId}`).digest("hex")}`;
    await ensureRates(["EUR"], date, date).catch(() => undefined);
    const [fx] = await db.select().from(t.fxRates).where(and(eq(t.fxRates.currency, "EUR"), lte(t.fxRates.date, date))).orderBy(desc(t.fxRates.date)).limit(1);
    const eurUsd = fx && Number(fx.usdPerUnit);
    if (!fx || !eurUsd || !Number.isFinite(eurUsd) || eurUsd <= 0 || Date.parse(`${date}T00:00:00Z`) - Date.parse(`${fx.date}T00:00:00Z`) > 7 * 86400_000) throw new Error("Falta la cotización EUR/USD para esa fecha.");
    const [account] = await db.select().from(t.accounts).where(and(eq(t.accounts.slug, currency === "USD" ? "cash-usd" : "cash-eur"), eq(t.accounts.kind, "cash"), eq(t.accounts.currency, currency), eq(t.accounts.active, true))).limit(1);
    const [entity] = await db.select().from(t.entities).where(and(eq(t.entities.slug, AREAS[area]), eq(t.entities.active, true))).limit(1);
    if (!account || !entity || (area === "personal" ? entity.kind !== "personal" : entity.kind !== "household" || !entity.sharedWithMoni)) throw new Error("No se encontró la cuenta o categoría de efectivo.");
    const count = await db.transaction(async (tx) => {
      const [row] = await tx.insert(t.transactions).values({ accountId: account.id, date, description, amount: (-amount).toFixed(2), currency,
        amountUsd: (currency === "USD" ? -amount : -amount * eurUsd).toFixed(2), amountEur: (currency === "EUR" ? -amount : -amount / eurUsd).toFixed(2),
        kind: "normal", entityId: entity.id, category: "Otros", status: "confirmed", suggestedBy: "manual", paidBy: "marco", createdBy: user.id, dedupeKey: key, notes: "Gasto en efectivo cargado por Marco." })
        .onConflictDoNothing({ target: t.transactions.dedupeKey }).returning({ id: t.transactions.id });
      if (!row) return 0;
      if (area !== "personal") {
        const split = partnerSplit(amount, percent);
        await tx.insert(t.transactionAllocations).values([{ transactionId: row.id, owner: "marco", amount: split.marco }, { transactionId: row.id, owner: "moni", amount: split.moni }]);
      }
      return 1;
    });
    for (const path of ["/", "/moni", "/compartido", "/patrimonio", "/periodo"]) revalidatePath(path);
    return { ok: true, message: count ? "Gasto guardado." : "Este gasto ya estaba guardado.", requestId: randomUUID() };
  } catch (error) {
    const message = error instanceof Error && /^(Revisá|Ingresá|Falta|No se encontró)/.test(error.message) ? error.message : "No pudimos guardar el gasto. Probá de nuevo.";
    return { ok: false, message, requestId };
  }
}
