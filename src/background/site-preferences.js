(function initializeSitePreferences(global) {
  function createSitePreferences({
    api,
    pageAccess,
    catalogService,
    settingsSchema,
    catalogSnapshot = global.CurrencyCatalogSnapshot
  }) {
    const SITE_PREFERENCES_KEY = "autoConvertSites";
    const SITE_SOURCE_CURRENCIES_KEY = "siteSourceCurrencies";
    // Origins where the on-page Convert offer and automatic conversion stay away.
    // A site is either remembered or quiet, never both.
    const QUIET_SITES_KEY = "quietSites";
    const LEGACY_SITE_ACCESS_KEYS = ["siteAccessResetNotice", "siteAccessResetPending"];
    const REQUIRED_PROVIDER_ORIGIN = "https://api.frankfurter.dev";
    let mutationQueue = Promise.resolve();

    function runMutation(task) {
      const operation = mutationQueue.then(task, task);
      mutationQueue = operation.catch(() => undefined);
      return operation;
    }

    async function waitForMutations() {
      const pendingMutations = mutationQueue;
      await pendingMutations.catch(() => undefined);
    }

    async function getStatus(originValue) {
      const unsupportedPage = unsupportedPageFailure(originValue);
      if (unsupportedPage) return { ok: false, remembered: false, ...unsupportedPage };
      const site = normalizeSite(originValue);
      if (!site) return { ok: false, remembered: false, ...siteMemoryError(originValue) };
      const providerError = providerSiteMemoryError(site);
      if (providerError) return { ok: false, remembered: false, ...providerError };
      await waitForMutations();

      const [preferences, siteSources, quietSites] = await Promise.all([
        getPreferences(),
        getSourceCurrencies(),
        getQuietSites()
      ]);
      const preferencePresent = preferences[site.origin] === true ||
        preferences[site.hostname] === true;
      const sourcePresent = Object.hasOwn(siteSources, site.origin) ||
        Object.hasOwn(siteSources, site.hostname);
      return {
        ok: true,
        origin: site.origin,
        pattern: site.pattern,
        remembered: preferencePresent,
        quiet: !preferencePresent && quietSites[site.origin] === true,
        dataRemaining: preferencePresent || sourcePresent
      };
    }

    // Quieting a site also forgets it as remembered, since "never offer here" and
    // "always convert here" cannot both hold. The answer then says what was forgotten
    // (autoConvert), and Undo passes that back to have it again. Without it, un-quieting
    // only removes the flag.
    async function setQuiet(originValue, quiet, autoConvert = null) {
      const unsupportedPage = unsupportedPageFailure(originValue);
      if (unsupportedPage) return { ok: false, quiet: false, ...unsupportedPage };
      const site = normalizeSite(originValue);
      if (!site) return { ok: false, quiet: false, ...siteMemoryError(originValue) };

      return runMutation(async () => {
        try {
          const quietSites = await getQuietSites();
          const preferences = await getPreferences();
          const siteSources = await getSourceCurrencies();
          let forgotten = null;
          let remembered = false;
          if (quiet) {
            if (preferences[site.origin] === true || preferences[site.hostname] === true) {
              forgotten = {
                sourceCurrency: siteSources[site.origin] || siteSources[site.hostname] || null
              };
            }
            delete preferences[site.origin];
            delete preferences[site.hostname];
            delete siteSources[site.origin];
            delete siteSources[site.hostname];
            quietSites[site.origin] = true;
            await api.storage.local.set({
              [SITE_PREFERENCES_KEY]: preferences,
              [SITE_SOURCE_CURRENCIES_KEY]: siteSources,
              [QUIET_SITES_KEY]: quietSites
            });
          } else {
            // Only while the block is still there: a later choice for this site wins.
            const restore = autoConvert && quietSites[site.origin] === true;
            delete quietSites[site.origin];
            if (restore) {
              preferences[site.origin] = true;
              // The target may have become the site's own currency since. Prices cannot be
              // converted to themselves, so the site then goes back to automatic detection.
              const { toCurrency } = await api.storage.sync.get("toCurrency");
              if (autoConvert.sourceCurrency) {
                siteSources[site.origin] = autoConvert.sourceCurrency === toCurrency
                  ? "AUTO"
                  : autoConvert.sourceCurrency;
              }
            }
            remembered = preferences[site.origin] === true;
            await api.storage.local.set({
              [QUIET_SITES_KEY]: quietSites,
              ...(restore ? {
                [SITE_PREFERENCES_KEY]: preferences,
                [SITE_SOURCE_CURRENCIES_KEY]: siteSources
              } : {})
            });
          }
          return {
            ok: true,
            quiet,
            remembered,
            origin: site.origin,
            ...(forgotten ? { autoConvert: forgotten } : {})
          };
        } catch (error) {
          return {
            ok: false,
            origin: site.origin,
            ...failure(
              `Could not save this choice: ${errorMessage(error)}.`,
              "error.quietFailed",
              { detail: errorMessage(error) }
            )
          };
        }
      });
    }

    async function remember(originValue, resolveSourceCurrency) {
      const unsupportedPage = unsupportedPageFailure(originValue);
      if (unsupportedPage) return { ok: false, ...unsupportedPage };
      const site = normalizeSite(originValue);
      if (!site) return { ok: false, ...siteMemoryError(originValue) };
      const providerError = providerSiteMemoryError(site);
      if (providerError) return { ok: false, remembered: false, ...providerError };

      return runMutation(() => rememberWithinMutation(site, resolveSourceCurrency));
    }

    async function rememberWithinMutation(site, resolveSourceCurrency) {
      try {
        const sourceCurrency = await resolveSourceCurrency();
        const preferences = await getPreferences();
        const siteSources = await getSourceCurrencies();
        const quietSites = await getQuietSites();
        preferences[site.origin] = true;
        delete preferences[site.hostname];
        siteSources[site.origin] = sourceCurrency;
        delete siteSources[site.hostname];
        const wasQuiet = Object.hasOwn(quietSites, site.origin);
        delete quietSites[site.origin];

        await api.storage.local.set({
          [SITE_PREFERENCES_KEY]: preferences,
          [SITE_SOURCE_CURRENCIES_KEY]: siteSources,
          ...(wasQuiet ? { [QUIET_SITES_KEY]: quietSites } : {})
        });
        return { ok: true, remembered: true, origin: site.origin };
      } catch (error) {
        const state = await rollbackRemember(site);
        return {
          ok: false,
          remembered: state.remembered,
          dataRemaining: state.preferenceRemaining || state.sourceRemaining,
          origin: site.origin,
          ...(state.clean
            ? failure(
              `Could not enable automatic conversion: ${errorMessage(error)}. The site setting was rolled back.`,
              "error.enableRolledBack",
              { detail: errorMessage(error) }
            )
            : failure(
              `Could not enable automatic conversion: ${errorMessage(error)}. Some saved site data remains; try again.`,
              "error.enablePartial",
              { detail: errorMessage(error) }
            ))
        };
      }
    }

    async function forget(originValue) {
      const site = normalizeSite(originValue);
      if (!site) return { ok: false, ...failure("This page is not a supported website.", "error.unsupportedSite") };
      return runMutation(() => forgetWithinMutation(site));
    }

    async function forgetWithinMutation(site) {
      const failures = [];
      try {
        await removeRememberedData(site);
      } catch (error) {
        failures.push(errorMessage(error));
      }

      let state;
      try {
        state = await inspectState(site);
      } catch (error) {
        failures.push(errorMessage(error));
        state = failedInspectionState();
      }

      if (failures.length || !state.clean) {
        const remaining = state.preferenceRemaining || state.sourceRemaining
          ? "; remaining: saved site data"
          : "";
        return {
          ok: false,
          remembered: state.remembered,
          dataRemaining: state.preferenceRemaining || state.sourceRemaining,
          origin: site.origin,
          ...failure(
            `Site-access cleanup is incomplete${remaining}. Try turning automatic conversion off again.${
              failures.length ? ` Details: ${[...new Set(failures)].join("; ")}.` : ""
            }`,
            "error.cleanupIncomplete"
          )
        };
      }
      return {
        ok: true,
        remembered: false,
        origin: site.origin
      };
    }

    async function rollbackRemember(site) {
      try {
        await removeRememberedData(site);
      } catch (_error) {
        // Inspect the final storage state after the cleanup attempt.
      }
      try {
        return await inspectState(site);
      } catch (_error) {
        return failedInspectionState();
      }
    }

    function failedInspectionState() {
      return {
        clean: false,
        remembered: true,
        preferenceRemaining: true,
        sourceRemaining: true
      };
    }

    async function inspectState(site) {
      const [preferences, siteSources] = await Promise.all([
        getPreferences(),
        getSourceCurrencies()
      ]);
      const preferenceRemaining = preferences[site.origin] === true ||
        preferences[site.hostname] === true;
      const sourceRemaining = Object.hasOwn(siteSources, site.origin) ||
        Object.hasOwn(siteSources, site.hostname);
      return {
        clean: !preferenceRemaining && !sourceRemaining,
        remembered: preferenceRemaining,
        preferenceRemaining,
        sourceRemaining
      };
    }

    async function resolveSettingsForOrigin(globalSettings, originValue, supportedCodes) {
      const site = normalizeSite(originValue);
      if (!site || !(await isRemembered(site))) return { ...globalSettings };

      const siteSources = await getSourceCurrencies();
      const hasSourceOverride = Object.hasOwn(siteSources, site.origin);
      // The browser can bring a target chosen on another computer that is this website's
      // source. Such a pair would have every later setting refused.
      const sourceCurrency = siteSources[site.origin] === globalSettings.toCurrency
        ? "AUTO"
        : siteSources[site.origin];
      return {
        ...globalSettings,
        fromCurrency: hasSourceOverride && (
          sourceCurrency === "AUTO" || supportedCodes.includes(sourceCurrency)
        )
          ? sourceCurrency
          : globalSettings.fromCurrency
      };
    }

    async function findTargetCurrencyConflict(targetCurrency, globalSourceCurrency, activeSite) {
      if (globalSourceCurrency !== "AUTO" && globalSourceCurrency === targetCurrency) {
        return failure(
          `The target ${targetCurrency} matches your default source currency. Change the default source first.`,
          "error.targetMatchesDefault",
          { currency: targetCurrency }
        );
      }

      const [preferences, siteSources] = await Promise.all([
        getPreferences(),
        getSourceCurrencies()
      ]);
      for (const [origin, sourceCurrency] of Object.entries(siteSources)) {
        if (
          origin === activeSite?.origin ||
          preferences[origin] !== true ||
          sourceCurrency === "AUTO" ||
          sourceCurrency !== targetCurrency
        ) continue;
        const site = normalizeSite(origin);
        if (!site || !(await isRemembered(site))) continue;
        return failure(
          `The target ${targetCurrency} matches the saved source for ${site.hostname}. Change that site's source first.`,
          "error.targetMatchesSite",
          { currency: targetCurrency, host: site.hostname }
        );
      }
      return null;
    }

    async function updateRememberedSettingsWithinMutation(
      site,
      settings,
      globalSettings,
      currentSettings,
      supportedCodes
    ) {
      if (!(await isRemembered(site))) {
        return {
          ok: false,
          settings: currentSettings,
          ...failure(
            "This site's automatic-access state changed. Reopen the popup and try again.",
            "error.siteStateChanged"
          )
        };
      }
      if (settings.fromCurrency !== "AUTO" && !supportedCodes.includes(settings.fromCurrency)) {
        return {
          ok: false,
          settings: currentSettings,
          ...failure("Unsupported source currency.", "error.unsupportedSource")
        };
      }

      const previousSources = await getSourceCurrencies();
      const nextSources = { ...previousSources, [site.origin]: settings.fromCurrency };
      delete nextSources[site.hostname];
      const sourceChanged = previousSources[site.origin] !== settings.fromCurrency ||
        Object.hasOwn(previousSources, site.hostname);
      const nextGlobalSettings = {
        ...settings,
        fromCurrency: globalSettings.fromCurrency
      };
      const globalChanged = !settingsSchema.snapshotEquals(nextGlobalSettings, globalSettings);

      try {
        if (sourceChanged) {
          await api.storage.local.set({ [SITE_SOURCE_CURRENCIES_KEY]: nextSources });
        }
      } catch (error) {
        return {
          ok: false,
          settings: currentSettings,
          ...failure(
            `Could not save this site's source currency: ${errorMessage(error)}.`,
            "error.saveSiteSource",
            { detail: errorMessage(error) }
          )
        };
      }

      try {
        if (globalChanged) await api.storage.sync.set(nextGlobalSettings);
      } catch (error) {
        let rollbackFailed = false;
        if (sourceChanged) {
          try {
            await api.storage.local.set({ [SITE_SOURCE_CURRENCIES_KEY]: previousSources });
          } catch (_rollbackError) {
            rollbackFailed = true;
          }
        }
        return {
          ok: false,
          settings: rollbackFailed
            ? await resolveSettingsForOrigin(globalSettings, site.origin, supportedCodes)
            : currentSettings,
          partial: rollbackFailed,
          ...(rollbackFailed
            ? failure(
              `Global settings were not saved, and the site-source rollback failed: ${errorMessage(error)}. Reopen the popup to refresh its state.`,
              "error.globalNotSavedRollback",
              { detail: errorMessage(error) }
            )
            : failure(
              `Global settings were not saved: ${errorMessage(error)}.`,
              "error.globalNotSaved",
              { detail: errorMessage(error) }
            ))
        };
      }

      return { ok: true, settings };
    }

    async function reconcile(supportedCodes) {
      return runMutation(async () => {
        await cleanupLegacyArtifacts();
        const codes = supportedCodes || await loadSupportedCodes();
        const preferences = await getPreferences();
        const normalizedPreferences = {};

        for (const [key, remembered] of Object.entries(preferences)) {
          if (!remembered || pageAccess.unsupportedPageMessage(key)) continue;
          const site = normalizeSite(key);
          if (!site || site.origin === REQUIRED_PROVIDER_ORIGIN) continue;
          normalizedPreferences[site.origin] = true;
        }

        await api.storage.local.set({ [SITE_PREFERENCES_KEY]: normalizedPreferences });
        await reconcileSourceCurrencies(normalizedPreferences, codes);
        await reconcileQuietSites(normalizedPreferences);
      });
    }

    // Keeps only normal websites that are not also remembered.
    async function reconcileQuietSites(preferences) {
      const quietSites = await getQuietSites();
      const normalizedQuiet = {};
      for (const [key, quiet] of Object.entries(quietSites)) {
        if (quiet !== true || pageAccess.unsupportedPageMessage(key)) continue;
        const site = normalizeSite(key);
        if (!site || preferences[site.origin] === true) continue;
        normalizedQuiet[site.origin] = true;
      }
      await api.storage.local.set({ [QUIET_SITES_KEY]: normalizedQuiet });
    }

    async function loadSupportedCodes() {
      const catalog = await catalogSnapshot.read(catalogService);
      return catalogSnapshot.withSaved(catalog, Object.values(await getSourceCurrencies()))
        .currencies.map((currency) => currency.code);
    }

    async function cleanupLegacyArtifacts() {
      const registered = await api.scripting.getRegisteredContentScripts();
      const legacyIds = registered
        .filter((script) => script.id?.startsWith("ccp_site_"))
        .map((script) => script.id);
      if (legacyIds.length) {
        await api.scripting.unregisterContentScripts({ ids: legacyIds });
      }
      await api.storage.local.remove(LEGACY_SITE_ACCESS_KEYS);
    }

    async function reconcileSourceCurrencies(preferences, supportedCodes) {
      const siteSources = await getSourceCurrencies();
      const normalizedSources = {};
      for (const [key, currency] of Object.entries(siteSources)) {
        const site = normalizeSite(key);
        if (
          !site ||
          preferences[site.origin] !== true ||
          (currency !== "AUTO" && !supportedCodes.includes(currency))
        ) continue;
        normalizedSources[site.origin] = currency;
      }
      await api.storage.local.set({ [SITE_SOURCE_CURRENCIES_KEY]: normalizedSources });
    }

    async function getPreferences() {
      const stored = await api.storage.local.get(SITE_PREFERENCES_KEY);
      return { ...(stored[SITE_PREFERENCES_KEY] || {}) };
    }

    async function getSourceCurrencies() {
      const stored = await api.storage.local.get(SITE_SOURCE_CURRENCIES_KEY);
      return { ...(stored[SITE_SOURCE_CURRENCIES_KEY] || {}) };
    }

    async function getQuietSites() {
      const stored = await api.storage.local.get(QUIET_SITES_KEY);
      return { ...(stored[QUIET_SITES_KEY] || {}) };
    }

    async function isRemembered(site) {
      if (site.origin === REQUIRED_PROVIDER_ORIGIN) return false;
      const preferences = await getPreferences();
      return preferences[site.origin] === true;
    }

    async function removeRememberedData(site) {
      const preferences = await getPreferences();
      const siteSources = await getSourceCurrencies();
      delete preferences[site.origin];
      delete preferences[site.hostname];
      delete siteSources[site.origin];
      delete siteSources[site.hostname];
      await api.storage.local.set({
        [SITE_PREFERENCES_KEY]: preferences,
        [SITE_SOURCE_CURRENCIES_KEY]: siteSources
      });
    }

    function normalizeSite(value) {
      try {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") return null;
        return {
          origin: url.origin,
          hostname: url.hostname.toLowerCase().replace(/^www\./, ""),
          pattern: `${url.origin}/*`
        };
      } catch (_error) {
        return null;
      }
    }

    // Failures carry English text plus a key and parameters, which the popup and the
    // welcome page translate (CurrencyI18n.localize); the background has no dictionaries.
    function failure(error, errorKey, errorParams) {
      return errorParams ? { error, errorKey, errorParams } : { error, errorKey };
    }

    function unsupportedPageFailure(value) {
      const key = pageAccess.unsupportedPageKey(value);
      return key ? failure(pageAccess.unsupportedPageMessage(value), key) : null;
    }

    function siteMemoryError(value) {
      try {
        const url = new URL(value);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          return failure("Only normal HTTP and HTTPS websites can be remembered.", "error.siteHttpOnly");
        }
      } catch (_error) {
        // Fall through to the generic invalid-page explanation.
      }
      return failure("This page cannot be remembered.", "popup.cannotRemember");
    }

    function providerSiteMemoryError(site) {
      if (site?.origin !== REQUIRED_PROVIDER_ORIGIN) return null;
      return failure(
        "This exchange-rate provider cannot be enabled for automatic page conversion.",
        "error.providerSite"
      );
    }

    function errorMessage(error) {
      return error instanceof Error && error.message
        ? error.message
        : "an extension cleanup step failed";
    }

    return Object.freeze({
      findTargetCurrencyConflict,
      forget,
      getSourceCurrencies,
      getStatus,
      isRemembered,
      normalizeSite,
      reconcile,
      remember,
      resolveSettingsForOrigin,
      runMutation,
      setQuiet,
      siteMemoryError,
      updateRememberedSettingsWithinMutation,
      waitForMutations
    });
  }

  const service = createSitePreferences({
    api: global.ExtensionAPI,
    pageAccess: global.CurrencyPageAccess,
    catalogService: global.CurrencyCatalogService,
    settingsSchema: global.CurrencySettings
  });
  global.CurrencySitePreferences = Object.freeze({ ...service, create: createSitePreferences });
})(globalThis);
