// Starting catalog of entities, accounts and categories. The seed script
// upserts these by slug, so editing this file and re-seeding is safe.

// Earlier shared transactions remain in history, but do not carry into settlements.
export const MONI_SETTLEMENT_START = "2026-10-01";

// Payments between Marco and Moni that settle the balance without belonging to any shared space.
export const MONI_PAYMENTS = "moni-balance-general";

type EntitySeed = {
  slug: string;
  name: string;
  kind: "personal" | "business" | "household" | "property" | "investment" | "custody" | "payable";
  marcoShare?: string;
  currency?: string;
  sharedWithMoni?: boolean;
  shortcut: string;
};

export const ENTITIES: EntitySeed[] = [
  { slug: "personal", name: "Personal", kind: "personal", shortcut: "p" },
  { slug: "coaching", name: "Coaching", kind: "business", shortcut: "c" },
  { slug: "bora", name: "Bora Vida", kind: "business", shortcut: "b" },
  { slug: "adventure", name: "Adventure Planning", kind: "business", shortcut: "a" },
  { slug: "hogar-europa", name: "Vida Europa", kind: "household", marcoShare: "0.5", currency: "EUR", sharedWithMoni: true, shortcut: "e" },
  { slug: "hogar-cabarete", name: "Vida Cabarete", kind: "household", marcoShare: "0.5", sharedWithMoni: true, shortcut: "k" },
  { slug: "hogar-brasil", name: "Vida Brasil", kind: "household", marcoShare: "0.5", sharedWithMoni: true, shortcut: "r" },
  { slug: "la-mariposa", name: "La Mariposa", kind: "property", marcoShare: "0.5", sharedWithMoni: true, shortcut: "m" },
  { slug: "marquis", name: "Marquis Panamá", kind: "property", marcoShare: "0.33", shortcut: "q" },
  { slug: "inversiones", name: "Inversiones", kind: "investment", shortcut: "i" },
  // Dad's USD/EUR that Marco manages; reported quarterly and paid out to him.
  { slug: "papa", name: "Papá (custodia)", kind: "custody", shortcut: "d" },
  { slug: "moni-clientes", name: "Clientes de Moni", kind: "payable", sharedWithMoni: true, shortcut: "n" },
  { slug: MONI_PAYMENTS, name: "Pagos con Moni", kind: "payable", sharedWithMoni: true, shortcut: "g" },
];

type AccountSeed = {
  slug: string;
  name: string;
  institution: string;
  currency: string;
  kind: "bank" | "savings" | "broker" | "cash" | "crypto";
  defaultEntity: string | null;
  hint?: string;
  active?: boolean;
};

const REVOLUT_HINT =
  "Cuenta de uso mixto: movimientos personales, compartidos, de coaching y Adventure Planning. Revisar quién corresponde a cada operación.";

