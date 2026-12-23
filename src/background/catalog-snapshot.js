(function initializeCatalogSnapshot(global) {
  // Reads the catalog without waiting on the network, then kicks off a refresh
  // that the next caller benefits from. The getCachedCurrencies guard keeps this
  // working against catalog services that only implement the blocking read.
  async function read(service) {
    const catalog = await (
      typeof service.getCachedCurrencies === "function"
        ? service.getCachedCurrencies()
        : service.getCurrencies()
    );
    service.getCurrencies().catch(() => {});
    return catalog;
  }

  // While the provider's list cannot be loaded, a saved currency outside the built-in one
  // stays: dropped, someone's krónur became euros on every computer they are signed in on,
  // because one of them was offline when the extension was updated.
  function withSaved(catalog, savedCodes) {
    if (!catalog.builtIn) return catalog;
    const known = new Set(catalog.currencies.map((currency) => currency.code));
    const missing = [...new Set(savedCodes)].filter((code) =>
      typeof code === "string" && /^[A-Z]{3}$/.test(code) && !known.has(code));
    if (!missing.length) return catalog;
    return {
      ...catalog,
      currencies: [...catalog.currencies, ...missing.map((code) => ({
        code, name: nameOf(code), symbol: null, startDate: null, endDate: null
      }))]
    };
  }

  function nameOf(code) {
    try {
      return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) || code;
    } catch (_error) {
      return code;
    }
  }

  async function readCodes(service) {
    const catalog = await read(service);
    return catalog.currencies.map((currency) => currency.code);
  }

  global.CurrencyCatalogSnapshot = Object.freeze({ read, readCodes, withSaved });
})(globalThis);
