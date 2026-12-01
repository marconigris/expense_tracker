import { randomUUID } from "node:crypto";
import { Suspense } from "react";
import { connection } from "next/server";
import { requirePartner } from "@/lib/auth";
import { db, t } from "@/lib/db";
import { desc, eq } from "drizzle-orm";
import { PARTNER_AREAS } from "@/lib/partner-areas";
import { ManualExpense } from "../components";

export default function PartnerManualPage() {
  return <Suspense fallback={<p className="text-muted">Cargando…</p>}><Content /></Suspense>;
}
async function Content() {
  await connection(); const user = await requirePartner();
  const [last] = await db.select({ area: t.partnerExpenses.area, currency: t.partnerExpenses.currency }).from(t.partnerExpenses).where(eq(t.partnerExpenses.userId, user.id)).orderBy(desc(t.partnerExpenses.createdAt)).limit(1);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santo_Domingo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return <ManualExpense today={today} initialRequestId={randomUUID()} initialArea={last && Object.hasOwn(PARTNER_AREAS, last.area) ? last.area : "cabarete"} initialCurrency={last?.currency === "EUR" ? "EUR" : "USD"} />;
}
