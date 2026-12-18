const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const settingsContext = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.resolve(__dirname, "../../src/shared/settings.js"), "utf8"),
  settingsContext,
  { filename: "src/shared/settings.js" }
);
const DEFAULT_SETTINGS = Object.freeze(
  JSON.parse(JSON.stringify(settingsContext.CurrencySettings.DEFAULTS))
);

const RATE_DATE = "2026-07-10";

// Ordered by code, because that is the only order the extension ever stores: the
// catalog is written through sanitizeCurrencyResponse, which sorts. Seeding it
// unsorted made every cached rate read as stale, since the rate cache's
// catalogSignature is the same list joined — so the fixture silently exercised
// the stale-rate path instead of the fresh one.
const PROVIDER_CURRENCIES = Object.freeze([
  Object.freeze({
    code: "AFN",
    name: "Afghan Afghani",
    symbol: "؋",
    startDate: "1999-01-01",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "AZN",
    name: "Azerbaijani Manat",
    symbol: "₼",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "CHF",
    name: "Swiss Franc",
    symbol: "CHF",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "EUR",
    name: "Euro",
    symbol: "€",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "KRW",
    name: "South Korean Won",
    symbol: "₩",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "PLN",
    name: "Polish Zloty",
    symbol: "PLN",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "TRY",
    name: "Turkish Lira",
    symbol: "₺",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  }),
  Object.freeze({
    code: "USD",
    name: "United States Dollar",
    symbol: "$",
    startDate: "1999-01-04",
    endDate: RATE_DATE
  })
]);

// Round rates, so a fixture price converts to a value a reader can check by eye.
const RATES_BY_BASE = Object.freeze({
  USD: Object.freeze({ USD: 1, EUR: 0.9, CHF: 0.8 }),
  CHF: Object.freeze({ CHF: 1, EUR: 1.08 }),
  PLN: Object.freeze({ PLN: 1, EUR: 0.235 }),
  AZN: Object.freeze({ AZN: 1, EUR: 0.5 }),
  TRY: Object.freeze({ TRY: 1, EUR: 0.02 }),
  KRW: Object.freeze({ KRW: 1, EUR: 0.0005 })
});

function createSeededExtensionState({
  now = new Date().toISOString(),
  settings = {},
  local = {},
  currencies = PROVIDER_CURRENCIES,
  ratesByBase = RATES_BY_BASE,
  rateDate = RATE_DATE
} = {}) {
  const catalogSignature = currencies.map((currency) => currency.code).join(",");
  return {
    sync: {
      ...DEFAULT_SETTINGS,
      ...settings
    },
    local: {
      providerCurrencyCatalog: {
        version: 1,
        fetchedAt: now,
        currenciesOnly: true,
        currencies: currencies.map((currency) => ({ ...currency }))
      },
      ratesCache: {
        version: 3,
        bases: Object.fromEntries(Object.entries(ratesByBase).map(([base, rates]) => [
          base,
          {
            fetchedAt: now,
            rateDate,
            catalogSignature,
            rates: { ...rates }
          }
        ]))
      },
      ...local
    }
  };
}

module.exports = {
  DEFAULT_SETTINGS,
  PROVIDER_CURRENCIES,
  RATES_BY_BASE,
  RATE_DATE,
  createSeededExtensionState
};
