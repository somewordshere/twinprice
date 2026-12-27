(function initializeRateService(global) {
  const CACHE_KEY = "ratesCache";
  const CACHE_VERSION = 3;
  const FRESH_FOR_MS = 18 * 60 * 60 * 1000;
  // Rates without a currency that the ones before them had.
  const INCOMPLETE_FRESH_FOR_MS = 60 * 60 * 1000;
  const WARN_STALE_AFTER_MS = 48 * 60 * 60 * 1000;
  const MAX_STALE_AGE_MS = 7 * 24 * 60 * 60 * 1000;
  const FETCH_TIMEOUT_MS = 5000;
  const RATE_PROVIDER = "Frankfurter";
  let cacheWriteQueue = Promise.resolve();
  const pendingRequests = new Map();
  const backgroundRefreshes = new Map();

  async function getRates(baseCurrency) {
    const supportedCodes = await readSupportedCodes(baseCurrency);
    if (!supportedCodes.includes(baseCurrency)) {
      return { ok: false, error: `Unsupported source currency: ${baseCurrency}.` };
    }

    if (pendingRequests.has(baseCurrency)) return pendingRequests.get(baseCurrency);
    const request = loadRates(baseCurrency, supportedCodes).finally(() => pendingRequests.delete(baseCurrency));
    pendingRequests.set(baseCurrency, request);
    return request;
  }

  // While the provider's list cannot be loaded, the currencies someone has chosen are
  // asked for beside the built-in ones.
  async function readSupportedCodes(baseCurrency) {
    const catalog = await CurrencyCatalogSnapshot.read(CurrencyCatalogService);
    if (!catalog.builtIn) return catalog.currencies.map(({ code }) => code);
    const saved = await ExtensionAPI.storage.sync.get(["fromCurrency", "toCurrency"]);
    return CurrencyCatalogSnapshot.withSaved(catalog, [saved?.fromCurrency, saved?.toCurrency, baseCurrency])
      .currencies.map(({ code }) => code);
  }

  async function loadRates(baseCurrency, supportedCodes) {
    const cachedBase = await readCachedBase(baseCurrency);
    if (isFresh(cachedBase, supportedCodes)) return buildSuccess(cachedBase, true, false);

    // An entry that is young but was saved under another currency catalog (the
    // built-in list a fresh install starts with) is not stale: it is fetched again
    // now, and only falls back to the cache below if that fails. Serving it while
    // refreshing called minutes-old rates "cached" and missed the new quotes.
    const cacheAgeMs = getCacheAgeMs(cachedBase);
    if (
      cachedBase?.rates &&
      Object.keys(cachedBase.rates).length > 1 &&
      Number.isFinite(cacheAgeMs) &&
      cacheAgeMs >= FRESH_FOR_MS &&
      cacheAgeMs <= MAX_STALE_AGE_MS
    ) {
      refreshRatesInBackground(baseCurrency, supportedCodes);
      return {
        ...buildSuccess(cachedBase, true, true, cacheAgeMs),
        warning: `Using cached rates that are ${describeAge(cacheAgeMs)} while fresh rates load in the background.`,
        warningKey: "rate.warnRefreshing",
        warningParams: { ageMs: cacheAgeMs }
      };
    }

    try {
      return await fetchAndCacheRates(baseCurrency, supportedCodes);
    } catch (error) {
      if (cachedBase?.rates && Object.keys(cachedBase.rates).length > 1) {
        const cacheAgeMs = getCacheAgeMs(cachedBase);
        const cacheAgeLabel = describeAge(cacheAgeMs);
        if (!Number.isFinite(cacheAgeMs) || cacheAgeMs > MAX_STALE_AGE_MS) {
          return {
            ok: false,
            error: `Live rates are unavailable and the cached rates are ${cacheAgeLabel}. Refusing to use rates older than 7 days.`,
            errorKey: "rate.errorTooOld",
            errorParams: { ageMs: cacheAgeMs }
          };
        }
        const liveError = error instanceof Error ? error.message : "Live rates are unavailable.";
        const warnAboutAge = cacheAgeMs >= WARN_STALE_AFTER_MS;
        return {
          ...buildSuccess(cachedBase, true, true, cacheAgeMs),
          warning: warnAboutAge ? `${liveError} Using cached rates that are ${cacheAgeLabel}.` : liveError,
          warningKey: warnAboutAge ? "rate.warnLiveUnavailableAge" : "rate.warnLiveUnavailable",
          warningParams: { ageMs: cacheAgeMs }
        };
      }
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Could not load exchange rates.",
        errorKey: "convert.ratesFailed"
      };
    }
  }

  function refreshRatesInBackground(baseCurrency, supportedCodes) {
    if (backgroundRefreshes.has(baseCurrency)) return backgroundRefreshes.get(baseCurrency);
    const request = fetchAndCacheRates(baseCurrency, supportedCodes)
      .catch(() => null)
      .finally(() => backgroundRefreshes.delete(baseCurrency));
    backgroundRefreshes.set(baseCurrency, request);
    return request;
  }

  async function fetchAndCacheRates(baseCurrency, supportedCodes) {
    const quotes = supportedCodes.filter((currency) => currency !== baseCurrency);
    const url = `https://api.frankfurter.dev/v2/rates?base=${encodeURIComponent(baseCurrency)}&quotes=${quotes.join(",")}`;
    const response = await fetchWithRetry(url);

    if (!response.ok) throw new Error(`Could not fetch exchange rates (${response.status}).`);
    const parsed = parseRatesResponse(await response.json());
    const rates = sanitizeRates(parsed.rates, supportedCodes);
    if (!Object.keys(rates).length) {
      throw new Error("The exchange-rate service returned no usable rates.");
    }

    const before = await readCachedBase(baseCurrency);
    const incomplete = getCacheAgeMs(before) <= MAX_STALE_AGE_MS &&
      quotes.some((currency) => before.rates?.[currency] && !rates[currency]);
    const baseCache = {
      ...(incomplete ? { incomplete } : {}),
      fetchedAt: new Date().toISOString(),
      rateDate: parsed.date || new Date().toISOString().slice(0, 10),
      catalogSignature: supportedCodes.join(","),
      rates: { ...rates, [baseCurrency]: 1 }
    };
    await saveBaseRates(baseCurrency, baseCache);
    return buildSuccess(baseCache, false, false);
  }

  async function readCachedBase(baseCurrency) {
    const stored = await ExtensionAPI.storage.local.get(CACHE_KEY);
    const cache = stored[CACHE_KEY];
    return cache?.version === CACHE_VERSION ? cache.bases?.[baseCurrency] || null : null;
  }

  function isFresh(entry, supportedCodes = null) {
    if (supportedCodes && entry?.catalogSignature !== supportedCodes.join(",")) return false;
    return getCacheAgeMs(entry) < (entry?.incomplete ? INCOMPLETE_FRESH_FOR_MS : FRESH_FOR_MS);
  }

  function getCacheAgeMs(entry) {
    return CurrencyHttp.ageOf(entry?.fetchedAt);
  }

  // English only, for the error and warning text above. Pages word the age in their
  // own language from cacheAgeMs or the ageMs parameter (CurrencyI18n.age).
  function describeAge(ageMs) {
    if (!Number.isFinite(ageMs)) return "of unknown age";
    const minutes = Math.floor(ageMs / (60 * 1000));
    if (minutes < 1) return "less than a minute old";
    if (minutes < 120) return `${minutes} minute${minutes === 1 ? "" : "s"} old`;
    const hours = Math.floor(ageMs / (60 * 60 * 1000));
    if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} old`;
    const days = Math.floor(ageMs / (24 * 60 * 60 * 1000));
    return `${days} day${days === 1 ? "" : "s"} old`;
  }

  // A caller that already measured the age passes it in, so the age it words in a
  // warning and the cacheAgeMs it returns come from the same clock reading.
  function buildSuccess(entry, cached, stale, cacheAgeMs = cached ? getCacheAgeMs(entry) : 0) {
    return {
      ok: true,
      rates: entry.rates,
      date: entry.rateDate || null,
      fetchedAt: entry.fetchedAt || null,
      provider: RATE_PROVIDER,
      cached,
      stale,
      cacheAgeMs
    };
  }

  async function saveBaseRates(baseCurrency, baseCache) {
    cacheWriteQueue = cacheWriteQueue.catch(() => {}).then(async () => {
      const stored = await ExtensionAPI.storage.local.get(CACHE_KEY);
      const cache = stored[CACHE_KEY];
      const existingBases = cache?.version === CACHE_VERSION ? cache.bases || {} : {};
      await ExtensionAPI.storage.local.set({
        [CACHE_KEY]: {
          version: CACHE_VERSION,
          bases: { ...existingBases, [baseCurrency]: baseCache }
        }
      });
    });
    await cacheWriteQueue;
  }

  function parseRatesResponse(data) {
    if (Array.isArray(data)) {
      const rates = {};
      let date = null;
      for (const item of data) {
        if (item?.quote && Number.isFinite(item.rate)) {
          rates[item.quote] = item.rate;
          date ||= item.date || null;
        }
      }
      return { rates, date };
    }

    if (data?.rates && typeof data.rates === "object") {
      return { rates: data.rates, date: data.date || null };
    }
    return { rates: {}, date: null };
  }

  function sanitizeRates(rates, supportedCodes) {
    return Object.fromEntries(Object.entries(rates || {}).filter(([currency, rate]) =>
      supportedCodes.includes(currency) && Number.isFinite(rate) && rate > 0
    ));
  }

  async function fetchWithRetry(url) {
    let lastResponse;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        lastResponse = await CurrencyHttp.fetchWithTimeout(url, FETCH_TIMEOUT_MS);
        if (lastResponse.ok || ![408, 429].includes(lastResponse.status) && lastResponse.status < 500) {
          return lastResponse;
        }
      } catch (error) {
        if (attempt === 2) throw error;
      }
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
    }
    return lastResponse;
  }

  global.CurrencyRateService = Object.freeze({
    getRates,
    parseRatesResponse,
    fetchWithTimeout: CurrencyHttp.fetchWithTimeout
  });
})(globalThis);
