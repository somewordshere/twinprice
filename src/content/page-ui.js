(function initializePageUi(global) {
  const t = (key, params) => global.CurrencyI18n.t(key, params);
  let settings = null;
  let pageConvertPrompt = null;
  let pageConvertButton = null;
  let pageConvertMessage = null;
  let pageConvertRate = null;
  let pagePromptAction = "convert";
  let pagePromptIdle = true;
  let pagePromptRate = null;
  let pageConvertClose = null;
  let pagePromptPreviousFocus = null;
  let pagePromptTimer = null;
  let pagePromptPointerInside = false;
  // The offer leaves on its own after this long; the popup and the keyboard
  // shortcut still convert the page.
  const PAGE_PROMPT_DURATION_MS = 6000;
  let pageReportRow = null;
  let pageReportButton = null;
  let pageReportNote = null;
  let pageReportResult = null;
  let pageReportAddress = null;
  let pageRememberRow = null;
  let pageRememberButton = null;
  let pageRememberNote = null;
  let selectionPopup = null;
  let pendingSelectionText = "";
  let pendingSelectionSourceCurrency = "";
  let selectionPreviousFocus = null;
  let selectionWasKeyboardTriggered = false;
  let selectionDismissTimer = null;
  // Where the selected price was drawn when its button came.
  let selectionBox = null;
  let runConversion = null;
  let clearConversion = null;
  let convertSelection = null;
  let reportSite = null;
  let canRememberSite = null;
  let rememberSite = null;
  let quietSite = null;
  let unquietSite = null;
  let hidePrompt = null;
  let unhidePrompt = null;
  let pageQuietRow = null;
  let pageQuietButton = null;
  let pageNeverButton = null;
  let listenersInstalled = false;
  let toastNode = null;
  let toastPreviousFocus = null;
  let toastTimer = null;
  let reviewRequestNode = null;
  let reviewRequestTimer = null;
  const REVIEW_REQUEST_DURATION_MS = 15000;
  // Long enough for the rating ask's fade-out, which is 320ms; it is removed then
  // even where animations are off and animationend never comes.
  const REVIEW_REQUEST_LEAVE_MS = 400;
  const NOTICE_TOP_PX = 16;
  const NOTICE_GAP_PX = 8;
  const NOTICE_MIN_HEIGHT_PX = 90;
  const LAYER_CHECK_MS = 400;
  let layerTimer = null;
  let lastRaisedAt = 0;
  let noticeSizeObserver = null;

  // A countdown that only runs while the tab is on screen. Shoppers open products
  // in background tabs and look at them later; an ordinary timer would close a
  // notice there before anyone saw it. Hidden, it pauses and keeps what is left;
  // shown again, it carries on.
  function visibleCountdown(durationMs, onDone) {
    let remaining = durationMs;
    let timer = null;
    let startedAt = 0;
    let stopped = false;
    const isHidden = () => document.visibilityState === "hidden";
    function run() {
      if (stopped || timer || isHidden()) return;
      startedAt = Date.now();
      timer = window.setTimeout(() => {
        timer = null;
        stop();
        onDone();
      }, remaining);
    }
    function pause() {
      if (!timer) return;
      window.clearTimeout(timer);
      timer = null;
      remaining = Math.max(0, remaining - (Date.now() - startedAt));
    }
    function onVisibilityChange() {
      if (isHidden()) pause();
      else run();
    }
    function stop() {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      timer = null;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    run();
    return { stop };
  }

  // Runs show() now if the tab is on screen, otherwise the first time it is.
  function whenVisible(show) {
    if (document.visibilityState !== "hidden") {
      show();
      return;
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") return;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      show();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  // Page-level delegated handlers must not treat extension controls as shop
  // buttons, and the page must not be able to swallow their events either. Guazi
  // stops every click at document in the capture phase, so a listener on our own
  // button never heard it and "Convert prices" did nothing. window hears each event
  // before document does, whenever its listener was added, so our controls' events
  // are handled there and go no further. Focus and keyboard defaults are kept.
  const ISOLATED_EVENT_TYPES = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "keydown", "keypress", "keyup"];
  const isolatedRoots = new WeakSet();
  const controlHandlers = new Map();
  let controlGuardInstalled = false;

  function isolateControls(element) {
    isolatedRoots.add(element);
    if (controlGuardInstalled) return;
    controlGuardInstalled = true;
    for (const type of ISOLATED_EVENT_TYPES) window.addEventListener(type, handleControlEvent, true);
  }

  // Use in place of addEventListener for click, keydown and mousedown on our controls.
  function onControl(element, type, handler) {
    if (!controlHandlers.has(type)) controlHandlers.set(type, new WeakMap());
    controlHandlers.get(type).set(element, handler);
  }

  function handleControlEvent(event) {
    const path = event.composedPath();
    if (!path.some((node) => isolatedRoots.has(node))) return;
    event.stopImmediatePropagation();
    if (event.type === "click") event.preventDefault();
    const handlers = controlHandlers.get(event.type);
    if (!handlers) return;
    // Bubble from the target to our root, as the browser would have.
    for (const node of path) {
      if (event.type === "click" && node.getAttribute?.("aria-disabled") === "true") break;
      handlers.get(node)?.call(node, event);
      if (isolatedRoots.has(node)) break;
    }
  }

  // Not "disabled": the browser takes the keyboard focus from such a button, and Escape
  // then no longer closes its notice. handleControlEvent passes over these.
  function setDisabled(button, disabled) {
    if (disabled) button.setAttribute("aria-disabled", "true");
    else button.removeAttribute("aria-disabled");
  }

  function configure(options) {
    settings = options.settings;
    runConversion = options.runConversion;
    clearConversion = options.clearConversion;
    convertSelection = options.convertSelection;
    reportSite = options.reportSite;
    canRememberSite = options.canRememberSite;
    rememberSite = options.rememberSite;
    quietSite = options.quietSite;
    unquietSite = options.unquietSite;
    hidePrompt = options.hidePrompt;
    unhidePrompt = options.unhidePrompt;
  }

  function installSelectionListeners() {
    if (listenersInstalled) return;
    listenersInstalled = true;
    document.addEventListener("mouseup", handleTextSelection);
    document.addEventListener("keyup", handleKeyboardSelection);
    document.addEventListener("mousedown", handleOutsideSelectionPopup);
    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", () => placeNotices());
  }

  // A carousel that moves on its own leaves the selected price where it was.
  function handleScroll() {
    if (!selectionPopup) return;
    const now = selectedBox();
    if (
      now && selectionBox && Math.abs(now.left - selectionBox.left) < 1 && Math.abs(now.top - selectionBox.top) < 1
    ) return;
    removeSelectionPopup({ restoreFocus: false });
  }

  function selectedBox() {
    const selection = window.getSelection();
    return selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null;
  }

  function showPageConvertPrompt() {
    if (pageConvertPrompt && !pageConvertPrompt.isConnected) {
      pageConvertPrompt = null;
      pageConvertButton = null;
      pageConvertMessage = null;
      pageConvertRate = null;
      pageConvertClose = null;
      pagePromptPreviousFocus = null;
      clearReportRefs();
    }
    if (pageConvertPrompt || !settings?.enabled || !document.body || window.top !== window) return;
    pagePromptPreviousFocus = getActiveElementForRestore();
    pagePromptAction = "convert";
    pagePromptIdle = true;
    pagePromptRate = null;
    pageConvertPrompt = document.createElement("aside");
    isolateControls(pageConvertPrompt);
    pageConvertPrompt.className = "ccp-page-prompt";
    pageConvertPrompt.lang = global.CurrencyI18n.language();
    pageConvertPrompt.dir = "ltr";
    pageConvertPrompt.setAttribute("aria-labelledby", "ccp-page-prompt-title");
    pageConvertPrompt.setAttribute(
      "aria-describedby",
      "ccp-page-prompt-message ccp-page-prompt-rate"
    );

    const header = document.createElement("div");
    header.className = "ccp-page-prompt-header";
    const title = document.createElement("strong");
    title.id = "ccp-page-prompt-title";
    title.className = "ccp-page-prompt-title";
    title.textContent = "Twinprice";
    const close = document.createElement("button");
    close.type = "button";
    close.className = "ccp-page-prompt-close";
    close.textContent = "×";
    close.setAttribute("aria-label", t("page.dismiss"));
    onControl(close, "click", () => removePageConvertPrompt());
    pageConvertClose = close;
    header.append(title, close);

    pageConvertMessage = document.createElement("span");
    pageConvertMessage.id = "ccp-page-prompt-message";
    pageConvertMessage.className = "ccp-page-prompt-message";
    pageConvertMessage.setAttribute("role", "status");
    pageConvertMessage.setAttribute("aria-live", "polite");
    pageConvertMessage.setAttribute("aria-atomic", "true");
    pageConvertMessage.textContent = t("page.prompt.message", { currency: settings.toCurrency });

    // Shown once the rate is known, so the offer states what you would get
    // before you accept it. Not a live region: the message beside it already is.
    pageConvertRate = document.createElement("span");
    pageConvertRate.id = "ccp-page-prompt-rate";
    pageConvertRate.className = "ccp-page-prompt-rate";
    pageConvertRate.hidden = true;

    pageConvertButton = document.createElement("button");
    pageConvertButton.type = "button";
    pageConvertButton.className = "ccp-page-prompt-action";
    pageConvertButton.textContent = t("page.prompt.convert");
    onControl(pageConvertButton, "click", handlePagePromptAction);

    // Offered only after a conversion fails, so a website that does not work can
    // be sent to twinprice.com in one press. The note says what is sent.
    pageReportRow = document.createElement("div");
    pageReportRow.className = "ccp-page-prompt-report";
    pageReportRow.hidden = true;
    pageReportButton = document.createElement("button");
    pageReportButton.type = "button";
    pageReportButton.className = "ccp-page-prompt-report-action";
    pageReportButton.textContent = t("page.report.action");
    onControl(pageReportButton, "click", handlePageReportAction);
    pageReportNote = document.createElement("span");
    pageReportNote.className = "ccp-page-prompt-report-note";
    pageReportNote.setAttribute("role", "status");
    pageReportNote.setAttribute("aria-live", "polite");
    pageReportRow.append(pageReportButton, pageReportNote);

    // Offered after a conversion works, so a shop that converts well can be
    // converted on every visit without opening the popup.
    pageRememberRow = document.createElement("div");
    pageRememberRow.className = "ccp-page-prompt-remember";
    pageRememberRow.hidden = true;
    pageRememberButton = document.createElement("button");
    pageRememberButton.type = "button";
    pageRememberButton.className = "ccp-page-prompt-remember-action";
    pageRememberButton.textContent = t("page.remember.action");
    onControl(pageRememberButton, "click", handlePageRememberAction);
    pageRememberNote = document.createElement("span");
    pageRememberNote.className = "ccp-page-prompt-remember-note";
    pageRememberNote.setAttribute("role", "status");
    pageRememberNote.setAttribute("aria-live", "polite");
    pageRememberRow.append(pageRememberButton, pageRememberNote);

    // Ways to stop the offer, on this site or on every site. Shown only while the
    // offer is untouched.
    pageQuietRow = document.createElement("div");
    pageQuietRow.className = "ccp-page-prompt-quiet-row";
    pageQuietButton = document.createElement("button");
    pageQuietButton.type = "button";
    pageQuietButton.className = "ccp-page-prompt-quiet";
    pageQuietButton.textContent = t("page.quiet.action");
    pageQuietButton.hidden = typeof quietSite !== "function";
    onControl(pageQuietButton, "click", handlePageQuietAction);
    pageNeverButton = document.createElement("button");
    pageNeverButton.type = "button";
    pageNeverButton.className = "ccp-page-prompt-quiet";
    pageNeverButton.textContent = t("page.never.action");
    pageNeverButton.hidden = typeof hidePrompt !== "function";
    onControl(pageNeverButton, "click", handlePageNeverAction);
    pageQuietRow.append(pageQuietButton, pageNeverButton);

    pageConvertPrompt.append(
      header,
      pageConvertMessage,
      pageConvertRate,
      pageConvertButton,
      pageQuietRow,
      pageRememberRow,
      pageReportRow
    );
    onControl(pageConvertPrompt, "keydown", handlePagePromptKeydown);
    // Someone pointing at the offer or tabbing through it is about to use it, so
    // the countdown waits for them and starts over when they move away.
    pageConvertPrompt.addEventListener("pointerenter", () => {
      pagePromptPointerInside = true;
      cancelPagePromptDismissal();
    });
    pageConvertPrompt.addEventListener("pointerleave", () => {
      pagePromptPointerInside = false;
      schedulePagePromptDismissal();
    });
    pageConvertPrompt.addEventListener("focusin", cancelPagePromptDismissal);
    pageConvertPrompt.addEventListener("focusout", (event) => {
      if (!pageConvertPrompt?.contains(event.relatedTarget)) schedulePagePromptDismissal();
    });
    pagePromptPointerInside = false;
    putOnTop(pageConvertPrompt);
    trackNoticeSize(pageConvertPrompt);
    placeNotices();
    schedulePagePromptDismissal();
  }

  // Everything Twinprice says on a page stacks down from the top-right corner:
  // the convert offer, then the notice, then the rating ask, 8px apart. Heights
  // change as messages change, so a size observer keeps the stack in step. In a window too
  // short for them all, each scrolls in the room that the ones below it leave.
  function placeNotices() {
    const notices = shownNotices().filter((node) => node.isConnected);
    const heights = notices.map((node) => node.scrollHeight + node.offsetHeight - node.clientHeight);
    let top = NOTICE_TOP_PX;
    notices.forEach((node, index) => {
      const below = heights.slice(index + 1)
        .reduce((sum, height) => sum + NOTICE_GAP_PX + Math.min(height, NOTICE_MIN_HEIGHT_PX), 0);
      const zoom = node.currentCSSZoom || 1;
      const room = Math.max(NOTICE_MIN_HEIGHT_PX, window.innerHeight / zoom - top - NOTICE_GAP_PX - below);
      const isCut = heights[index] > room;
      if (isCut) {
        node.style.setProperty("max-height", `${room}px`, "important");
        node.style.setProperty("overflow-y", "auto", "important");
      } else {
        node.style.removeProperty("max-height");
        node.style.removeProperty("overflow-y");
      }
      node.style.setProperty("top", `${top}px`, "important");
      top += (isCut ? room : heights[index]) + NOTICE_GAP_PX;
    });
  }

  function shownNotices() {
    return [pageConvertPrompt, toastNode, reviewRequestNode].filter(Boolean);
  }

  // Notices are popovers, so they are above the website's own dialogs and popovers, and
  // a transform on <body> does not move them. While a modal dialog is open the browser
  // lets nothing outside it be used, so they are put inside it.
  function putOnTop(node, host = openModalDialog() || document.body) {
    if (node.parentNode !== host) host.appendChild(node);
    raise(node);
    if (layerTimer !== null || node === selectionPopup) return;
    window.addEventListener("toggle", handleLayerToggle, true);
    layerTimer = window.setInterval(checkLayers, LAYER_CHECK_MS);
  }

  function raise(node) {
    if (typeof node.showPopover !== "function") return;
    const focused = node.contains(document.activeElement) ? document.activeElement : null;
    try {
      node.popover = "manual";
      if (node.matches(":popover-open")) node.hidePopover();
      node.showPopover();
    } catch (_error) {
      // It is shown without the top layer.
    }
    if (focused && document.activeElement !== focused) restoreFocusTo(focused);
  }

  function openModalDialog() {
    const dialogs = [...document.querySelectorAll("dialog[open]")].filter((dialog) => dialog.matches(":modal"));
    return dialogs.findLast((dialog) => dialog.contains(document.activeElement)) || dialogs.at(-1) || null;
  }

  // A dialog opened or closed. Not every browser reports that, so it is also looked up.
  function checkLayers() {
    const notices = shownNotices();
    if (!notices.length) {
      window.clearInterval(layerTimer);
      layerTimer = null;
      window.removeEventListener("toggle", handleLayerToggle, true);
      return;
    }
    const host = openModalDialog() || document.body;
    if (!host) return;
    for (const notice of notices) if (notice.parentNode !== host) putOnTop(notice, host);
  }

  function handleLayerToggle(event) {
    if (event.newState !== "open" || isolatedRoots.has(event.target)) return;
    checkLayers();
    // The website's popover opened above the notices. A website that answers by raising
    // its own again is not fought over the place.
    if (!event.target.popover || Date.now() - lastRaisedAt < 1000) return;
    lastRaisedAt = Date.now();
    for (const notice of shownNotices()) raise(notice);
  }

  function trackNoticeSize(node) {
    if (typeof ResizeObserver !== "function") return;
    noticeSizeObserver ||= new ResizeObserver(() => placeNotices());
    noticeSizeObserver.observe(node);
  }

  function untrackNoticeSize(node) {
    if (node) noticeSizeObserver?.unobserve(node);
  }

  // A notice is placed before it may glide, so it appears where it belongs and
  // only moves later, when something above it leaves.
  function settleNotice(node) {
    window.requestAnimationFrame(() => {
      if (node.isConnected) node.dataset.ccpSettled = "";
    });
  }

  // Only the untouched offer times out, and only while its tab is on screen. Once
  // Convert is pressed the prompt shows progress, then the result with Undo or an
  // error, and stays until closed.
  function schedulePagePromptDismissal() {
    cancelPagePromptDismissal();
    const prompt = pageConvertPrompt;
    if (!prompt || !pagePromptIdle || pagePromptPointerInside) return;
    if (prompt.contains(document.activeElement)) return;
    pagePromptTimer = visibleCountdown(PAGE_PROMPT_DURATION_MS, () => {
      pagePromptTimer = null;
      if (pageConvertPrompt === prompt && pagePromptIdle) removePageConvertPrompt({ restoreFocus: false });
    });
  }

  function cancelPagePromptDismissal() {
    pagePromptTimer?.stop();
    pagePromptTimer = null;
  }

  function setPageConvertPromptRate(descriptor) {
    if (!pageConvertRate) return;
    pagePromptRate = descriptor || null;
    if (!descriptor || !Number.isFinite(descriptor.rate)) {
      pageConvertRate.textContent = "";
      pageConvertRate.hidden = true;
      return;
    }
    // Deliberately terse: this card is 268px wide and a full freshness phrase
    // wraps to a second line. The popup and toast carry the detail.
    const freshness = descriptor.stale ? t("page.rate.cached") : descriptor.date || "";
    pageConvertRate.textContent = `1 ${descriptor.base} = ${
      global.CurrencyI18n.formatRate(descriptor.rate)
    } ${descriptor.quote}${freshness ? ` · ${freshness}` : ""}`;
    pageConvertRate.title = descriptor.stale && descriptor.cacheAgeLabel
      ? t("page.rate.cachedTitle", { age: descriptor.cacheAgeLabel })
      : "";
    pageConvertRate.hidden = false;
  }

  async function handlePagePromptAction(event) {
    if (!pageConvertPrompt || !pageConvertButton || !pageConvertMessage) return;
    // The button undoes what it just did: the second click of a double click is not for it.
    if (event?.detail > 1) return;
    const prompt = pageConvertPrompt;
    pagePromptIdle = false;
    cancelPagePromptDismissal();
    hideReportOption();
    hideRememberOption();
    if (pageQuietRow) pageQuietRow.hidden = true;
    if (pagePromptAction === "undo") {
      setDisabled(pageConvertButton, true);
      pageConvertButton.textContent = t("page.prompt.restoring");
      pageConvertMessage.textContent = t("page.prompt.restoringMessage");
      let result;
      try {
        result = await clearConversion?.();
      } catch (error) {
        if (pageConvertPrompt !== prompt || !pageConvertButton || !pageConvertMessage) return;
        setDisabled(pageConvertButton, false);
        pageConvertButton.textContent = t("page.prompt.tryUndo");
        pageConvertMessage.textContent = formatActionFailure(
          error,
          t("page.prompt.undoFailed")
        );
        pageConvertPrompt.dataset.state = "error";
        return;
      }
      if (pageConvertPrompt !== prompt || !pageConvertButton || !pageConvertMessage) return;
      if (result?.ok === false) {
        setDisabled(pageConvertButton, false);
        pageConvertButton.textContent = t("page.prompt.tryUndo");
        pageConvertMessage.textContent = result.error || t("page.prompt.undoFailedFull");
        pageConvertPrompt.dataset.state = "error";
        return;
      }
      pagePromptAction = "convert";
      setDisabled(pageConvertButton, false);
      pageConvertButton.textContent = t("page.prompt.convertAgain");
      pageConvertMessage.textContent = t("page.prompt.restored");
      delete pageConvertPrompt.dataset.state;
      return;
    }

    setDisabled(pageConvertButton, true);
    pageConvertButton.textContent = t("page.prompt.converting");
    pageConvertMessage.textContent = t("page.prompt.scanning");
    delete pageConvertPrompt.dataset.state;
    let result;
    try {
      result = await runConversion();
    } catch (error) {
      if (pageConvertPrompt !== prompt || !pageConvertButton || !pageConvertMessage) return;
      pagePromptAction = "convert";
      setDisabled(pageConvertButton, false);
      pageConvertButton.textContent = t("page.prompt.tryAgain");
      pageConvertMessage.textContent = formatActionFailure(
        error,
        t("page.prompt.convertFailed")
      );
      pageConvertPrompt.dataset.state = "error";
      showReportOption({ reportReason: "failed" });
      return;
    }
    if (pageConvertPrompt !== prompt) return;

    if (result?.ok) {
      // A chosen source currency is what every price was converted from, whatever
      // the page itself looks like.
      const source = settings.fromCurrency !== "AUTO"
        ? settings.fromCurrency
        : result.detectedCurrencies || result.detectedCurrency || t("page.prompt.detectedFallback");
      pagePromptAction = "undo";
      setDisabled(pageConvertButton, false);
      pageConvertButton.textContent = t("page.prompt.undo");
      pageConvertMessage.textContent = [
        t("page.prompt.success", { count: result.count, source, target: settings.toCurrency }),
        result.rateFailure,
        result.scanLimited && t("toast.scanLimited")
      ].filter(Boolean).join(" ");
      pageConvertPrompt.dataset.state = "success";
      offerRememberOption(prompt);
    } else {
      pagePromptAction = "convert";
      setDisabled(pageConvertButton, false);
      pageConvertButton.textContent = t("page.prompt.tryAgain");
      pageConvertMessage.textContent = result?.detectionConfidence === "low"
        ? t("page.prompt.lowConfidence")
        : result?.error || t("page.prompt.genericError");
      pageConvertPrompt.dataset.state = "error";
      showReportOption(result);
    }
  }

  // "Include this page's address: shop.example/cart", unticked, with exactly the text
  // that would be sent. The guard above cancels every click on our controls, which
  // would also untick a real checkbox, so this is a button with a checkbox's role.
  function createAddressOption(path) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "ccp-report-address";
    option.setAttribute("role", "checkbox");
    option.setAttribute("aria-checked", "false");
    const box = document.createElement("span");
    box.className = "ccp-report-address-box";
    box.setAttribute("aria-hidden", "true");
    const label = document.createElement("span");
    label.className = "ccp-report-address-text";
    label.textContent = t("page.report.includeAddress", { address: `${global.location.hostname}${path}` });
    option.append(box, label);
    onControl(option, "click", () => {
      option.setAttribute("aria-checked", String(option.getAttribute("aria-checked") !== "true"));
    });
    return {
      node: option,
      read: () => ({ path, includePath: option.getAttribute("aria-checked") === "true" })
    };
  }

  function showReportOption(result) {
    if (!pageReportRow || !pageReportButton || !pageReportNote) return;
    if (!result?.reportReason || typeof reportSite !== "function") {
      hideReportOption();
      return;
    }
    pageReportResult = result;
    pageReportAddress?.node.remove();
    const path = global.CurrencyPageAddress.pathOf(global.location.href);
    pageReportAddress = path ? createAddressOption(path) : null;
    if (pageReportAddress) pageReportRow.prepend(pageReportAddress.node);
    pageReportRow.hidden = false;
    pageReportButton.hidden = false;
    setDisabled(pageReportButton, false);
    pageReportButton.textContent = t("page.report.action");
    pageReportNote.textContent = t("page.report.note", { site: global.location.hostname });
    delete pageReportRow.dataset.state;
  }

  function hideReportOption() {
    if (pageReportRow) pageReportRow.hidden = true;
  }

  async function handlePageReportAction() {
    if (!pageReportButton || !pageReportNote || !pageReportRow) return;
    const button = pageReportButton;
    const hadFocus = document.activeElement === button;
    setDisabled(button, true);
    button.textContent = t("page.report.sending");
    let result;
    try {
      result = await reportSite({
        reason: pageReportResult?.reportReason,
        details: pageReportResult?.reportDetails,
        ...pageReportAddress?.read()
      });
    } catch (error) {
      result = { ok: false, error: formatActionFailure(error, t("page.report.failed")) };
    }
    if (pageReportButton !== button || !pageReportNote || !pageReportRow) return;
    setDisabled(button, false);
    if (result?.ok) {
      showReportSent(hadFocus);
      return;
    }
    button.textContent = t("page.report.action");
    if (result?.consentWindow) {
      pageReportNote.textContent = t("page.report.confirmWindow");
      pageReportRow.dataset.state = "info";
      return;
    }
    pageReportNote.textContent = result?.error || t("page.report.failed");
    pageReportRow.dataset.state = "error";
  }

  function showReportSent(hadFocus) {
    pageReportButton.hidden = true;
    pageReportAddress?.node.remove();
    pageReportAddress = null;
    pageReportNote.textContent = t("page.report.sent");
    pageReportRow.dataset.state = "success";
    // The pressed button is gone; keep keyboard focus inside the prompt.
    if (hadFocus) pageConvertButton?.focus({ preventScroll: true });
  }

  // Sent from Firefox's consent window, which the prompt asked to confirm it in.
  function confirmReportSent() {
    if (!pageReportRow || pageReportRow.hidden || pageReportRow.dataset.state !== "info") return;
    showReportSent(document.activeElement === pageReportButton);
  }

  function clearReportRefs() {
    pageReportRow = null;
    pageReportButton = null;
    pageReportNote = null;
    pageReportResult = null;
    pageReportAddress = null;
    pageRememberRow = null;
    pageRememberButton = null;
    pageRememberNote = null;
    pageQuietRow = null;
    pageQuietButton = null;
    pageNeverButton = null;
  }

  // Saves "not on this site", closes the offer and says so, with Undo.
  function handlePageQuietAction() {
    return stopOffering(quietSite, () => announceStopped("page.quiet.done", unquietSite));
  }

  // The same for every site: turns off the popup's "Show conversion notification".
  function handlePageNeverAction() {
    return stopOffering(hidePrompt, () => announceStopped("page.never.done", unhidePrompt));
  }

  async function stopOffering(save, announce) {
    if (!pageConvertPrompt || typeof save !== "function") return;
    const buttons = [pageQuietButton, pageNeverButton].filter(Boolean);
    const prompt = pageConvertPrompt;
    for (const button of buttons) setDisabled(button, true);
    cancelPagePromptDismissal();
    let result;
    try {
      result = await save();
    } catch (_error) {
      result = { ok: false };
    }
    if (pageConvertPrompt !== prompt) {
      if (result?.ok) announce();
      return;
    }
    if (!result?.ok) {
      for (const button of buttons) setDisabled(button, false);
      if (pageConvertMessage) pageConvertMessage.textContent = t("page.quiet.failed");
      pageConvertPrompt.dataset.state = "error";
      return;
    }
    removePageConvertPrompt();
    announce();
  }

  function announceStopped(messageKey, undo) {
    showToast(t(messageKey), typeof undo === "function"
      ? {
        actionLabel: t("page.quiet.undo"),
        onAction: () => undo(),
        autoDismiss: true,
        duration: 8000
      }
      : {});
  }

  // Asks content.js whether this site can still be remembered: not when it already
  // is, when every site converts anyway, or on a page that cannot be remembered.
  async function offerRememberOption(prompt) {
    if (typeof canRememberSite !== "function" || typeof rememberSite !== "function") return;
    let offer = false;
    try {
      offer = await canRememberSite();
    } catch (_error) {
      offer = false;
    }
    if (!offer || pageConvertPrompt !== prompt || pagePromptAction !== "undo") return;
    if (!pageRememberRow || !pageRememberButton || !pageRememberNote) return;
    pageRememberRow.hidden = false;
    pageRememberButton.hidden = false;
    setDisabled(pageRememberButton, false);
    pageRememberButton.textContent = t("page.remember.action");
    pageRememberNote.textContent = "";
    delete pageRememberRow.dataset.state;
  }

  function hideRememberOption() {
    if (pageRememberRow) pageRememberRow.hidden = true;
  }

  async function handlePageRememberAction() {
    if (!pageRememberButton || !pageRememberNote || !pageRememberRow) return;
    const button = pageRememberButton;
    const hadFocus = document.activeElement === button;
    setDisabled(button, true);
    button.textContent = t("page.remember.saving");
    let result;
    try {
      result = await rememberSite();
    } catch (_error) {
      result = { ok: false };
    }
    if (pageRememberButton !== button || !pageRememberNote || !pageRememberRow) return;
    setDisabled(button, false);
    if (result?.ok) {
      button.hidden = true;
      pageRememberNote.textContent = t("page.remember.done");
      pageRememberRow.dataset.state = "success";
      // The pressed button is gone; keep keyboard focus inside the prompt.
      if (hadFocus) pageConvertButton?.focus({ preventScroll: true });
      return;
    }
    button.textContent = t("page.remember.action");
    pageRememberNote.textContent = t("page.remember.failed");
    pageRememberRow.dataset.state = "error";
  }

  // Re-renders the offer in place after the language changes. A prompt that is
  // mid-conversion or showing a result is left alone; it is already on screen.
  function refreshLanguage() {
    if (!pageConvertPrompt || !pagePromptIdle || !settings) return;
    pageConvertPrompt.lang = global.CurrencyI18n.language();
    pageConvertClose?.setAttribute("aria-label", t("page.dismiss"));
    pageConvertMessage.textContent = t("page.prompt.message", { currency: settings.toCurrency });
    pageConvertButton.textContent = t("page.prompt.convert");
    if (pageQuietButton) pageQuietButton.textContent = t("page.quiet.action");
    if (pageNeverButton) pageNeverButton.textContent = t("page.never.action");
    if (pagePromptRate) setPageConvertPromptRate(pagePromptRate);
  }

  // Copies of notices that came with a page put back from the website's own cache. Nothing
  // answers their buttons.
  function removeCopies() {
    for (const notice of document.querySelectorAll(".ccp-page-prompt, .ccp-toast, .ccp-selection-popup")) {
      if (!isolatedRoots.has(notice)) notice.remove();
    }
  }

  // The website replaced its <body> and stayed on the same page.
  function moveToNewBody() {
    for (const notice of shownNotices()) if (!notice.isConnected) putOnTop(notice);
    placeNotices();
  }

  function handlePagePromptKeydown(event) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    removePageConvertPrompt();
  }

  function hasPageConvertPrompt() {
    return Boolean(pageConvertPrompt?.isConnected);
  }

  function removePageConvertPrompt({ restoreFocus = true } = {}) {
    const shouldRestoreFocus = Boolean(
      restoreFocus && pageConvertPrompt?.contains(document.activeElement)
    );
    cancelPagePromptDismissal();
    pagePromptPointerInside = false;
    untrackNoticeSize(pageConvertPrompt);
    pageConvertPrompt?.remove();
    pageConvertPrompt = null;
    placeNotices();
    pageConvertButton = null;
    pageConvertMessage = null;
    pageConvertRate = null;
    pageConvertClose = null;
    clearReportRefs();
    pagePromptRate = null;
    pagePromptAction = "convert";
    pagePromptIdle = true;
    if (shouldRestoreFocus) restoreFocusTo(pagePromptPreviousFocus);
    pagePromptPreviousFocus = null;
  }

  function handleTextSelection(event) {
    if (!selectionPopup?.contains(event.target)) {
      window.setTimeout(() => showSelectionPopup({ focus: false }), 0);
    }
  }

  // Focus moves to the button here, so that Enter presses it. Someone selecting text to
  // type over it would find their typing going nowhere.
  function handleKeyboardSelection(event) {
    if (event.key !== "Shift" || isEditingText()) return;
    window.setTimeout(() => showSelectionPopup({ focus: true }), 0);
  }

  function isEditingText() {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    return document.designMode === "on" || Boolean(active?.isContentEditable) ||
      Boolean(active?.matches?.("input, textarea, select"));
  }

  function showSelectionPopup({ focus = false } = {}) {
    const previousFocus = selectionPreviousFocus;
    const activeBeforeRefresh = getActiveElementForRestore();
    const popupHadFocus = Boolean(selectionPopup?.contains(document.activeElement));
    removeSelectionPopup({ restoreFocus: false, preservePreviousFocus: focus });
    if (!settings?.enabled) {
      if (focus && popupHadFocus) restoreFocusTo(previousFocus);
      selectionPreviousFocus = null;
      return;
    }
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      if (focus && popupHadFocus) restoreFocusTo(previousFocus);
      selectionPreviousFocus = null;
      return;
    }
    const selectedText = CurrencyPageConverter.readSelectedText(selection);
    const matches = CurrencyDetector.findMatchesForContext(
      selectedText,
      selection.anchorNode?.parentElement,
      settings,
      { selection: true }
    );
    // A price already in the target currency has nothing to convert, but staying
    // silent looks like the feature is broken, so a short notice says why.
    let alreadyInTarget = false;
    if (matches.length === 0) {
      const inTarget = CurrencyDetector.findMatchesForContext(
        selectedText,
        selection.anchorNode?.parentElement,
        settings,
        { selection: true, keepTarget: true }
      );
      alreadyInTarget = inTarget.length === 1 && inTarget[0].currency === settings.toCurrency;
    }
    if (matches.length !== 1 && !alreadyInTarget) {
      if (focus && popupHadFocus) restoreFocusTo(previousFocus);
      selectionPreviousFocus = null;
      return;
    }
    const match = matches[0];

    const rect = selectedBox();
    if (!rect.width && !rect.height) {
      if (focus && popupHadFocus) restoreFocusTo(previousFocus);
      selectionPreviousFocus = null;
      return;
    }
    pendingSelectionText = selectedText;
    pendingSelectionSourceCurrency = match ? match.currency : "";
    selectionWasKeyboardTriggered = focus;
    selectionPreviousFocus = focus
      ? previousFocus || (popupHadFocus ? null : activeBeforeRefresh)
      : null;
    selectionPopup = document.createElement("button");
    isolateControls(selectionPopup);
    selectionPopup.type = "button";
    selectionPopup.className = "ccp-selection-popup";
    selectionPopup.lang = global.CurrencyI18n.language();
    selectionPopup.dir = "ltr";
    selectionPopup.setAttribute("aria-live", "polite");
    selectionPopup.setAttribute("aria-atomic", "true");
    if (alreadyInTarget) {
      const notice = t("page.selection.alreadyTarget", { currency: settings.toCurrency });
      updateSelectionPopup(notice, notice, { state: "info" });
      selectionPopup.setAttribute("aria-disabled", "true");
      selectionDismissTimer = window.setTimeout(
        () => removeSelectionPopup({ restoreFocus: false }),
        4000
      );
    } else {
      updateSelectionPopup(
        t("page.selection.convert"),
        t("page.selection.convertLabel", { source: match.currency, target: settings.toCurrency })
      );
      onControl(selectionPopup, "click", handleConvertSelectionClick);
    }
    onControl(selectionPopup, "mousedown", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
    onControl(selectionPopup, "keydown", handleSelectionPopupKeydown);
    // Inside the website's popover, or the click on the button would close it.
    const around = selection.anchorNode?.parentElement;
    putOnTop(selectionPopup, (typeof selectionPopup.showPopover === "function" &&
      around?.getRootNode() === document && around.closest("[popover]:popover-open")) || undefined);

    selectionBox = rect;
    const popupRect = selectionPopup.getBoundingClientRect();
    const left = Math.min(
      Math.max(8, rect.left + rect.width / 2 - popupRect.width / 2),
      window.innerWidth - popupRect.width - 8
    );
    const preferredTop = rect.bottom + 8;
    const top = preferredTop + popupRect.height <= window.innerHeight
      ? preferredTop
      : Math.max(8, rect.top - popupRect.height - 8);
    // On a page with "zoom", its own lengths are zoomed too.
    const zoom = selectionPopup.currentCSSZoom || 1;
    selectionPopup.style.setProperty("left", `${left / zoom}px`, "important");
    selectionPopup.style.setProperty("top", `${top / zoom}px`, "important");
    if (focus) selectionPopup.focus({ preventScroll: true });
  }

  async function handleConvertSelectionClick(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!selectionPopup || !pendingSelectionText) return;
    const popup = selectionPopup;
    if (selectionDismissTimer) window.clearTimeout(selectionDismissTimer);
    selectionDismissTimer = null;
    setDisabled(popup, true);
    updateSelectionPopup(
      t("page.prompt.converting"),
      t("page.selection.convertingLabel", {
        source: pendingSelectionSourceCurrency || t("page.selection.currencyFallback"),
        target: settings.toCurrency
      }),
      { busy: true }
    );
    const selection = window.getSelection();
    let result;
    try {
      result = await convertSelection(
        pendingSelectionText,
        selection?.anchorNode?.parentElement
      );
    } catch (error) {
      result = {
        ok: false,
        error: formatActionFailure(error, t("page.selection.failedSummary"))
      };
    }
    if (selectionPopup !== popup) return;

    setDisabled(popup, false);
    if (result?.ok) {
      const source = result.sourceCurrency || pendingSelectionSourceCurrency ||
        t("page.selection.currencyFallback");
      const converted = result.converted || settings.toCurrency;
      updateSelectionPopup(
        `${source} → ${converted}`,
        t("page.selection.doneLabel", { source, target: converted }),
        { state: "success" }
      );
    } else {
      const errorMessage = result?.error || t("page.selection.failed");
      updateSelectionPopup(
        errorMessage,
        t("page.selection.failedLabel", { message: errorMessage }),
        { state: "error" }
      );
    }
    if (selectionWasKeyboardTriggered) popup.focus({ preventScroll: true });
    if (!selectionWasKeyboardTriggered) {
      selectionDismissTimer = window.setTimeout(
        () => removeSelectionPopup({ restoreFocus: false }),
        3500
      );
    }
  }

  function updateSelectionPopup(text, accessibleName, { state = "", busy = false } = {}) {
    if (!selectionPopup) return;
    selectionPopup.textContent = text;
    selectionPopup.title = accessibleName;
    selectionPopup.setAttribute("aria-label", accessibleName);
    if (busy) selectionPopup.setAttribute("aria-busy", "true");
    else selectionPopup.removeAttribute("aria-busy");
    if (state) selectionPopup.dataset.state = state;
    else delete selectionPopup.dataset.state;
  }

  function handleSelectionPopupKeydown(event) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    removeSelectionPopup();
  }

  function handleOutsideSelectionPopup(event) {
    if (selectionPopup && !selectionPopup.contains(event.target)) {
      removeSelectionPopup({ restoreFocus: false });
    }
  }

  function removeSelectionPopup({ restoreFocus = true, preservePreviousFocus = false } = {}) {
    const shouldRestoreFocus = Boolean(
      restoreFocus && selectionPopup?.contains(document.activeElement)
    );
    if (selectionDismissTimer) window.clearTimeout(selectionDismissTimer);
    selectionDismissTimer = null;
    selectionPopup?.remove();
    selectionPopup = null;
    pendingSelectionText = "";
    pendingSelectionSourceCurrency = "";
    selectionWasKeyboardTriggered = false;
    if (shouldRestoreFocus) restoreFocusTo(selectionPreviousFocus);
    if (!preservePreviousFocus) selectionPreviousFocus = null;
  }

  // Returns a function that takes this toast away, if it is still the one shown.
  function showToast(message, options = {}) {
    removeToast({ restoreFocus: false });
    toastPreviousFocus = getActiveElementForRestore();
    const toast = document.createElement("div");
    isolateControls(toast);
    toast.className = "ccp-toast";
    toast.lang = global.CurrencyI18n.language();
    toast.dir = "ltr";
    const text = document.createElement("span");
    text.className = "ccp-toast-message";
    text.setAttribute("role", "status");
    text.setAttribute("aria-live", "polite");
    text.setAttribute("aria-atomic", "true");
    toast.appendChild(text);

    if (options.actionLabel && typeof options.onAction === "function") {
      toast.setAttribute("role", "group");
      toast.setAttribute("aria-label", t("page.toast.group"));
      const address = options.addressPath ? createAddressOption(options.addressPath) : null;
      const action = document.createElement("button");
      action.type = "button";
      action.className = "ccp-toast-action";
      action.textContent = options.actionLabel;
      onControl(action, "click", async () => {
        // A toast that would dismiss itself stays while its action runs.
        toastTimer?.stop();
        setDisabled(action, true);
        action.setAttribute("aria-busy", "true");
        try {
          const result = await options.onAction(address?.read());
          if (result?.ok === false) {
            throw new Error(
              result.error || t("page.toast.actionIncomplete", { action: options.actionLabel })
            );
          }
          if (toastNode === toast) removeToast();
        } catch (error) {
          if (toastNode !== toast || !toast.isConnected) return;
          setDisabled(action, false);
          action.removeAttribute("aria-busy");
          toast.dataset.state = "error";
          text.textContent = formatActionFailure(
            error,
            t("page.toast.actionFailed", { action: options.actionLabel })
          );
        }
      });
      toast.appendChild(action);

      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.className = "ccp-toast-dismiss";
      dismiss.textContent = "×";
      dismiss.setAttribute("aria-label", t("page.toast.dismiss"));
      onControl(dismiss, "click", () => removeToast());
      toast.appendChild(dismiss);
      if (address) {
        toast.dataset.ccpAddress = "true";
        toast.appendChild(address.node);
      }
    }

    putOnTop(toast);
    toastNode = toast;
    trackNoticeSize(toast);
    placeNotices();
    settleNotice(toast);
    window.requestAnimationFrame(() => {
      if (toastNode === toast && toast.isConnected) text.textContent = message;
    });
    if (!options.actionLabel || options.autoDismiss) {
      toastTimer = leaveWhenUnused(toast, options.duration || 6000, {
        mayLeave: () => toastNode === toast && !toast.querySelector(".ccp-toast-action[aria-busy='true']"),
        leave: () => removeToast({ restoreFocus: false })
      });
    }
    return () => {
      if (toastNode === toast) removeToast();
    };
  }

  // Like the offer, a notice waits while someone points at it or tabs into it, so Undo or
  // Report never vanishes under the cursor, and starts over after.
  function leaveWhenUnused(notice, duration, { mayLeave, leave }) {
    let timer = null;
    let pointerInside = false;
    const stop = () => {
      timer?.stop();
      timer = null;
    };
    const schedule = () => {
      stop();
      if (pointerInside || notice.contains(document.activeElement) || !mayLeave()) return;
      timer = visibleCountdown(duration, () => {
        timer = null;
        if (mayLeave()) leave();
      });
    };
    notice.addEventListener("pointerenter", () => {
      pointerInside = true;
      stop();
    });
    notice.addEventListener("pointerleave", () => {
      pointerInside = false;
      schedule();
    });
    notice.addEventListener("focusin", stop);
    notice.addEventListener("focusout", (event) => {
      if (!notice.contains(event.relatedTarget)) schedule();
    });
    schedule();
    return { stop };
  }

  // The offer nobody has answered yet: the page converted without it.
  function withdrawOffer() {
    if (pageConvertPrompt && pagePromptIdle) removePageConvertPrompt();
  }

  function removeToast({ restoreFocus = true } = {}) {
    const shouldRestoreFocus = Boolean(
      restoreFocus && toastNode?.contains(document.activeElement)
    );
    toastTimer?.stop();
    toastTimer = null;
    untrackNoticeSize(toastNode);
    toastNode?.remove();
    toastNode = null;
    placeNotices();
    if (shouldRestoreFocus) restoreFocusTo(toastPreviousFocus);
    toastPreviousFocus = null;
  }

  // The rating ask is its own notice, stacked below the conversion result rather
  // than replacing it, so the result and its Undo stay where they were. The page
  // that earns the ask may be a background tab converting on its own; the ask
  // waits until that tab is on screen, so it is never spent unseen.
  function showReviewRequest(options) {
    whenVisible(() => renderReviewRequest(options));
  }

  // The ask is two-way: someone it works for can rate it in one press; someone it
  // lets down gets the site report and the help page instead of a store link.
  // Either answer ends the ask for good.
  function renderReviewRequest({ onRate, onDismiss, onDecline, onReport, onHelp }) {
    removeReviewRequest();
    let answered = false;
    const ask = document.createElement("div");
    isolateControls(ask);
    ask.className = "ccp-toast ccp-review-request";
    ask.lang = global.CurrencyI18n.language();
    ask.dir = "ltr";
    ask.setAttribute("role", "group");
    ask.setAttribute("aria-label", t("page.review.question"));
    const body = document.createElement("div");
    body.className = "ccp-review-body";
    const text = document.createElement("span");
    text.className = "ccp-toast-message";
    text.setAttribute("role", "status");
    text.setAttribute("aria-live", "polite");
    body.appendChild(text);
    const actions = document.createElement("div");
    actions.className = "ccp-review-actions";
    body.appendChild(actions);
    ask.appendChild(body);

    const button = (label, handler) => {
      const element = document.createElement("button");
      element.type = "button";
      element.className = "ccp-toast-action";
      element.textContent = label;
      onControl(element, "click", handler);
      actions.appendChild(element);
      return element;
    };

    const rate = button(t("page.review.yes"), async () => {
      setDisabled(rate, true);
      try {
        const result = await onRate();
        if (result?.ok === false) throw new Error();
        removeReviewRequest({ fade: true });
      } catch (_error) {
        setDisabled(rate, false);
      }
    });

    button(t("page.review.no"), () => {
      // Answered: the ask no longer leaves on its own, and it never comes back.
      answered = true;
      reviewRequestTimer?.stop();
      (onDecline || onDismiss)();
      const hadFocus = ask.contains(document.activeElement);
      actions.replaceChildren();
      text.textContent = t("page.review.sorry");
      const note = document.createElement("span");
      if (typeof onReport === "function") {
        note.className = "ccp-review-note";
        note.id = "ccp-review-note";
        note.textContent = t("page.report.note", { site: global.location.hostname });
        body.appendChild(note);
        const report = button(t("page.report.action"), async () => {
          setDisabled(report, true);
          report.textContent = t("page.report.sending");
          let result;
          try {
            result = await onReport();
          } catch (_error) {
            result = null;
          }
          if (reviewRequestNode !== ask) return;
          setDisabled(report, false);
          report.textContent = t("page.report.action");
          if (result?.ok) {
            report.remove();
            note.remove();
            text.textContent = t("page.report.sent");
          } else if (result?.consentWindow) {
            text.textContent = t("page.report.confirmWindow");
          } else {
            text.textContent = result?.error || t("page.report.failed");
          }
        });
        report.setAttribute("aria-describedby", note.id);
      }
      const help = button(t("page.review.help"), async () => {
        setDisabled(help, true);
        try {
          const result = await onHelp?.();
          if (result?.ok === false) throw new Error();
          removeReviewRequest({ fade: true });
        } catch (_error) {
          setDisabled(help, false);
        }
      });
      if (hadFocus) actions.firstElementChild?.focus({ preventScroll: true });
    });

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "ccp-toast-dismiss";
    dismiss.textContent = "×";
    dismiss.setAttribute("aria-label", t("page.review.dismiss"));
    onControl(dismiss, "click", () => {
      removeReviewRequest({ fade: true });
      if (!answered) onDismiss();
    });
    ask.appendChild(dismiss);

    putOnTop(ask);
    reviewRequestNode = ask;
    trackNoticeSize(ask);
    placeNotices();
    settleNotice(ask);
    window.requestAnimationFrame(() => {
      if (reviewRequestNode === ask && !text.textContent) text.textContent = t("page.review.question");
    });
    // Unanswered, it leaves on its own after 15 seconds on screen; the popup keeps
    // the same offer.
    reviewRequestTimer = leaveWhenUnused(ask, REVIEW_REQUEST_DURATION_MS, {
      mayLeave: () => reviewRequestNode === ask && !answered,
      leave: () => removeReviewRequest({ fade: true })
    });
  }

  // Answered or timed out, the ask fades out where it is; a replacement or a
  // page reset removes it at once.
  function removeReviewRequest({ fade = false } = {}) {
    reviewRequestTimer?.stop();
    reviewRequestTimer = null;
    const ask = reviewRequestNode;
    reviewRequestNode = null;
    if (!ask) return;
    untrackNoticeSize(ask);
    if (!fade || !ask.isConnected) {
      ask.remove();
      return;
    }
    ask.dataset.ccpLeaving = "";
    ask.setAttribute("aria-hidden", "true");
    const finish = () => ask.remove();
    ask.addEventListener("animationend", finish, { once: true });
    window.setTimeout(finish, REVIEW_REQUEST_LEAVE_MS);
  }

  function clearTransientUi() {
    removeSelectionPopup();
    removeToast();
  }

  function getActiveElementForRestore() {
    const active = document.activeElement;
    return active && active !== document.body && typeof active.focus === "function"
      ? active
      : null;
  }

  function restoreFocusTo(element) {
    if (!element?.isConnected || typeof element.focus !== "function") return;
    try {
      element.focus({ preventScroll: true });
    } catch (_error) {
      element.focus();
    }
  }

  function formatActionFailure(error, summary) {
    const detail = typeof error?.message === "string" ? error.message.trim() : "";
    return detail ? `${summary}. ${detail}` : `${summary}. ${t("page.failure.tryAgain")}`;
  }

  global.CurrencyPageUi = Object.freeze({
    configure,
    installSelectionListeners,
    showPageConvertPrompt,
    hasPageConvertPrompt,
    setPageConvertPromptRate,
    refreshLanguage,
    removePageConvertPrompt,
    confirmReportSent,
    withdrawOffer,
    showToast,
    showReviewRequest,
    clearTransientUi,
    removeCopies,
    moveToNewBody
  });
})(globalThis);
