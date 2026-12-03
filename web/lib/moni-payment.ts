/** Validates a payment between Marco and Moni. Marco paying is negative on his account; Moni paying is positive. */
export function parsePayment(input: { direction: string; amount: string; date: string; note: string; start: string; today: string }):
  { ok: true; amount: number; date: string; note: string } | { ok: false; error: string } {
  if (input.direction !== "to-moni" && input.direction !== "from-moni") return { ok: false, error: "Elegí quién pagó." };
  const text = input.amount.trim().replace(/\s/g, "");
  // Accept 75, 75.5, 75,50, 1.234,56 and 1,234.56. Thousands without decimals (1.234) are ambiguous and rejected.
  const normalized = /^\d+([.,]\d{1,2})?$/.test(text) ? text.replace(",", ".")
    : /^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(text) ? text.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(text) ? text.replace(/,/g, "") : null;
  if (normalized == null) return { ok: false, error: "Escribí un monto válido, con hasta dos decimales." };
  const value = Number(normalized);
  if (!(value > 0) || value > 1_000_000) return { ok: false, error: "Escribí un monto mayor a cero." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date) || Number.isNaN(Date.parse(input.date))) return { ok: false, error: "Elegí una fecha válida." };
  if (input.date < input.start) return { ok: false, error: "El balance con Moni empieza el 01/10/26." };
  if (input.date > input.today) return { ok: false, error: "La fecha no puede ser futura." };
  const note = input.note.trim().slice(0, 200);
  return { ok: true, amount: input.direction === "to-moni" ? -value : value, date: input.date, note };
}
