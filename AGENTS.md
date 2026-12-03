# AGENTS.md — handoff for coding agents

Read this first. It is the source of truth for product decisions; `web/README.md` covers commands.
Talk to Marco (the owner) in Spanish (rioplatense, "vos"). Code, comments and commits in English.

## Precision first

This app holds real money between Marco, Moni and Marco's father. A wrong sign, a duplicated row, a guessed rate or a
balance moved to the wrong side costs one of them money. Work like an accountant:
- Never guess an amount, date, rate, owner or split. If the data does not say it, ask Marco and state what you assumed.
- Before writing to production: print the DB host, dry-run, and compare `sharedReport().totals`, `monthlySummary`,
  custody balances and the affected account balances before and after. Report every number that changed and why.
- Reconcile against an independent figure (statement closing balance, Tricount total, a valuation) whenever one exists,
  and say so when none does.
- Charts and totals must come from the same functions as the numbers shown next to them; check a few points by hand.
- Data created directly in the database (accounts, entities) must also be added to `web/lib/catalog.ts`.
- When in doubt, stop and ask. A slower correct answer is always better than a fast wrong one.

## What this repo is

Personal finance app for Marco Nigris. Two apps live here:

| Path | What | Status |
|---|---|---|
| repo root (`*.py`, `pages/`, `services/`) | **v1**: Streamlit + Google Sheets. Production at chettiexpenses.streamlit.app | Legacy. Do not modify or delete; it keeps running until v2 has the data. Root has uncommitted local edits (`config/constants.py`, Private Dashboard) that belong to Marco: leave them alone. |
| `web/` | **v2**: Next.js 16 + Postgres (Drizzle) on Vercel | Active. All new work goes here. |

`.streamlit/secrets.toml` and any credentials must never be committed or printed (there was a past leak).

## Product model (decided with Marco — do not re-litigate)

**Marco is the center.** The app answers: what reaches Marco's pocket, what he consumes, where his money sits.
It does NOT measure business profitability (each business has its own accounting).

- **Account** = where money sits (Revolut EUR, Brubank ARS, Efectivo USD…).
- **Entity** = who it belongs to. Kinds:
  - `personal` — Marco.
  - `business` — Coaching, Bora Vida, Adventure Planning. Only flows between the business and Marco count.
    "What a business gave me" = money that reached Marco (cash from Bora, client payments for Coaching,
    transfers from Adventure Planning) minus business costs Marco paid (ads, monotributo).
    Coaching runs through Marco's personal accounts: every client payment is Coaching income to Marco (option A).
    Bora and Adventure Planning have their own accounts, outside the app.
  - `household` — Vida Europa / Vida Cabarete / Vida Brasil, shared 50/50 with Moni (partner). Marco's
    consumption is 50% of everything spent there, whoever paid. `paid_by` records who paid; settlement = paid − 50%.
  - `property` — La Mariposa (50% with Moni, 120k USD capital total), Marquis Panamá (33% with Marco's dad,
    157k USD capital total). Contributions are capital, not spending; distributions are income.
  - `investment` — interest and returns (Wise, Bunq, Revolut savings, Cocos, IBKR, Binance, Crypto.com).
  - `custody` — "Papá (custodia)": money Marco manages for his father. It sits in Marco's accounts but is NOT his;
    excluded from income, spending and net worth. Opening balances 2026-01-01 are seeded
    (bank USD 46,859 · cash USD 30,405 · bank EUR 25,000). Dad's own sheet says 77,274 USD total vs 77,264 here — unresolved.
