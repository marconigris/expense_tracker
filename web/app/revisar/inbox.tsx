"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { confirmAction, confirmConfidentAction, type Decision } from "@/app/actions";
import { formatDate, formatMoney } from "@/lib/format";
import type { ReviewPercent } from "@/lib/review-split";
import { MONI_PAYMENTS } from "@/lib/catalog";

export type InboxRow = {
  id: string;
  date: string;
  description: string;
  amount: number;
  currency: string;
  amountUsd: number | null;
  account: string;
  kind: Decision["kind"];
  entityId: string | null;
  category: string | null;
  confidence: number | null;
  suggestedBy: string | null;
  marcoPercent: ReviewPercent | null;
  hasSplit: boolean;
  splitChanged: boolean;
  dirty: boolean;
  categoryParts: { category: string; amount: number }[];
};

export type InboxEntity = { id: string; slug: string; name: string; kind: string; shortcut: string | null; categories: string[] };

const CONFIDENT = 0.85;
const splittable = (kind: string | undefined) => kind === "household" || kind === "personal";
// Kinds confirmed without a category; a payment with Moni also has no category.
const noCategory = (kind: InboxRow["kind"]) => kind === "transfer" || kind === "excluded" || kind === "settlement";

/** "COMPRA MERCADONA 1234 VALENCIA" -> "compra mercadona" (editable before saving). */
function guessPattern(description: string) {
  return description
    .toLowerCase()
    .replace(/[^a-záéíóúñü\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2)
    .slice(0, 2)
    .join(" ");
}

export function Inbox({ rows: initial, entities: allEntities, totalCount }: { rows: InboxRow[]; entities: InboxEntity[]; totalCount: number }) {
  // Payments with Moni are a kind of movement, not a space: they get their own option and the "g" key.
  const payments = allEntities.find((e) => e.slug === MONI_PAYMENTS);
  const entities = allEntities.filter((e) => e !== payments);
  const [rows, setRows] = useState(initial);
  const [active, setActive] = useState(0);
  const [learn, setLearn] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const entityById = useMemo(() => new Map(allEntities.map((e) => [e.id, e])), [allEntities]);
  const confidentCount = rows.filter((r) => (r.confidence ?? 0) >= CONFIDENT && r.categoryParts.length === 0).length;
  const missingClassification = rows.filter((row) => row.kind === "normal" ? !row.entityId || (!row.category && row.categoryParts.length === 0) : row.kind !== "transfer" && row.kind !== "excluded" && !row.entityId).length;
  const hiddenCount = Math.max(0, totalCount - initial.length);

  // Take fresh server rows after a revalidation, without an effect.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setRows(initial);
  }

  function update(id: string, patch: Partial<InboxRow>) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch, dirty: true } : r)));
  }

  function setEntity(row: InboxRow, entityId: string) {
    const categories = entityById.get(entityId)?.categories ?? [];
    update(row.id, {
      kind: "normal",
      entityId,
      category: row.category && categories.includes(row.category) ? row.category : (categories[0] ?? null),
    });
    setLearn((l) => ({ ...l, [row.id]: l[row.id] ?? guessPattern(row.description) }));
  }

  function setTransfer(row: InboxRow) {
    update(row.id, { kind: "transfer", entityId: null, category: null });
    setLearn((l) => ({ ...l, [row.id]: l[row.id] ?? guessPattern(row.description) }));
  }

  function setExcluded(row: InboxRow) {
    update(row.id, { kind: "excluded", entityId: null, category: null });
    setLearn((l) => {
      const next = { ...l };
      delete next[row.id];
      return next;
    });
  }

  function setPayment(row: InboxRow) {
    if (!payments) return;
    update(row.id, { kind: "settlement", entityId: payments.id, category: null });
    // Never learned as a rule: a transfer with Moni can also be a shared refund, so each one is decided here.
    setLearn((l) => {
      const next = { ...l };
      delete next[row.id];
      return next;
    });
  }

  function setCategory(row: InboxRow, category: string) {
    update(row.id, { category: category || null });
    if (category) setLearn((l) => ({ ...l, [row.id]: l[row.id] ?? guessPattern(row.description) }));
  }

  function decision(row: InboxRow, includeRule: boolean): Decision {
    return { id: row.id, entityId: row.entityId, category: row.category, kind: row.kind,
      ...(includeRule && learn[row.id] && row.kind !== "settlement" ? { rulePattern: learn[row.id] } : {}),
      ...(row.splitChanged && row.marcoPercent !== null && row.kind === "normal" && row.entityId && splittable(entityById.get(row.entityId)?.kind) ? { marcoPercent: row.marcoPercent } : {}) };
  }

  /** Without a saved split, shared spaces start at half each and Personal at 100 % Marco's. */
  function shownPercent(row: InboxRow, kind: string | undefined): ReviewPercent | null {
    return row.splitChanged || row.hasSplit ? row.marcoPercent : kind === "personal" ? 100 : 50;
  }

  function confirm(row: InboxRow) {
    if (row.kind !== "transfer" && row.kind !== "excluded" && !row.entityId) return;
    setError("");
    startTransition(async () => {
      try {
        await confirmAction([decision(row, true)]);
        setRows((rs) => rs.filter((r) => r.id !== row.id));
      } catch {
        setError("No se pudo confirmar el movimiento. Actualizá la página y revisá el reparto.");
      }
    });
  }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return;
      const row = rows[active];
      if (e.key === "j" || e.key === "ArrowDown") setActive((i) => Math.min(i + 1, rows.length - 1));
      else if (e.key === "k" || e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
      else if (!row) return;
      else if (e.key === "Enter") confirm(row);
      else if (e.key === "t") setTransfer(row);
      else if (e.key === "g" && payments) setPayment(row);
      else {
        const entity = entities.find((x) => x.shortcut === e.key);
        if (entity) setEntity(row, entity.id);
        else return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (rows.length === 0) {
    return <p className="rounded-xl border border-line p-6 text-center text-muted">No hay nada para revisar.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted">
          {rows.length + Math.max(0, totalCount - initial.length)} por revisar{totalCount > initial.length ? ` (mostrando ${rows.length})` : ""} · <Kbd>j</Kbd>/<Kbd>k</Kbd> mover · letra = entidad · <Kbd>t</Kbd> transferencia ·{payments && <> <Kbd>g</Kbd> pago con Moni ·</>}{" "}
          <Kbd>Enter</Kbd> confirmar
        </p>
        <div className="flex flex-wrap gap-2"><button
          disabled={pending || confidentCount === 0 || rows.some((r) => r.dirty)}
          onClick={() => {
            setRows((rs) => rs.filter((r) => (r.confidence ?? 0) < CONFIDENT || r.categoryParts.length > 0));
            startTransition(() => confirmConfidentAction(CONFIDENT));
          }}
          className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white disabled:opacity-40"
        >
          Confirmar seguros ({confidentCount})
        </button><button
          disabled={pending || missingClassification > 0 || hiddenCount > 0}
          onClick={() => {
            setError("");
            const selected = rows.map((row) => decision(row, false));
            startTransition(async () => {
              try {
                await confirmAction(selected);
                const confirmed = new Set(selected.map((d) => d.id));
                setRows((current) => current.filter((row) => !confirmed.has(row.id)));
              } catch {
                setError("No se confirmó ningún movimiento. Actualizá la página y revisá los datos.");
              }
            });
          }}
          className="rounded-lg bg-accent px-3 py-1.5 font-medium text-white disabled:opacity-40"
        >{pending ? "Confirmando…" : `Confirmar todos (${rows.length})`}</button></div>
      </div>
      {rows.some((r) => r.dirty) && <p className="text-xs text-muted">Los cambios todavía no están guardados. Confirmá cada movimiento o usá «Confirmar todos» antes de actualizar.</p>}
      {missingClassification > 0 && <p className="text-xs text-muted">Completá la clasificación de {missingClassification} {missingClassification === 1 ? "movimiento" : "movimientos"} para confirmar todos.</p>}
      {hiddenCount > 0 && <p className="text-xs text-muted">Hay {hiddenCount} movimientos que no se muestran; confirmá los visibles individualmente antes de confirmar todos.</p>}
      {error && <p role="alert" className="text-sm text-neg">{error}</p>}

      <div className="flex flex-wrap gap-1.5 text-xs">
        {entities.map((e) => (
          <span key={e.id} className="rounded-md border border-line px-1.5 py-0.5 text-muted">
            <b className="text-fg">{e.shortcut}</b> {e.name}
          </span>
        ))}
      </div>

      <fieldset disabled={pending}><ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
        {rows.map((row, i) => {
          const entity = row.entityId ? entityById.get(row.entityId) : undefined;
          const isActive = i === active;
          return (
            <li
              key={row.id}
              onClick={() => setActive(i)}
              className={`grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 px-3 py-2.5 text-sm md:grid-cols-[6rem_1fr_9rem_15rem_auto] md:items-center ${isActive ? "bg-active" : ""}`}
            >
              <div className="text-xs text-muted md:text-sm">
                {formatDate(row.date)} · <span className="md:hidden">{row.account}</span>
                <span className="hidden md:block">{row.account}</span>
              </div>
              <div className={`text-right tabular-nums md:order-3 ${row.amount < 0 ? "" : "text-pos"}`}>
                {formatMoney(row.amount, row.currency)}
                {row.currency !== "USD" && row.amountUsd != null && (
                  <div className="text-xs text-muted">{formatMoney(row.amountUsd, "USD")}</div>
                )}
              </div>
              <div className="col-span-2 truncate md:order-2 md:col-span-1" title={row.description}>
                {row.description}
              </div>
              <div className="col-span-2 flex gap-1.5 md:order-4 md:col-span-1">
                <select
                  disabled={row.categoryParts.length > 0}
                  value={row.kind === "transfer" || row.kind === "excluded" ? row.kind : row.kind === "settlement" && row.entityId === payments?.id ? "payment" : (row.entityId ?? "")}
                  onChange={(e) =>
                    e.target.value === "transfer" ? setTransfer(row) : e.target.value === "excluded" ? setExcluded(row) : e.target.value === "payment" ? setPayment(row) : setEntity(row, e.target.value)
                  }
                  className="min-w-0 flex-1 rounded-md border border-line bg-bg px-1.5 py-1"
                >
                  <option value="">—</option>
                  <option value="transfer">↔ Transferencia</option>
                  <option value="excluded">Excluir del resumen</option>
                  {payments && <option value="payment">⇄ Pago con Moni</option>}
                  {entities.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </select>
                {!noCategory(row.kind) && entity && row.categoryParts.length === 0 && (
                  <select
                    value={row.category ?? ""}
                    onChange={(e) => setCategory(row, e.target.value)}
                    className="min-w-0 flex-1 rounded-md border border-line bg-bg px-1.5 py-1"
                  >
                    <option value="">Categoría</option>
                    {entity.categories.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                )}
              </div>
              {row.categoryParts.length > 0 && <p className="col-span-2 text-xs text-muted md:order-6 md:col-span-5">Desglose: {row.categoryParts.map((part) => `${part.category} ${formatMoney(Math.abs(part.amount), row.currency)}`).join(" · ")}</p>}
              <div className="col-span-2 flex items-center justify-end gap-2 md:order-5 md:col-span-1">
                <Confidence value={row.confidence} source={row.suggestedBy} />
                <button
                  onClick={() => confirm(row)}
                  disabled={row.kind !== "transfer" && row.kind !== "excluded" && !row.entityId}
                  className="rounded-md border border-line px-2 py-1 hover:bg-accent hover:text-white disabled:opacity-30"
                >
                  ✓
                </button>
              </div>
              {row.kind === "normal" && row.amount < 0 && splittable(entity?.kind) && (
                <label className="col-span-2 flex items-center gap-2 text-xs text-muted md:order-6 md:col-span-5">
                  Reparto
                  <select aria-label={`Reparto de ${row.description}`} value={shownPercent(row, entity?.kind) ?? "custom"} disabled={shownPercent(row, entity?.kind) === null}
                    onChange={(e) => update(row.id, { marcoPercent: Number(e.target.value) as ReviewPercent, splitChanged: true })}
                    className="rounded-md border border-line bg-bg px-2 py-1 text-fg">
                    {shownPercent(row, entity?.kind) === null && <option value="custom" disabled>Reparto especial existente</option>}
                    <option value={50}>Mitad cada uno</option>
                    <option value={100}>100 % mío</option>
                    <option value={0}>100 % Moni</option>
                  </select>
                  {shownPercent(row, entity?.kind) === null && <span>Se conserva el reparto existente.</span>}
                </label>
              )}
              {isActive && learn[row.id] !== undefined && (
                <label className="col-span-2 flex items-center gap-2 text-xs text-muted md:order-6 md:col-span-5">
                  Recordar para descripciones que contengan
                  <input
                    value={learn[row.id]}
                    onChange={(e) => setLearn((l) => ({ ...l, [row.id]: e.target.value }))}
                    className="w-48 rounded-md border border-line bg-bg px-1.5 py-0.5 text-fg"
                  />
                  <span>(vacío = no crear regla)</span>
                </label>
              )}
            </li>
          );
        })}
      </ul>
      </fieldset>
    </div>
  );
}

function Confidence({ value, source }: { value: number | null; source: string | null }) {
  const v = value ?? 0;
  const color = v >= CONFIDENT ? "bg-pos" : v >= 0.6 ? "bg-warn" : "bg-neg";
  const label = { rule: "regla", transfer: "transferencia", ai: "IA", account: "cuenta", manual: "editado" }[source ?? ""] ?? "";
  return (
    <span className="flex items-center gap-1 text-xs text-muted" title={`${Math.round(v * 100)}%`}>
      <span className={`h-2 w-2 rounded-full ${color}`} />
      {label}
    </span>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line px-1 font-mono text-xs">{children}</kbd>;
}
