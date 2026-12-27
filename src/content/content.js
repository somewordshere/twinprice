(function initializeContentEntry() {
  if (globalThis.__ccpContentInitialized === true) return;
  globalThis.__ccpContentInitialized = true;

  const M = CurrencyMessages;
  const t = (key, params) => CurrencyI18n.t(key, params);
  // Until the saved language arrives, follow the browser's.
  CurrencyI18n.setLanguage("auto");
  // History routing fires no event of its own, so a slow poll is the portable
  // backstop behind popstate/hashchange and the Navigation API.
  const ROUTE_POLL_INTERVAL_MS = 1000;
  const RATING_ASK_DELAY_MS = 1500;
  let settings = null;
  let settingsLoadPromise = null;
  let pageCommandGeneration = 0;
  let renderedConversionSettingsKey = null;
  // From the first converted price until Restore. A shop that sorts its list or shows
  // another option has no converted price for a moment, and is still a converted page.
  let pageConverted = false;
  // Set while "Convert all websites automatically" converts this page, so turning that
  // setting off can take its prices back. That includes prices still to come: when the
  // rates fail at first, the watched page converts once they are back.
  let convertedForAllSites = false;
  // The prices were put back by hand. A change that only decides the offer must not
  // convert them again on a page that converts automatically.
  let pricesRestored = false;
  let successRecorded = false;
  // The page addresses already reported from this document, "" for a report without one.
  const sentReports = new Set();
  // The person said "Not on this site": no offer and no automatic conversion here.
  // The popup and the keyboard shortcut still convert on request.
  let currentSiteQuiet = false;
  // What "Not on this site" ended here, for its Undo: the site's automatic conversion
  // and source currency, or null when it did not convert automatically.
  let endedAutoConvert = null;
  let currentRoute = readRouteKey();
  // The page's <body> and the route it came with: see handleNewBody.
  let currentBody = document.body;
  let bodyRoute = currentRoute;
  let badgeCount = 0;
  // A website that always converts may load its prices after the page. What a first try
  // without prices has to say waits this long, and is taken back when they convert.
  const LATE_PRICES_MS = 3000;
  let failureTimer = null;
  let closeFailureToast = null;
  // Prices the page adds or takes away later count on the toolbar button too.
  CurrencyPageConverter.onWatchedChange((count, added) => {
    if (added || count !== badgeCount) updateBadge(count);
    if (added) {
      pageConverted = true;
      withdrawFailure();
      recordSuccess(added);
    }
  });

  // After an update of the extension, the one from before is still running in a tab that
  // was open, with nobody to talk to. The one that replaces it there announces itself
  // with this event, and the old one puts the page back and stops.
  const HANDOVER_EVENT = "ccp-handover";
  document.dispatchEvent(new Event(HANDOVER_EVENT));
  document.addEventListener(HANDOVER_EVENT, () => {
    if (ExtensionAPI.runtime?.id) return;
    invalidatePendingPageCommands();
    failClosedSettingsReload(pageCommandGeneration);
  });
  // Firefox stops the old one itself and leaves its notices on the page.
  CurrencyPageUi.removeCopies();

  ExtensionAPI.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === M.CONTENT_READY) {
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === M.GET_PAGE_STATE) {
      sendResponse({ ok: true, contentType: document.contentType, ...readPageState() });
      return;
    }
    if (message?.type === M.REPORT_SENT) {
      // From the consent window: another page may have opened in this tab since.
      const page = `${location.hostname}${CurrencyPageAddress.pathOf(location.href) || ""}`;
      if (message.page === undefined || message.page === page) {
        sentReports.add(typeof message.address === "string" ? message.address : "");
        CurrencyPageUi.confirmReportSent();
      }
      sendResponse({ ok: true });
      return;
    }

    const task = handleMessage(message);
    if (!task) return;
    task.then(sendResponse).catch((error) => sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : t("error.pageRequest")
    }));
    return true;
  });

  ExtensionAPI.storage.onChanged.addListener(async (changes, areaName) => {
    if (areaName === "sync") {
      const rateSettingsChanged = CurrencySettings.changesInclude(
        changes,
        CurrencySettings.RATE_AFFECTING_KEYS
      );
      const presentationSettingsChanged = CurrencySettings.changesInclude(
        changes,
        CurrencySettings.PRESENTATION_KEYS
      );
      const pageReloadNeeded = rateSettingsChanged || presentationSettingsChanged ||
        CurrencySettings.changesInclude(changes, ["autoConvertAllSites", "language"]);
      // Only the offer is affected. A full reload would also clear the notice that
      // carries the Undo button of "Never show this".
      if (!pageReloadNeeded && CurrencySettings.changesInclude(changes, ["showPagePrompt"])) {
        await queueSettingsTask(reloadOffer);
        return;
      }
      if (pageReloadNeeded) {
        if (rateSettingsChanged) invalidatePendingPageCommands();
        await queueSettingsReload({ failClosed: rateSettingsChanged });
      }
    }
    if (areaName === "local") {
      const ratesChanged = changes.ratesCache &&
        CurrencyPageConverter.ratesCacheChangeAffectsActiveRates(changes.ratesCache);
      if (ratesChanged) await queueSettingsTask(refreshRenderedConversionsForRates);
      const sourceChanged = changes.siteSourceCurrencies &&
        changeAffectsCurrentOrigin(changes.siteSourceCurrencies);
      const preferenceChanged = changes.autoConvertSites &&
        changeAffectsCurrentOrigin(changes.autoConvertSites);
      const quietChanged = changes.quietSites &&
        changeAffectsCurrentOrigin(changes.quietSites);
      if (!sourceChanged && !preferenceChanged && !quietChanged) return;
      pricesRestored = false;
      invalidatePendingPageCommands();
      const preferenceRemoved = preferenceChanged &&
        sitePreferenceWasRemovedFromCurrentOrigin(changes.autoConvertSites);
      const becameQuiet = quietChanged &&
        changes.quietSites.newValue?.[getCurrentOrigin()] === true;
      // "Not on this site" ends automatic conversion here, so prices it converted go
      // back. Ones converted by hand stay. A full reload would also clear the notice
      // that carries the Undo button.
      if (becameQuiet || (quietChanged && !sourceChanged && !preferenceChanged)) {
        if (becameQuiet && (preferenceRemoved || convertedForAllSites)) {
          clearRenderedConversions();
          await updateBadge(0);
        }
        await queueSettingsTask(reloadOffer);
        return;
      }
      if (preferenceRemoved) {
        clearRenderedConversions();
        CurrencyPageUi.clearTransientUi();
        CurrencyPageUi.removePageConvertPrompt();
      }
      const badgeUpdate = preferenceRemoved ? updateBadge(0) : Promise.resolve();
      await Promise.all([
        badgeUpdate,
        queueSettingsReload({ failClosed: true })
      ]);
    }
  });

  CurrencyPageUi.installSelectionListeners();
  installRouteChangeWatcher();
  settingsLoadPromise = whenPageIsShown(() => loadSettings(pageCommandGeneration, { failClosed: true }));

  // Back can show the page as it was left. It heard of no change meanwhile, and Firefox
  // took its number off the toolbar button.
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    queueSettingsReload().then(() => { if (badgeCount) updateBadge(badgeCount); }, () => {});
  });

  // Chrome loads a page it expects someone to open next in the background, in the same
  // tab as the page still on screen. Converting there put its count on the toolbar
  // button of the visible page and counted a page nobody may ever see.
  function whenPageIsShown(task) {
    if (!document.prerendering) return task();
    return new Promise((resolve) => {
      document.addEventListener("prerenderingchange", resolve, { once: true });
    }).then(task);
  }

  // Single-page apps swap the whole catalogue without reloading the document, so
  // the one-shot offer made at document_idle is the only one a visitor ever gets
  // unless in-page routing is watched for as well.
  function installRouteChangeWatcher() {
    window.addEventListener("popstate", handleRouteChange);
    window.addEventListener("hashchange", handleRouteChange);
    globalThis.navigation?.addEventListener?.("navigatesuccess", handleRouteChange);
    window.setInterval(handleRouteChange, ROUTE_POLL_INTERVAL_MS);
    new MutationObserver(handleNewBody).observe(document.documentElement, { childList: true });
  }

  // Turbo, htmx and Astro open the next page by replacing the whole <body>, usually some
  // time after the address has changed. Nothing that was watched is on the page then, and
  // an offer made in between went with the old body.
  function handleNewBody() {
    if (!document.body || document.body === currentBody) return;
    currentBody = document.body;
    const route = readRouteKey();
    const samePage = route === bodyRoute;
    bodyRoute = route;
    currentRoute = route;
    // A body kept from an earlier visit holds the prices and notices of that visit.
    CurrencyPageUi.removeCopies();
    CurrencyPageConverter.takeBackAllCopies();
    CurrencyDetector.resetPageCurrencyDetection();
    if (samePage) CurrencyPageUi.moveToNewBody();
    if (samePage || CurrencyPageConverter.isWatching()) {
      CurrencyPageConverter.followNewBody();
      return;
    }
    CurrencyPageUi.removePageConvertPrompt();
    queueSettingsTask(() => applySitePreference(pageCommandGeneration));
  }

  function handleRouteChange() {
    const nextRoute = readRouteKey();
    if (nextRoute === currentRoute) return;
    currentRoute = nextRoute;
    // Converted pages are already watched: their observer resets detection and
    // rescans on its own, and re-offering over live conversions would be noise.
    if (isPageConverted() && CurrencyPageConverter.isWatching()) return;
    CurrencyPageConverter.takeBackAllCopies();
    CurrencyDetector.resetPageCurrencyDetection();
    CurrencyPageUi.removePageConvertPrompt();
    queueSettingsTask(() => applySitePreference(pageCommandGeneration));
  }

  function isPageConverted() {
    return pageConverted || CurrencyPageConverter.hasConversions();
  }

  // Hash-routed apps put a path after "#/", while a plain "#section" anchor is
  // not a navigation and must not re-offer the prompt.
  function readRouteKey() {
    const { pathname, search, hash } = window.location;
    return `${pathname}${search}${hash.startsWith("#/") ? hash : ""}`;
  }

  function handleMessage(message) {
    switch (message?.type) {
      case M.RUN_SITE_CONVERSION: {
        const commandGeneration = pageCommandGeneration;
        return queueSettingsTask(async () => {
          if (commandGeneration !== pageCommandGeneration) return cancelledCommandResult();
          const refreshed = await refreshSettingsForCommand();
          if (!refreshed) {
            return { ok: false, error: t("error.refreshSettings") };
          }
          if (commandGeneration !== pageCommandGeneration) return cancelledCommandResult();
          const result = await convertByHand();
          if (commandGeneration !== pageCommandGeneration) return cancelledCommandResult();
          CurrencyPageUi.removePageConvertPrompt();
          if (!result?.cancelled) showConversionResult(result);
          return { ...result, sentReports: [...sentReports] };
        });
      }
      case M.CLEAR_SITE_CONVERSION:
        return clearSiteConversion({
          forgetSite: message.forgetSite,
          suppressPrompt: message.suppressPrompt
        });
      case M.SHOW_CONVERT_PROMPT: {
        const commandGeneration = pageCommandGeneration;
        return ensureSettingsLoaded().then(async () => {
          // The settings change behind this message has usually offered already.
          // Asking again would read the whole page a second time for nothing.
          if (
            commandGeneration === pageCommandGeneration &&
            !isPageConverted() &&
            !CurrencyPageConverter.isDiscovering() &&
            !CurrencyPageUi.hasPageConvertPrompt()
          ) {
            await applySitePreference(commandGeneration, { offerOnly: true });
          }
          return { ok: true };
        });
      }
      case M.CONVERT_SELECTION:
        return ensureSettingsLoaded().then(() => convertCurrentSelection(message.text));
      default:
        return null;
    }
  }

  function ensureSettingsLoaded() {
    return settingsLoadPromise || Promise.resolve();
  }

  function queueSettingsReload({ failClosed = false } = {}) {
    const reloadGeneration = pageCommandGeneration;
    return queueSettingsTask(() => loadSettings(reloadGeneration, { failClosed }));
  }

  function queueSettingsTask(task) {
    const pendingTask = settingsLoadPromise || Promise.resolve();
    const nextTask = pendingTask.catch(() => {}).then(task);
    settingsLoadPromise = nextTask.then(() => undefined, () => undefined);
    return nextTask;
  }

  function invalidatePendingPageCommands() {
    pageCommandGeneration += 1;
    CurrencyPageConverter.cancelPendingConversion();
    CurrencyPageConverter.stopWatching();
    CurrencyPageConverter.stopDiscovering();
  }

  function cancelledCommandResult() {
    return {
      ok: false,
      count: 0,
      cancelled: true,
      error: t("error.cancelledBeforeUpdate")
    };
  }

  async function loadSettings(reloadGeneration, { failClosed = false } = {}) {
    const previousSettings = settings;
    let result;
    try {
      result = await ExtensionAPI.runtime.sendMessage({ type: M.GET_SETTINGS });
    } catch (_error) {
      if (failClosed) await failClosedSettingsReload(reloadGeneration);
      return;
    }
    if (!result?.ok) {
      if (failClosed) await failClosedSettingsReload(reloadGeneration);
      return;
    }
    const hadConversions = isPageConverted();
    const hadPrices = CurrencyPageConverter.hasConversions();
    const settingsChanges = adoptSettings(result.settings, previousSettings);
    if (reloadGeneration !== pageCommandGeneration) return;
    // Not "the setting changed just now": a task that ran before this one can have
    // taken over the new settings already.
    const allSitesTurnedOff = !settings.autoConvertAllSites && convertedForAllSites;
    if (
      settingsChanges.languageChanged &&
      !allSitesTurnedOff &&
      !settingsChanges.rateSettingsChanged &&
      !settingsChanges.presentationSettingsChanged &&
      !settingsChanges.pagePromptChanged &&
      !settingsChanges.autoConvertAllChanged
    ) {
      CurrencyPageUi.refreshLanguage();
      return;
    }
    const renderedSettingsChanged = hadConversions &&
      renderedConversionSettingsKey !== null &&
      renderedConversionSettingsKey !== conversionSettingsKey(settings);

    if (hadConversions && settings.enabled && !allSitesTurnedOff) {
      if (settingsChanges.rateSettingsChanged || renderedSettingsChanged) {
        CurrencyPageUi.clearTransientUi();
        CurrencyPageUi.removePageConvertPrompt();
        const conversionResult = await runSiteConversion();
        if (reloadGeneration !== pageCommandGeneration || conversionResult?.cancelled) return;
        if (conversionResult?.ok) showConversionResult(conversionResult);
        else if (hadPrices) {
          CurrencyPageUi.showToast(t("toast.reconvertFailed", {
            detail: conversionResult?.error || t("toast.tryConvertAgain")
          }));
        }
      } else {
        CurrencyPageConverter.startWatching();
        if (!settings.showPagePrompt) CurrencyPageUi.removePageConvertPrompt();
      }
      return;
    }

    if (
      !allSitesTurnedOff &&
      !settingsChanges.rateSettingsChanged &&
      settingsChanges.presentationSettingsChanged &&
      !settingsChanges.pagePromptChanged &&
      !settingsChanges.autoConvertAllChanged
    ) return;

    clearRenderedConversions();
    CurrencyPageUi.clearTransientUi();
    CurrencyPageUi.removePageConvertPrompt();

    if (settings.enabled) await applySitePreference(reloadGeneration);
    else {
      await updateBadge(0);
      CurrencyPageUi.removePageConvertPrompt();
    }
  }

  async function refreshSettingsForCommand() {
    const result = await ExtensionAPI.runtime.sendMessage({ type: M.GET_SETTINGS });
    if (!result?.ok) return false;
    const previousSettings = settings;
    adoptSettings(result.settings, previousSettings);
    if (!settings.enabled) {
      clearRenderedConversions();
      CurrencyPageUi.clearTransientUi();
      CurrencyPageUi.removePageConvertPrompt();
      await updateBadge(0);
    }
    return true;
  }

  // Shows or hides the offer after a change that decides only that, and leaves the
  // notices on the page alone.
  async function reloadOffer() {
    const generation = pageCommandGeneration;
    const result = await sendSafely({ type: M.GET_SETTINGS });
    if (!result?.ok) return;
    adoptSettings(result.settings, settings);
    if (settings.enabled) await applySitePreference(generation, { offerOnly: true });
  }

  function adoptSettings(nextSettings, previousSettings) {
    settings = nextSettings;
    CurrencyI18n.setLanguage(settings.language);
    const languageChanged = !previousSettings || previousSettings.language !== settings.language;
    const rateSettingsChanged = !previousSettings || CurrencySettings.RATE_AFFECTING_KEYS.some(
      (key) => previousSettings[key] !== settings[key]
    );
    const presentationSettingsChanged = !previousSettings || CurrencySettings.PRESENTATION_KEYS.some(
      (key) => previousSettings[key] !== settings[key]
    );
    const pagePromptChanged = !previousSettings ||
      previousSettings.showPagePrompt !== settings.showPagePrompt;
    const autoConvertAllChanged = !previousSettings ||
      previousSettings.autoConvertAllSites !== settings.autoConvertAllSites;
    if (rateSettingsChanged) {
      CurrencyDetector.resetPageCurrencyDetection();
      CurrencyPageConverter.configure(settings);
    } else if (presentationSettingsChanged) {
      CurrencyPageConverter.updatePresentation(settings);
    }
    CurrencyPageUi.configure({
      settings,
      runConversion: convertByHand,
      clearConversion: clearPromptConversion,
      convertSelection: convertSelectionText,
      reportSite: reportCurrentSite,
      canRememberSite: canRememberCurrentSite,
      rememberSite: rememberCurrentSite,
      quietSite: () => setCurrentSiteQuiet(true),
      unquietSite: () => setCurrentSiteQuiet(false),
      hidePrompt: () => setPagePromptShown(false),
      unhidePrompt: () => setPagePromptShown(true)
    });
    return {
      rateSettingsChanged,
      presentationSettingsChanged,
      pagePromptChanged,
      autoConvertAllChanged,
      languageChanged
    };
  }

  async function applySitePreference(expectedGeneration = pageCommandGeneration, { offerOnly = false } = {}) {
    if (expectedGeneration !== pageCommandGeneration) return;
    if (!offerOnly) pricesRestored = false;
    if (!settings?.enabled) {
      CurrencyPageUi.removePageConvertPrompt();
      CurrencyPageConverter.stopWatching();
      CurrencyPageConverter.stopDiscovering();
      return;
    }

    if (isPageConverted()) {
      CurrencyPageConverter.stopDiscovering();
      CurrencyPageConverter.startWatching();
      if (!settings.showPagePrompt) CurrencyPageUi.removePageConvertPrompt();
      return;
    }

    const status = await getSiteStatus();
    if (expectedGeneration !== pageCommandGeneration) return;
    currentSiteQuiet = Boolean(status?.ok && status.quiet);
    if (currentSiteQuiet) {
      CurrencyPageConverter.stopWatching();
      CurrencyPageConverter.stopDiscovering();
      CurrencyPageUi.removePageConvertPrompt();
      await updateBadge(0);
      return;
    }
    if (pricesRestored && (status?.remembered || settings.autoConvertAllSites)) return;
    if (status?.remembered) {
      CurrencyPageConverter.stopDiscovering();
      CurrencyPageUi.removePageConvertPrompt();
      // This page was tried when it opened and is still watched for prices. Trying
      // again would only repeat why it did not convert, over the notice with Undo.
      if (offerOnly && !settings.showPagePrompt) return;
      const result = await runSiteConversion();
      if (expectedGeneration !== pageCommandGeneration || result?.cancelled) return;
      if (!result?.ok) announceFailureLater(result, expectedGeneration);
    } else if (settings.autoConvertAllSites) {
      CurrencyPageConverter.stopWatching();
      CurrencyPageUi.removePageConvertPrompt();
      await updateBadge(0);
      if (expectedGeneration !== pageCommandGeneration) return;
      await convertPageWhenPricesAppear(expectedGeneration);
    } else if (settings.showPagePrompt) {
      CurrencyPageConverter.stopWatching();
      await updateBadge(0);
      if (expectedGeneration !== pageCommandGeneration) return;
      offerPageConversion(expectedGeneration);
    } else {
      CurrencyPageConverter.stopWatching();
      CurrencyPageConverter.stopDiscovering();
      await updateBadge(0);
      if (expectedGeneration !== pageCommandGeneration) return;
      CurrencyPageUi.removePageConvertPrompt();
    }
  }

  function announceFailureLater(result, expectedGeneration) {
    window.clearTimeout(failureTimer);
    failureTimer = window.setTimeout(() => {
      failureTimer = null;
      if (
        expectedGeneration !== pageCommandGeneration || !settings?.enabled || currentSiteQuiet ||
        pricesRestored || CurrencyPageConverter.hasConversions()
      ) return;
      if (settings.showPagePrompt) CurrencyPageUi.showPageConvertPrompt();
      if (result?.detectionConfidence !== "low") showConversionResult(result);
    }, LATE_PRICES_MS);
  }

  // The prices came after all, so "No prices found" and the offer are no longer true.
  function withdrawFailure() {
    window.clearTimeout(failureTimer);
    failureTimer = null;
    closeFailureToast?.();
    closeFailureToast = null;
    CurrencyPageUi.withdrawOffer();
  }

  // Rates are prefetched for the prompt anyway; once they land, tell the prompt
  // what the conversion would give so the offer is informed rather than blind.
  function showPromptRateWhenReady(currencies, expectedGeneration) {
    const base = [...new Set(currencies || [])]
      .find((currency) => currency && currency !== settings?.toCurrency);
    CurrencyPageConverter.prefetchRates(currencies)
      .then(() => {
        if (expectedGeneration !== pageCommandGeneration || !base) return;
        CurrencyPageUi.setPageConvertPromptRate(CurrencyPageConverter.describeRate(base));
      })
      .catch(() => {});
  }

  function offerPageConversion(expectedGeneration = pageCommandGeneration) {
    if (
      expectedGeneration !== pageCommandGeneration ||
      !settings?.enabled ||
      !settings.showPagePrompt ||
      isPageConverted()
    ) return;

    const detection = CurrencyPageConverter.detectPagePrices();
    if (detection.found) {
      CurrencyPageConverter.stopDiscovering();
      CurrencyPageUi.showPageConvertPrompt();
      showPromptRateWhenReady(detection.currencies, expectedGeneration);
      return;
    }

    CurrencyPageUi.removePageConvertPrompt();
    CurrencyPageConverter.startDiscovering((nextDetection) => {
      if (
        expectedGeneration !== pageCommandGeneration ||
        !settings?.enabled ||
        !settings.showPagePrompt ||
        CurrencyPageConverter.hasConversions()
      ) return;
      CurrencyPageUi.showPageConvertPrompt();
      showPromptRateWhenReady(nextDetection.currencies, expectedGeneration);
    });
  }

  // "Convert all websites automatically" converts as soon as prices are detected,
  // where the prompt would otherwise appear, and says nothing when it succeeds.
  async function convertPageWhenPricesAppear(expectedGeneration = pageCommandGeneration) {
    if (!automaticConversionWanted(expectedGeneration)) return;
    if (CurrencyPageConverter.detectPagePrices().found) {
      await convertAllSitesPage(expectedGeneration);
      return;
    }
    CurrencyPageConverter.startDiscovering(() => {
      queueSettingsTask(() => convertAllSitesPage(expectedGeneration));
    });
  }

  async function convertAllSitesPage(expectedGeneration) {
    if (!automaticConversionWanted(expectedGeneration)) return;
    // Set first, and kept when nothing converted: a run stopped halfway leaves prices
    // that are this setting's too, and so are those the watched page converts later.
    convertedForAllSites = true;
    const result = await runSiteConversion();
    if (expectedGeneration !== pageCommandGeneration || result?.cancelled) return;
    if (!result?.ok && settings.showPagePrompt) CurrencyPageUi.showPageConvertPrompt();
  }

  function automaticConversionWanted(expectedGeneration) {
    return expectedGeneration === pageCommandGeneration &&
      Boolean(settings?.enabled && settings.autoConvertAllSites) &&
      !isPageConverted();
  }

  function convertByHand() {
    convertedForAllSites = false;
    return runSiteConversion();
  }

  async function runSiteConversion() {
    pricesRestored = false;
    CurrencyPageConverter.stopDiscovering();
    const runSettingsKey = conversionSettingsKey(settings);
    const result = await CurrencyPageConverter.runSiteConversion({ clearExisting: true, observe: true });
    if (!result?.cancelled) {
      if (result?.ok) pageConverted = true;
      renderedConversionSettingsKey = isPageConverted() ? runSettingsKey : null;
    } else {
      renderedConversionSettingsKey = null;
    }
    await updateBadge(result?.ok ? result.count : 0);
    if (result?.ok && result.count > 0) recordSuccess(result.count);
    return result;
  }

  async function convertSelectionText(text, element) {
    const result = await CurrencyPageConverter.convertSelectionText(text, element);
    if (result?.ok) recordSuccess(1);
    return result;
  }

  async function refreshRenderedConversionsForRates() {
    if (!settings?.enabled || !isPageConverted()) return;
    const hadPrices = CurrencyPageConverter.hasConversions();
    CurrencyPageConverter.configure(settings);
    const result = await runSiteConversion();
    if (!result?.ok && !result?.cancelled && hadPrices) {
      CurrencyPageUi.showToast(t("toast.ratesRefreshFailed", {
        detail: result?.error || t("toast.tryConvertAgain")
      }));
    }
  }

  async function clearSiteConversion({ forgetSite = false, suppressPrompt = false } = {}) {
    invalidatePendingPageCommands();
    clearRenderedConversions();
    pricesRestored = true;
    await updateBadge(0);
    CurrencyPageUi.clearTransientUi();
    if (forgetSite) {
      const result = await ExtensionAPI.runtime.sendMessage({
        type: M.FORGET_SITE,
        origin: getCurrentOrigin()
      });
      if (!result?.ok) return result || { ok: false, error: t("error.siteAccess") };
    }
    if (settings?.enabled && settings.showPagePrompt && !suppressPrompt && !forgetSite && !currentSiteQuiet) {
      CurrencyPageUi.showPageConvertPrompt();
    } else CurrencyPageUi.removePageConvertPrompt();
    return { ok: true };
  }

  async function clearPromptConversion() {
    invalidatePendingPageCommands();
    clearRenderedConversions();
    pricesRestored = true;
    await updateBadge(0);
    return { ok: true };
  }

  function clearRenderedConversions() {
    CurrencyPageConverter.clearConversions();
    renderedConversionSettingsKey = null;
    pageConverted = false;
    convertedForAllSites = false;
  }

  function conversionSettingsKey(value) {
    return JSON.stringify(CurrencySettings.RATE_AFFECTING_KEYS.map((key) => value?.[key]));
  }

  async function failClosedSettingsReload(reloadGeneration) {
    if (reloadGeneration !== pageCommandGeneration) return;
    const disabledSettings = {
      ...CurrencySettings.DEFAULTS,
      ...settings,
      enabled: false,
      showPagePrompt: false
    };
    adoptSettings(disabledSettings, settings);
    clearRenderedConversions();
    CurrencyPageUi.clearTransientUi();
    CurrencyPageUi.removePageConvertPrompt();
    await updateBadge(0);
  }

  function getSiteStatus() {
    return ExtensionAPI.runtime.sendMessage({ type: M.GET_SITE_STATUS, origin: getCurrentOrigin() });
  }

  // The prompt offers "Always convert on this site" only where that would change
  // something: not on a remembered site, and not while every site converts anyway.
  async function canRememberCurrentSite() {
    if (!settings?.enabled || settings.autoConvertAllSites) return false;
    const status = await getSiteStatus();
    return Boolean(status?.ok && !status.remembered);
  }

  async function rememberCurrentSite() {
    const result = await ExtensionAPI.runtime.sendMessage({
      type: M.REMEMBER_SITE,
      origin: getCurrentOrigin()
    });
    return result?.ok ? { ok: true } : { ok: false };
  }

  // The storage change this causes reloads the page's settings, which then hides
  // or offers the prompt; nothing else needs doing here.
  async function setCurrentSiteQuiet(quiet) {
    const result = await ExtensionAPI.runtime.sendMessage({
      type: M.SET_SITE_QUIET,
      origin: getCurrentOrigin(),
      quiet,
      ...(!quiet && endedAutoConvert ? { autoConvert: endedAutoConvert } : {})
    });
    if (result?.ok) {
      currentSiteQuiet = quiet;
      endedAutoConvert = result.autoConvert || null;
    }
    return result?.ok ? { ok: true } : { ok: false };
  }

  // The popup's "Show conversion notification", for every site. As above, the
  // storage change hides or offers the prompt.
  async function setPagePromptShown(showPagePrompt) {
    const result = await ExtensionAPI.runtime.sendMessage({
      type: M.UPDATE_SETTINGS,
      origin: getCurrentOrigin(),
      payload: { showPagePrompt }
    });
    return result?.ok ? { ok: true } : { ok: false };
  }

  function getCurrentOrigin() {
    return /^https?:$/.test(window.location.protocol) ? window.location.origin : window.location.href;
  }

  function changeAffectsCurrentOrigin(change) {
    const origin = getCurrentOrigin();
    return change?.oldValue?.[origin] !== change?.newValue?.[origin];
  }

  function sitePreferenceWasRemovedFromCurrentOrigin(change) {
    const origin = getCurrentOrigin();
    return change?.oldValue?.[origin] === true && change?.newValue?.[origin] !== true;
  }

  // clickedText is what the right-click menu says is selected. It is used when the page's
  // own selection is something else: the text is then in a frame or a text field.
  async function convertCurrentSelection(clickedText = "") {
    if (!settings?.enabled) {
      CurrencyPageUi.showToast(t("toast.turnOnFirst"));
      return { ok: false, error: t("error.off") };
    }
    const selection = window.getSelection();
    const selected = selection && selection.rangeCount > 0 && !selection.isCollapsed
      ? selection.toString().trim()
      : "";
    const clicked = typeof clickedText === "string" ? clickedText.trim() : "";
    // The menu's copy may join lines and be cut short, so only its beginning is compared.
    const bare = (value) => value.replace(/\s+/g, "");
    const inPage = Boolean(selected) && (!clicked || bare(selected).startsWith(bare(clicked).slice(0, 50)));
    const text = inPage ? CurrencyPageConverter.readSelectedText(selection) : clicked;
    if (inPage && !text) {
      CurrencyPageUi.showToast(t("convert.selectionUnknown"));
      return { ok: false, error: t("convert.selectionUnknown") };
    }
    if (!text) {
      CurrencyPageUi.showToast(t("toast.selectPrice"));
      return { ok: false, error: t("error.noSelection") };
    }

    const result = await convertSelectionText(text, inPage ? selection.anchorNode?.parentElement : null);
    const stale = result?.staleRates
      ? ` ${t(result.cacheAgeLabel ? "rate.cachedAge" : "rate.cached", { age: result.cacheAgeLabel })}`
      : "";
    CurrencyPageUi.showToast(
      result?.ok
        ? `${result.original} (${result.sourceCurrency}) = ${result.converted}.${stale}`
        : result?.error || t("toast.selectionFailed")
    );
    return result;
  }

  function showConversionResult(result) {
    if (result?.ok && result.count > 0) {
      const detected = settings.fromCurrency === "AUTO"
        ? ` ${t("toast.detected", { currencies: result.detectedCurrencies })}`
        : "";
      const rateLine = result.rateProvider
        ? t("toast.rateVia", { date: result.rateDate, provider: result.rateProvider })
        : t("toast.rate", { date: result.rateDate });
      const cached = result.staleRates
        ? ` (${t(result.cacheAgeLabel ? "toast.cachedSuffixAge" : "toast.cachedSuffix", {
          age: result.cacheAgeLabel
        })})`
        : "";
      const rate = result.rateDate ? ` ${rateLine}${cached}.` : "";
      const scan = result.scanLimited ? ` ${t("toast.scanLimited")}` : "";
      const failed = result.rateFailure ? ` ${result.rateFailure}` : "";
      CurrencyPageUi.showToast(
        `${t("toast.converted", { count: result.count })}${detected}${rate}${failed}${scan}`,
        {
          actionLabel: t("page.prompt.undo"),
          onAction: () => clearSiteConversion({ suppressPrompt: true }),
          // It sits over the shop's header, so it leaves after 8 seconds on
          // screen; Restore original prices in the popup still undoes it.
          autoDismiss: true,
          duration: 8000
        }
      );
    } else if (result?.reportReason) {
      closeFailureToast = CurrencyPageUi.showToast(
        `${result.error || t("toast.noPrices")} ${t("page.report.note", { site: location.hostname })}`,
        {
          actionLabel: t("page.report.action"),
          addressPath: CurrencyPageAddress.pathOf(location.href),
          onAction: (address) => reportFromToast({
            reason: result.reportReason,
            details: result.reportDetails,
            ...address
          }),
          autoDismiss: true,
          duration: 10000
        }
      );
    } else {
      closeFailureToast = CurrencyPageUi.showToast(result?.error || t("toast.noPrices"));
    }
  }

  async function reportFromToast(report) {
    const result = await reportCurrentSite(report);
    if (result?.ok) CurrencyPageUi.showToast(t("page.report.sent"));
    else if (result?.consentWindow) CurrencyPageUi.showToast(t("page.report.confirmWindow"));
    else return result;
    return { ok: true };
  }

  // One report per page is enough. Pressing again, from the prompt or a toast,
  // thanks you again without sending a second one, unless it adds a page address
  // that has not been sent yet.
  async function reportCurrentSite({
    reason,
    details = CurrencyPageConverter.currentReportDetails(),
    path,
    includePath
  }) {
    const address = includePath && path ? path : "";
    if (sentReports.has(address) || (!address && sentReports.size)) return { ok: true };
    let result;
    try {
      result = CurrencyI18n.localize(await ExtensionAPI.runtime.sendMessage({
        type: M.REPORT_SITE,
        reason,
        details,
        path,
        includePath,
        to: settings?.toCurrency,
        language: CurrencyI18n.language()
      }));
    } catch (_error) {
      result = null;
    }
    if (result?.ok) sentReports.add(address);
    return result || { ok: false, error: t("error.reportFailed") };
  }

  // Once the extension has been updated, this page's copy of it cannot send at all, and
  // the browser says so by throwing: Undo then put the prices back and called it failed.
  async function sendSafely(message) {
    try {
      return await ExtensionAPI.runtime.sendMessage(message);
    } catch (_error) {
      return null;
    }
  }

  // An open popup hears this message too, and keeps its buttons in step with the page.
  function updateBadge(count) {
    // The button still belongs to the page on screen: see whenPageIsShown.
    if (document.prerendering) return Promise.resolve();
    badgeCount = count;
    return sendSafely({ type: M.SET_BADGE, count, page: readPageState() });
  }

  function readPageState() {
    const converted = CurrencyPageConverter.hasConversions();
    return {
      converted,
      address: window.location.href,
      detectedCurrency: converted ? CurrencyDetector.getPageCurrencyDetection().currency || null : null
    };
  }

  // One page counts as one use, however often it is converted again, so the
  // rating reminder waits for pages where the extension actually helped.
  // The count is the prices the page's first conversion found; it feeds the
  // popup's local "prices converted" line and is never sent anywhere.
  function recordSuccess(count) {
    if (successRecorded) return;
    successRecorded = true;
    sendSafely({ type: M.RECORD_SUCCESS, count: Number.isInteger(count) ? count : 1 }).then((result) => {
      if (result?.askOnPage) window.setTimeout(askForRating, RATING_ASK_DELAY_MS);
    });
  }

  // The page that brings the count to five asks once. The short wait lets the
  // conversion's own notice appear first, so the ask stacks above it.
  function askForRating() {
    CurrencyPageUi.showReviewRequest({
      onRate: () => ExtensionAPI.runtime.sendMessage({ type: M.OPEN_REVIEW_PAGE }),
      onDismiss: () => {
        sendSafely({ type: M.DISMISS_REVIEW_PROMPT });
      },
      onReport: () => reportCurrentSite({ reason: "failed" }),
      onHelp: () => ExtensionAPI.runtime.sendMessage({
        type: M.OPEN_HELP_PAGE,
        language: CurrencyI18n.language()
      })
    });
  }
})();
