const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createRateService({ cache, fetchImpl, catalog, sync = {} }) {
  const storage = { ratesCache: cache };
  const context = vm.createContext({
    Date,
    Error,
    Object,
    Promise,
    encodeURIComponent,
    setTimeout,
    clearTimeout,
    AbortController,
    fetch: fetchImpl,
    CurrencyCatalog: { CURRENCY_CODES: ["EUR", "USD", "PLN"] },
    CurrencyCatalogService: {
      async getCurrencies() {
        return catalog || { currencies: ["EUR", "USD", "PLN"].map((code) => ({ code })) };
      }
    },
    ExtensionAPI: {
      storage: {
        sync: { async get() { return sync; } },
        local: {
          async get() { return { ratesCache: storage.ratesCache }; },
          async set(value) { storage.ratesCache = value.ratesCache; }
        }
      }
    }
  });
  vm.runInContext(
    fs.readFileSync(path.resolve(__dirname, "../src/background/http.js"), "utf8"),
    context
  );
  vm.runInContext(
    fs.readFileSync(path.resolve(__dirname, "../src/background/catalog-snapshot.js"), "utf8"),
    context
  );
  vm.runInContext(
    fs.readFileSync(path.resolve(__dirname, "../src/background/rates.js"), "utf8"),
    context
  );
  return { service: context.CurrencyRateService, storage };
}

test("parses Frankfurter v2 rate arrays", () => {
  const { service } = createRateService({ cache: null, fetchImpl: async () => ({ ok: true }) });
  const parsed = service.parseRatesResponse([
    { date: "2026-07-09", base: "EUR", quote: "USD", rate: 1.17 },
    { date: "2026-07-09", base: "EUR", quote: "PLN", rate: 4.25 }
  ]);
  assert.deepEqual(JSON.parse(JSON.stringify(parsed)), {
    rates: { USD: 1.17, PLN: 4.25 },
    date: "2026-07-09"
  });
});

function cacheFromDaysAgo(days) {
  return {
    version: 3,
    bases: {
      EUR: {
        fetchedAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString(),
        rateDate: "2026-07-07",
        rates: { EUR: 1, USD: 1.1, PLN: 4.2 }
      }
    }
  };
}

test("uses recent stale rates with an age warning when the provider is unavailable", async () => {
  const cache = {
    ...cacheFromDaysAgo(3)
  };
  const { service } = createRateService({
    cache,
    fetchImpl: async () => ({ ok: false, status: 503 })
  });
  const result = await service.getRates("EUR");
  assert.equal(result.ok, true);
  assert.equal(result.stale, true);
  assert.equal(result.provider, "Frankfurter");
  assert.match(result.warning, /3 days old/);
  // Pages word the warning in their own language from the key and the age.
  assert.equal(result.warningKey, "rate.warnRefreshing");
  assert.ok(Math.abs(result.warningParams.ageMs - 3 * 24 * 60 * 60 * 1000) < 60 * 1000);
  assert.equal(result.cacheAgeMs, result.warningParams.ageMs);
  assert.equal(Object.hasOwn(result, "cacheAgeLabel"), false, "no English age reaches the pages");
  assert.equal(result.rates.USD, 1.1);
});

// A fresh install fetches its first rates against the built-in currency list. Once
// the provider's catalog arrives the signature differs, and those minutes-old rates
// were served as stale, with a "cached rates … while fresh rates load" warning.
test("refetches young rates saved under another catalog instead of calling them stale", async () => {
  let fetches = 0;
  const { service } = createRateService({
    cache: cacheFromDaysAgo(10 / (24 * 60)),
    fetchImpl: async () => {
      fetches += 1;
      return {
        ok: true,
        status: 200,
        json: async () => [
          { date: "2026-07-08", base: "EUR", quote: "USD", rate: 1.2 },
          { date: "2026-07-08", base: "EUR", quote: "PLN", rate: 4.3 }
        ]
      };
    }
  });
  const result = await service.getRates("EUR");
  assert.equal(fetches, 1);
  assert.equal(result.ok, true);
  assert.equal(result.stale, false);
  assert.equal(result.warning, undefined);
  assert.equal(result.rates.USD, 1.2);
});

test("falls back to young rates from another catalog when the refetch fails", async () => {
  const { service } = createRateService({
    cache: cacheFromDaysAgo(10 / (24 * 60)),
    fetchImpl: async () => ({ ok: false, status: 503 })
  });
  const result = await service.getRates("EUR");
  assert.equal(result.ok, true);
  assert.equal(result.stale, true);
  assert.equal(result.warningKey, "rate.warnLiveUnavailable");
  assert.equal(result.rates.USD, 1.1);
});

