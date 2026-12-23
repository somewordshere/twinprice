(function initializeProviderCurrencyCatalog(global) {
  const CACHE_KEY = "providerCurrencyCatalog";
  const CACHE_VERSION = 1;
  const FRESH_FOR_MS = 24 * 60 * 60 * 1000;
  const FETCH_TIMEOUT_MS = 5000;
  const CATALOG_URL = "https://api.frankfurter.dev/v2/currencies";
  let pendingRequest = null;

  async function getCurrencies({ forceRefresh = false } = {}) {
    if (pendingRequest) return pendingRequest;
    pendingRequest = loadCurrencies(forceRefresh).finally(() => {
      pendingRequest = null;
    });
    return pendingRequest;
  }

  async function getCachedCurrencies() {
    const stored = await ExtensionAPI.storage.local.get(CACHE_KEY);
    const cache = stored[CACHE_KEY];
    if (isUsableCache(cache)) {
      return buildResult(cache.currencies, true, !isFresh(cache));
    }
    return buildFallbackResult(
      "Using the built-in currency list while the provider catalog refreshes.", "popup.catalogBuiltIn");
  }

  async function loadCurrencies(forceRefresh) {
    const stored = await ExtensionAPI.storage.local.get(CACHE_KEY);
    const cache = stored[CACHE_KEY];
    if (!forceRefresh && isFresh(cache)) return buildResult(cache.currencies, true, false);

    try {
      const response = await CurrencyHttp.fetchWithTimeout(CATALOG_URL, FETCH_TIMEOUT_MS);
      if (!response.ok) throw new Error(`Could not refresh currencies (${response.status}).`);
      const currencies = sanitizeCurrencyResponse(await response.json());
      if (currencies.length < 2) throw new Error("The currency provider returned no usable catalog.");
      await ExtensionAPI.storage.local.set({
        [CACHE_KEY]: {
          version: CACHE_VERSION,
          fetchedAt: new Date().toISOString(),
          currenciesOnly: true,
          currencies
        }
      });
      return buildResult(currencies, false, false);
    } catch (error) {
      const warning = error instanceof Error ? error.message : "Could not refresh currencies.";
      if (isUsableCache(cache)) return buildResult(cache.currencies, true, true, warning, "popup.catalogRefreshFailed");
      return buildFallbackResult(warning, "popup.catalogRefreshFailed");
    }
  }

  // builtIn: these are only the currencies Twinprice knows how to read. The provider has
  // more, so one missing here is not known to be unsupported.
  function buildFallbackResult(warning, warningKey) {
    return { ...buildResult(buildFallbackCurrencies(), true, true, warning, warningKey), builtIn: true };
  }

  function sanitizeCurrencyResponse(value) {
    if (!Array.isArray(value)) return [];
    const currencies = new Map();
    for (const item of value) {
      const code = String(item?.iso_code || "").trim().toUpperCase();
      if (!/^[A-Z]{3}$/.test(code)) continue;
      // The provider also lists crypto coins (BTC, ETH, SOL) and metals (XAU, XAG),
      // marked type "crypto" and "metal". Twinprice converts between currencies only.
      // An entry without a type is kept: older answers had none.
      if (typeof item.type === "string" && item.type !== "currency") continue;
      currencies.set(code, {
        code,
        name: String(item.name || code).trim() || code,
        symbol: typeof item.symbol === "string" && item.symbol.trim() ? item.symbol.trim() : null,
        startDate: typeof item.start_date === "string" ? item.start_date : null,
        endDate: typeof item.end_date === "string" ? item.end_date : null
      });
    }
    return [...currencies.values()].sort((a, b) => a.code.localeCompare(b.code));
  }

  function buildFallbackCurrencies() {
    let displayNames;
    try {
      displayNames = new Intl.DisplayNames(["en"], { type: "currency" });
    } catch (_error) {
      displayNames = null;
    }
    return CurrencyCatalog.CURRENCY_CODES.map((code) => ({
      code,
      name: displayNames?.of(code) || code,
      symbol: CurrencyCatalog.CURRENCY_META[code]?.symbols?.[0] || null,
      startDate: null,
      endDate: null
    }));
  }

  function isUsableCache(cache) {
    return cache?.version === CACHE_VERSION && Array.isArray(cache.currencies) && cache.currencies.length > 1;
  }

  // A list saved before crypto and metals were left out is fetched again at once. It
  // is still used meanwhile, and if that fails: thrown away, a setting outside the
  // built-in list could be reset while offline.
  function isFresh(cache) {
    if (!isUsableCache(cache) || cache.currenciesOnly !== true) return false;
    return CurrencyHttp.ageOf(cache.fetchedAt) < FRESH_FOR_MS;
  }

  function buildResult(currencies, cached, stale, warning = null, warningKey = null) {
    const result = { ok: true, currencies, cached, stale, warning };
    return warningKey ? { ...result, warningKey } : result;
  }

  global.CurrencyCatalogService = Object.freeze({
    getCurrencies,
    getCachedCurrencies,
    fetchWithTimeout: CurrencyHttp.fetchWithTimeout
  });
})(globalThis);
