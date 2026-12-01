import Papa from "papaparse";
import { parseAmount, type ParsedRow } from "./csv";

export type TaxGroup = { slug: string; currency: string; rows: ParsedRow[]; opening?: number; closing?: number };
export type TaxReport = { groups: TaxGroup[]; errors: string[]; cryptoSales: number };

const GROUPS: Record<string, { slug: string; currency: string }> = {
  "Personal Account (EUR)": { slug: "revolut-eur", currency: "EUR" },
  "Personal Account (USD)": { slug: "revolut-usd", currency: "USD" },
  "Personal Account (ZAR)": { slug: "revolut-zar", currency: "ZAR" },
  "Pro (EUR)": { slug: "revolut-pro", currency: "EUR" },
  "Pro (USD)": { slug: "revolut-pro-usd", currency: "USD" },
  "Flexible Cash Funds (EUR)": { slug: "revolut-ahorro-eur", currency: "EUR" },
  "Flexible Cash Funds (USD)": { slug: "revolut-ahorro-usd", currency: "USD" },
};
const MONTH: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };
function dateValue(s: string): string | null {
  const m = s.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
  return m && MONTH[m[1]] ? `${m[3]}-${MONTH[m[1]]}-${m[2].padStart(2, "0")}` : null;
}
const cents = (n: number) => Math.round(n * 100);
const keyName = (s: string) => s.trim().replace(/\s+/g, " ");
const SYMBOL: Record<string, string> = { EUR: "€", USD: "$", GBP: "£" };
const MONTH_NAME = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Amounts in `currency` from `from` onwards. Revolut lists EUR and account-currency columns in either order. */
function moneyIn(row: string[], from: number, currency: string): number[] {
  const symbol = SYMBOL[currency];
  return row.slice(from).filter((cell) => {
    const v = cell.trim().replace(/^-/, "");
    return symbol ? v.startsWith(symbol) : v.endsWith(` ${currency}`);
  }).map((cell) => parseAmount(cell)).filter((n): n is number => n != null);
}