test("refuses cached rates older than seven days", async () => {
  const { service } = createRateService({
    cache: cacheFromDaysAgo(8),
    fetchImpl: async () => ({ ok: false, status: 503 })
  });
  const result = await service.getRates("EUR");
  assert.equal(result.ok, false);
  assert.match(result.error, /Refusing to use rates older than 7 days/);
  assert.equal(result.errorKey, "rate.errorTooOld");
  assert.ok(result.errorParams.ageMs > 7 * 24 * 60 * 60 * 1000);
});

test("aborts a rate request after its timeout", async () => {
  const { service } = createRateService({
    cache: null,
    fetchImpl: (_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("request aborted")), { once: true });
    })
  });
  await assert.rejects(service.fetchWithTimeout("https://example.test", 10), /request aborted/);
});

test("the request limit also ends an answer whose body stalls", async () => {
  const context = vm.createContext({
    setTimeout,
    clearTimeout,
    AbortController,
    // The headers arrive; the body never does, until the request is aborted.
    fetch: async (_url, { signal }) => ({
      ok: true,
      json: () => new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("aborted")));
      })
    })
  });
  vm.runInContext(
    fs.readFileSync(path.resolve(__dirname, "../src/background/http.js"), "utf8"),
    context
  );
  const response = await context.CurrencyHttp.fetchWithTimeout("https://rates.example", 20);
  await assert.rejects(response.json(), /aborted/);
});

test("rates dated in the future are fetched again, since the clock was set back", async () => {
  const answer = [
    { date: "2026-07-08", base: "EUR", quote: "USD", rate: 1.2 },
    { date: "2026-07-08", base: "EUR", quote: "PLN", rate: 4.3 }
  ];
  let fetches = 0;
  const online = createRateService({
    cache: null,
    fetchImpl: async () => {
      fetches += 1;
      return { ok: true, status: 200, json: async () => answer };
    }
  });
  await online.service.getRates("EUR");
  await online.service.getRates("EUR");
  assert.equal(fetches, 1);
  const entry = online.storage.ratesCache.bases.EUR;
  entry.fetchedAt = new Date(Date.now() + 400 * 24 * 60 * 60 * 1000).toISOString();
  const fresh = await online.service.getRates("EUR");
  assert.equal(fetches, 2);
  assert.equal(fresh.stale, false);
  assert.ok(Date.parse(online.storage.ratesCache.bases.EUR.fetchedAt) <= Date.now());
});

test("a saved currency outside the built-in list gets its rates while the provider's list is missing", async () => {
  const urls = [];
  const { service } = createRateService({
    cache: null,
    sync: { fromCurrency: "AUTO", toCurrency: "ISK" },
    catalog: { builtIn: true, currencies: ["EUR", "USD"].map((code) => ({ code })) },
    fetchImpl: async (url) => {
      urls.push(url);
      return { ok: true, status: 200, json: async () => [
        { base: "USD", quote: "EUR", rate: 0.9 }, { base: "USD", quote: "ISK", rate: 126 }
      ] };
    }
  });
  assert.equal((await service.getRates("USD")).rates.ISK, 126);
  assert.match(urls[0], /quotes=EUR,ISK/);
  assert.equal((await service.getRates("ISK")).ok, true, "as the source too");
});

test("rates that lack a currency they had before are asked for again after an hour", async () => {
  let complete = false;
  let fetches = 0;
  const cache = cacheFromDaysAgo(1);
  cache.bases.EUR.catalogSignature = "EUR,USD,PLN";
  const { service, storage } = createRateService({
    cache,
    fetchImpl: async () => {
      fetches += 1;
      return { ok: true, status: 200, json: async () => [
        { base: "EUR", quote: "USD", rate: 1.2 }, ...(complete ? [{ base: "EUR", quote: "PLN", rate: 4.3 }] : [])
      ] };
    }
  });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  await service.getRates("EUR");
  await settle();
  assert.equal((await service.getRates("EUR")).rates.PLN, undefined);
  assert.equal(fetches, 1);
  complete = true;
  storage.ratesCache.bases.EUR.fetchedAt = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  assert.equal((await service.getRates("EUR")).rates.PLN, 4.3);
  assert.equal(fetches, 2);
});
