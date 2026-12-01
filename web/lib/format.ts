const SYMBOL: Record<string, string> = { USD: "$", USDT: "$", EUR: "€", ARS: "AR$" };

/** Database calendar dates are ISO strings, independent of the viewer's time zone. */
export function formatDate(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}/${match[2]}/${match[1].slice(2)}` : date;
}

export function formatTimestampDate(date: Date) {
  return new Intl.DateTimeFormat("es-AR", { timeZone: "America/Santo_Domingo", day: "2-digit", month: "2-digit", year: "2-digit" }).format(date);
}

export function formatMoney(amount: number, currency: string) {
  const abs = Math.abs(amount);
  const n = abs.toLocaleString("es-AR", { maximumFractionDigits: 0 });
  return `${amount < 0 && abs >= 0.5 ? "−" : ""}${SYMBOL[currency] ?? `${currency} `}${n}`;
}

/** Round explicitly labelled currency amounts embedded in explanatory text. */
export function formatMoneyInText(text: string) {
  return text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, year: string, month: string, day: string) => `${day}/${month}/${year.slice(2)}`).replace(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g, (_, day: string, month: string, year: string) => `${day}/${month}/${year.slice(2)}`).replace(/\b(USDC|USDT|USD|EUR|ARS|BRL|DOP)\s+(-?\d+[.,]\d{2})(?!\d)/gi, (_, currency: string, amount: string) => {
    const value = Number(amount.replace(",", "."));
    return `${currency} ${value < 0 ? "−" : ""}${Math.round(Math.abs(value)).toLocaleString("es-AR")}`;
  });
}