export const ACCOUNTS: AccountSeed[] = [
  { slug: "revolut-eur", name: "Revolut EUR", institution: "Revolut", currency: "EUR", kind: "bank", defaultEntity: "personal", hint: REVOLUT_HINT },
  { slug: "revolut-usd", name: "Revolut USD", institution: "Revolut", currency: "USD", kind: "bank", defaultEntity: "personal", hint: REVOLUT_HINT },
  { slug: "revolut-zar", name: "Revolut ZAR", institution: "Revolut", currency: "ZAR", kind: "bank", defaultEntity: "personal", hint: REVOLUT_HINT, active: false },
  { slug: "revolut-ahorro-eur", name: "Revolut Ahorro EUR", institution: "Revolut", currency: "EUR", kind: "savings", defaultEntity: "inversiones" },
  { slug: "revolut-ahorro-usd", name: "Revolut Ahorro USD", institution: "Revolut", currency: "USD", kind: "savings", defaultEntity: "inversiones" },
  { slug: "revolut-pro", name: "Revolut Pro", institution: "Revolut", currency: "EUR", kind: "bank", defaultEntity: null, hint: "Cuenta mixta: cobros de coaching, clientes de Moni y fondos de Bora Vida; revisar cada operación." },
  { slug: "revolut-pro-usd", name: "Revolut Pro USD", institution: "Revolut", currency: "USD", kind: "bank", defaultEntity: null, hint: "Cuenta Pro en dólares: revisar la titularidad y el negocio de cada operación." },
  { slug: "brubank-ars", name: "Brubank ARS", institution: "Brubank", currency: "ARS", kind: "bank", defaultEntity: "coaching", hint: "Cobros de coaching de clientes de Argentina, impuestos y trainings del negocio, algunos pagos en Brasil." },
  { slug: "brubank-usd", name: "Brubank USD", institution: "Brubank", currency: "USD", kind: "bank", defaultEntity: "coaching", hint: "Cobros de coaching de clientes de Argentina en dólares." },
  { slug: "arq-ars", name: "ARQ ARS", institution: "ARQ", currency: "ARS", kind: "bank", defaultEntity: "personal", hint: "Cuenta en pesos de Garpa, con recargas y retiros entre cuentas propias y conversiones a dólares digitales." },
  // ARQ renamed this balance from USDc to USDs. Keep the historical accounting currency
  // so existing transactions, balances and transfers remain in the same account.
  { slug: "arq-usd", name: "ARQ USDs", institution: "ARQ", currency: "USDC", kind: "bank", defaultEntity: "coaching", hint: "Dólares digitales USDs, antes USDc: pagos de tarjeta, conversiones desde pesos y algunos pagos en Brasil." },
  { slug: "arq-ahorro-usdc", name: "ARQ Ahorro USDc", institution: "ARQ", currency: "USDC", kind: "savings", defaultEntity: "inversiones", hint: "Cuenta remunerada de ARQ; recibe y devuelve fondos de la cuenta de dólares digitales de ARQ." },
  { slug: "cocos-usd", name: "Cocos USD", institution: "Cocos", currency: "USD", kind: "broker", defaultEntity: "inversiones", hint: "Inversión. A veces se pagan cosas del coaching o de la vida en Brasil." },
  { slug: "cocos-ars", name: "Cocos ARS", institution: "Cocos", currency: "ARS", kind: "broker", defaultEntity: "inversiones", hint: "Inversión. A veces se pagan cosas del coaching o de la vida en Brasil." },
  { slug: "cocos-fci-dolares-plus", name: "Cocos Dólares Plus", institution: "Cocos", currency: "USD", kind: "savings", defaultEntity: "inversiones", hint: "Fondo común en dólares; las suscripciones y rescates son movimientos de capital." },
  { slug: "cocos-fci-ahorro-dolares", name: "Cocos Ahorro Dólares", institution: "Cocos", currency: "USD", kind: "savings", defaultEntity: "inversiones", hint: "Fondo común en dólares; separar capital rescatado del rendimiento realizado." },
  { slug: "wise-usd", name: "Wise Main USD", institution: "Wise", currency: "USD", kind: "bank", defaultEntity: "inversiones", hint: "Cuenta con fondos de más de una persona: revisar la titularidad de los movimientos y rendimientos." },
  { slug: "wise-ahorro-usd", name: "Wise Savings USD", institution: "Wise", currency: "USD", kind: "savings", defaultEntity: "inversiones", hint: "Fondo de ahorro; revisar titularidad, rendimientos y comisiones." },
  { slug: "wise-eur", name: "Wise EUR", institution: "Wise", currency: "EUR", kind: "savings", defaultEntity: "inversiones" },
  { slug: "cgd-eur", name: "CGD EUR", institution: "CGD", currency: "EUR", kind: "bank", defaultEntity: "personal", active: false, hint: "Cuenta propia cerrada a finales de septiembre de 2026; transferencias históricas pendientes de conciliar." },
  { slug: "bunq-eur", name: "Bunq Ahorro EUR", institution: "Bunq", currency: "EUR", kind: "savings", defaultEntity: "inversiones", hint: "Cuenta remunerada con fondos de más de una persona; revisar titularidad e intereses." },
  { slug: "bunq-corriente-eur", name: "Bunq Movimientos EUR", institution: "Bunq", currency: "EUR", kind: "bank", defaultEntity: "personal", hint: "Cuenta en euros usada para recibir fondos y moverlos a Bunq Ahorro." },
  { slug: "cash-usd", name: "Efectivo USD", institution: "Efectivo", currency: "USD", kind: "cash", defaultEntity: "hogar-cabarete", hint: "Entra de los negocios; se gasta mayormente en Cabarete o se le paga a mi papá intereses de los negocios." },
  { slug: "cash-eur", name: "Efectivo EUR", institution: "Efectivo", currency: "EUR", kind: "cash", defaultEntity: "hogar-europa" },
  { slug: "cash-dop", name: "Efectivo DOP", institution: "Efectivo", currency: "DOP", kind: "cash", defaultEntity: null, hint: "Pesos dominicanos en efectivo; el alquiler de La Mariposa de octubre de 2026 se cobró así." },
  { slug: "santa-cruz-usd", name: "Banco Santa Cruz USD", institution: "Banco Santa Cruz", currency: "USD", kind: "bank", defaultEntity: null, hint: "Banco en República Dominicana, abierto en noviembre de 2026; recibió el alquiler de La Mariposa." },
  { slug: "santa-cruz-dop", name: "Banco Santa Cruz DOP", institution: "Banco Santa Cruz", currency: "DOP", kind: "bank", defaultEntity: null, hint: "Banco en República Dominicana, abierto en diciembre de 2026 con efectivo en euros cambiado." },
  { slug: "binance", name: "Binance", institution: "Binance", currency: "USDT", kind: "crypto", defaultEntity: "inversiones" },
  { slug: "crypto-com", name: "Crypto.com", institution: "Crypto.com", currency: "USDT", kind: "crypto", defaultEntity: "inversiones" },
  { slug: "ibkr", name: "IBKR", institution: "Interactive Brokers", currency: "EUR", kind: "broker", defaultEntity: "inversiones" },
  // Moved to ARQ in 2026; kept for history only.
  { slug: "usdt", name: "USDT", institution: "Crypto", currency: "USDT", kind: "crypto", defaultEntity: "personal", active: false },
];