/** A consolidated tax report contains separate account ledgers and fund-return tables. */
export function parseRevolutTaxReport(text: string): TaxReport | null {
  const matrix = Papa.parse<string[]>(text, { skipEmptyLines: false }).data;
  if (!matrix.some((r) => r[0]?.trim() === "Current Accounts Transaction Statements")) return null;
  const groups = new Map<string, TaxGroup>();
  const errors: string[] = [];
  let area = "summary";
  let current = "";
  let running: number | undefined;
  let cryptoSales = 0;
  for (const [index, row] of matrix.entries()) {
    const head = keyName(row[0] ?? "");
    if (head === "Investment Services Summaries" || head === "Crypto Summaries") { current = ""; area = "other-summary"; continue; }
    if (head === "Current Accounts Transaction Statements") { area = "current"; current = ""; continue; }
    if (head === "Flexible Cash Funds Transaction Statements") { area = "funds"; current = ""; continue; }
    if (head === "Investment Services Transaction Statements") { area = "other"; current = ""; continue; }
    if (head === "Crypto Transaction Statements") { area = "crypto"; current = ""; continue; }
    if (/^(Personal Account|Pro|Flexible Cash Funds) \([A-Z]{3}\)$/.test(head)) {
      current = head; running = undefined;
      if (GROUPS[head] && !groups.has(head)) groups.set(head, { ...GROUPS[head], rows: [] });
      continue;
    }
    if (area === "summary" && current && GROUPS[current]) {
      const group = groups.get(current)!;
      const open = row.findIndex((v) => keyName(v) === "Opening balance");
      const close = row.findIndex((v) => keyName(v) === "Closing balance");
      if (open >= 0) group.opening = moneyIn(row, open + 1, group.currency)[0];
      if (close >= 0) group.closing = moneyIn(row, close + 1, group.currency)[0];
      continue;
    }
    if (area === "crypto" && /^\d{2}\.\d{2}\.\d{2}$/.test(head)) { cryptoSales++; continue; }
    if (head === "Total" && area === "funds" && current && groups.has(current)) {
      const group = groups.get(current)!;
      const reported = parseAmount(row[group.currency === "EUR" ? 6 : 10]);
      const sum = group.rows.reduce((n, r) => n + cents(r.amount), 0);
      if (reported == null || cents(reported) !== sum) errors.push(`${group.slug}: total de rendimientos no concilia`);
      continue;
    }
    const date = dateValue(head);
    if (!date || !current) continue;
    const group = groups.get(current);
    if (!group) { errors.push(`Fila ${index + 1}: cuenta no admitida (${current})`); continue; }
    if (area === "current") {
      const [amount, balance] = moneyIn(row, 3, group.currency);
      if (amount == null || balance == null) { errors.push(`Fila ${index + 1}: monto o saldo inválido`); continue; }
      if (running === undefined && group.opening !== undefined && cents(group.opening + amount) !== cents(balance)) errors.push(`Fila ${index + 1}: saldo inicial no concilia`);
      if (running !== undefined && cents(running + amount) !== cents(balance)) errors.push(`Fila ${index + 1}: saldo no concilia`);
      running = balance;
      group.rows.push({ date, description: row[1]?.trim() || "Movimiento Revolut", amount, currency: group.currency,
        sourceAmountEur: group.currency === "EUR" ? amount : moneyIn(row, 3, "EUR")[0], sourceCategory: row[2]?.trim() });
    } else if (area === "funds") {
      const net = parseAmount(row[group.currency === "EUR" ? 6 : 10]);
      const gross = parseAmount(row[2]);
      const fee = parseAmount(row[group.currency === "EUR" ? 5 : 8]);
      if (net == null || gross == null || fee == null || cents(gross - fee) !== cents(net)) { errors.push(`Fila ${index + 1}: rendimiento no concilia`); continue; }
      group.rows.push({ date, description: "Interés neto - Revolut Flexible Cash Funds", amount: net, currency: group.currency,
        sourceAmountEur: group.currency === "EUR" ? net : parseAmount(row[11]) ?? undefined, sourceCategory: "Rendimiento neto" });
    }
  }
  for (const group of groups.values()) {
    if (["revolut-eur", "revolut-usd", "revolut-zar", "revolut-pro", "revolut-pro-usd"].includes(group.slug) && group.rows.length) {
      const sum = group.rows.reduce((n, r) => n + cents(r.amount), 0);
      if (group.opening === undefined || group.closing === undefined || cents(group.opening) + sum !== cents(group.closing)) errors.push(`${group.slug}: saldo final no concilia`);
    }
  }
  for (const group of groups.values()) {
    if (!group.slug.startsWith("revolut-ahorro")) continue;
    group.rows = monthlyReturns(group.rows);
    // The fund ledger lists only returns; moves to or from the current account appear there. Mirror them so the
    // fund's own balance moves too, but only when they explain the gap between its opening and closing balances.
    if (group.opening === undefined || group.closing === undefined) continue;
    const gap = cents(group.closing) - cents(group.opening) - group.rows.reduce((n, r) => n + cents(r.amount), 0);
    const moves = [...groups.values()].filter((g) => !g.slug.startsWith("revolut-ahorro") && g.currency === group.currency)
      .flatMap((g) => g.rows).filter((r) => new RegExp(`^(from|to) ${group.currency} flexible cash funds`, "i").test(r.description));
    if (gap === -moves.reduce((n, r) => n + cents(r.amount), 0)) {
      group.rows.push(...moves.map((r) => ({ ...r, amount: -r.amount, sourceAmountEur: r.sourceAmountEur === undefined ? undefined : -r.sourceAmountEur,
        description: /^from/i.test(r.description) ? `Hacia cuenta personal ${group.currency}` : `Desde cuenta personal ${group.currency}`, sourceCategory: "Transferencia" })));
    } else if (gap) errors.push(`${group.slug}: los saldos del fondo no concilian (${(gap / 100).toFixed(2)})`);
  }
  return { groups: [...groups.values()].filter((g) => g.rows.length), errors, cryptoSales };
}

/** Daily fund returns become one row per month, dated on the last day with a return. */
function monthlyReturns(rows: ParsedRow[]): ParsedRow[] {
  const months = new Map<string, ParsedRow>();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const item = months.get(month);
    if (!item) {
      months.set(month, { ...row, description: `Interés neto ${MONTH_NAME[Number(month.slice(5)) - 1]} - Revolut Flexible Cash Funds` });
      continue;
    }
    item.amount = (cents(item.amount) + cents(row.amount)) / 100;
    item.sourceAmountEur = item.sourceAmountEur === undefined || row.sourceAmountEur === undefined ? undefined : (cents(item.sourceAmountEur) + cents(row.sourceAmountEur)) / 100;
    if (row.date > item.date) item.date = row.date;
  }
  return [...months.values()];
}