- **Transaction**: signed amount in its original currency, plus `amount_usd` / `amount_eur` at that day's rate.
  ARS → USD uses the **MEP** rate (ArgentinaDatos "bolsa"); EUR via Frankfurter. USDT and USDC = USD.
  `kind`: `normal` | `transfer` (between Marco's own accounts; ignored in reports) | `settlement` | `opening` |
  `excluded` (kept for account history, excluded from reports) | `receivable` (advances and repayments, excluded
  from income/consumption and shown as an amount to reconcile).
  `status`: `pending` → `suggested` → `confirmed`. Reports only use confirmed.
- Reporting: overall picture in USD, plus a native EUR view (Marco lives part of the year in Europe).
  Headline = average monthly (last 12 months) income reaching Marco − his consumption.

Catalog of entities, accounts, categories and starter rules: `web/lib/catalog.ts` (seed upserts by slug).
Account hints there describe how Marco uses each account; keep them accurate, they feed the AI prompt.
Coaching expenses for Sole and Udemy use the `Trainings` category, not `Suscripciones`.

## Month-end workflow the app is built around

1. Import statements (CSV in the web app; PDFs locally via Codex).
2. Auto-classification: transfer pairing → learned rules → account default (low confidence).
3. Optional AI pass on low-confidence rows: `npm run codex:classify` (local, see below).
4. Review inbox `/revisar`: keyboard (`j`/`k`, entity letter, `t` transfer, Enter confirm). Correcting a row can save a rule.
5. Dashboard `/`.

## AI policy

Marco wants AI to run on his **ChatGPT plan via the Codex CLI**, not on any paid API (no Anthropic/OpenAI API keys).
The deployed app therefore has no AI. `web/scripts/codex.ts` shells out to `codex exec --output-schema … -o …`
(binary on PATH or `/Applications/Codex.app/Contents/Resources/codex-cli/bin/codex`, already logged in with ChatGPT).
Scripts load `web/.env`, overridden by `web/.env.prod` if present (put the Neon `DATABASE_URL` there to work on production).

## Code map (`web/`)

- `lib/db/schema.ts` — Drizzle schema. Migrations in `drizzle/` (generate with `npm run db:generate`, never edit applied ones).
- `lib/import/csv.ts` — CSV parser (Revolut, Wise, generic; handles `1.234,56` and DD/MM/YYYY).
- `lib/import/pipeline.ts` — `importStatement` (CSV) / `importRows`: routes multi-currency rows to sibling accounts of the same institution, dedupes using transaction details and bank references when available, converts FX, then `classifyPending`.
- `lib/classify.ts` — transfer pairing, rule matching, account fallback, and `refineWithAi(ask)` (AI injected).
- `lib/fx.ts` — rate fetching/caching in `fx_rates`.
- `lib/reports.ts` — the Marco-centric math for the dashboard. Read its doc comment before changing numbers.
- `auth.ts`, `proxy.ts`, `lib/auth.ts`, `lib/password.ts` — Auth.js Credentials (email + password, scrypt). Only rows in `users` can sign in.
  `requireOwner()` guards Marco's pages and actions; Moni (`role = partner`) has her own views under `/compartido` (balance, quick entry, CSV import) guarded by `requirePartner()`.
  Locally sign-in is skipped unless `AUTH_IN_DEV=1`.
- `app/compartido/importar` — Moni's CSV import is a persistent inbox (`partner_import_rows`): uploads add rows as `pending` (deduped against saved `partner_expenses` by the same key), saving moves them to `partner_expenses`, discarded rows stay so re-imports don't resurrect them.
- `lib/wealth.ts` / `app/patrimonio` — accounts and net-worth bubbles show only Marco's money. Dad's bank custody is placed per account with a `valuations` row that has both `account_id` and the `papa` entity (Bunq Ahorro EUR, Wise Main USD, Wise Savings USD as of 2026-11-02) and is subtracted from that account. Bubbles only subtract the cash Marco owes dad and any custody not placed in an account. When new custody interest or movements are recorded, update those placement rows or an "sin ubicar" amount appears. EUR stays in EUR; every other currency is converted to USD.
- `app/` — pages: `/` dashboard, `/revisar` inbox, `/importar` upload, `/login`. Server actions in `app/actions.ts`.
- `web/AGENTS.md` — Next.js note: this is Next 16 (Cache Components on, `proxy.ts` instead of middleware).
  Read `node_modules/next/dist/docs/` before using Next APIs. Data reads need `await connection()` inside a `<Suspense>`.

## Environments

- **Local**: Homebrew Postgres 16, database `finanzas` (`DATABASE_URL=postgres://marconigris@localhost:5432/finanzas`). `.claude/launch.json` has `web` (port 3100, no login) and `web-auth` (3101, login enforced).
- **Production**: Vercel project `chetti-finances` (root directory `web`, branch `master`), Neon Postgres via the Vercel integration (env var prefix `DATABASE` → `DATABASE_URL`).
  `vercel-build` runs `drizzle-kit migrate` + idempotent seed + `next build`. Required env: `DATABASE_URL`, `AUTH_SECRET`.
- Always check which database a script points at before writing (`set-password` prints the host). A past bug had staging writing to production.

## Status (updated 2026-12-02; history below)

Done: schema, seed, CSV import, transfer/rule/account classification, Codex scripts (tested on Marco's plan), review inbox, dashboard (USD/EUR), email+password auth, production deploy, Marco's login. Neon is connected in Vercel; `web/.env.prod` points local scripts at Neon. Moni's password is still pending; never ask for or handle either password.

Current backfill: shared Europe expenses through 2026-08-08 are already in Tricount; identify shared Europe expenses from 2026-08-09 through September for Tricount "Tarifa 2026". Marco now wants the complete shared history recorded in v2, including earlier transactions, while any settlement balance with Moni starts at zero on 2026-10-01 and only includes movements from that date onward. Brubank August–October (54 rows) is imported and confirmed in production: 16/15/23 rows by month. The nine opaque October USD "Débito en Cuenta" rows are PIX spending in Vida Brasil, category `Otros`, paid by Marco and shared 50/50 with Moni. AGILPAGOS transfers went to Cocos. Brubank CSV imports now use bank references to distinguish same-day identical debits.

Marco subsequently requested Brubank January–July too: all 113 statement rows are imported and confirmed in production. Marco classified the February ARS 295.96 digital-services tax as Coaching / Ads. Starlink February–April was already in Tricount and is `excluded` (including its reversal); a January payment from Marianela relates to 2025 and is also excluded. May–July Starlink payments were advances for Ale: Marco says they were repaid; they are `receivable`, category `Ale`, until the incoming Revolut/Wise payments can be matched. PREX transfers are excluded from income and consumption; a separate USD 12.19 Coaching/Ads expense is inferred from the net amount, dated on the May reimbursement because the actual ad date is unknown. v1 may overlap the January–March Brubank imports: prevent duplicates when migrating it.

ARQ May–October: 77 statement rows (35 ARS and 42 USDC) imported and confirmed. ARQ ARS is the Garpa account: nine movements were paired with Brubank; 25 ARS-to-USDC conversions were paired inside ARQ. The six monthly card settlements are Coaching/Ads as Marco confirmed; avoid double counting if detailed card transactions are imported later. Six October BRL payments are Vida Brasil / Otros, shared 50/50. The USDc 3 fee is Coaching / Comisiones. Marco's own historical USDT wallet had an opening 6,336.54 USDT on 2026-01-01; its inferred October 13 outflow is paired with the ARQ inflow. Three ARQ remunerated-account movements are transfers but their savings-side counterparts are still missing, as is the destination of the ARS 383,516.36 own-account withdrawal on October 13. The displayed statement transactions have small rounding differences versus the final balances: ARS 0.09 cumulatively and USDC 0.01; no adjustment was invented.

Wise EUR January–October 2026 has been imported and reviewed. Cross-account matching remains for later statements; no repayment of the previously recorded advance appeared in this statement. The production database contains the transaction details.

Wise USD Main January–October 2026 has been imported for review; it mixes Marco's money with his father's custody. Keep mixed interest and fees unconfirmed until ownership is allocated; the existing custody opening must be split rather than duplicated. Wise Savings is a separate account, but the provided CSV has no transactions. Marco wants historic shared transactions recorded, with the balance with Moni starting at zero on 2026-10-01; no settlement view exists yet.

Next, in order:
1. **Monthly imports.** November is complete for Revolut, Brubank and ARQ; Wise, Bunq (both accounts) and Cocos are still missing. Bunq Movimientos EUR and Revolut Pro USD are uploaded monthly even when nearly empty.
2. **Migrate v1 data** from Google Sheets (prod spreadsheet; staging id `1qv2AF8aF-Cq0pBtD9igCQP76Kj7vDq4yq06tCQZgcKg` is NOT prod). v1 schema: 17 columns (`Date, Amount, Type, Category, Description, Currency Amount, Currency, User, Marco Split %, Moni Split %, Account, Scope, Source, Import Batch ID, External ID, Reconciled, Match ID`); v1 split columns mean *who paid*, not who owes. Map v1 projects: Cabarete → Vida Cabarete, Hymerlife → archived (sold), Cash USD/EUR/USDT → accounts, Coaching/Bora Vida/Adventure Planning → entities. Find where v1 data stops (last seen ~2026-03-22, unverified).
3. Rules carry an optional split (`rules.marco_percent`): classification writes the allocations and a rule learned in Revisar stores the split chosen there. Shared flights use 50/50 rules (TAP, Gol).
4. **Moni's monthly view** (`/compartido`, "Tus gastos por mes") reads shared spaces only, so her half of Personal rows split with her (flights, paragliding) is missing there. The balance does include them.
5. Yield per investment account, sign-out, editing accounts/rules from the UI.

Decided 2026-12-01:
- The cash interest Marco pays his dad belongs to **Bora Vida** (`Intereses a papá`): 3% a year on the 10k dad lent, which Marco moved to himself but is dad's.
- Categories were simplified. Household: Alojamiento, Supermercado, Restaurantes, Transporte, Vuelos (kept apart: counts as Marco's personal spending), Casa y servicios, Actividades, Tricount (lump estimates until split), Otros. Personal gained Actividades (kites, courses). `Clientes`/`Ingresos` were merged into `Cobro cliente`/`Retiro`. Duplicate per-account rules were merged into global ones.
- Tarifa is part of the Europa stay; the separate Tarifa tab can go. Bunq Movimientos EUR and Revolut Pro USD stay active: Marco uploads them monthly.
- The two June `Alojamiento` rows (+928 EUR Europa, −928 EUR Brasil) move a lodging cost that was inside Tricount Europa to Brasil; keep them.

Tricount detail (2026-12-02, from Marco's screen recordings): the Moni-paid Tricount rows (account_id null, paid_by moni, before 2026-10-01) now match the groups "Tarifa 2026" and "Cabarete March April" month by month, with category breakdowns in `transaction_category_parts` and each item's name in `notes`. Marco-paid Tricount lines are not loaded: they are already in v2 from his statements and cash. These rows never affect the balance with Moni (pre-October); her balance comes from the 2026-10-01 openings (990.60 EUR Europa = final Tarifa 2026 balance including Oct 1–5; 1,563.29 USD Cabarete = final Cabarete March April balance). The Oct 1–5 Tarifa items are dated 2026-09-30 so they are not double counted. "Casa tarifa" (581.40 USD, 2026-04-03) is a Tarifa lodging deposit moved to Vida Europa; 382 EUR of it came back on 2026-07-10. Marco's own Tricount Tarifa lines are lumps of rows already in v2: "Gastos Marco 10-08 al 01-10" (3,033.90 EUR) is exactly the 41 Marco-paid EUR rows of 2026-08-10..09-30 in Vida Europa plus Personal rows split with Moni (it includes the 297 EUR TAP bag of 2026-09-28 and Christian's 850 EUR paragliding), and "Vuelos Brasil" (1,339 EUR, dated 10-01 in Tricount) is the 2026-07-10 Booking.com TAP ticket. Those are his only Tricount lines from October; his other October rows (the 96 EUR TAP bag, Brazil spending) are not in Tricount and count in the app. Moni's CSV rows "Uber · Pro" 11.98 (10-02) and "Netflix" 6.27 (10-06) duplicated her Tricount items "Uber Lisboa" and "Netflix oct" and are `excluded`. The Gol flight (726.04 USD, 2026-09-06) is not in Tricount and Moni had not paid her half: it is in the Vida Brasil opening (USD 363.02 owed by Moni). Before any new import overlapping 2026-10-01..05, compare against `tricount_tarifa` items listed in the notes of "Tricount Tarifa — gastos de Moni 1 al 5 de octubre".

La Mariposa rent (2026-12-03): October was 40,500 DOP cash in total (net of property costs on 850 USD; DOP valued at Marco's reference 60 per USD, stored in `fx_rates`), and Marco and Moni each took 20,250 DOP in hand: only Marco's half is recorded (cash DOP, allocation marco 100 %), with no balance effect. November was 500 USD that Marco kept and deposited in Banco Santa Cruz USD: La Mariposa income split 50/50, so he owes Moni 250. The money Marco holds is his in Patrimonio; Moni's half lives only in the balance with Moni. On 2026-12-03 Marco changed 75 EUR cash into 4,852.50 DOP (Santa Cruz DOP) and paid Moni 75 EUR cash (a payment, see conventions).

Open question for Marco: dad's 10-unit discrepancy above.

## Classification conventions (learned with Marco; apply them, and keep the Codex prompt in sync)

- **Personal vs shared.** A Personal expense without allocations is 100% Marco's and stays out of the balance with Moni. Anything bought or used by both (flights, baggage, a course) goes to **Personal with a 50/50 allocation**; the balance with Moni (`lib/shared-report.ts`) includes any normal row that has a non-zero `moni` allocation, shown as "Otros gastos repartidos". Shared spaces (Vida Europa/Cabarete/Brasil) default to 50/50 without allocations. Revisar offers the split for Personal (default "100 % mío") and shared spaces (default "Mitad cada uno").
- **Flights and their baggage/extra-bag fees** → Personal / `Vuelos`, 50/50 when both flew. `Booking.com` can be a flight (the 2026-07-10 TAP ticket to Brazil, 1,339 EUR) or lodging: check before categorizing.
- **Sport and leisure** (paragliding, kite courses and gear, padel) → Personal / `Actividades`, 50/50 when shared.
- **Refunds from third parties** after a group trip Marco paid in full → a positive `normal` row in the same space as the original expenses, with the same split. It is not a Moni settlement.
- **Payments between Marco and Moni** (either direction) → `kind = settlement` with the entity **"Pagos con Moni"** (`moni-balance-general`, `MONI_PAYMENTS`), never a shared space, no category, no split. It needs the account the money left or reached. Cash payments are entered in `/moni` ("Registrar pago en efectivo", cash accounts only); bank transfers are marked in Revisar ("⇄ Pago con Moni", key `g`) when the statement is imported, so they are never entered twice. Settlements are never learned as rules. Incoming transfers shown as "Revolut Bank UAB, Sucursal en España" hide the sender: ask Marco.
- **Balance with Moni is shown per currency** (`lib/moni-statement.ts`, `/moni`): the Tricount balance at 2026-10-01, then one line per month. Marco does not want it per space. The two Tricount openings are named "Saldo Tricount al 01/10 — …" (that prefix is how they are recognised); the other 2026-10-01 openings are September items Marco chose on 2026-11-02 to keep out of Tricount and put in the app (Gol flight, Brazil lodging, Cocos, Moni's half of the September Cabarete rent) and show as "Septiembre, fuera de Tricount". They are not in Tricount: never remove them as duplicates.
- **Before October 2026**: rows never change the balance with Moni (`MONI_SETTLEMENT_START`); her balance comes from the 2026-10-01 openings. Date pre-October Tricount items on 2026-09-30 at the latest.
- **Data fixes in production**: dry-run first, compute `sharedReport().totals` and `monthlySummary` before and after, and report any change. Never rename imported descriptions (Revolut dedupe keys include them); add context in `notes`.
- **Known merchants and words**: Tarifa box = their storage in Europe (Casa y servicios). Boxer = Marco's clothing (Ropa). Mapfre in Cabarete = car insurance (Transporte). "Prestati a chetto" = a loan from Moni to Marco, not an expense. Revolut fund returns arrive as one row per month.

## Conventions

- Keep the v2 UI compact, Spanish copy, dark-blue gradient "hero" style (`globals.css` tokens). No explanatory filler text.
- Run `npx tsc --noEmit -p .`, `npx eslint .` and `npx next build` (with any `AUTH_SECRET`) in `web/` before committing.
- Commit only `web/` and docs unless Marco asks otherwise; never commit `.env*` (except `.env.example`).
