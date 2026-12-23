(function initializeSettingsService(global) {
  function createSettingsService({
    api,
    catalogService,
    rateService,
    currencyCatalog,
    settingsSchema,
    sitePreferences,
    catalogSnapshot = global.CurrencyCatalogSnapshot,
    resolveLocale = () => global.navigator?.language
  }) {
    async function initializeDefaults() {
      const catalog = await keepSavedCurrencies(await resolveService(catalogService, "catalog").getCurrencies());
      const supportedCodes = catalog.currencies.map((currency) => currency.code);
      const stored = await api.storage.sync.get(settingsSchema.KEYS);
      await api.storage.sync.set(settingsSchema.sanitize(seedHomeCurrency(stored), supportedCodes));
      await api.storage.local.remove("favoriteCurrencies");
      return supportedCodes;
    }

    // A fresh install has no stored target currency. Guessing from the browser's own
    // region beats defaulting every user on earth to euros. sanitize() drops the
    // guess if the provider does not quote it, so a bad guess costs nothing.
    function seedHomeCurrency(stored) {
      if (typeof stored?.toCurrency === "string") return stored;
      const home = currencyCatalog.currencyForLocale(resolveLocale());
      return home ? { ...stored, toCurrency: home } : stored;
    }

    async function getSettings(originValue) {
      await sitePreferences.waitForMutations();
      const catalog = await getCatalogSnapshot();
      const supportedCodes = catalog.currencies.map((currency) => currency.code);
      const globalSettings = await getGlobalSettings(supportedCodes);
      const settings = await sitePreferences.resolveSettingsForOrigin(
        globalSettings,
        originValue,
        supportedCodes
      );
      return { ok: true, settings };
    }

    async function getGlobalSettings(supportedCodes = currencyCatalog.CURRENCY_CODES) {
      const stored = await api.storage.sync.get(settingsSchema.KEYS);
      return settingsSchema.sanitize(stored, supportedCodes);
    }

    async function getAvailableCurrencies() {
      const catalog = await getCatalogSnapshot();
      return {
        ok: true,
        currencies: catalog.currencies.map((currency) => currency.code),
        details: catalog.currencies,
        cached: catalog.cached,
        stale: catalog.stale,
        warning: catalog.warning,
        ...(catalog.warningKey ? { warningKey: catalog.warningKey } : {})
      };
    }

    async function updateSettings(payload, originValue) {
      if (!payload || typeof payload !== "object") {
        return { ok: false, error: "Invalid settings.", errorKey: "error.invalidSettings" };
      }
      return sitePreferences.runMutation(() => updateSettingsWithinMutation(payload, originValue));
    }

    async function updateSettingsWithinMutation(payload, originValue) {
      const catalog = await getCatalogSnapshot();
      const supportedCodes = catalog.currencies.map((currency) => currency.code);
      const globalSettings = await getGlobalSettings(supportedCodes);
      const currentSettings = await sitePreferences.resolveSettingsForOrigin(
        globalSettings,
        originValue,
        supportedCodes
      );
      const settings = settingsSchema.sanitize(
        { ...currentSettings, ...payload },
        supportedCodes
      );

      if (settings.fromCurrency === settings.toCurrency) {
        return { ok: false, error: "Choose two different currencies.", errorKey: "popup.validateDifferent" };
      }

      const pairChanged = settings.fromCurrency !== currentSettings.fromCurrency ||
        settings.toCurrency !== currentSettings.toCurrency;
      if (pairChanged && settings.fromCurrency !== "AUTO") {
        const rates = await resolveService(rateService, "rate").getRates(settings.fromCurrency);
        if (!rates?.ok) {
          return {
            ok: false,
            settings: currentSettings,
            error: rates?.error || "Could not verify this currency pair.",
            errorKey: rates?.errorKey || "error.verifyPair",
            ...(rates?.errorParams ? { errorParams: rates.errorParams } : {})
          };
        }
        if (!Number.isFinite(rates.rates?.[settings.toCurrency])) {
          return {
            ok: false,
            settings: currentSettings,
            error: `No ${settings.fromCurrency} to ${settings.toCurrency} rate is currently available.`,
            errorKey: "popup.noRate",
            errorParams: { from: settings.fromCurrency, to: settings.toCurrency }
          };
        }
      }

      const site = sitePreferences.normalizeSite(originValue);
      const remembered = site ? await sitePreferences.isRemembered(site) : false;
      if (settings.toCurrency !== globalSettings.toCurrency) {
        const conflict = await sitePreferences.findTargetCurrencyConflict(
          settings.toCurrency,
          remembered ? globalSettings.fromCurrency : settings.fromCurrency,
          site
        );
        if (conflict) {
          return { ok: false, settings: currentSettings, ...conflict };
        }
      }
      if (remembered) {
        return sitePreferences.updateRememberedSettingsWithinMutation(
          site,
          settings,
          globalSettings,
          currentSettings,
          supportedCodes
        );
      }

      await api.storage.sync.set(settings);
      return { ok: true, settings };
    }

    async function rememberSite(originValue) {
      return sitePreferences.remember(originValue, async () => {
        const catalog = await getCatalogSnapshot();
        const supportedCodes = catalog.currencies.map((currency) => currency.code);
        const settings = await getGlobalSettings(supportedCodes);
        return settings.fromCurrency;
      });
    }

    async function getCatalogSnapshot() {
      return keepSavedCurrencies(await catalogSnapshot.read(resolveService(catalogService, "catalog")));
    }

    async function keepSavedCurrencies(catalog) {
      if (!catalog.builtIn) return catalog;
      const [stored, siteSources] = await Promise.all([
        api.storage.sync.get(["fromCurrency", "toCurrency"]),
        sitePreferences.getSourceCurrencies()
      ]);
      return catalogSnapshot.withSaved(catalog, [
        stored?.fromCurrency, stored?.toCurrency, ...Object.values(siteSources)
      ]);
    }

    return Object.freeze({
      getAvailableCurrencies,
      getGlobalSettings,
      getSettings,
      initializeDefaults,
      rememberSite,
      sanitizeSettings: settingsSchema.sanitize,
      updateSettings
    });
  }

  function resolveService(serviceOrSupplier, name) {
    const service = typeof serviceOrSupplier === "function"
      ? serviceOrSupplier()
      : serviceOrSupplier;
    if (!service || typeof service !== "object") {
      throw new TypeError(`Currency settings requires a ${name} service.`);
    }
    return service;
  }

  const service = createSettingsService({
    api: global.ExtensionAPI,
    catalogService: () => global.CurrencyCatalogService,
    rateService: () => global.CurrencyRateService,
    currencyCatalog: global.CurrencyCatalog,
    settingsSchema: global.CurrencySettings,
    sitePreferences: global.CurrencySitePreferences
  });
  global.CurrencySettingsService = Object.freeze({ ...service, create: createSettingsService });
})(globalThis);