export const CATEGORIES: Record<string, string[]> = {
  personal: ["Supermercado", "Restaurantes", "Transporte", "Vuelos", "Parapente", "Viajes", "Actividades", "Salud", "Ropa", "Suscripciones", "Educación", "Regalos", "Impuestos", "Otros"],
  business: ["Cobro cliente", "Retiro", "Ads", "Software", "Trainings", "Monotributo", "Comisiones", "Intereses a papá", "Otros"],
  // "Vuelos" stays apart from "Transporte": household flights count as Marco's personal spending, not living cost.
  // "Tricount" holds lump estimates imported from Tricount until they are split.
  household: ["Alojamiento", "Supermercado", "Restaurantes", "Transporte", "Vuelos", "Parapente", "Casa y servicios", "Actividades", "Tricount", "Otros"],
  property: ["Aporte", "Distribución", "Mantenimiento", "Impuestos", "Otros"],
  investment: ["Intereses", "Rendimiento", "Comisiones"],
  custody: ["Intereses", "Intereses Ibiza", "Panamá", "Pago a papá", "Otros"],
  payable: ["Cobro cliente", "Otros"],
};

// Rules known up front; everything else is learned from confirmations.
export const SEED_RULES: { pattern: string; entity?: string; category?: string; direction?: "in" | "out"; kind?: "transfer" }[] = [
  { pattern: "exchanged to", kind: "transfer" },
  { pattern: "exchanged from", kind: "transfer" },
  { pattern: "monotributo", entity: "coaching", category: "Monotributo", direction: "out" },
  { pattern: "arca", entity: "coaching", category: "Monotributo", direction: "out" },
  { pattern: "afip", entity: "coaching", category: "Monotributo", direction: "out" },
  { pattern: "facebk", entity: "coaching", category: "Ads", direction: "out" },
  { pattern: "meta ads", entity: "coaching", category: "Ads", direction: "out" },
  { pattern: "google ads", entity: "coaching", category: "Ads", direction: "out" },
];

// Dad's balances on 2026-01-01, from his quarterly sheet.
export const CUSTODY_OPENING = [
  { description: "Saldo inicial papá: banco USD", amount: "46859", currency: "USD" },
  { description: "Saldo inicial papá: efectivo USD", amount: "30405", currency: "USD" },
  { description: "Saldo inicial papá: banco EUR", amount: "25000", currency: "EUR" },
];
