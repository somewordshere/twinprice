(function initializePageConverter(global) {
  const t = (key, params) => global.CurrencyI18n.t(key, params);
  const SKIP_TAGS = new Set([
    "SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "SELECT", "OPTION",
    "CODE", "PRE", "SVG", "CANVAS"
  ]);
  // Elements inside an SVG keep their lowercase names ("text", "tspan"), so
  // SKIP_TAGS never matched them: a chart's "79,99 €" label got a badge drawn
  // over the chart.
  const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
  const OWNED_SELECTOR = "ccp-conversion[data-ccp-owned='true']";
  const UI_SELECTOR = ".ccp-toast, .ccp-selection-popup, .ccp-page-prompt";
  const OWNED_OR_UI_SELECTOR = `${OWNED_SELECTOR}, ${UI_SELECTOR}`;
  const MAX_TEXT_NODES_PER_SCAN = 5000;
  const MAX_TEXT_NODES_INSPECTED_PER_SCAN = 20000;
  const MAX_SPLIT_CANDIDATES_PER_SCAN = 1000;
  const MAX_SHADOW_HOSTS_PER_SCAN = 10000;
  const MAX_PENDING_ROOTS = 100;
  const DOM_WRITE_BATCH_SIZE = 200;
  const COUNT_CHECK_DELAY_MS = 1000;
  // How often a price is written again when something on the page takes it back at
  // once, and how often copies in one place are taken back, before both are left alone.
  const MAX_REPEATED_WRITES = 5;
  const TAKEN_BACK_AT_ONCE_MS = 100;
  const MAX_DISCOVERY_TEXT_NODES = 6000;
  const MAX_DISCOVERY_PRICE_ELEMENTS = 300;
  // Digits, or a kanji amount before 円 or 元 ("五千円", "一万円").
  const POSSIBLE_PRICE_TEXT_PATTERN = new RegExp(`${CurrencyNumberParser.DIGIT}|[十百千万萬億亿][円元]`, "u");
  // Only a first sieve: the detector reads what passes with each marker's full
  // guards. Built with those guards too, every page paid about a second in Chrome
  // to build and first run it (see buildLooseMarkerPattern).
  const QUICK_CURRENCY_MARKER_PATTERN = new RegExp(
    [...new Set(Object.entries(CurrencyCatalog.CURRENCY_META).flatMap(([currency, meta]) =>
      [currency, ...(meta.codeSpellings || []), ...meta.symbols, ...(meta.aliases || []), ...(meta.sharedSymbols || [])]
    ))]
      .map(CurrencyNumberParser.buildLooseMarkerPattern)
      .sort((a, b) => b.length - a.length)
      .join("|") +
      "|(?<![A-Za-z])[A-Z]{3}(?![A-Za-z])" +
      // Prices with no symbol: "1 390:-", "2 990,-", "29.-", "85p", "99¢", and unit
      // prices in cents: "191.9c/L", "28,9 ct/kWh".
      "|[0-9][.,:][-–]|[0-9]p(?![A-Za-z])|¢|[0-9][\\s\\u00a0]?(?:c|ct|Cent)[\\s\\u00a0]*\\/",
    "u"
  );
  const PRICE_FRAGMENT_SELECTOR = [
    ".a-offscreen",
    ".a-price-symbol",
    ".a-price-whole",
    ".a-price-decimal",
    ".a-price-fraction"
  ].join(",");
  const SPLIT_CANDIDATE_SELECTOR = [
    "[itemprop*='price' i]",
    "[class*='price' i]",
    "[id*='price' i]",
    "[data-price]",
    "[data-testid*='price' i]",
    "[aria-label*='price' i]"
  ].join(",");
  const SPLIT_INTEGER_PATTERN = /^\d+(?:[\s .']\d{3})*[.,]?$/u;
  // The integer at the very end of a text node, right before its raised cents:
  // "89" in "89<sup>99</sup> Lei", "1389." in "пцд 1389.<sup>00</sup> €".
  const SPLIT_TEXT_INTEGER_PATTERN = /(?<![\d.,'])\d+(?:[ .'\u00a0\u202f]\d{3})*[.,]?$/u;
  const SPLIT_FRACTION_START_PATTERN = /^\s*\d{2}(?!\d)/u;
  // A table, a list, or a table row with several cells holds several things, so
  // its text read as one runs them together: a market table's "USD/JPY 155.23" and
  // "EUR/HUF 395.20" rows became "155.23EUR/HUF 395.20USD/INR", and its 395.20
  // a price in US dollars. A split price sits inside one cell or item.
  const MULTI_ITEM_TAGS = new Set(["TABLE", "THEAD", "TBODY", "TFOOT", "UL", "OL", "DL"]);
  const SPLIT_PART_CLASS_PATTERN =
    /(?:^|[-_\s])(?:major|minor|int|integer|dec|decimal|whole|fraction|frac|cents?)(?=$|[-_\s])/i;
  // A decimal point or comma in an element of its own: IKEA's
  // <span class="pipcom-price__separator">.</span>.
  const SEPARATOR_ONLY_PATTERN = /^\s*[.,]\s*$/u;
  // A copy of a price for screen readers only, beside the copy people see: IKEA's
  // "pipcom-price__sr-text", "sr-only", "visually-hidden". (Amazon's a-offscreen is
  // read in its place: see splitPriceText.)
  const SCREEN_READER_CLASS_PATTERN =
    /(?:^|[-_\s])(?:sr|sr-only|sr-text|visually-hidden|visuallyhidden|screen-reader-text|screenreader)(?=$|[-_\s])/i;

  let settings = null;
  let activeRatesByBase = {};
  let activeRateMetaByBase = {};
  let currentConversion = null;
  let queuedConversion = null;
  let conversionGeneration = 0;
  let discoveryCallback = null;
  let watchedChangeListener = null;
  let countCheckTimer = null;
  let observedUrl = window.location.href;
  let splitPriceRecords = new WeakMap();
  // Badge → the inline styles it set to hide a split price's own nodes. A Map, not
  // a WeakMap, so clearing can reach badges the shop already took off the page.
  const hiddenOriginals = new Map();
  // The website's text node → when its prices were last written and how often the
  // website put its own text back at once.
  const rewrites = new WeakMap();
  // The parent of copied prices → how often copies there were taken back.
  const takenBack = new WeakMap();
  const conversionRegistry = CurrencyConversionRegistry.create({
    restoreWrapper: (wrapper) => {
      releaseOriginalContent(wrapper);
      CurrencyConversionRegistry.restoreConvertedWrapper(wrapper);
    },
    updateWrapperPresentation: updateConvertedPresentation
  });
  const discoveryScheduler = CurrencyMutationRootScheduler.create({
    rootProvider: () => document.body,
    onFlush: inspectDiscoveryRoots,
    onError: () => {},
    shouldIgnore: isOwnedElement,
    maxPendingRoots: MAX_PENDING_ROOTS,
    maxShadowHosts: MAX_SHADOW_HOSTS_PER_SCAN,
    idleTimeout: 300,
    fallbackDelay: 75
  });
  const conversionScheduler = CurrencyMutationRootScheduler.create({
    rootProvider: () => document.body,
    onFlush: convertMutationRoots,
    onBeforeMutations: handleObservedMutations,
    onError: () => {},
    shouldIgnore: isOwnedElement,
    maxPendingRoots: MAX_PENDING_ROOTS,
    maxShadowHosts: MAX_SHADOW_HOSTS_PER_SCAN,
    idleTimeout: 750,
    fallbackDelay: 150
  });

  function configure(nextSettings) {
    cancelPendingConversion();
    settings = Object.freeze({ ...nextSettings });
    activeRatesByBase = {};
    activeRateMetaByBase = {};
  }

  function updatePresentation(nextSettings) {
    if (!settings) {
      settings = Object.freeze({ ...nextSettings });
      return;
    }
    const presentation = Object.fromEntries(CurrencySettings.PRESENTATION_KEYS.map((key) => [
      key,
      nextSettings[key]
    ]));
    settings = Object.freeze({ ...settings, ...presentation });
    writeToPage(() => conversionRegistry.updatePresentation(settings));
  }

  // Every change the extension makes to a watched page goes through here, so that the
  // changes the observer reports are the website's own.
  function writeToPage(write) {
    conversionScheduler.deliverRecords();
    try {
      return write();
    } finally {
      conversionScheduler.discardRecords();
    }
  }

  function runSiteConversion(options = {}) {
    if (!settings?.enabled) {
      return Promise.resolve({ ok: false, error: t("error.off") });
    }

    const request = createConversionRequest(options);
    if (!currentConversion || currentConversion.generation !== request.generation) {
      return startConversionRequest(request);
    }
    if (conversionRequestCovers(currentConversion, request)) return currentConversion.promise;
    return enqueueConversionRequest(request);
  }

  function createConversionRequest(options = {}) {
    const roots = options.roots || null;
    return {
      generation: conversionGeneration,
      runSettings: settings,
      fullScan: roots === null,
      clearExisting: options.clearExisting !== false,
      observe: options.observe !== false,
      roots,
      waiters: []
    };
  }

  function startConversionRequest(request) {
    const task = { ...request, promise: null };
    task.promise = performConversion({
      clearExisting: request.clearExisting,
      observe: request.observe,
      roots: request.roots
    }, request.generation, request.runSettings).finally(() => {
      if (currentConversion !== task) return;
      currentConversion = null;
      startQueuedConversion(request.generation);
    });
    currentConversion = task;
    return task.promise;
  }

  function conversionRequestCovers(active, request) {
    return active.fullScan && request.fullScan &&
      (active.clearExisting || !request.clearExisting) &&
      (active.observe || !request.observe);
  }

  function enqueueConversionRequest(request) {
    if (!queuedConversion || queuedConversion.generation !== request.generation) {
      queuedConversion = { ...request, roots: request.roots ? new Set(request.roots) : null, waiters: [] };
    } else {
      queuedConversion.clearExisting ||= request.clearExisting;
      queuedConversion.observe ||= request.observe;
      if (request.fullScan) {
        queuedConversion.fullScan = true;
        queuedConversion.roots = null;
      } else if (!queuedConversion.fullScan) {
        for (const root of request.roots || []) queuedConversion.roots.add(root);
      }
    }
    return new Promise((resolve, reject) => {
      queuedConversion.waiters.push({ resolve, reject });
    });
  }

  function startQueuedConversion(completedGeneration) {
    const request = queuedConversion;
    if (!request || request.generation !== completedGeneration) return;
    queuedConversion = null;
    if (!isCurrentRun(request.generation, request.runSettings)) {
      const result = cancelledConversionResult();
      for (const waiter of request.waiters) waiter.resolve(result);
      return;
    }
    if (request.roots instanceof Set) request.roots = [...request.roots];
    startConversionRequest(request).then(
      (result) => request.waiters.forEach((waiter) => waiter.resolve(result)),
      (error) => request.waiters.forEach((waiter) => waiter.reject(error))
    );
  }

  async function performConversion({
    clearExisting = true,
    observe = true,
    roots = null
  } = {}, generation, runSettings) {
    if (!isCurrentRun(generation, runSettings)) return cancelledConversionResult();
    if (clearExisting) writeToPage(removeConversionsOnly);
    const scanRoots = normalizeRoots(roots || [document.body]);
    writeToPage(() => takeBackCopies(scanRoots));
    const textScan = collectTextNodes(scanRoots);
    const textPlans = textScan.nodes
      .map((node) => ({
        node,
        originalText: node.nodeValue,
        matches: withSizeWordAfter(node, CurrencyDetector.findMatchesForContext(
          node.nodeValue,
          elementAround(node),
          settings
        ))
      }))
      .filter((plan) => plan.matches.length);
    const applicablePlans = joinSizeWordPlans(textPlans);
    const splitPlans = collectSplitPricePlans(scanRoots, textScan.splitCandidates);
    const bases = collectSourceCurrencies(textPlans, splitPlans);

    if (bases.size === 0) {
      if (observe && isCurrentRun(generation, runSettings)) startWatching();
      return buildNoMatchesResult(textPlans, splitPlans);
    }

    const baseList = [...bases];
    // A tab can stay open for days with the rates its offer fetched. A pass over the
    // whole page asks again (the background answers from its cache while that is
    // fresh); prices the page adds later keep the rate of the ones beside them.
    const rateResults = await Promise.all(baseList.map((base) => ensureRates(base, { refresh: roots === null })));
    if (!isCurrentRun(generation, runSettings)) return cancelledConversionResult();
    const rateError = rateResults.find((result) => !result.ok);
    const failedBases = baseList.filter((_base, index) => !rateResults[index].ok);
    // Before the prices are written: writing thousands leaves pauses in which the
    // website can change the ones already there.
    if (observe) startWatching();
    const applied = await applyPlansInBatches(
      applicablePlans,
      splitPlans,
      generation,
      runSettings
    );
    if (applied.cancelled || !isCurrentRun(generation, runSettings)) {
      return cancelledConversionResult();
    }
    const count = applied.count;

    const usedMeta = baseList
      .filter((base) => !failedBases.includes(base))
      .map((base) => activeRateMetaByBase[base])
      .filter(Boolean);
    // When some currencies converted and another's rates failed, the result is a
    // success, and those prices were left as they were without a word. Name them.
    const rateFailure = count > 0 && failedBases.length
      ? `${failedBases.join(", ")}: ${rateError.error || t("convert.ratesFailed")}`
      : null;
    return {
      ok: count > 0,
      count,
      detectedCurrency: CurrencyDetector.getPageCurrencyDetection().currency,
      detectionConfidence: CurrencyDetector.getPageCurrencyDetection().confidence,
      detectedCurrencies: CurrencyDetector.describeDetectedCurrencies(textPlans, splitPlans),
      rateDate: usedMeta.map((meta) => meta.date).filter(Boolean).sort().at(-1) || null,
      staleRates: usedMeta.some((meta) => meta.stale),
      rateProvider: [...new Set(usedMeta.map((meta) => meta.provider).filter(Boolean))].join(", ") || null,
      cacheAgeLabel: cacheAgeLabel(usedMeta
        .filter((meta) => meta.stale && Number.isFinite(meta.cacheAgeMs))
        .sort((a, b) => b.cacheAgeMs - a.cacheAgeMs)[0]),
      rateWarning: [...new Set([...usedMeta.map(rateWarning), rateFailure].filter(Boolean))].join(" ") || null,
      rateFailure,
      scanLimited: textScan.limited,
      scannedTextNodes: textScan.nodes.length,
      inspectedTextNodes: textScan.inspected,
      error: count === 0
        ? rateError?.error || t("convert.noneConverted")
        : undefined,
      // A rate outage is not the website's fault, so it offers no report.
      reportReason: count === 0 && !rateError ? "failed" : null,
      reportDetails: reportDetails(runSettings)
    };
  }

  function buildNoMatchesResult(textPlans, splitPlans) {
    const detection = CurrencyDetector.getPageCurrencyDetection();
    const sameAsTarget = settings.fromCurrency === "AUTO" && detection.currency === settings.toCurrency;
    const autoDetectionFailed = settings.fromCurrency === "AUTO" &&
      (!detection.currency || detection.confidence === "low");
    // The source currency was picked by hand and the page clearly uses another
    // one. That is the setting's doing, not the website's.
    const otherCurrencyPicked = settings.fromCurrency !== "AUTO" &&
      Boolean(detection.currency) &&
      detection.confidence !== "low" &&
      detection.currency !== settings.fromCurrency;
    return {
      ok: false,
      count: 0,
      detectedCurrency: detection.currency,
      detectionConfidence: detection.confidence,
      detectedCurrencies: CurrencyDetector.describeDetectedCurrencies(textPlans, splitPlans),
      error: sameAsTarget
        ? t("convert.sameAsTarget", { currency: settings.toCurrency })
        : autoDetectionFailed
          ? t("convert.lowConfidence")
          : settings.fromCurrency !== "AUTO"
            ? t("convert.manualNotFound", { currency: settings.fromCurrency })
            : t("convert.noPrices"),
      // Which kind of "Report this website" fits. A page already in the target
      // currency is working as intended, so it offers none, and neither does a page
      // in another currency than the one picked by hand.
      reportReason: sameAsTarget || otherCurrencyPicked ? null : autoDetectionFailed ? "no-currency" : "no-prices",
      reportDetails: reportDetails(settings)
    };
  }

  // What a website report says about the currency, so a setting that does not fit
  // the page can be told from a page Twinprice reads wrongly.
  function reportDetails(usedSettings) {
    const detection = CurrencyDetector.getPageCurrencyDetection();
    return {
      from: usedSettings?.fromCurrency || "AUTO",
      detected: detection.currency || null,
      confidence: detection.currency ? detection.confidence : null
    };
  }

  function currentReportDetails() {
    return reportDetails(settings);
  }

  async function convertSelectionText(selectedText, element) {
    if (!settings?.enabled) return { ok: false, error: t("error.off") };
    const generation = conversionGeneration;
    const runSettings = settings;
    const matches = CurrencyDetector.findMatchesForContext(
      selectedText,
      element,
      runSettings,
      { selection: true }
    );
    if (matches.length > 1) {
      return { ok: false, error: t("convert.selectOne") };
    }
    const match = matches[0];

    if (!match) {
      // A price that is already in the target currency is not "unidentified": say so.
      const alreadyTarget = CurrencyDetector.findMatchesForContext(
        selectedText,
        element,
        runSettings,
        { selection: true, keepTarget: true }
      );
      if (alreadyTarget.length === 1 && alreadyTarget[0].currency === runSettings.toCurrency) {
        return {
          ok: false,
          error: t("convert.selectionSameAsTarget", { currency: runSettings.toCurrency })
        };
      }
      return {
        ok: false,
        error: settings.fromCurrency === "AUTO"
          ? t("convert.selectionUnknown")
          : t("convert.selectionMismatch", { currency: settings.fromCurrency })
      };
    }

    const ratesResult = await ensureRates(match.currency, { refresh: !hasConversions() });
    if (!isCurrentRun(generation, runSettings)) {
      return { ok: false, cancelled: true, error: t("convert.selectionCancelled") };
    }
    if (!ratesResult?.ok) return ratesResult;
    const meta = activeRateMetaByBase[match.currency] || {};
    return {
      ok: true,
      original: selectedText,
      sourceCurrency: match.currency,
      converted: convertAmount(match.amount, match.currency),
      rateDate: meta.date || null,
      staleRates: Boolean(meta.stale),
      rateProvider: meta.provider || null,
      cacheAgeLabel: cacheAgeLabel(meta),
      rateWarning: rateWarning(meta)
    };
  }

  function normalizeRoots(roots) {
    const expanded = new Set();
    for (const root of roots.filter(Boolean)) collectOpenRoots(root, expanded);
    const unique = [...expanded].filter((root) => root.isConnected !== false);
    return unique.filter((root, index) => !unique.some((other, otherIndex) =>
      index !== otherIndex && other !== root && other.nodeType === Node.ELEMENT_NODE &&
      !root.host && other.contains?.(root)
    ));
  }

  function detectPagePrices({ roots = null } = {}) {
    if (!settings?.enabled || !document.body) return { found: false, currencies: [] };
    const scanRoots = normalizeRoots(roots || [document.body]);
    const priceElements = new Set();

    for (const root of scanRoots) {
      if (![Node.ELEMENT_NODE, Node.DOCUMENT_FRAGMENT_NODE].includes(root.nodeType) || isOwnedElement(root)) continue;
      if (root.matches?.(SPLIT_CANDIDATE_SELECTOR)) priceElements.add(root);
      for (const element of root.querySelectorAll?.(SPLIT_CANDIDATE_SELECTOR) || []) {
        priceElements.add(element);
        if (priceElements.size >= MAX_DISCOVERY_PRICE_ELEMENTS) break;
      }
      if (priceElements.size >= MAX_DISCOVERY_PRICE_ELEMENTS) break;
    }

    const prioritizedPriceElements = [...priceElements];
    prioritizeViewportElements(prioritizedPriceElements);
    for (const element of prioritizedPriceElements) {
      if (
        element.namespaceURI === SVG_NAMESPACE ||
        isHiddenPriceElement(element) ||
        element.isContentEditable ||
        !isRendered(element) ||
        element.closest(OWNED_OR_UI_SELECTOR)
      ) continue;
      const text = element.textContent?.trim();
      if (!text || text.length > 120) continue;
      const matches = CurrencyDetector.findMatchesForContext(splitPriceText(element, text), element, settings);
      const currencies = usableDiscoveryCurrencies(matches);
      if (currencies.length) return { found: true, currencies };
    }

    let inspected = 0;
    for (const root of scanRoots) {
      if (root.nodeType === Node.TEXT_NODE) {
        const currencies = discoveryCurrenciesForTextNode(root);
        if (currencies.length) return { found: true, currencies };
        continue;
      }
      if (![Node.ELEMENT_NODE, Node.DOCUMENT_FRAGMENT_NODE].includes(root.nodeType) || isOwnedElement(root)) continue;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walker.nextNode() && inspected < MAX_DISCOVERY_TEXT_NODES) {
        inspected += 1;
        const currencies = discoveryCurrenciesForTextNode(walker.currentNode);
        if (currencies.length) return { found: true, currencies };
      }
      if (inspected >= MAX_DISCOVERY_TEXT_NODES) break;
    }
    return { found: false, currencies: [] };
  }

  function discoveryCurrenciesForTextNode(node) {
    if (!acceptTextNode(node)) return [];
    return usableDiscoveryCurrencies(CurrencyDetector.findMatchesForContext(
      node.nodeValue,
      elementAround(node),
      settings
    ));
  }

  function usableDiscoveryCurrencies(matches) {
    return [...new Set((matches || [])
      .map((match) => match.currency)
      .filter((currency) => currency && currency !== settings.toCurrency))];
  }

  function prefetchRates(currencies) {
    const bases = [...new Set(currencies || [])]
      .filter((currency) => currency && currency !== settings?.toCurrency)
      .slice(0, 3);
    if (!bases.length) return Promise.resolve([]);
    return Promise.allSettled(bases.map((base) => ensureRates(base)));
  }

  // Read-only view of an already-loaded rate, for surfaces that want to show what
  // a conversion would give before the user commits to it. Never fetches.
  function describeRate(baseCurrency) {
    const rate = activeRatesByBase[baseCurrency]?.[settings?.toCurrency];
    if (!Number.isFinite(rate)) return null;
    const meta = activeRateMetaByBase[baseCurrency] || {};
    return {
      base: baseCurrency,
      quote: settings.toCurrency,
      rate,
      date: meta.date || null,
      stale: Boolean(meta.stale),
      cacheAgeLabel: cacheAgeLabel(meta)
    };
  }

  // Rate details are worded when shown, not when fetched, so a language change on
  // the open page reaches them too.
  function cacheAgeLabel(meta) {
    return meta?.cached ? global.CurrencyI18n.age(meta.cacheAgeMs) : null;
  }

  function rateWarning(meta) {
    return global.CurrencyI18n.describe(meta.warningKey, meta.warningParams, meta.warning) || null;
  }

  function startDiscovering(onFound) {
    if (!settings?.enabled || !document.body || typeof MutationObserver === "undefined") return;
    discoveryCallback = onFound;
    discoveryScheduler.start(document.body);
    // The first look can come before the page is laid out. Suning's prices are in
    // the HTML but have no size until its stylesheets load, which changes no node,
    // so the observer above never shows them again. Look at the whole page once
    // more when loading ends.
    if (document.readyState !== "complete") {
      window.addEventListener("load", () => {
        if (discoveryCallback === onFound && document.body) inspectDiscoveryRoots([document.body]);
      }, { once: true });
    }
  }

  function inspectDiscoveryRoots(roots) {
    if (!roots.length || !settings?.enabled) return;
    takeBackCopies(normalizeRoots(roots));
    discoveryScheduler.discardRecords();
    if (settings.fromCurrency === "AUTO") CurrencyDetector.recheckPageCurrencyDetection();
    const detection = detectPagePrices({ roots });
    if (!detection.found) return;
    const callback = discoveryCallback;
    stopDiscovering();
    prefetchRates(detection.currencies).catch(() => {});
    callback?.(detection);
  }

  function stopDiscovering() {
    discoveryScheduler.stop();
    discoveryCallback = null;
  }

  function isDiscovering() {
    return discoveryCallback !== null;
  }

  function collectOpenRoots(root, output) {
    output.add(root);
    if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    if (root.shadowRoot) collectOpenRoots(root.shadowRoot, output);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let inspected = 0;
    while (walker.nextNode() && inspected < MAX_SHADOW_HOSTS_PER_SCAN) {
      inspected += 1;
      if (walker.currentNode.shadowRoot) collectOpenRoots(walker.currentNode.shadowRoot, output);
    }
  }

  function collectTextNodes(roots) {
    const nodes = new Set();
    const splitCandidates = new Set();
    // The price elements are walked first, then the whole root again: a node seen
    // in the first walk is not read, nor counted, a second time.
    const scanState = { inspected: 0, seen: new Set() };
    let limited = false;

    for (const root of roots) {
      if (nodes.size >= MAX_TEXT_NODES_PER_SCAN) {
        limited = true;
        break;
      }
      if (![Node.ELEMENT_NODE, Node.DOCUMENT_FRAGMENT_NODE].includes(root.nodeType) || isOwnedElement(root)) continue;
      const priceRoots = [];
      if (root.matches?.(SPLIT_CANDIDATE_SELECTOR)) priceRoots.push(root);
      for (const element of root.querySelectorAll?.(SPLIT_CANDIDATE_SELECTOR) || []) {
        priceRoots.push(element);
        if (priceRoots.length >= MAX_SPLIT_CANDIDATES_PER_SCAN) break;
      }
      prioritizeViewportElements(priceRoots);
      for (const priceRoot of priceRoots) {
        limited = collectTextNodesFromRoot(priceRoot, nodes, splitCandidates, scanState) || limited;
        if (nodes.size >= MAX_TEXT_NODES_PER_SCAN) break;
      }
    }

    for (const root of roots) {
      if (nodes.size >= MAX_TEXT_NODES_PER_SCAN) {
        limited = true;
        break;
      }
      if (root.nodeType === Node.TEXT_NODE) {
        if (acceptTextNode(root)) nodes.add(root);
        continue;
      }
      if (![Node.ELEMENT_NODE, Node.DOCUMENT_FRAGMENT_NODE].includes(root.nodeType) || isOwnedElement(root)) continue;
      limited = collectTextNodesFromRoot(root, nodes, splitCandidates, scanState) || limited;
      if (scanState.inspected >= MAX_TEXT_NODES_INSPECTED_PER_SCAN) break;
    }
    return {
      nodes: [...nodes],
      splitCandidates: [...splitCandidates],
      limited,
      inspected: scanState.inspected
    };
  }

  function collectTextNodesFromRoot(root, nodes, splitCandidates, scanState) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (scanState.seen.has(walker.currentNode)) continue;
      scanState.seen.add(walker.currentNode);
      scanState.inspected += 1;
      collectSplitCandidateForTextNode(walker.currentNode, splitCandidates);
      if (acceptTextNode(walker.currentNode)) {
        nodes.add(walker.currentNode);
      }
      if (nodes.size >= MAX_TEXT_NODES_PER_SCAN) return true;
      if (scanState.inspected >= MAX_TEXT_NODES_INSPECTED_PER_SCAN) return true;
    }
    return false;
  }

  function collectSplitCandidateForTextNode(node, splitCandidates) {
    const nodeText = node.nodeValue || "";
    if (
      !node.parentElement ||
      isSkippedElement(node.parentElement) ||
      !QUICK_CURRENCY_MARKER_PATTERN.test(nodeText)
    ) return;
    if (CurrencyDetector.findCurrencyMatches(nodeText, {
      pageDetection: CurrencyDetector.getPageCurrencyDetection()
    }).some((match) => !CurrencyDetector.closesPreviousAmount(nodeText, node.parentElement, match))) return;

    let element = node.parentElement;
    for (let level = 0; element && level < 3; level += 1, element = element.parentElement) {
      if (holdsSeveralItems(element)) return;
      const text = element.textContent?.trim();
      if (!text || text.length > 100 || continuesInNextSibling(element)) continue;
      if (!POSSIBLE_PRICE_TEXT_PATTERN.test(text) || !holdsSplitPrice(element)) continue;
      const matches = CurrencyDetector.findMatchesForContext(text, element, settings);
      if (!matches.some((match) => CurrencyDetector.hasCurrencyMarker(nodeText, match.currency))) {
        continue;
      }
      splitCandidates.add(element);
      return;
    }
  }

  // A plain predicate, not a NodeFilter: no TreeWalker here is given a filter
  // callback, and returning NodeFilter constants meant a rejected node (2) read
  // as truthy wherever a caller tested the result directly.
  function acceptTextNode(node) {
    if (!node.nodeValue?.trim() || !POSSIBLE_PRICE_TEXT_PATTERN.test(node.nodeValue)) {
      return false;
    }
    const parent = elementAround(node);
    if (
      !parent ||
      isSkippedElement(parent) ||
      (!QUICK_CURRENCY_MARKER_PATTERN.test(node.nodeValue) && !CurrencyDetector.isLikelyPriceElement(parent)) ||
      parent.isContentEditable ||
      parent.closest(PRICE_FRAGMENT_SELECTOR) ||
      // Loose text beside a split price's own badge is already converted as part
      // of that price, and in converted-only mode it is still there, just unseen.
      parent.querySelector(":scope > ccp-conversion[data-ccp-appended='true']") ||
      isSplitPriceFraction(node) ||
      isSplitPriceInteger(node) ||
      isHiddenPriceElement(parent) ||
      !isRendered(parent) ||
      parent.closest(OWNED_OR_UI_SELECTOR)
    ) {
      return false;
    }
    return true;
  }

  // The element a text stands in. For a text directly in a shadow root that is the
  // element the root belongs to.
  function elementAround(node) {
    return node.parentElement || node.parentNode?.host || null;
  }

  // Wikipedia writes "$31.856<span class="nowrap">&nbsp;</span>trillion": the size
  // word is in a text node of its own, and the amount read without it is a
  // trillionth of itself (and its three decimals read as thousands). The amount at
  // the end of a text node is read again with the text that follows it in the same
  // element. The match then also covers the nodes that hold the size word (its tail):
  // the badge goes after the word, and "converted only" hides the word too, or the
  // page would read "4,500,000 € million".
  function withSizeWordAfter(node, matches) {
    const value = node.nodeValue || "";
    const last = matches[matches.length - 1];
    if (!last || value.slice(last.index + last.raw.length).trim() || !node.parentElement) return matches;
    const nodes = followingTextNodes(node, 24);
    const following = nodes.map((next) => next.nodeValue).join("").slice(0, 24);
    if (!/^[\s\u00a0\u202f]*\p{L}/u.test(following)) return matches;
    const sized = CurrencyDetector.findMatchesForContext(`${value}${following}`, node.parentElement, settings)
      .find((match) => match.index === last.index && match.index + match.raw.length > value.length);
    if (!sized || sized.currency !== last.currency) return matches;
    const tail = [];
    let remaining = sized.index + sized.raw.length - value.length;
    for (const next of nodes) {
      if (remaining <= 0) break;
      const text = next.nodeValue;
      const length = Math.min(text.length, remaining);
      remaining -= length;
      if (!text.slice(0, length).trim()) continue;
      const parent = next.parentElement;
      // A size word that cannot be marked leaves the price as it is: read without the
      // word it would be a millionth of itself.
      if (
        !parent || isSkippedElement(parent) || parent.isContentEditable || isHiddenPriceElement(parent) ||
        !isRendered(parent) || parent.closest(OWNED_OR_UI_SELECTOR)
      ) return matches.slice(0, -1);
      tail.push({ node: next, originalText: text, length });
    }
    return [...matches.slice(0, -1), { ...last, raw: value.slice(last.index), amount: sized.amount, tail }];
  }

  // The text nodes after a text node, inside its own element, up to limit characters.
  function followingTextNodes(node, limit) {
    const walker = document.createTreeWalker(node.parentElement, NodeFilter.SHOW_TEXT);
    walker.currentNode = node;
    const nodes = [];
    let length = 0;
    while (length < limit && walker.nextNode()) {
      nodes.push(walker.currentNode);
      length += walker.currentNode.nodeValue.length;
    }
    return nodes;
  }

  // A node that holds another price's size word is written together with that price, so
  // its own plan, if it has one ("trillion, up from $2"), goes along with the word.
  function joinSizeWordPlans(plans) {
    const planOf = new Map(plans.map((plan) => [plan.node, plan]));
    const joined = new Set();
    for (const { matches } of plans) {
      const tail = matches.at(-1)?.tail;
      for (const part of tail || []) {
        part.plan = planOf.get(part.node) || null;
        if (part.plan) joined.add(part.plan);
      }
    }
    return joined.size ? plans.filter((plan) => !joined.has(plan)) : plans;
  }

  function collectSplitPricePlans(roots, discoveredElements = []) {
    const elements = new Set(discoveredElements);
    for (const root of roots) {
      if (![Node.ELEMENT_NODE, Node.DOCUMENT_FRAGMENT_NODE].includes(root.nodeType) || isOwnedElement(root)) continue;
      if (root.matches?.(SPLIT_CANDIDATE_SELECTOR)) elements.add(root);
      for (const element of root.querySelectorAll?.(SPLIT_CANDIDATE_SELECTOR) || []) {
        elements.add(element);
        if (elements.size >= MAX_SPLIT_CANDIDATES_PER_SCAN) break;
      }
      if (elements.size >= MAX_SPLIT_CANDIDATES_PER_SCAN) break;
    }

    // The innermost candidates first. Neptun's price block holds "29.999 ден.",
    // "21.999 ден." and "48 x haPPy рата 565 ден." in separate blocks whose text
    // runs together ("ден.48"), so planned as one it read as 0.48 denars. Each
    // inner block holds one price, and planning it first keeps the outer one out.
    const plans = [];
    const depths = new Map([...elements].map((element) => [element, elementDepth(element)]));
    for (const element of [...elements].reverse().sort((a, b) => depths.get(b) - depths.get(a))) {
      if (
        !holdsSplitPrice(element) ||
        holdsSeveralItems(element) ||
        element.namespaceURI === SVG_NAMESPACE ||
        element.matches(PRICE_FRAGMENT_SELECTOR) ||
        isHiddenPriceElement(element) ||
        // "$299" whose ".99" is in the next element, and that ".99" itself: the
        // element around both holds the price.
        continuesInNextSibling(element) ||
        leadingSplitFraction(element) ||
        element.isContentEditable ||
        !isRendered(element) ||
        element.closest(OWNED_SELECTOR) ||
        element.querySelector(OWNED_SELECTOR) ||
        // One badge per nested chain, in both directions. Guarding only against
        // an element that wraps a planned one left "<p><span><b>$</b>99.00</span></p>"
        // planned twice — once as the paragraph a price selector matched, once as
        // the span a split text node nominated — and drawn twice on the page.
        plans.some((plan) => element.contains(plan.element) || plan.element.contains(element))
      ) continue;

      const text = element.textContent?.trim();
      if (!text || text.length > 100 || element.closest("code, pre")) continue;
      const matches = CurrencyDetector.findMatchesForContext(splitPriceText(element, text), element, settings);
      if (!matches.length || elementHasCompletePriceNode(element)) continue;
      plans.push({ element, originalText: text, matches: [matches[0]] });
    }
    return plans;
  }

  function holdsSeveralItems(element) {
    if (MULTI_ITEM_TAGS.has(element.tagName)) return true;
    if (element.tagName !== "TR") return false;
    let cells = 0;
    for (const child of element.children || []) {
      if ((child.tagName === "TD" || child.tagName === "TH") && (cells += 1) > 1) return true;
    }
    return false;
  }

  function elementDepth(element) {
    let depth = 0;
    for (let node = element.parentNode; node; node = node.parentNode) depth += 1;
    return depth;
  }

  // Amazon writes each price twice in one element: a screen-reader copy
  // (.a-offscreen, "PLN 34.98") and the visible copy split across spans. Read
  // together they run into each other, "PLN 34.98PLN34.98", and a currency code
  // then matches neither (a symbol, "$34.98$34.98", happens to survive). The
  // screen-reader copy is always whole, so it is the one to read.
  function splitPriceText(element, text) {
    return element.querySelector(":scope > .a-offscreen")?.textContent?.trim() ||
      joinSplitFraction(element) ||
      text;
  }

  // doz.pl draws "44,99 zł" as <span class="price-major">44</span>
  // <span class="price-minor">99 zł</span>, with no separator anywhere. Read as
  // text that is "44 99 zł", and the minor span alone is a whole-looking
  // "99 zł", so every tile was converted as 99 zł. Joining the parts with a
  // decimal point gives the parser the price the page shows.
  function joinSplitFraction(element) {
    let joined = "";
    let found = false;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const value = walker.currentNode.nodeValue || "";
      if (isSplitPriceFraction(walker.currentNode)) {
        // "1389." already has its point; "1.389" groups with dots, so its cents
        // follow a comma.
        const before = joined.trimEnd();
        const separator = /[.,]$/.test(before) ? "" : /\d\.\d{3}$/.test(before) ? "," : ".";
        joined = `${before}${separator}${value.trimStart()}`;
        found = true;
      } else {
        joined += value;
      }
    }
    return found ? joined.trim() : null;
  }

  // The first text of an element whose two leading digits are the fraction of
  // the bare integer in the element just before it. Both parts must be named as
  // price parts (major/minor, int/dec, whole/fraction), so "2" items beside
  // "99 zł" is not read as 2.99 zł.
  //
  // Cents raised in a <sup> are always a fraction, and so are cents named as
  // such right after the integer's own text: ozone.bg's "1389.<sup>00</sup> €"
  // and trendyol's "131,<span class="decimal-part">83</span> zł".
  function isSplitPriceFraction(node) {
    const fraction = node.parentElement;
    if (!fraction || !SPLIT_FRACTION_START_PATTERN.test(node.nodeValue || "")) return false;
    // IKEA puts the point in an element of its own before the cents:
    // <span class="decimal"><span class="separator">.</span>99</span>.
    let separator = null;
    for (let sibling = node.previousSibling; sibling; sibling = sibling.previousSibling) {
      if (sibling.nodeType === Node.TEXT_NODE && !sibling.nodeValue?.trim()) continue;
      if (!separator && sibling.nodeType === Node.ELEMENT_NODE && SEPARATOR_ONLY_PATTERN.test(sibling.textContent || "")) {
        separator = sibling;
        continue;
      }
      return false;
    }
    const fractionClass = fraction.getAttribute("class") || "";
    const raised = fraction.tagName === "SUP";
    if (separator) {
      let integer = fraction.previousSibling;
      while (integer?.nodeType === Node.TEXT_NODE && !integer.nodeValue?.trim()) integer = integer.previousSibling;
      if (integer?.nodeType !== Node.ELEMENT_NODE) return false;
      return SPLIT_TEXT_INTEGER_PATTERN.test(integer.textContent?.trim() || "") &&
        SPLIT_PART_CLASS_PATTERN.test(`${integer.getAttribute("class") || ""} ${fractionClass}`);
    }
    const glued = fraction.previousSibling;
    if (glued?.nodeType === Node.TEXT_NODE && glued.nodeValue?.trim()) {
      return SPLIT_TEXT_INTEGER_PATTERN.test(glued.nodeValue) &&
        (raised || SPLIT_PART_CLASS_PATTERN.test(fractionClass));
    }
    let integer = glued;
    while (integer?.nodeType === Node.TEXT_NODE && !integer.nodeValue?.trim()) {
      integer = integer.previousSibling;
    }
    if (integer?.nodeType !== Node.ELEMENT_NODE) return false;
    if (!SPLIT_INTEGER_PATTERN.test(integer.textContent?.trim() || "")) return false;
    return raised ||
      SPLIT_PART_CLASS_PATTERN.test(`${integer.getAttribute("class") || ""} ${fractionClass}`);
  }

  // The integer of a price whose cents follow in the next element: "299" in IKEA's
  // <span class="integer">299</span></span><span class="decimal">…99</span>, or "44"
  // before doz.pl's <span class="price-minor">99 zł</span>. Read alone it is a
  // whole price, so the text pass leaves it to the element around both.
  function isSplitPriceInteger(node) {
    if (!SPLIT_INTEGER_PATTERN.test(node.nodeValue?.trim() || "")) return false;
    let current = node;
    for (let level = 0; current && level < 3; level += 1, current = current.parentElement) {
      const next = nextMeaningfulSibling(current);
      if (next) return Boolean(next.nodeType === Node.ELEMENT_NODE && leadingSplitFraction(next));
    }
    return false;
  }

  function continuesInNextSibling(element) {
    const next = nextMeaningfulSibling(element);
    return Boolean(next?.nodeType === Node.ELEMENT_NODE && leadingSplitFraction(next));
  }

  function nextMeaningfulSibling(node) {
    let next = node.nextSibling;
    while (next?.nodeType === Node.TEXT_NODE && !next.nodeValue?.trim()) next = next.nextSibling;
    return next;
  }

  // The split fraction an element starts with, after a separator of its own if any.
  function leadingSplitFraction(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const value = walker.currentNode.nodeValue || "";
      if (!value.trim() || SEPARATOR_ONLY_PATTERN.test(value)) continue;
      return isSplitPriceFraction(walker.currentNode) ? walker.currentNode : null;
    }
    return null;
  }

  // Hidden, or hidden from screen readers only. IKEA draws each price in
  // aria-hidden="true" spans and gives screen readers a visually hidden copy
  // beside them ("Price $ 299.99"): there the aria-hidden copy is the one people
  // see, so it is the one to convert.
  function isHiddenPriceElement(element) {
    if (element.closest("[hidden], [inert], template")) return true;
    const silent = element.closest("[aria-hidden='true']");
    if (silent) return !hasScreenReaderCopy(silent);
    return isScreenReaderCopyOfDrawnPrice(element);
  }

  // That copy for screen readers itself ("Price ﷼ 3539"): the price drawn beside it
  // gets the badge, and a second one here would count every price twice.
  function isScreenReaderCopyOfDrawnPrice(element) {
    let copy = element;
    for (let level = 0; copy && level < 3; level += 1, copy = copy.parentElement) {
      if (!SCREEN_READER_CLASS_PATTERN.test(copy.getAttribute("class") || "")) continue;
      for (const sibling of copy.parentElement?.children || []) {
        if (sibling !== copy && sibling.getAttribute("aria-hidden") === "true" && /\d/.test(sibling.textContent || "")) return true;
      }
      return false;
    }
    return false;
  }

  function hasScreenReaderCopy(silent) {
    const parent = silent.parentElement;
    if (!parent || parent.closest("[aria-hidden='true']")) return false;
    for (const sibling of parent.children) {
      if (
        sibling !== silent &&
        SCREEN_READER_CLASS_PATTERN.test(sibling.getAttribute("class") || "") &&
        /\d/.test(sibling.textContent || "")
      ) return true;
    }
    return false;
  }

  // Highlighted code wraps its strings and numbers in elements of their own, so code is
  // skipped by what surrounds the element too.
  function isSkippedElement(element) {
    return SKIP_TAGS.has(element.tagName) || element.namespaceURI === SVG_NAMESPACE ||
      Boolean(element.closest("code, pre"));
  }

  // Whether the element's text is spread over more than one node, so no single
  // text node carries a whole price. Child elements are the obvious case, but a
  // server-rendered React amount is "66 000<!-- --> ₼": no child elements at
  // all, and two text nodes that mean nothing apart.
  function holdsSplitPrice(element) {
    if (element.childElementCount > 0) return true;
    let textNodes = 0;
    for (const child of element.childNodes) {
      if (child.nodeType !== Node.TEXT_NODE || !child.nodeValue?.trim()) continue;
      textNodes += 1;
      if (textNodes > 1) return true;
    }
    return false;
  }

  // A whole price in a single text node is left to the text pass, unless that pass
  // will never convert it: Amazon's visible "PLN17.51" sits whole inside
  // aria-hidden="true", which the text pass skips, so the element must take it.
  function elementHasCompletePriceNode(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (!parent || parent.closest(PRICE_FRAGMENT_SELECTOR) || isHiddenPriceElement(parent)) continue;
      if (isSplitPriceFraction(walker.currentNode) || isSplitPriceInteger(walker.currentNode)) continue;
      if (CurrencyDetector.findMatchesForContext(
        walker.currentNode.nodeValue || "",
        walker.currentNode.parentElement,
        settings
      ).length) return true;
    }
    return false;
  }

  function collectSourceCurrencies(...planGroups) {
    const bases = new Set();
    for (const plans of planGroups) {
      for (const plan of plans) {
        for (const match of plan.matches) {
          if (match.currency !== settings.toCurrency) bases.add(match.currency);
        }
      }
    }
    return bases;
  }

  async function ensureRates(baseCurrency, { refresh = false } = {}) {
    const held = Boolean(activeRatesByBase[baseCurrency]?.[settings.toCurrency]);
    if (held && !refresh) return { ok: true };
    let result;
    try {
      result = await ExtensionAPI.runtime.sendMessage({
        type: CurrencyMessages.GET_RATES,
        baseCurrency
      });
    } catch (error) {
      if (held) return { ok: true };
      throw error;
    }
    if (!result?.ok && held) return { ok: true };
    if (result?.ok) {
      activeRatesByBase[baseCurrency] = result.rates;
      activeRateMetaByBase[baseCurrency] = {
        date: result.date,
        fetchedAt: result.fetchedAt,
        stale: Boolean(result.stale),
        cached: Boolean(result.cached),
        provider: result.provider,
        cacheAgeMs: result.cacheAgeMs,
        warning: result.warning,
        warningKey: result.warningKey,
        warningParams: result.warningParams
      };
    }
    return global.CurrencyI18n.localize(result) || { ok: false, error: t("convert.ratesFailed") };
  }

  function ratesCacheChangeAffectsActiveRates(change) {
    const oldBases = change?.oldValue?.bases || {};
    const newBases = change?.newValue?.bases || {};
    return Object.keys(activeRatesByBase).some((baseCurrency) => {
      const oldEntry = oldBases[baseCurrency];
      const newEntry = newBases[baseCurrency];
      if (!oldEntry && !newEntry) return false;
      if (!newEntry) return true;
      return newEntry.fetchedAt !== activeRateMetaByBase[baseCurrency]?.fetchedAt ||
        newEntry.rateDate !== activeRateMetaByBase[baseCurrency]?.date ||
        newEntry.rates?.[settings?.toCurrency] !== activeRatesByBase[baseCurrency]?.[settings?.toCurrency];
    });
  }

  async function applyPlansInBatches(textPlans, splitPlans, generation, runSettings) {
    let count = 0;
    const writes = [
      ...textPlans.map((plan) => () => applyTextPlan(plan)),
      ...splitPlans.map((plan) => () => applySplitPlan(plan))
    ];
    for (let start = 0; start < writes.length; start += DOM_WRITE_BATCH_SIZE) {
      if (start) await yieldToMainThread();
      if (!isCurrentRun(generation, runSettings)) return { count, cancelled: true };
      writeToPage(() => {
        for (const write of writes.slice(start, start + DOM_WRITE_BATCH_SIZE)) count += write();
      });
    }
    return { count, cancelled: false };
  }

  function isCurrentRun(generation, runSettings) {
    return generation === conversionGeneration && settings?.enabled && runSettings?.enabled;
  }

  function cancelledConversionResult() {
    return {
      ok: false,
      count: 0,
      cancelled: true,
      error: t("convert.cancelled")
    };
  }

  function yieldToMainThread() {
    return new Promise((resolve) => window.setTimeout(resolve, 0));
  }

  function applyTextPlan({ node, originalText, matches }) {
    if (!node.parentNode || node.nodeValue !== originalText) return applyTailPlans(matches);
    const usable = matches.filter((match) =>
      activeRatesByBase[match.currency]?.[settings.toCurrency] &&
      (match.tail || []).every((part) => part.node.isConnected && part.node.nodeValue === part.originalText));
    const rewritten = rewrites.get(node);
    const text = node.nodeValue;
    if (!usable.length || (rewritten?.text === text && rewritten.times >= MAX_REPEATED_WRITES)) {
      return applyTailPlans(matches);
    }

    const parts = [];
    let lastIndex = usable[0].index;
    for (const match of usable) {
      if (match.index > lastIndex) parts.push(document.createTextNode(text.slice(lastIndex, match.index)));
      parts.push(buildConvertedNode(match, { badge: !match.tail?.length && !match.continues }));
      lastIndex = match.index + match.raw.length;
    }
    if (lastIndex < text.length) parts.push(document.createTextNode(text.slice(lastIndex)));
    CurrencyConversionRegistry.cutText(node, text.slice(0, usable[0].index), parts);
    rewrites.set(node, { text, times: rewritten?.text === text ? rewritten.times : 0, at: Date.now() });

    let count = usable.filter((match) => !match.tail?.length && !match.continues).length;
    const sized = usable.at(-1);
    if (sized.tail) {
      count += applySizeWord(sized);
      // One price in several texts: when one of them changes, the others go with it.
      CurrencyConversionRegistry.linkCutTexts([node, ...sized.tail.map((part) => part.node)]
        .map(CurrencyConversionRegistry.cutTextOf).filter(Boolean));
    } else count += applyTailPlans(matches);
    return count;
  }

  // The nodes that hold the size word of a price already written. The last one takes
  // the badge.
  function applySizeWord({ currency, amount, tail }) {
    let count = 0;
    tail.forEach((part, position) => {
      const start = part.originalText.length - part.originalText.trimStart().length;
      const word = {
        currency,
        amount,
        index: start,
        raw: part.originalText.slice(start, part.length),
        continues: position < tail.length - 1
      };
      const others = (part.plan?.matches || []).filter((match) => match.index >= part.length);
      count += applyTextPlan({ ...part, matches: [word, ...others] });
    });
    return count;
  }

  // The size word's nodes keep their own prices when the price before them is not written.
  function applyTailPlans(matches) {
    return (matches.at(-1)?.tail || [])
      .reduce((count, part) => count + (part.plan ? applyTextPlan(part.plan) : 0), 0);
  }

  function applySplitPlan({ element, originalText, matches }) {
    if (!element.isConnected || element.closest(OWNED_SELECTOR) || element.querySelector(OWNED_SELECTOR)) {
      return 0;
    }
    if (element.textContent?.trim() !== originalText) return 0;
    const match = matches.find((candidate) => activeRatesByBase[candidate.currency]?.[settings.toCurrency]);
    if (!match) return 0;

    const displayMode = normalizeDisplayMode(settings);
    const badge = document.createElement("ccp-conversion");
    badge.dataset.ccpOwned = "true";
    badge.dataset.ccpAppended = "true";
    badge.dataset.sourceCurrency = match.currency;
    badge.dataset.displayMode = displayMode;
    badge.className = "ccp-conversion";
    badge.style.setProperty("display", "inline", "important");
    badge.appendChild(createConvertedBadge(match, { adjacent: displayMode !== "replace" }));
    element.appendChild(badge);
    if (displayMode === "replace") hideOriginalContent(badge, element);
    conversionRegistry.add(badge);
    splitPriceRecords.set(element, { badge, originalText });
    return 1;
  }

  // A split price is drawn across nodes the extension does not own, so "converted
  // only" cannot simply hide a wrapper it created. Those nodes stay where the shop
  // put them: moving them into the badge, as before, broke shops whose framework
  // (React, Vue) later inserted or removed them under their old parent. Element
  // children are hidden with an inline style. Loose text takes no style of its own:
  // the host is made invisible (which takes it out of the rendered text and the
  // accessibility tree) and zero-sized (which takes its space), while the badge is
  // made visible again at the host's size. Every inline value is recorded so Undo
  // puts back exactly what was there.
  function hideOriginalContent(badge, host) {
    if (!host || hiddenOriginals.has(badge)) return;
    const record = { host, styles: [] };
    let hasLooseText = false;
    for (const child of host.childNodes) {
      if (child === badge) continue;
      if (child.nodeType === Node.ELEMENT_NODE && child.style) {
        record.styles.push(overrideStyle(child, "display", "none"));
      } else if (child.nodeType === Node.TEXT_NODE && child.nodeValue?.trim()) {
        hasLooseText = true;
      }
    }
    if (hasLooseText) {
      const fontSize = window.getComputedStyle(host).fontSize;
      record.styles.push(overrideStyle(badge, "font-size", fontSize));
      record.styles.push(overrideStyle(badge, "visibility", "visible"));
      record.styles.push(overrideStyle(host, "font-size", "0"));
      record.styles.push(overrideStyle(host, "visibility", "hidden"));
    }
    hiddenOriginals.set(badge, record);
  }

  function releaseOriginalContent(badge) {
    const record = hiddenOriginals.get(badge);
    if (!record) return;
    hiddenOriginals.delete(badge);
    for (const saved of record.styles.reverse()) restoreStyle(saved);
  }

  function releaseAllOriginalContent() {
    for (const badge of [...hiddenOriginals.keys()]) releaseOriginalContent(badge);
  }

  function overrideStyle(element, property, value) {
    const saved = {
      element,
      property,
      value: element.style.getPropertyValue(property),
      priority: element.style.getPropertyPriority(property),
      hadStyleAttribute: element.hasAttribute("style")
    };
    element.style.setProperty(property, value, "important");
    return saved;
  }

  function restoreStyle({ element, property, value, priority, hadStyleAttribute }) {
    if (value) element.style.setProperty(property, value, priority);
    else element.style.removeProperty(property);
    if (!hadStyleAttribute && element.getAttribute("style") === "") element.removeAttribute("style");
  }

  function normalizeDisplayMode(value) {
    return value?.displayMode === "replace" ? "replace" : "beside";
  }

  // Without a badge: the part of a price before its size word, in a node of its own.
  function buildConvertedNode(match, { badge = true } = {}) {
    const displayMode = normalizeDisplayMode(settings);
    const wrapper = document.createElement("ccp-conversion");
    wrapper.dataset.ccpOwned = "true";
    wrapper.dataset.sourceCurrency = match.currency;
    wrapper.dataset.displayMode = displayMode;
    wrapper.className = "ccp-conversion";
    wrapper.style.setProperty("display", "inline", "important");
    const original = document.createElement("span");
    original.className = "ccp-original";
    original.textContent = match.raw;
    original.style.setProperty(
      "display",
      displayMode === "replace" ? "none" : "inline",
      "important"
    );
    wrapper.append(original);
    if (badge) wrapper.append(createConvertedBadge(match, { adjacent: displayMode !== "replace" }));
    conversionRegistry.add(wrapper);
    return wrapper;
  }

  function createConvertedBadge(match, { adjacent }) {
    const converted = document.createElement("span");
    converted.className = "ccp-badge";
    converted.textContent = `≈ ${convertAmount(match.amount, match.currency)}`;
    converted.title = conversionTitle(match.currency);
    applyConvertedAppearance(converted, { adjacent });
    return converted;
  }

  function applyConvertedAppearance(converted, { adjacent }) {
    const appearance = CurrencySettings.normalizeAppearance(settings);
    const shape = appearance.convertedShape;
    const background = appearance.showConvertedBackground;

    converted.dataset.ccpShape = shape;
    for (const [property, value] of Object.entries({
      display: "inline-block",
      color: appearance.convertedTextColor,
      "background-color": background ? appearance.convertedBackgroundColor : "transparent",
      "border-radius": CurrencySettings.SHAPE_RADII[shape],
      "font-weight": "700",
      "margin-inline-start": adjacent ? "0.28em" : "0",
      padding: background ? "0.08em 0.34em" : "0",
      "white-space": "nowrap"
    })) {
      converted.style.setProperty(property, value, "important");
    }
    // The stylesheet's thin edge belongs to the background and goes with it.
    if (background) converted.style.removeProperty("box-shadow");
    else converted.style.setProperty("box-shadow", "none", "important");
  }

  function updateConvertedPresentation(wrapper, nextSettings) {
    const appended = wrapper.dataset.ccpAppended === "true";
    const displayMode = normalizeDisplayMode(nextSettings);
    wrapper.dataset.displayMode = displayMode;
    if (appended) {
      if (displayMode === "replace") hideOriginalContent(wrapper, wrapper.parentElement);
      else releaseOriginalContent(wrapper);
    } else {
      wrapper.querySelector(".ccp-original")?.style.setProperty(
        "display",
        displayMode === "replace" ? "none" : "inline",
        "important"
      );
    }
    const converted = wrapper.querySelector(".ccp-badge");
    if (converted) applyConvertedAppearance(converted, {
      adjacent: displayMode !== "replace"
    });
  }

  // Every badge of one currency carries the same title, and wording it formats the
  // rate, so it is worded once per currency, rate and language.
  let titleCache = new Map();
  function conversionTitle(baseCurrency) {
    const meta = activeRateMetaByBase[baseCurrency] || {};
    const key = [
      baseCurrency,
      settings.toCurrency,
      activeRatesByBase[baseCurrency]?.[settings.toCurrency],
      meta.fetchedAt,
      meta.date,
      meta.provider,
      meta.stale,
      meta.cached && Math.floor((meta.cacheAgeMs || 0) / 60000),
      global.CurrencyI18n.language()
    ].join("|");
    let title = titleCache.get(key);
    if (title === undefined) {
      if (titleCache.size >= 100) titleCache = new Map();
      title = wordConversionTitle(baseCurrency);
      titleCache.set(key, title);
    }
    return title;
  }

  function wordConversionTitle(baseCurrency) {
    const meta = activeRateMetaByBase[baseCurrency] || {};
    const rate = activeRatesByBase[baseCurrency]?.[settings.toCurrency];
    const provider = meta.provider ? ` ${t("convert.titleProvider", { provider: meta.provider })}` : "";
    const exchangeRate = Number.isFinite(rate)
      ? ` ${t("convert.titleRate", {
        base: baseCurrency,
        rate: global.CurrencyI18n.formatRate(rate),
        target: settings.toCurrency
      })}`
      : "";
    const date = meta.date ? ` ${t("convert.titleDate", { date: meta.date })}` : "";
    const age = cacheAgeLabel(meta);
    const stale = meta.stale
      ? ` ${t(age ? "rate.cachedAge" : "rate.cached", { age })}`
      : "";
    const base = t("convert.titleBase", { base: baseCurrency, target: settings.toCurrency });
    return `${base}${exchangeRate}${provider}${date}${stale}`;
  }

  function convertAmount(amount, baseCurrency) {
    const rate = activeRatesByBase[baseCurrency]?.[settings.toCurrency];
    return CurrencyCatalog.formatCurrencyAmount(amount * rate, settings.toCurrency);
  }

  function startWatching() {
    if (!document.body || typeof MutationObserver === "undefined") return;
    if (!conversionScheduler.start(document.body)) return;
    observedUrl = window.location.href;
    // A settings change stops the watching for a moment. What the website did in it
    // left no records.
    for (const wrapper of conversionRegistry.all()) {
      const cut = CurrencyConversionRegistry.cutTextOf(wrapper);
      if (cut) settleText(cut);
      else if (wrapper.parentElement) checkSplitPrice(wrapper.parentElement, conversionScheduler);
    }
    conversionScheduler.discardRecords();
  }

  function isWatching() {
    return conversionScheduler.isActive();
  }

  // The website replaced its whole <body>.
  function followNewBody() {
    if (!document.body) return;
    if (conversionScheduler.isActive()) {
      startWatching();
      conversionScheduler.queue(document.body);
      scheduleCountCheck();
    }
    if (discoveryCallback) {
      discoveryScheduler.start(document.body);
      inspectDiscoveryRoots([document.body]);
    }
  }

  // What the website did to the texts whose prices are converted.
  function settleChangedTexts(mutations, scheduler) {
    const changes = new Map();
    const note = (node, own, others) => {
      const cut = CurrencyConversionRegistry.cutTextOf(node);
      if (cut) changes.set(cut, { ...changes.get(cut), ...(node === cut.anchor ? own : others) });
    };
    for (const mutation of mutations) {
      if (mutation.type === "characterData") {
        note(mutation.target, { written: true }, { translated: true });
        continue;
      }
      for (const node of mutation.removedNodes || []) note(node, { removed: true }, {});
      for (const node of mutation.addedNodes || []) {
        // A copy of a converted price. The scheduler passes over our own elements.
        if (node.nodeType === Node.ELEMENT_NODE && node.matches(OWNED_SELECTOR) && !conversionRegistry.has(node)) {
          scheduler.queue(node.parentNode);
        }
        // Taken out of a part the website had put aside, where nothing reported it.
        if (node.nodeType === Node.TEXT_NODE) note(node, {}, {});
      }
    }
    for (const [cut, change] of changes) {
      if (change.translated && !change.written && !change.removed) CurrencyConversionRegistry.adoptTranslation(cut);
      else settleText(cut, change);
    }
  }

  function settleText(cut, change = {}) {
    const linked = [...cut.linked];
    if (CurrencyConversionRegistry.settleCutText(cut, change) !== "dropped") return;
    const { anchor, fullText } = cut;
    const written = rewrites.get(anchor);
    if (written) {
      // A script that guards its text puts the same one back at once, every time. Left
      // to it, the two would write over each other for as long as the page is open.
      const atOnce = change.written && anchor.nodeValue === fullText &&
        Date.now() - written.at < TAKEN_BACK_AT_ONCE_MS;
      written.times = atOnce ? written.times + 1 : 0;
    }
    conversionScheduler.queue(anchor);
    for (const other of linked) {
      CurrencyConversionRegistry.restoreCutText(other);
      conversionScheduler.queue(other.anchor);
    }
  }

  // Copies of converted prices the website made itself: a carousel that repeats its
  // slides, a page put back from a cache, markup read and written again. They would keep
  // the currency they were copied with, and Restore would never reach them.
  function takeBackCopies(roots) {
    const parents = new Set();
    for (const root of roots) {
      for (const wrapper of root.querySelectorAll?.(OWNED_SELECTOR) || []) {
        const parent = wrapper.parentNode;
        if (!parent) continue;
        if (conversionRegistry.has(wrapper)) {
          // Shown again after a while off the page, where nothing reported its changes.
          const cut = CurrencyConversionRegistry.cutTextOf(wrapper);
          if (cut) settleText(cut);
          continue;
        }
        if (!parents.has(parent)) {
          parents.add(parent);
          takenBack.set(parent, (takenBack.get(parent) || 0) + 1);
        }
        if (takenBack.get(parent) > MAX_REPEATED_WRITES) continue;
        if (wrapper.dataset.ccpAppended === "true") {
          splitPriceRecords.delete(parent);
          if (hiddenOriginals.has(wrapper)) releaseOriginalContent(wrapper);
          else showCopiedOriginals(wrapper);
        }
        CurrencyConversionRegistry.restoreConvertedWrapper(wrapper);
      }
    }
  }

  // A copy of a split price in "converted only" carries the styles that hide its original
  // price (see hideOriginalContent), and nothing says what stood there before.
  function showCopiedOriginals(badge) {
    const host = badge.parentElement;
    if (!host || badge.dataset.displayMode !== "replace") return;
    const isSet = (element, property, value) =>
      element.style?.getPropertyPriority(property) === "important" &&
      element.style.getPropertyValue(property) === value;
    const clear = (element, ...properties) => {
      for (const property of properties) element.style.removeProperty(property);
      if (element.getAttribute("style") === "") element.removeAttribute("style");
    };
    for (const child of host.children) {
      if (child !== badge && isSet(child, "display", "none")) clear(child, "display");
    }
    if (isSet(host, "font-size", "0px") && isSet(host, "visibility", "hidden")) {
      clear(host, "font-size", "visibility");
    }
  }

  function takeBackAllCopies() {
    if (document.body) writeToPage(() => takeBackCopies(normalizeRoots([document.body])));
  }

  // The price of a split element is no longer the one its badge converts.
  function checkSplitPrice(host, scheduler) {
    const record = splitPriceRecords.get(host);
    if (!record) return false;
    const currentText = [...host.childNodes].filter((node) => node !== record.badge)
      .map((node) => node.textContent).join("").trim();
    if (currentText === record.originalText && host.contains(record.badge)) return false;
    splitPriceRecords.delete(host);
    // Released first: a badge the shop already removed is no longer connected,
    // and the registry skips it, but the nodes it hid are still hidden.
    releaseOriginalContent(record.badge);
    conversionRegistry.restore(record.badge);
    scheduler.queue(host);
    return true;
  }

  function handleObservedMutations(mutations, scheduler) {
    if (!settings?.enabled) return;
    settleChangedTexts(mutations, scheduler);
    if (mutations.some((mutation) => mutation.removedNodes?.length)) scheduleCountCheck();
    let hasSiteMutation = mutations.some((mutation) => !isOwnedElement(
      mutation.target.nodeType === Node.TEXT_NODE ? mutation.target.parentElement : mutation.target
    ));
    for (const mutation of mutations) {
      if (mutation.type === "attributes") continue;
      let host = mutation.target.nodeType === Node.TEXT_NODE
        ? mutation.target.parentElement : mutation.target;
      for (; host; host = host.parentElement) {
        if (!splitPriceRecords.has(host)) continue;
        if (checkSplitPrice(host, scheduler)) hasSiteMutation = true;
        break;
      }
    }
    scheduler.discardRecords();
    if (hasSiteMutation && window.location.href !== observedUrl) {
      observedUrl = window.location.href;
      CurrencyDetector.resetPageCurrencyDetection();
      scheduler.queue(document.body);
    }
  }

  async function convertMutationRoots(roots) {
    if (!roots.length || !settings?.enabled) return;
    if (settings.fromCurrency === "AUTO") CurrencyDetector.recheckPageCurrencyDetection();
    const result = await runSiteConversion({ clearExisting: false, observe: true, roots })
      .catch(() => null);
    if (result?.ok && result.count > 0) watchedChangeListener?.(conversionCount(), result.count);
    else scheduleCountCheck();
  }

  // Prices a shop loads after the first pass are converted here, and prices leave with
  // the parts of the page they are in, out of sight of the content script. It is told
  // how many converted prices the page shows and how many of them are new.
  function onWatchedChange(listener) {
    watchedChangeListener = listener;
  }

  // Prices often leave to be written again a moment later, so the count waits for that.
  function scheduleCountCheck() {
    if (countCheckTimer !== null) return;
    countCheckTimer = window.setTimeout(() => {
      countCheckTimer = null;
      if (!conversionScheduler.isActive()) return;
      if (conversionScheduler.isBusy() || currentConversion) scheduleCountCheck();
      else watchedChangeListener?.(conversionCount(), 0);
    }, COUNT_CHECK_DELAY_MS);
  }

  function isOwnedElement(element) {
    return Boolean(element?.closest?.(OWNED_OR_UI_SELECTOR));
  }

  function stopWatching() {
    conversionScheduler.stop();
  }

  function isRendered(element) {
    const style = window.getComputedStyle?.(element);
    if (style && (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse")) {
      return false;
    }
    if (typeof element.getClientRects === "function" && element.getClientRects().length > 0) return true;
    try {
      const range = element.ownerDocument?.createRange?.();
      if (!range) return false;
      range.selectNodeContents(element);
      return range.getClientRects().length > 0;
    } catch (_error) {
      return false;
    }
  }

  function prioritizeViewportElements(elements) {
    const viewportState = new Map(elements.map((element) => [element, isInViewport(element)]));
    elements.sort((a, b) => Number(viewportState.get(b)) - Number(viewportState.get(a)));
  }

  function isInViewport(element) {
    const rect = element.getBoundingClientRect?.();
    return Boolean(rect && rect.bottom >= 0 && rect.right >= 0 &&
      rect.top <= window.innerHeight && rect.left <= window.innerWidth);
  }

  function removeConversionsOnly() {
    conversionRegistry.restoreAll();
    releaseAllOriginalContent();
    splitPriceRecords = new WeakMap();
  }

  function clearConversions() {
    cancelPendingConversion();
    writeToPage(removeConversionsOnly);
    stopWatching();
    takeBackAllCopies();
  }

  function cancelPendingConversion() {
    conversionGeneration += 1;
    conversionScheduler.clearPending();
    if (queuedConversion) {
      const result = cancelledConversionResult();
      for (const waiter of queuedConversion.waiters) waiter.resolve(result);
      queuedConversion = null;
    }
  }

  function hasConversions() {
    return conversionRegistry.hasAny();
  }

  // The converted prices on the page now. A price whose size word is in another node
  // has two wrappers and one badge.
  function conversionCount() {
    return conversionRegistry.count((wrapper) => Boolean(wrapper.querySelector(".ccp-badge")));
  }

  global.CurrencyPageConverter = Object.freeze({
    configure,
    updatePresentation,
    runSiteConversion,
    convertSelectionText,
    clearConversions,
    cancelPendingConversion,
    hasConversions,
    detectPagePrices,
    prefetchRates,
    describeRate,
    conversionCount,
    ratesCacheChangeAffectsActiveRates,
    startDiscovering,
    stopDiscovering,
    isDiscovering,
    currentReportDetails,
    startWatching,
    stopWatching,
    isWatching,
    followNewBody,
    takeBackAllCopies,
    onWatchedChange
  });
})(globalThis);
