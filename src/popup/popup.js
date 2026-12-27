const enabledInput = document.getElementById("enabled");
const popupAppNode = document.getElementById("popupApp");
const fromCurrencySelect = document.getElementById("fromCurrency");
const toCurrencySelect = document.getElementById("toCurrency");
const fromCurrencySearch = document.getElementById("fromCurrencySearch");
const toCurrencySearch = document.getElementById("toCurrencySearch");
const fromCurrencyList = document.getElementById("fromCurrencyList");
const toCurrencyList = document.getElementById("toCurrencyList");
const swapButton = document.getElementById("swapCurrencies");
const themeSelect = document.getElementById("theme");
const languageSelect = document.getElementById("language");
const hintNode = document.getElementById("hint");
const shortcutNode = document.getElementById("shortcut");
const displayModeSelect = document.getElementById("displayMode");
const convertedTextColorInput = document.getElementById("convertedTextColor");
const convertedTextColorHexInput = document.getElementById("convertedTextColorHex");
const convertedBackgroundColorInput = document.getElementById("convertedBackgroundColor");
const convertedBackgroundColorHexInput = document.getElementById("convertedBackgroundColorHex");
const convertedShapeInputs = [...document.querySelectorAll("input[name='convertedShape']")];
const showConvertedBackgroundInput = document.getElementById("showConvertedBackground");
const appearancePreviewNode = document.getElementById("appearancePreview");
const appearanceContrastNode = document.getElementById("appearanceContrast");
const appearanceAnnouncementNode = document.getElementById("appearanceAnnouncement");
const resetAppearanceButton = document.getElementById("resetAppearance");
const showPagePromptInput = document.getElementById("showPagePrompt");
const siteModeSelect = document.getElementById("siteMode");
const siteModeButton = document.getElementById("siteModeButton");
const siteModeLabelNode = document.getElementById("siteModeLabel");
const siteModeHelpNode = document.getElementById("siteModeHelp");
const autoConvertAllSitesInput = document.getElementById("autoConvertAllSites");
const convertSiteButton = document.getElementById("convertSite");
const clearPageButton = document.getElementById("clearPage");
const clearSiteButton = document.getElementById("clearSite");
const secondaryActionsNode = document.getElementById("secondaryActions");
const statusContainerNode = document.getElementById("statusContainer");
const statusNode = document.getElementById("status");
const rateInfoNode = document.getElementById("rateInfo");
const reportSiteNode = document.getElementById("reportSite");
const reportSiteButton = document.getElementById("reportSiteButton");
const reportSiteNote = document.getElementById("reportSiteNote");
const siteStateNode = document.getElementById("siteState");
const quickAmountInput = document.getElementById("quickAmount");
const quickResultNode = document.getElementById("quickResult");
const quickRateInfoNode = document.getElementById("quickRateInfo");
const quickConverterNode = document.getElementById("quickConverter");
const pageOptionsNode = document.getElementById("pageOptions");
const quickOutputLabelNode = document.getElementById("quickOutputLabel");
const fromCurrencyDiscNode = document.getElementById("fromCurrencyDisc");
const toCurrencyDiscNode = document.getElementById("toCurrencyDisc");
const openPageOptionsButton = document.getElementById("openPageOptions");
const recentPairsNode = document.getElementById("recentPairs");
const rateLineNode = document.getElementById("rateLine");
const rateFromNode = document.getElementById("rateFrom");
const rateToNode = document.getElementById("rateTo");
const rateValueNode = document.getElementById("rateValue");
const rateMetaNode = document.getElementById("rateMeta");
const rateMetaTextNode = document.getElementById("rateMetaText");
const rateSparkNode = document.getElementById("rateSpark");
const rateSparkLineNode = document.getElementById("rateSparkLine");
const rateSparkFillNode = document.getElementById("rateSparkFill");
const rateSparkPointNode = document.getElementById("rateSparkPoint");
const rateSparkTitleNode = document.getElementById("rateSparkTitle");
const reviewPromptNode = document.getElementById("reviewPrompt");
const usageLineNode = document.getElementById("usageLine");
let usageStats = null;
const reviewLinkNode = document.getElementById("reviewLink");
const dismissReviewButton = document.getElementById("dismissReview");
const M = CurrencyMessages;
const I18n = CurrencyI18n;
const t = I18n.t;
let currencyNames = createCurrencyNames();
const ensureContentScripts = CurrencyContentScriptResources.createInjector({
  api: ExtensionAPI,
  messages: M
});
let activeTab = null;
// What the page says it is, asked only where its address looks like a PDF's.
let pageContentType = null;
let siteAccess = true;
let startingAgain = false;
let siteStatus = null;
let lastDetectedCurrency = null;
let currencies = [];
let recentCurrencies = [];
let recentPairs = [];
let currencyDetails = new Map();
let availableQuoteCurrencies = null;
let availableRatesSource = null;
// Kept as sent; worded in the current language when shown (see catalogWarningText).
let catalogResult = null;
let quickConversionTimer = null;
let appearanceAnnouncementTimer = null;
const colorPicker = CurrencyPopupColorPicker.create({
  panel: document.getElementById("colorPanel"),
  swatchRow: document.getElementById("colorSwatches"),
  sliders: {
    h: document.getElementById("colorHue"),
    s: document.getElementById("colorSaturation"),
    l: document.getElementById("colorLightness")
  },
  inputs: [convertedTextColorInput, convertedBackgroundColorInput],
  titleFor: (input) => t(input === convertedTextColorInput ? "popup.textColor" : "popup.background")
});
let quickConversionRequestId = 0;
// The pair the rate on screen is for, or being fetched for. Null after a failure,
// so the next saved setting tries again.
let quickConversionPair = null;
let rateHistoryRequestId = 0;
let renderedHistoryPair = null;
let pageConversionError = null;
let reportReason = null;
let reportDetails = null;
let reportPath = null;
// The currencies the report is about, and the page addresses already reported from
// this page ("" for a report without one), which the page keeps count of.
let reportPair = null;
let reportedAddresses = new Set();
const reportAddressRow = document.getElementById("reportAddressRow");
const reportAddressInput = document.getElementById("reportAddress");
const reportAddressText = document.getElementById("reportAddressText");
let primaryActionBusy = false;
// The website menu's change while it is being saved, otherwise null.
let siteModeChange = null;
let popupReady = false;
let popupLocked = false;
const settingsController = CurrencyPopupSettingsController.create({
  normalize: CurrencySettings.normalizeSnapshot,
  matches: CurrencySettings.snapshotEquals,
  persist: dispatchSettingsUpdate,
  reload: fetchActualSettings,
  apply: applySettingsToControls,
  status: setStatus,
  lock: lockPopupInteractions,
  onSaved: finalizeSavedSettings,
  reportError: (phase, error) => {
    const action = phase === "persist" ? "confirm the settings update" : "reload the current settings";
    console.error(`Twinprice could not ${action}.`, error);
  },
  describeError: errorMessage,
  translate: (key, _fallback, params) => t(key, params)
});
window.addEventListener("pagehide", () => settingsController.flush());
const currencyComboboxes = [
  createCurrencyCombobox(fromCurrencySelect, fromCurrencySearch, fromCurrencyList),
  createCurrencyCombobox(toCurrencySelect, toCurrencySearch, toCurrencyList)
];
const selectMenus = [siteModeSelect, languageSelect, themeSelect, displayModeSelect].map(createSelectMenu);

// Show the browser's language straight away; the saved choice replaces it once
// the settings arrive, so nobody sees a flash of English first.
applyLanguage("auto");
rateMetaTextNode.textContent = t("popup.rateLoading");
siteModeLabelNode.textContent = t("popup.currentPage");
siteStateNode.textContent = t("popup.currentPage");
quickOutputLabelNode.textContent = t("popup.result");

initialize().then(() => {
  popupReady = true;
  setPopupInteractivity(true);
}).catch(handleInitializationFailure);

async function initialize() {
  followActiveTab();
  activeTab = await readActiveTab();
  const origin = getActiveOrigin();
  if (activeTab?.id && origin && CurrencyPageAccess.unsupportedPageKey(activeTab.url) === "access.pdf") {
    pageContentType = (await askPageState(activeTab.id))?.contentType || null;
  }
  const activePageUrl = getPageAddress() || origin;
  pageConversionError = activeTab?.id
    ? CurrencyPageAccess.unsupportedPageMessage(activeTab.url || origin, pageContentType)
    : t("popup.noActivePage");
  // Asked first, while the settings load, so its answer is there when they are. What
  // the page does in the meantime is newer than that answer.
  let pageStateShown = false;
  let newerPageState = null;
  ExtensionAPI.runtime.onMessage.addListener((message, sender) => {
    if (message?.type !== M.SET_BADGE || !message.page || sender?.tab?.id !== activeTab?.id) return;
    // Converting from this popup shows its own result.
    if (!pageStateShown) newerPageState = message.page;
    else if (!primaryActionBusy) showPageState(message.page);
  });
  const pageStateRequest = requestPageState();
  const [currenciesResult, settingsResult, statusResult, localPreferences, access] = await Promise.all([
    ExtensionAPI.runtime.sendMessage({ type: M.GET_CURRENCIES }),
    ExtensionAPI.runtime.sendMessage({ type: M.GET_SETTINGS, origin: activePageUrl }),
    activePageUrl
      ? ExtensionAPI.runtime.sendMessage({ type: M.GET_SITE_STATUS, origin: activePageUrl })
      : Promise.resolve({ ok: false, remembered: false }),
    ExtensionAPI.storage.local.get(["recentCurrencies", "recentPairs"]),
    CurrencyPageAccess.hasSiteAccess(origin)
  ]);
  siteAccess = access;

  if (!currenciesResult?.ok || !settingsResult?.ok) throw new Error(t("popup.settingsLoadFailed"));
  currencies = currenciesResult.currencies;
  currencyDetails = new Map((currenciesResult.details || []).map((currency) => [currency.code, currency]));
  catalogResult = currenciesResult;
  recentCurrencies = localPreferences.recentCurrencies || [];
  recentPairs = normalizeRecentPairs(localPreferences.recentPairs);
  const settings = settingsController.initialize(settingsResult.settings);
  if (!settings) throw new Error(t("popup.invalidSettings"));
  applyLanguage(settings.language);
  populateCurrencyLists();
  enabledInput.checked = settings.enabled;
  fromCurrencySelect.value = settings.fromCurrency;
  toCurrencySelect.value = settings.toCurrency;
  syncCurrencyComboboxes();
  applyTheme(settings.theme);
  displayModeSelect.value = settings.displayMode;
  syncSelectMenus();
  applyAppearanceSettings(settings, { announce: false });
  showPagePromptInput.checked = settings.showPagePrompt;
  autoConvertAllSitesInput.checked = settings.autoConvertAllSites;
  siteStatus = statusResult;
  updateSiteMode();
  // Leftover site data is only ever discovered by a failed remember/forget in
  // this popup session; a freshly opened popup never has cleanup pending.
  clearSiteButton.hidden = true;
  let badgeText = "";
  if (activeTab?.id) {
    try {
      badgeText = await ExtensionAPI.action.getBadgeText({ tabId: activeTab.id });
    } catch (_error) {
      // Restricted pages may not expose tab-scoped action state.
    }
  }
  // A page can have converted prices without a number on the button, and its currency
  // is what AUTO stands for here. Without an answer, the number has to do.
  const pageStateAnswer = await pageStateRequest;
  const pageState = newerPageState || pageStateAnswer;
  pageStateShown = true;
  if (pageState?.converted) lastDetectedCurrency = pageState.detectedCurrency || null;
  clearPageButton.hidden = pageState ? !pageState.converted : !badgeText;
  clearPageButton.disabled = true;
  updateSecondaryActions();
  updateSiteState();
  siteStateNode.title = `${
    t(currenciesResult.stale ? "popup.catalogCached" : "popup.catalogAvailable", {
      count: currencies.length
    })
  }${catalogWarningText() ? `. ${catalogWarningText()}` : ""}`;
  updateSwapState();
  updateCurrencyDiscs();
  renderRecentPairs();
  updatePrimaryActionLabel();
  if (pageConversionError) {
    showPageUnavailable(pageConversionError);
  }

  enabledInput.addEventListener("change", () => {
    updatePrimaryActionLabel();
    saveSettings();
  });
  fromCurrencySelect.addEventListener("change", () => {
    updateCurrencyDiscs();
    saveSettings();
  });
  toCurrencySelect.addEventListener("change", () => {
    updateCurrencyDiscs();
    saveSettings();
  });
  themeSelect.addEventListener("change", () => {
    applyTheme(themeSelect.value);
    saveSettings({ syncPage: false });
  });
  languageSelect.addEventListener("change", () => {
    applyLanguage(languageSelect.value);
    saveSettings({ syncPage: false });
  });
  // How converted prices look decides nothing about offering or converting, and the
  // page restyles its prices by itself. Asking it to offer brought back a notification
  // that was closed and prices that were restored.
  displayModeSelect.addEventListener("change", () => saveSettings({ syncPage: false }));
  bindAppearanceControls();
  showPagePromptInput.addEventListener("change", () => saveSettings());
  swapButton.addEventListener("click", swapCurrencies);
  siteModeSelect.addEventListener("change", handleSiteModeChange);
  autoConvertAllSitesInput.addEventListener("change", handleAutoConvertAllSitesChange);
  convertSiteButton.addEventListener("click", convertWholeSite);
  clearPageButton.addEventListener("click", clearCurrentPage);
  reportSiteButton.addEventListener("click", reportActiveSite);
  clearSiteButton.addEventListener("click", clearWholeSite);
  quickAmountInput.addEventListener("input", scheduleQuickConversion);
  openPageOptionsButton.addEventListener("click", () => {
    pageOptionsNode.open = true;
    pageOptionsNode.scrollIntoView({ block: "nearest" });
    pageOptionsNode.querySelector("summary")?.focus();
  });
  await calculateQuickConversion();

  const shortcutKeyNode = document.getElementById("shortcutKey");
  if (shortcutKeyNode && navigator.userAgent.includes("Mac")) {
    shortcutKeyNode.textContent = "⌘ Cmd";
  }
  renderShortcutHint();

  showRealShortcut().catch(() => {});
  showReviewPromptIfDue().catch(() => {});
  showUsageLine().catch(() => {});
}

// What Twinprice has done so far, counted on this device only: the prices each
// page's first conversion found. Hidden until there is something to show.
async function showUsageLine() {
  const result = await ExtensionAPI.runtime.sendMessage({ type: M.GET_USAGE_STATS });
  usageStats = result?.ok && result.prices > 0 && result.since ? result : null;
  renderUsageLine();
}

function renderUsageLine() {
  if (!usageLineNode) return;
  if (!usageStats) {
    usageLineNode.hidden = true;
    return;
  }
  let date = usageStats.since;
  try {
    date = new Intl.DateTimeFormat(I18n.language(), { dateStyle: "medium", timeZone: "UTC" })
      .format(new Date(`${usageStats.since}T00:00:00Z`));
  } catch (_error) {
    // Keep the ISO date.
  }
  usageLineNode.textContent = t("popup.usage", {
    count: usageStats.prices,
    number: I18n.formatNumber(usageStats.prices),
    date
  });
  usageLineNode.hidden = false;
}

// A quiet footer line, shown only once the extension has helped on a few pages.
// Either choice is final: after "Rate it" or ×, the line never returns.
async function showReviewPromptIfDue() {
  const result = await ExtensionAPI.runtime.sendMessage({ type: M.GET_REVIEW_PROMPT });
  if (!result?.show || !result.url) return;
  reviewLinkNode.href = result.url;
  reviewPromptNode.hidden = false;
  const markOpened = () => {
    reviewPromptNode.hidden = true;
    ExtensionAPI.runtime.sendMessage({ type: M.MARK_REVIEW_OPENED }).catch(() => {});
  };
  reviewLinkNode.addEventListener("click", markOpened);
  // A middle click opens the store in a new tab too, but fires auxclick, not click.
  reviewLinkNode.addEventListener("auxclick", (event) => {
    if (event.button === 1) markOpened();
  });
  dismissReviewButton.addEventListener("click", () => {
    reviewPromptNode.hidden = true;
    ExtensionAPI.runtime.sendMessage({ type: M.DISMISS_REVIEW_PROMPT }).catch(() => {});
  });
}

function createCurrencyNames() {
  try {
    return new Intl.DisplayNames([I18n.language()], { type: "currency" });
  } catch (_error) {
    return null;
  }
}

// Switches the whole popup to `preference` ("auto" or a language code) and redraws
// every piece of text that was built from script rather than from the markup.
function applyLanguage(preference) {
  I18n.setLanguage(preference);
  currencyNames = createCurrencyNames();
  I18n.apply();
  languageSelect.replaceChildren(...I18n.languageOptions().map(({ value, label }) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    return option;
  }));
  languageSelect.value = preference;
  for (const link of document.querySelectorAll(".brand-link, .website-link")) {
    link.href = I18n.websiteUrl();
  }
  syncSelectMenus();
  renderShortcutHint();
  renderUsageLine();
  if (!popupReady) return;
  populateCurrencyLists();
  renderRecentPairs();
  updateSiteState();
  updateSwapState();
  updatePrimaryActionLabel();
  updateAppearancePreview({ announce: false });
  renderedHistoryPair = null;
  scheduleQuickConversion({ immediate: true });
}

// The hint wraps the shortcut keys in markup, and word order differs between
// languages, so the translation holds a {shortcut} slot for the existing node.
function renderShortcutHint() {
  hintNode.replaceChildren(...I18n.nodes("popup.hint", { shortcut: shortcutNode }));
}

// Firefox for Linux has another key, and anyone can choose their own or none.
async function showRealShortcut() {
  const command = (await ExtensionAPI.commands?.getAll())?.find(({ name }) => name === "convert-page");
  if (!command) return;
  hintNode.hidden = !command.shortcut;
  // Chrome on a Mac writes "⇧⌘Y".
  if (!command.shortcut || /^(?:⇧⌘|⌘⇧)Y$/.test(command.shortcut)) return;
  const keys = command.shortcut.split("+").map((key) => {
    const node = document.createElement("kbd");
    node.textContent = { Command: "⌘ Cmd", MacCtrl: "Ctrl" }[key] || key;
    return node;
  });
  shortcutNode.replaceChildren(...keys.flatMap((key, index) => (index ? ["+", key] : [key])));
}

function populateCurrencyLists() {
  const selectedSource = fromCurrencySelect.value;
  const selectedTarget = toCurrencySelect.value;
  const prioritized = [...new Set([...recentCurrencies, ...currencies])]
    .filter((currency) => currencies.includes(currency));
  populateCurrencyList(fromCurrencySelect, ["AUTO", ...prioritized]);
  const availableTargets = availableQuoteCurrencies
    // The chosen one stays without a rate: every save sends what the menu holds.
    ? prioritized.filter((currency) => availableQuoteCurrencies.has(currency) || currency === selectedTarget)
    : prioritized;
  populateCurrencyList(toCurrencySelect, availableTargets);
  if ([...fromCurrencySelect.options].some((option) => option.value === selectedSource)) {
    fromCurrencySelect.value = selectedSource;
  }
  if ([...toCurrencySelect.options].some((option) => option.value === selectedTarget)) {
    toCurrencySelect.value = selectedTarget;
  }
  syncCurrencyComboboxes();
}

// Each list holds about 160 currencies, so it is rebuilt only when what it shows
// has changed: the currencies, their order or the language.
function populateCurrencyList(list, options) {
  const contents = [I18n.language(), ...options].join(" ");
  if (list.dataset.contents === contents && list.selectedIndex !== -1) return;
  list.dataset.contents = contents;
  list.innerHTML = "";
  for (const currency of options) {
    const option = document.createElement("option");
    option.value = currency;
    option.textContent = currency === "AUTO"
      ? "AUTO"
      : `${currency} — ${getCurrencyName(currency)}`;
    list.appendChild(option);
  }
}

function getCurrencyName(currency) {
  // The rate provider names currencies in English only, so another language
  // asks the browser for a native name first and keeps the provider's as backup.
  const localized = I18n.language() === "en" ? null : displayName(currency);
  if (localized) return localized;
  if (currencyDetails.get(currency)?.name) return currencyDetails.get(currency).name;
  return displayName(currency) || currency;
}

function displayName(currency) {
  try {
    const name = currencyNames?.of(currency);
    return name && name !== currency ? name : null;
  } catch (_error) {
    return null;
  }
}

function getCurrencySymbol(currency) {
  const symbols = CurrencyCatalog.CURRENCY_META[currency]?.symbols;
  if (!symbols?.length) return currency;
  return symbols.reduce((shortest, symbol) => (symbol.length < shortest.length ? symbol : shortest));
}

// Flag emoji are deliberately avoided: Windows ships no flag glyphs, so they would
// render as bare country letters. The currency's own symbol works on every platform.
function applyCurrencyDisc(node, currency) {
  const resolved = currency === "AUTO" ? lastDetectedCurrency : currency;
  const label = resolved ? getCurrencySymbol(resolved) : "AUTO";
  node.textContent = label;
  node.dataset.auto = String(currency === "AUTO" && !resolved);
  if (label.length >= 4) node.dataset.length = "long";
  else if (label.length >= 2) node.dataset.length = "medium";
  else delete node.dataset.length;
}

function updateCurrencyDiscs() {
  applyCurrencyDisc(fromCurrencyDiscNode, fromCurrencySelect.value);
  applyCurrencyDisc(toCurrencyDiscNode, toCurrencySelect.value);
}

function setRateHero({ from, to, rate, meta, kind = "fresh" }) {
  rateFromNode.textContent = from;
  rateToNode.textContent = to;
  rateValueNode.textContent = I18n.formatRate(rate);
  rateMetaTextNode.textContent = meta;
  rateMetaNode.dataset.kind = kind;
  replayAnimation(rateLineNode, "is-updated");
}

function setRateHeroMessage(meta, kind = "offline") {
  rateValueNode.textContent = "—";
  rateMetaTextNode.textContent = meta;
  rateMetaNode.dataset.kind = kind;
  hideSparkline();
}

// The sparkline is decorative. It is requested after the rate resolves and any
// failure just leaves it hidden, so history never blocks or breaks the hero.
async function refreshRateHistory(baseCurrency, quoteCurrency) {
  const pair = `${baseCurrency}:${quoteCurrency}`;
  if (pair === renderedHistoryPair) return;
  hideSparkline();
  const requestId = ++rateHistoryRequestId;

  let result = null;
  try {
    result = await ExtensionAPI.runtime.sendMessage({
      type: M.GET_RATE_HISTORY,
      baseCurrency,
      quoteCurrency
    });
  } catch (_error) {
    return;
  }
  if (requestId !== rateHistoryRequestId) return;
  if (!result?.ok || !Array.isArray(result.points) || result.points.length < 2) return;

  renderSparkline(result, baseCurrency, quoteCurrency);
  renderedHistoryPair = pair;
}

function hideSparkline() {
  // `hidden` is reflected by HTMLElement, not SVGElement: assigning `.hidden` on an
  // <svg> only creates an expando and leaves the attribute in place. Set it directly.
  rateSparkNode.setAttribute("hidden", "");
  renderedHistoryPair = null;
  // A history request still on its way belongs to the pair that was hidden, so it
  // must not draw its chart under whatever the hero shows now.
  rateHistoryRequestId += 1;
}

function renderSparkline(history, baseCurrency, quoteCurrency) {
  const width = 76;
  const height = 30;
  const padding = 3;
  const points = history.points;
  const span = history.high - history.low;
  const stepX = (width - (padding * 2)) / (points.length - 1);

  const coordinates = points.map((point, index) => {
    const x = padding + (index * stepX);
    // A flat series would divide by zero; centre it instead of collapsing to an edge.
    const ratio = span > 0 ? (point.rate - history.low) / span : 0.5;
    const y = padding + ((1 - ratio) * (height - (padding * 2)));
    return [Number(x.toFixed(2)), Number(y.toFixed(2))];
  });

  const line = coordinates.map(([x, y], index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
  rateSparkLineNode.setAttribute("d", line);
  rateSparkFillNode.setAttribute(
    "d",
    `${line} L${coordinates[coordinates.length - 1][0]} ${height} L${coordinates[0][0]} ${height} Z`
  );
  const [lastX, lastY] = coordinates[coordinates.length - 1];
  rateSparkPointNode.setAttribute("cx", String(lastX));
  rateSparkPointNode.setAttribute("cy", String(lastY));

  const percent = history.changeRatio * 100;
  const direction = percent > 0.05 ? "up" : percent < -0.05 ? "down" : "flat";
  rateSparkTitleNode.textContent = t(`popup.spark.${direction}`, {
    base: baseCurrency,
    quote: quoteCurrency,
    percent: I18n.formatNumber(Math.abs(percent), { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    span: t("popup.spark.span", { count: points.length })
  });
  rateSparkNode.removeAttribute("hidden");
}

function renderRecentPairs() {
  const current = `${fromCurrencySelect.value}:${toCurrencySelect.value}`;
  const pairs = recentPairs.filter((pair) => `${pair.from}:${pair.to}` !== current).slice(0, 3);
  recentPairsNode.replaceChildren();
  if (!pairs.length) {
    recentPairsNode.hidden = true;
    return;
  }

  const label = document.createElement("span");
  label.className = "recent-pairs-label";
  label.textContent = t("popup.recent");
  recentPairsNode.appendChild(label);

  for (const pair of pairs) {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "pair-chip";
    chip.textContent = `${pair.from}→${pair.to}`;
    chip.title = t("popup.switchPair", { from: pair.from, to: pair.to });
    chip.disabled = !popupReady || popupLocked;
    chip.addEventListener("click", () => applyRecentPair(pair));
    recentPairsNode.appendChild(chip);
  }
  recentPairsNode.hidden = false;
}

function applyRecentPair(pair) {
  const hasSource = [...fromCurrencySelect.options].some((option) => option.value === pair.from);
  const hasTarget = [...toCurrencySelect.options].some((option) => option.value === pair.to);
  if (!hasSource || !hasTarget) {
    setStatus(t("popup.pairUnavailable"), "warning");
    return;
  }
  fromCurrencySelect.value = pair.from;
  toCurrencySelect.value = pair.to;
  syncCurrencyComboboxes();
  updateCurrencyDiscs();
  saveSettings();
}

function createCurrencyCombobox(select, input, listbox) {
  const state = { select, input, listbox, matches: [], activeIndex: -1 };

  input.addEventListener("focus", () => {
    input.select();
    openCurrencyCombobox(state, "");
  });
  input.addEventListener("click", () => {
    if (input.getAttribute("aria-expanded") === "true") return;
    openCurrencyCombobox(state, "");
    // The box keeps the focus after a choice, so this click brought no "focus" event, and
    // what is typed next would be added to the old code. Chrome drops the selection of a
    // text that is clicked only after this event.
    window.setTimeout(() => input.select());
  });
  input.addEventListener("input", () => openCurrencyCombobox(state, input.value));
  input.addEventListener("keydown", (event) => handleCurrencyComboboxKeydown(event, state));
  input.addEventListener("blur", () => window.setTimeout(() => closeCurrencyCombobox(state, true), 100));
  listbox.addEventListener("mousedown", (event) => event.preventDefault());
  listbox.addEventListener("click", (event) => {
    // The list is inside the field's <label>, which passes a click on to the search
    // box: that second click opened the list again.
    event.preventDefault();
    const option = event.target.closest("[role='option']");
    if (option) chooseCurrency(state, option.dataset.value);
  });
  return state;
}

// Letters without case or accents, the same in every browser language: a Turkish
// browser writes the small "I" as "ı", so "inr" did not find "INR".
function foldForSearch(value) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
}

function openCurrencyCombobox(state, query = "") {
  for (const combobox of currencyComboboxes) {
    if (combobox !== state) closeCurrencyCombobox(combobox, true);
  }
  const normalizedQuery = foldForSearch(query);
  state.matches = [...state.select.options];
  if (normalizedQuery) {
    // The code comes before the names: "Aruban florin" has RUB in it.
    const rank = (option) => {
      const text = foldForSearch(option.textContent);
      if (foldForSearch(option.value) === normalizedQuery) return 0;
      if (text.startsWith(normalizedQuery)) return 1;
      if (foldForSearch(text.slice(option.value.length + 3)).startsWith(normalizedQuery)) return 2;
      return text.includes(normalizedQuery) ? 3 : 4;
    };
    state.matches = state.matches.map((option) => [rank(option), option])
      .filter(([place]) => place < 4)
      .sort(([left], [right]) => left - right)
      .map(([, option]) => option);
  }
  state.activeIndex = normalizedQuery
    ? 0
    : Math.max(0, state.matches.findIndex((option) => option.value === state.select.value));
  renderCurrencyOptions(state);
  state.listbox.hidden = false;
  state.input.setAttribute("aria-expanded", "true");
}

function renderCurrencyOptions(state) {
  state.listbox.replaceChildren();
  if (!state.matches.length) {
    const empty = document.createElement("span");
    empty.className = "currency-list-empty";
    empty.textContent = t("popup.noCurrencies");
    state.listbox.appendChild(empty);
    state.input.removeAttribute("aria-activedescendant");
    return;
  }

  state.matches.forEach((sourceOption, index) => {
    const option = document.createElement("span");
    option.id = `${state.listbox.id}-option-${sourceOption.value}`;
    option.className = "currency-list-option";
    option.setAttribute("role", "option");
    option.dataset.value = sourceOption.value;
    option.setAttribute("aria-selected", String(sourceOption.value === state.select.value));
    if (index === state.activeIndex) option.dataset.active = "true";

    const code = document.createElement("strong");
    code.textContent = sourceOption.value;
    option.appendChild(code);
    const name = document.createElement("span");
    name.textContent = sourceOption.value === "AUTO"
      ? t("popup.autoDetect")
      : getCurrencyName(sourceOption.value);
    option.appendChild(name);
    state.listbox.appendChild(option);
  });
  updateActiveCurrencyOption(state);
}

function handleCurrencyComboboxKeydown(event, state) {
  if (event.key === "Escape") {
    // Otherwise the browser closes the popup.
    if (state.input.getAttribute("aria-expanded") === "true") event.preventDefault();
    closeCurrencyCombobox(state, true);
    state.input.select();
    return;
  }
  if (event.key === "Tab") {
    closeCurrencyCombobox(state, true);
    return;
  }
  if (event.key === "Enter") {
    if (state.input.getAttribute("aria-expanded") === "true" && state.matches[state.activeIndex]) {
      event.preventDefault();
      chooseCurrency(state, state.matches[state.activeIndex].value);
    }
    return;
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  if (state.input.getAttribute("aria-expanded") !== "true") openCurrencyCombobox(state, "");
  const direction = event.key === "ArrowDown" ? 1 : -1;
  state.activeIndex = Math.min(state.matches.length - 1, Math.max(0, state.activeIndex + direction));
  updateActiveCurrencyOption(state);
}

function updateActiveCurrencyOption(state) {
  const options = [...state.listbox.querySelectorAll("[role='option']")];
  options.forEach((option, index) => {
    if (index === state.activeIndex) option.dataset.active = "true";
    else delete option.dataset.active;
  });
  const active = options[state.activeIndex];
  if (active) {
    state.input.setAttribute("aria-activedescendant", active.id);
    active.scrollIntoView({ block: "nearest" });
  } else {
    state.input.removeAttribute("aria-activedescendant");
  }
}

function chooseCurrency(state, value) {
  state.select.value = value;
  syncCurrencyCombobox(state);
  closeCurrencyCombobox(state, false);
  state.input.focus();
  state.input.select();
  state.select.dispatchEvent(new Event("change", { bubbles: true }));
}

function closeCurrencyCombobox(state, restoreLabel) {
  state.listbox.hidden = true;
  state.input.setAttribute("aria-expanded", "false");
  state.input.removeAttribute("aria-activedescendant");
  if (restoreLabel) syncCurrencyCombobox(state);
}

function syncCurrencyCombobox(state) {
  const selected = state.select.selectedOptions[0];
  // Only the code is shown: the symbol disc beside it carries recognition and the
  // full name would truncate at this width. Names stay visible in the listbox and
  // remain searchable, because filtering still reads the option's full text.
  state.input.value = selected?.value || state.select.value;
  state.input.title = selected?.textContent || "";
}

// Not a box someone is typing in: it shows the choice once its list closes.
function syncCurrencyComboboxes() {
  for (const state of currencyComboboxes) if (state.listbox.hidden) syncCurrencyCombobox(state);
}

// The website, language, theme and price display menus open the same list as the currency fields, minus
// the search box: a button shows the current choice, and the hidden select beside it
// still holds the value, so saving and restoring settings work as they did.
function createSelectMenu(select) {
  const button = document.getElementById(`${select.id}Button`);
  const listbox = document.getElementById(`${select.id}List`);
  const state = { select, button, listbox, activeIndex: -1, typed: "", typedAt: 0 };

  button.addEventListener("click", () => {
    if (isSelectMenuOpen(state)) closeSelectMenu(state);
    else openSelectMenu(state);
  });
  button.addEventListener("keydown", (event) => handleSelectMenuKeydown(event, state));
  // Space would otherwise click the button again on release and reopen the list.
  button.addEventListener("keyup", (event) => {
    if (event.key === " ") event.preventDefault();
  });
  // Back on the button by then means the list was opened again, and it stays open.
  button.addEventListener("blur", () => window.setTimeout(() => {
    if (document.activeElement !== button) closeSelectMenu(state);
  }, 100));
  listbox.addEventListener("mousedown", (event) => event.preventDefault());
  listbox.addEventListener("click", (event) => {
    const option = event.target.closest("[role='option']");
    if (option) chooseSelectMenuOption(state, option.dataset.value);
  });
  select.addEventListener("change", () => syncSelectMenu(state));
  return state;
}

function isSelectMenuOpen(state) {
  return state.button.getAttribute("aria-expanded") === "true";
}

function openSelectMenu(state) {
  for (const menu of selectMenus) {
    if (menu !== state) closeSelectMenu(menu);
  }
  state.activeIndex = Math.max(0, state.select.selectedIndex);
  state.listbox.replaceChildren(...[...state.select.options].map((sourceOption) => {
    const option = document.createElement("span");
    option.id = `${state.listbox.id}-option-${sourceOption.value}`;
    option.className = "select-menu-option";
    option.setAttribute("role", "option");
    option.dataset.value = sourceOption.value;
    option.setAttribute("aria-selected", String(sourceOption.selected));
    option.textContent = sourceOption.textContent;
    return option;
  }));
  state.listbox.hidden = false;
  state.button.setAttribute("aria-expanded", "true");
  updateActiveSelectMenuOption(state);
}

function handleSelectMenuKeydown(event, state) {
  const open = isSelectMenuOpen(state);
  if (event.key === "Escape") {
    if (open) event.preventDefault();
    closeSelectMenu(state);
    return;
  }
  if (event.key === "Tab") {
    closeSelectMenu(state);
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const active = state.select.options[state.activeIndex];
    if (open && active) chooseSelectMenuOption(state, active.value);
    else openSelectMenu(state);
    return;
  }

  const last = state.select.options.length - 1;
  let next = null;
  if (event.key === "ArrowDown") next = open ? Math.min(last, state.activeIndex + 1) : null;
  else if (event.key === "ArrowUp") next = open ? Math.max(0, state.activeIndex - 1) : null;
  else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = last;
  else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
    // Typing jumps to the first choice that starts with the typed letters.
    const now = Date.now();
    state.typed = (now - state.typedAt > 600 ? "" : state.typed) + event.key;
    state.typedAt = now;
    const match = [...state.select.options].findIndex((option) =>
      foldForSearch(option.textContent).startsWith(foldForSearch(state.typed))
    );
    if (match < 0) return;
    next = match;
  } else {
    return;
  }

  event.preventDefault();
  if (!open) openSelectMenu(state);
  if (next !== null) state.activeIndex = next;
  updateActiveSelectMenuOption(state);
}

function updateActiveSelectMenuOption(state) {
  const options = [...state.listbox.querySelectorAll("[role='option']")];
  options.forEach((option, index) => {
    if (index === state.activeIndex) option.dataset.active = "true";
    else delete option.dataset.active;
  });
  const active = options[state.activeIndex];
  if (active) {
    state.button.setAttribute("aria-activedescendant", active.id);
    active.scrollIntoView({ block: "nearest" });
  } else {
    state.button.removeAttribute("aria-activedescendant");
  }
}

function chooseSelectMenuOption(state, value) {
  const changed = state.select.value !== value;
  state.select.value = value;
  closeSelectMenu(state);
  syncSelectMenu(state);
  state.button.focus();
  if (changed) state.select.dispatchEvent(new Event("change", { bubbles: true }));
}

function closeSelectMenu(state) {
  state.listbox.hidden = true;
  state.button.setAttribute("aria-expanded", "false");
  state.button.removeAttribute("aria-activedescendant");
}

function syncSelectMenu(state) {
  state.button.textContent = state.select.selectedOptions[0]?.textContent.trim() || "";
}

function syncSelectMenus() {
  selectMenus.forEach(syncSelectMenu);
}

function bindAppearanceControls() {
  bindColorControl(convertedTextColorInput, convertedTextColorHexInput);
  bindColorControl(convertedBackgroundColorInput, convertedBackgroundColorHexInput);
  for (const input of convertedShapeInputs) {
    input.addEventListener("change", () => {
      updateAppearancePreview();
      saveSettings({ syncPage: false });
    });
  }
  showConvertedBackgroundInput.addEventListener("change", () => {
    updateAppearancePreview();
    saveSettings({ syncPage: false });
  });
  resetAppearanceButton.addEventListener("click", () => {
    applyAppearanceSettings(CurrencySettings.DEFAULTS);
    saveSettings({ syncPage: false });
  });
}

function bindColorControl(colorInput, hexInput) {
  colorInput.addEventListener("input", () => {
    markSettingsDraft();
    hexInput.value = colorInput.value.toUpperCase();
    clearHexColorError(hexInput);
    updateAppearancePreview();
  });
  colorInput.addEventListener("change", () => saveSettings({ syncPage: false }));
  hexInput.addEventListener("input", () => {
    markSettingsDraft();
    const color = CurrencySettings.normalizeHexColor(hexInput.value.trim());
    if (!color) {
      hexInput.setAttribute("aria-invalid", "true");
      return;
    }
    clearHexColorError(hexInput);
    colorInput.value = color;
    updateAppearancePreview();
  });
  hexInput.addEventListener("change", () => {
    const color = CurrencySettings.normalizeHexColor(hexInput.value.trim());
    if (!color) {
      hexInput.setAttribute("aria-invalid", "true");
      hexInput.setCustomValidity(t("popup.hexInvalid"));
      setStatus(t("popup.hexInvalidStatus"), "error");
      return;
    }
    clearHexColorError(hexInput);
    colorInput.value = color;
    hexInput.value = color.toUpperCase();
    updateAppearancePreview();
    saveSettings({ syncPage: false });
  });
}

function clearHexColorError(input) {
  input.removeAttribute("aria-invalid");
  input.setCustomValidity("");
}

function markSettingsDraft() {
  settingsController.markDraft();
}

function selectedConvertedShape() {
  return convertedShapeInputs.find((input) => input.checked)?.value ||
    CurrencySettings.DEFAULTS.convertedShape;
}

function applyAppearanceSettings(settings, { announce = true } = {}) {
  const appearance = CurrencySettings.normalizeAppearance(settings);
  const textColor = appearance.convertedTextColor;
  const backgroundColor = appearance.convertedBackgroundColor;
  const shape = appearance.convertedShape;

  convertedTextColorInput.value = textColor;
  convertedTextColorHexInput.value = textColor.toUpperCase();
  convertedBackgroundColorInput.value = backgroundColor;
  convertedBackgroundColorHexInput.value = backgroundColor.toUpperCase();
  clearHexColorError(convertedTextColorHexInput);
  clearHexColorError(convertedBackgroundColorHexInput);
  for (const input of convertedShapeInputs) input.checked = input.value === shape;
  showConvertedBackgroundInput.checked = appearance.showConvertedBackground;
  updateAppearancePreview({ announce });
}

function updateAppearancePreview({ announce = true } = {}) {
  const textColor = CurrencySettings.normalizeHexColor(convertedTextColorInput.value) ||
    CurrencySettings.DEFAULTS.convertedTextColor;
  const backgroundColor = CurrencySettings.normalizeHexColor(convertedBackgroundColorInput.value) ||
    CurrencySettings.DEFAULTS.convertedBackgroundColor;
  const background = showConvertedBackgroundInput.checked;
  const shape = selectedConvertedShape();
  const radius = CurrencySettings.SHAPE_RADII[shape] ||
    CurrencySettings.SHAPE_RADII[CurrencySettings.DEFAULTS.convertedShape];

  appearancePreviewNode.style.color = textColor;
  appearancePreviewNode.style.backgroundColor = background ? backgroundColor : "transparent";
  appearancePreviewNode.style.padding = background ? "" : "0";
  appearancePreviewNode.style.borderRadius = radius;
  const plainPreview = t("popup.previewAfterPlain", { text: textColor.toUpperCase() });
  appearancePreviewNode.setAttribute("aria-label", background
    ? t("popup.previewAfterAria", {
      text: textColor.toUpperCase(),
      background: backgroundColor.toUpperCase()
    })
    : plainPreview);

  // Without a background the price sits on the website's own, which is unknown here.
  const result = background
    ? describeContrast(colorContrastRatio(textColor, backgroundColor))
    : { kind: "unknown", text: t("popup.contrastUnknown") };
  appearanceContrastNode.dataset.kind = result.kind;
  appearanceContrastNode.textContent = result.text;
  updateAppearanceAvailability();
  if (announce) {
    scheduleAppearanceAnnouncement(background
      ? t("popup.previewAnnouncement", {
        text: textColor.toUpperCase(),
        background: backgroundColor.toUpperCase(),
        contrast: result.text
      })
      : plainPreview);
  }
}

function describeContrast(contrast) {
  const ratio = I18n.formatNumber(contrast, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (contrast >= 7) {
    return { kind: "pass", text: t("popup.contrastAAA", { ratio }) };
  }
  if (contrast >= 4.5) {
    return { kind: "pass", text: t("popup.contrastAA", { ratio }) };
  }
  if (contrast >= 3) {
    return { kind: "warning", text: t("popup.contrastLow", { ratio }) };
  }
  return { kind: "fail", text: t("popup.contrastFail", { ratio }) };
}

function colorContrastRatio(first, second) {
  const firstLuminance = colorLuminance(first);
  const secondLuminance = colorLuminance(second);
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function colorLuminance(color) {
  const channels = color.slice(1).match(/.{2}/g).map((channel) => parseInt(channel, 16) / 255);
  const [red, green, blue] = channels.map((channel) => channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4);
  return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue);
}

function scheduleAppearanceAnnouncement(message) {
  window.clearTimeout(appearanceAnnouncementTimer);
  appearanceAnnouncementTimer = window.setTimeout(() => {
    appearanceAnnouncementNode.textContent = message;
  }, 300);
}

function updateAppearanceAvailability() {
  const interactive = popupReady && !popupLocked;
  resetAppearanceButton.disabled = !interactive;
  // A background color and a shape show only on a background.
  for (const control of [
    convertedBackgroundColorInput,
    convertedBackgroundColorHexInput,
    ...convertedShapeInputs
  ]) {
    control.disabled = !interactive || !showConvertedBackgroundInput.checked;
  }
  colorPicker.sync();
}

async function saveSettings({ syncPage = true } = {}) {
  // Leaving "Convert automatically" changes which source currency applies here.
  // Saving before it is known would store the website's own for every website.
  if (siteModeChange) {
    markSettingsDraft();
    await siteModeChange;
  }
  const payload = readSettingsFromControls();
  return settingsController.save(payload, {
    validationError: validateSettingsPayload(payload),
    syncPage
  });
}

function handleInitializationFailure(error) {
  popupLocked = true;
  siteStateNode.textContent = t("popup.unavailable");
  setRateHeroMessage(t("popup.rateServiceDown"), "offline");
  setPopupInteractivity(false);
  setStatus(t("popup.startFailed", { error: errorMessage(error) }), "error");
}

function lockPopupInteractions(message) {
  popupLocked = true;
  setPopupInteractivity(false);
  setStatus(message, "error");
}

function setPopupInteractivity(enabled) {
  const interactive = Boolean(enabled && popupReady && !popupLocked);
  popupAppNode.setAttribute("aria-busy", String(!popupReady && !popupLocked));
  quickConverterNode.inert = !interactive;
  pageOptionsNode.inert = !interactive;

  for (const control of [
    fromCurrencySelect,
    toCurrencySelect,
    fromCurrencySearch,
    toCurrencySearch,
    swapButton,
    themeSelect,
    languageSelect,
    displayModeSelect,
    ...selectMenus.map((menu) => menu.button),
    convertedTextColorInput,
    convertedTextColorHexInput,
    showConvertedBackgroundInput,
    showPagePromptInput,
    autoConvertAllSitesInput,
    enabledInput,
    quickAmountInput,
    openPageOptionsButton
  ]) {
    control.disabled = !interactive;
  }
  for (const chip of recentPairsNode.querySelectorAll(".pair-chip")) {
    chip.disabled = !interactive;
  }

  // Not every page has a website whose choice can be kept.
  siteModeSelect.disabled = !interactive || !siteStatus?.ok;
  siteModeButton.disabled = siteModeSelect.disabled;
  if (!interactive) {
    clearPageButton.disabled = true;
    clearSiteButton.disabled = true;
  }
  updateSecondaryActions();
  updatePrimaryActionLabel();
  updateAppearanceAvailability();
}

function readSettingsFromControls() {
  return {
    enabled: enabledInput.checked,
    fromCurrency: fromCurrencySelect.value,
    toCurrency: toCurrencySelect.value,
    theme: themeSelect.value,
    language: languageSelect.value,
    displayMode: displayModeSelect.value,
    convertedTextColor: convertedTextColorInput.value,
    convertedBackgroundColor: convertedBackgroundColorInput.value,
    convertedShape: selectedConvertedShape(),
    showConvertedBackground: showConvertedBackgroundInput.checked,
    showPagePrompt: showPagePromptInput.checked,
    autoConvertAllSites: autoConvertAllSitesInput.checked
  };
}

function validateSettingsPayload(payload) {
  if (!["AUTO", ...currencies].includes(payload.fromCurrency) ||
      !currencies.includes(payload.toCurrency)) {
    return t("popup.validateCurrency");
  }
  if (payload.fromCurrency === payload.toCurrency) return t("popup.validateDifferent");
  if (!CurrencySettings.THEMES.includes(payload.theme)) {
    return t("popup.validateTheme");
  }
  if (!CurrencySettings.LANGUAGES.includes(payload.language)) {
    return t("popup.validateLanguage");
  }
  if (!CurrencySettings.normalizeHexColor(payload.convertedTextColor) ||
      !CurrencySettings.normalizeHexColor(payload.convertedBackgroundColor)) {
    return t("popup.validateColors");
  }
  if (!CurrencySettings.CONVERTED_SHAPES.includes(payload.convertedShape)) {
    return t("popup.validateShape");
  }
  return null;
}

async function dispatchSettingsUpdate(payload) {
  return I18n.localize(await ExtensionAPI.runtime.sendMessage({
    type: M.UPDATE_SETTINGS,
    origin: getPageAddress(),
    payload
  }));
}

async function fetchActualSettings() {
  const result = await ExtensionAPI.runtime.sendMessage({
    type: M.GET_SETTINGS,
    origin: getPageAddress()
  });
  return result?.ok ? result.settings : null;
}

async function finalizeSavedSettings(settings, { syncPage, isCurrent }) {
  try {
    await storeRecentCurrencies(settings);
  } catch (_error) {
    // Recent currencies are a convenience and do not affect whether the settings were saved.
  }
  if (!isCurrent()) return;

  refreshQuickConversionForPair();
  // The setting is saved either way. A page that cannot be converted keeps the notice
  // it had when the popup opened.
  if (settings.enabled && pageConversionError) showPageUnavailable(pageConversionError);
  else setStatus(settings.enabled ? t("popup.status.ready") : pausedText(), "success");
  if (syncPage && !pageConversionError) {
    const pageResult = await sendToActivePage(
      settings.enabled ? M.SHOW_CONVERT_PROMPT : M.CLEAR_SITE_CONVERSION,
      settings.enabled ? {} : { suppressPrompt: true }
    );
    if (!isCurrent()) return;
    if (!pageResult?.ok) showPageUnavailable(pageResult?.error || t("popup.cannotAccess"));
    else if (!settings.enabled) hideClearPageButton();
  }
  updateSiteState();
}

function showPageUnavailable(message) {
  setStatus(quickConversionSource()
    ? t("popup.pageUnavailableStatus", { message })
    : `${message} ${t("popup.needsSource")}`, "warning");
}

function pausedText() {
  return t(siteStatus?.remembered ? "popup.status.offPaused" : "popup.status.off");
}

function applySettingsToControls(settings) {
  if (!settings) return;
  enabledInput.checked = settings.enabled;
  fromCurrencySelect.value = settings.fromCurrency;
  toCurrencySelect.value = settings.toCurrency;
  applyTheme(settings.theme);
  if (languageSelect.value !== settings.language) applyLanguage(settings.language);
  displayModeSelect.value = settings.displayMode;
  applyAppearanceSettings(settings, { announce: false });
  showPagePromptInput.checked = settings.showPagePrompt;
  autoConvertAllSitesInput.checked = settings.autoConvertAllSites;
  syncCurrencyComboboxes();
  syncSelectMenus();
  updateCurrencyDiscs();
  renderRecentPairs();
  updatePrimaryActionLabel();
  updateSwapState();
  updateSiteState();
  dropOutdatedReport();
  refreshQuickConversionForPair();
}

function applyTheme(theme) {
  const normalizedTheme = CurrencySettings.THEMES.includes(theme)
    ? theme
    : CurrencySettings.DEFAULTS.theme;
  themeSelect.value = normalizedTheme;
  syncSelectMenus();
  document.documentElement.dataset.theme = normalizedTheme;
}

function swapCurrencies() {
  const source = fromCurrencySelect.value === "AUTO" ? lastDetectedCurrency : fromCurrencySelect.value;
  if (!source) {
    setStatus(t("popup.needsConvertOnce"), "error");
    return;
  }
  const target = toCurrencySelect.value;
  replayAnimation(swapButton, "is-swapping");
  fromCurrencySelect.value = target;
  toCurrencySelect.value = source;
  syncCurrencyComboboxes();
  updateCurrencyDiscs();
  saveSettings();
}

function updateSwapState() {
  swapButton.title = fromCurrencySelect.value === "AUTO" && !lastDetectedCurrency
    ? t("popup.swapNeedsConvert")
    : t("popup.swap");
}

function handleSiteModeChange() {
  const change = changeSiteMode().finally(() => {
    if (siteModeChange === change) siteModeChange = null;
  });
  siteModeChange = change;
  return change;
}

async function changeSiteMode() {
  const origin = getActiveOrigin();
  const mode = siteModeSelect.value;
  if (!origin || !siteStatus?.ok) {
    updateSiteMode();
    setStatus(t("popup.cannotRemember"), "error");
    return;
  }
  const previousMode = currentSiteMode();
  const previousSource = fromCurrencySelect.value;
  const host = safeUrl(origin)?.hostname || t("popup.thisSite");
  siteModeButton.disabled = true;
  // What is left to do on the page once the choice is saved. A busy page can take its
  // time for it, and the popup may be closed by then.
  let finish = null;
  try {
    if (mode === "auto") finish = await rememberActiveSite(origin, host);
    else if (mode === "quiet") finish = await setActiveSiteQuiet(origin, true, t("popup.quietOn", { host }));
    else if (previousMode === "auto") finish = await forgetActiveSite(origin);
    else if (previousMode === "quiet") finish = await setActiveSiteQuiet(origin, false, sameAsAllSitesHelp());
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    if (previousMode === "auto" && !siteStatus.remembered) await showGeneralSourceCurrency(previousSource);
    siteModeButton.disabled = !popupReady || popupLocked || !siteStatus?.ok;
    // Disabling the button took the focus away from it.
    if (!document.activeElement || document.activeElement === document.body) {
      siteModeButton.focus({ preventScroll: true });
    }
    keepPageOptionsInPlace(() => {
      updateSiteState();
      updateSecondaryActions();
    });
  }
  finish?.().catch((error) => setStatus(errorMessage(error), "error"));
}

// A website that converts automatically has a source currency of its own. Once it no
// longer does, the one for every website applies, and the popup has to show it: every
// save sends what the popup shows.
async function showGeneralSourceCurrency(previousSource) {
  const current = await fetchActualSettings().catch(() => null);
  const settings = settingsController.initialize(current);
  if (!settings) {
    lockPopupInteractions(t("popup.settingsLoadFailed"));
    return;
  }
  // Picked while the website's choice was being saved: that change is saved next.
  if (fromCurrencySelect.value !== previousSource) return;
  fromCurrencySelect.value = settings.fromCurrency;
  keepPageOptionsInPlace(() => {
    syncCurrencyComboboxes();
    updateCurrencyDiscs();
    renderRecentPairs();
    updateSwapState();
    dropOutdatedReport();
  });
  refreshQuickConversionForPair();
}

async function rememberActiveSite(origin, host) {
  // Asked directly in the click. The choice is saved meanwhile: the browser's question
  // can close the popup.
  const access = CurrencyPageAccess.requestSiteAccess(origin);
  const result = I18n.localize(await ExtensionAPI.runtime.sendMessage({ type: M.REMEMBER_SITE, origin }));
  if (!result?.ok) {
    siteStatus.remembered = Boolean(result?.remembered);
    siteStatus.cleanupRequired = Boolean(result?.dataRemaining);
    clearSiteButton.hidden = !siteStatus.cleanupRequired;
    throw new Error(result?.error || t("popup.rememberFailed"));
  }
  siteStatus.remembered = true;
  siteStatus.cleanupRequired = false;
  // Remembering a site also ends "Don't offer here" for it.
  siteStatus.quiet = false;
  clearSiteButton.hidden = true;
  return async () => {
    siteAccess = await access;
    if (siteAccess) setStatus(t("popup.autoOn", { host }), "success");
    else setStatus(t("popup.autoNeedsAccess", { host }), "error");
    updateSiteMode();
  };
}

async function forgetActiveSite(origin) {
  // With every website converting, this one goes on converting too: the page redraws
  // its prices itself once the choice is gone.
  const staysAutomatic = autoConvertAllSitesInput.checked;
  const result = I18n.localize(await ExtensionAPI.runtime.sendMessage({ type: M.FORGET_SITE, origin }));
  if (!result?.ok) {
    siteStatus.remembered = Boolean(result?.remembered);
    siteStatus.cleanupRequired = Boolean(result?.dataRemaining);
    clearSiteButton.hidden = !siteStatus.cleanupRequired;
    throw new Error(result?.error || t("popup.forgetFailed"));
  }
  siteStatus.remembered = false;
  siteStatus.cleanupRequired = false;
  clearSiteButton.hidden = true;
  return async () => {
    const cleared = staysAutomatic
      ? { ok: true }
      : await sendToActivePage(M.CLEAR_SITE_CONVERSION, { forgetSite: false, suppressPrompt: true });
    if (cleared?.ok && !staysAutomatic) hideClearPageButton();
    if (cleared?.ok) setStatus(sameAsAllSitesHelp(), "success");
    else setStatus(t("popup.autoOffReload"), "warning");
  };
}

// "Don't offer here" also ends "Convert automatically", which the
// background does in the same step.
async function setActiveSiteQuiet(origin, quiet, message) {
  const wasAutomatic = siteStatus.remembered || autoConvertAllSitesInput.checked;
  const result = I18n.localize(await ExtensionAPI.runtime.sendMessage({
    type: M.SET_SITE_QUIET,
    origin,
    quiet
  }));
  if (!result?.ok) throw new Error(result?.error || t("error.quietFailed", { detail: "" }));
  siteStatus.quiet = quiet;
  if (quiet) {
    siteStatus.remembered = false;
    siteStatus.cleanupRequired = false;
  }
  return async () => {
    if (quiet && wasAutomatic) {
      const cleared = await sendToActivePage(M.CLEAR_SITE_CONVERSION, { forgetSite: false, suppressPrompt: true });
      if (cleared?.ok) hideClearPageButton();
    }
    setStatus(message, "success");
  };
}

async function handleAutoConvertAllSitesChange() {
  const turningOn = autoConvertAllSitesInput.checked;
  if (turningOn) {
    let granted = false;
    try {
      // Keep the permission request directly in the switch's user gesture.
      granted = await ExtensionAPI.permissions.request({ origins: ["http://*/*", "https://*/*"] });
    } catch (_error) {
      granted = false;
    }
    if (!granted) {
      autoConvertAllSitesInput.checked = false;
      setStatus(t("popup.autoAllNeedsAccess"), "error");
      return;
    }
  }
  const saved = await saveSettings();
  if (!saved) return;
  setStatus(t(turningOn ? "popup.autoAllOn" : "popup.autoAllOff"), "success");
}

async function convertWholeSite() {
  if (pageConversionError) {
    showPageUnavailable(pageConversionError);
    return;
  }
  const turningOn = !enabledInput.checked;
  if (turningOn) {
    enabledInput.checked = true;
    setBusy(true, { turningOn: true });
    const saved = await saveSettings({ syncPage: false });
    if (!saved) {
      setBusy(false);
      updateSiteState();
      return;
    }
  } else {
    setBusy(true);
  }
  showReportSite(null);
  setStatus(t("popup.scanning"));
  const result = await sendToActivePage(M.RUN_SITE_CONVERSION);
  setBusy(false);
  if (result?.cancelled) {
    clearPageButton.hidden = true;
    updateSecondaryActions();
    setStatus(
      enabledInput.checked
        ? t("popup.cancelled")
        : pausedText(),
      enabledInput.checked ? "warning" : "success"
    );
    return;
  }
  if (!result?.ok && !Number.isFinite(result?.count)) {
    setStatus(
      turningOn
        ? t("popup.turnedOnFailed", { detail: result?.error || t("popup.tryAgain") })
        : result?.error || t("popup.convertFailed"),
      "error"
    );
    return;
  }
  reportedAddresses = new Set(result.sentReports);
  lastDetectedCurrency = result.detectedCurrency || null;
  updateSwapState();
  updateCurrencyDiscs();
  scheduleQuickConversion({ immediate: true });
  const hasConversions = result.count > 0;
  clearPageButton.disabled = !hasConversions;
  clearPageButton.hidden = !hasConversions;
  updateSecondaryActions();
  setStatus(
    hasConversions
      ? `${t("popup.converted", { count: result.count })}${
        result.scanLimited ? ` ${t("popup.scanLimit")}` : ""
      }`
      : `${t("popup.noPrices")}${result?.error ? ` ${result.error}` : ""}`,
    hasConversions ? "success" : "warning"
  );
  showReportSite(hasConversions ? null : result.reportReason, result.reportDetails);
  const cachedPart = result.staleRates
    ? t(result.cacheAgeLabel ? "popup.cachedAge" : "popup.cached", { age: result.cacheAgeLabel })
    : "";
  const fullRateInfo = result.rateDate
    ? [
      t("popup.rateDateFull", { date: result.rateDate }),
      result.rateProvider || null,
      cachedPart || null,
      result.rateWarning ? t("popup.warning", { warning: result.rateWarning }) : null
    ].filter(Boolean).join(" · ")
    : "";
  rateInfoNode.textContent = result.rateDate
    ? [t("popup.rateShort", { date: result.rateDate }), cachedPart || null]
      .filter(Boolean)
      .join(" · ")
    : "";
  rateInfoNode.title = fullRateInfo;
  if (result.rateWarning) rateInfoNode.dataset.kind = "warning";
  else delete rateInfoNode.dataset.kind;
}

async function clearWholeSite() {
  const result = await sendToActivePage(M.CLEAR_SITE_CONVERSION, { forgetSite: true });
  if (!result?.ok) {
    siteStatus.remembered = Boolean(result?.remembered);
    siteStatus.cleanupRequired = true;
    clearSiteButton.hidden = false;
    updateSecondaryActions();
    updateSiteState();
    setStatus(result?.error || t("popup.clearFailed"), "error");
    return;
  }
  siteStatus.remembered = false;
  siteStatus.cleanupRequired = false;
  await showGeneralSourceCurrency(fromCurrencySelect.value);
  moveFocusBeforeHiding(clearSiteButton);
  clearSiteButton.hidden = true;
  updateSecondaryActions();
  updateSiteState();
  setStatus(t("popup.siteCleared"), "success");
}

async function clearCurrentPage() {
  const result = await sendToActivePage(M.CLEAR_SITE_CONVERSION, {
    forgetSite: false,
    suppressPrompt: true
  });
  setStatus(
    result?.ok ? t("popup.undone") : result?.error || t("popup.undoFailed"),
    result?.ok ? "success" : "error"
  );
  if (result?.ok) {
    moveFocusBeforeHiding(clearPageButton);
    clearPageButton.disabled = true;
    clearPageButton.hidden = true;
    updateSecondaryActions();
  }
}

function setBusy(busy, { turningOn = false } = {}) {
  primaryActionBusy = busy;
  convertSiteButton.disabled = busy || Boolean(pageConversionError);
  if (busy) {
    convertSiteButton.textContent = turningOn
      ? t("popup.busyTurningOn")
      : t("popup.busyConverting");
  } else {
    updatePrimaryActionLabel();
  }
}

function updatePrimaryActionLabel() {
  if (primaryActionBusy) return;
  if (!popupReady || popupLocked) {
    convertSiteButton.disabled = true;
    return;
  }
  if (pageConversionError) {
    convertSiteButton.disabled = true;
    convertSiteButton.textContent = t("popup.convertUnavailable");
    return;
  }
  convertSiteButton.disabled = false;
  convertSiteButton.textContent = enabledInput.checked
    ? t("popup.convertPage")
    : t("popup.turnOnConvert");
}

function updateSecondaryActions() {
  const interactive = popupReady && !popupLocked;
  clearPageButton.disabled = !interactive || clearPageButton.hidden;
  clearSiteButton.disabled = !interactive || clearSiteButton.hidden;
  secondaryActionsNode.hidden = clearPageButton.hidden && clearSiteButton.hidden;
}

function hideClearPageButton() {
  keepPageOptionsInPlace(() => {
    clearPageButton.disabled = true;
    clearPageButton.hidden = true;
    updateSecondaryActions();
  });
}

// The browser tells the address of the tab the popup was opened on. Once that tab is on
// another website, only the script in the page can.
async function readActiveTab() {
  const [tab] = await ExtensionAPI.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || tab.url) return tab || null;
  const page = await askPageState(tab.id);
  return page?.address ? { ...tab, url: page.address } : tab;
}

// The tab can move on while the popup is open: a slow page arrives or a link was followed.
// Everything here is about one website, so for another one the popup starts again.
function followActiveTab() {
  // Every page asks for its settings when it opens.
  ExtensionAPI.runtime.onMessage.addListener((_message, sender) => {
    if (!activeTab?.id || sender?.tab?.id !== activeTab.id || sender.frameId || !sender.url) return;
    if (safeUrl(sender.url)?.origin !== safeUrl(activeTab.url)?.origin) startAgain();
  });
  ExtensionAPI.tabs.onUpdated?.addListener(async (tabId, change) => {
    if (tabId !== activeTab?.id || (!change.url && change.status !== "complete")) return;
    const tab = await readActiveTab().catch(() => null);
    if (tab?.id !== tabId || tab.url === activeTab.url) return;
    if (safeUrl(tab.url)?.origin !== safeUrl(activeTab.url)?.origin) {
      startAgain();
      return;
    }
    const samePage = CurrencyPageAddress.pathOf(tab.url) === CurrencyPageAddress.pathOf(activeTab.url);
    activeTab = tab;
    // What failed was on the page before.
    if (!samePage) showReportSite(null);
  });
}

async function startAgain() {
  if (startingAgain) return;
  startingAgain = true;
  setPopupInteractivity(false);
  await siteModeChange;
  settingsController.flush();
  window.location.reload();
}

// What the page holds now, from the script already in it. Null when there is none, or
// when a busy page has not answered soon enough to keep the popup waiting.
function requestPageState() {
  return pageConversionError ? Promise.resolve(null) : askPageState(activeTab.id);
}

function askPageState(tabId) {
  return Promise.race([
    ExtensionAPI.tabs.sendMessage(tabId, { type: M.GET_PAGE_STATE })
      .then((state) => (state?.ok ? state : null), () => null),
    new Promise((resolve) => window.setTimeout(() => resolve(null), 300))
  ]);
}

// The page converted or restored prices while the popup is open.
function showPageState({ converted, detectedCurrency }) {
  if (converted && detectedCurrency && detectedCurrency !== lastDetectedCurrency) {
    lastDetectedCurrency = detectedCurrency;
    updateSwapState();
    updateCurrencyDiscs();
    refreshQuickConversionForPair();
  }
  if (Boolean(converted) !== clearPageButton.hidden) return;
  if (!converted) {
    moveFocusBeforeHiding(clearPageButton);
    hideClearPageButton();
    return;
  }
  keepPageOptionsInPlace(() => {
    clearPageButton.hidden = false;
    updateSecondaryActions();
  });
}

function moveFocusBeforeHiding(node, wasFocused = node?.contains(document.activeElement)) {
  if (!wasFocused) return;
  const candidates = [
    convertSiteButton,
    fromCurrencySearch,
    quickAmountInput,
    pageOptionsNode.querySelector("summary")
  ];
  const target = candidates.find((candidate) =>
    candidate &&
    !candidate.disabled &&
    !candidate.hidden &&
    !candidate.closest("[hidden]") &&
    !candidate.closest("[inert]")
  );
  target?.focus();
}

// Offered under the status when a page converts nothing for a reason that may be
// the website's (not a rate outage, not a page already in your currency).
function showReportSite(reason, details = null) {
  reportReason = reason || null;
  reportDetails = details;
  reportPair = currentPair();
  reportSiteNode.hidden = !reportReason;
  if (!reportReason) return;
  reportSiteButton.hidden = false;
  reportSiteButton.disabled = false;
  reportSiteButton.textContent = t("page.report.action");
  let site = "";
  try {
    site = new URL(activeTab?.url).hostname;
  } catch (_error) {
    // The background refuses a page without a hostname; the note just stays short.
  }
  reportSiteNote.textContent = t("page.report.note", { site });
  // Unticked every time, and the text beside the box is exactly what would be sent.
  reportPath = CurrencyPageAddress.pathOf(activeTab?.url);
  reportAddressInput.checked = false;
  reportAddressRow.hidden = !reportPath;
  reportAddressText.textContent = t("page.report.includeAddress", { address: `${site}${reportPath}` });
  delete reportSiteNode.dataset.state;
}

// Another currency was chosen: what failed no longer says anything about the page.
function dropOutdatedReport() {
  if (reportReason && reportPair !== currentPair()) showReportSite(null);
}

function currentPair() {
  return `${fromCurrencySelect.value}:${toCurrencySelect.value}`;
}

// As on the page: one report is enough, unless a later one adds the page address.
function alreadyReported(address) {
  return reportedAddresses.has(address) || (!address && reportedAddresses.size > 0);
}

async function reportActiveSite() {
  if (!reportReason) return;
  reportSiteButton.disabled = true;
  reportSiteButton.textContent = t("page.report.sending");
  const address = reportAddressInput.checked && reportPath ? reportPath : "";
  const repeated = alreadyReported(address);
  let result = null;
  try {
    // Without Firefox's consent yet, the background opens the same small consent
    // window a press on the page does. Asking from here instead could close the
    // popup when Firefox's prompt appears, and the report would be lost.
    result = repeated ? { ok: true } : I18n.localize(await ExtensionAPI.runtime.sendMessage({
      type: M.REPORT_SITE,
      origin: activeTab?.url,
      tabId: activeTab?.id,
      reason: reportReason,
      details: reportDetails,
      path: reportPath,
      includePath: reportAddressInput.checked,
      to: toCurrencySelect.value,
      language: I18n.language(),
      openConsent: true
    }));
  } catch (_error) {
    result = null;
  }
  if (result?.ok && !repeated) {
    reportedAddresses.add(address);
    await sendToActivePage(M.REPORT_SENT, { address });
  }
  reportSiteButton.disabled = false;
  if (result?.ok) {
    reportSiteButton.hidden = true;
    reportAddressRow.hidden = true;
    reportSiteNote.textContent = t("page.report.sent");
    reportSiteNode.dataset.state = "success";
    return;
  }
  reportSiteButton.textContent = t("page.report.action");
  if (result?.consentWindow) {
    reportSiteNote.textContent = t("page.report.confirmWindow");
    reportSiteNode.dataset.state = "info";
    return;
  }
  reportSiteNote.textContent = result?.error || t("error.reportFailed");
  reportSiteNode.dataset.state = "error";
}

function setStatus(message, kind = "") {
  keepPageOptionsInPlace(() => renderStatus(message, kind));
}

// The message, the buttons and the amount converter sit above Page options and come,
// go and change height. While someone is using a setting below them, the popup scrolls
// by the same amount, so the setting stays under the pointer. The website menu's
// button is disabled while it saves, which takes the focus away in Chrome.
function keepPageOptionsInPlace(change) {
  const anchored = Boolean(siteModeChange) || pageOptionsNode.contains(document.activeElement);
  const topBefore = anchored ? pageOptionsNode.getBoundingClientRect().top : 0;
  change();
  if (!anchored) return;
  const shift = pageOptionsNode.getBoundingClientRect().top - topBefore;
  if (shift) popupAppNode.scrollTop += shift;
}

function renderStatus(message, kind) {
  statusNode.textContent = message;
  if (kind) {
    statusNode.dataset.kind = kind;
    statusContainerNode.dataset.kind = kind;
  } else {
    delete statusNode.dataset.kind;
    delete statusContainerNode.dataset.kind;
  }
  statusContainerNode.dataset.visible = message ? "true" : "false";
  if (message && kind === "success") replayAnimation(statusContainerNode, "is-success-pulse");
}

function replayAnimation(node, className) {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
  node.addEventListener("animationend", () => node.classList.remove(className), { once: true });
}

function scheduleQuickConversion({ immediate = false } = {}) {
  if (quickConversionTimer) window.clearTimeout(quickConversionTimer);
  quickConversionTimer = window.setTimeout(calculateQuickConversion, immediate ? 0 : 250);
}

// Most saved settings leave the currencies alone. Working the rate out again for
// those made the result and the rate flash on every click.
function refreshQuickConversionForPair() {
  if (currentQuickConversionPair() === quickConversionPair) return;
  scheduleQuickConversion({ immediate: true });
}

function quickConversionSource() {
  return fromCurrencySelect.value === "AUTO" ? lastDetectedCurrency : fromCurrencySelect.value;
}

function currentQuickConversionPair() {
  return `${quickConversionSource() || ""}:${toCurrencySelect.value}`;
}

async function calculateQuickConversion() {
  quickConversionTimer = null;
  const requestId = ++quickConversionRequestId;
  quickConversionPair = currentQuickConversionPair();
  const sourceCurrency = quickConversionSource();
  const targetCurrency = toCurrencySelect.value;
  const amountText = quickAmountInput.value.trim();

  if (!sourceCurrency) {
    availableQuoteCurrencies = null;
    availableRatesSource = null;
    populateCurrencyLists();
    // An amount has nothing to convert from yet. The header says what to do.
    keepPageOptionsInPlace(() => { quickConverterNode.hidden = true; });
    setRateHeroMessage(t(pageConversionError ? "popup.needsSource" : "popup.needsConvertOnce"), "stale");
    return;
  }
  keepPageOptionsInPlace(() => { quickConverterNode.hidden = false; });
  if (!currencies.includes(sourceCurrency) || !currencies.includes(targetCurrency)) {
    setRateHeroMessage(t("popup.chooseSupported"), "offline");
    setQuickConversionState(t("popup.chooseCurrencies"), t("popup.chooseSupported"), "error");
    return;
  }
  if (sourceCurrency === targetCurrency) {
    setRateHeroMessage(t("popup.mustDiffer"), "offline");
    setQuickConversionState(t("popup.chooseDifferent"), t("popup.mustDiffer"), "error");
    return;
  }
  // The rate is fetched even when the amount is unusable so the header hero stays
  // truthful while the amount field is empty or mid-edit.
  const amount = amountText ? CurrencyNumberParser.parseLocaleNumber(amountText, {
    allowThreeDecimals: CurrencyCatalog.currencyFractionDigits(sourceCurrency) === 3
  }) : NaN;
  const amountProblem = !amountText
    ? { result: t("popup.enterAmount"), detail: "" }
    : !Number.isFinite(amount)
      ? { result: t("popup.invalidAmount"), detail: t("popup.invalidAmountDetail") }
      : null;

  quickOutputLabelNode.textContent = getCurrencyName(targetCurrency);
  if (amountProblem) setQuickConversionState(amountProblem.result, amountProblem.detail, "error");
  else setQuickConversionState(t("popup.convertingShort"), "", "loading");
  if (availableRatesSource !== sourceCurrency) {
    availableQuoteCurrencies = null;
    availableRatesSource = sourceCurrency;
  }
  // A background that cannot answer (restarting or updating) rejects the message.
  // Left unhandled, that kept the converter on "Converting…" for good.
  let result;
  try {
    result = I18n.localize(
      await ExtensionAPI.runtime.sendMessage({ type: M.GET_RATES, baseCurrency: sourceCurrency })
    );
  } catch (_error) {
    result = { ok: false, error: t("popup.rateServiceDown") };
  }
  if (requestId !== quickConversionRequestId) return;
  if (result?.ok) {
    availableQuoteCurrencies = new Set(Object.keys(result.rates || {}));
    availableQuoteCurrencies.add(sourceCurrency);
    populateCurrencyLists();
  }
  const rate = result?.rates?.[targetCurrency];
  if (!result?.ok || !Number.isFinite(rate)) {
    quickConversionPair = null;
    const unavailable = result?.error ||
      t("popup.noRate", { from: sourceCurrency, to: targetCurrency });
    setRateHeroMessage(unavailable, "offline");
    setQuickConversionState(t("popup.rateUnavailable"), unavailable, "error");
    return;
  }

  setRateHero({
    from: sourceCurrency,
    to: targetCurrency,
    rate,
    meta: describeRateFreshness(result),
    kind: result.stale ? "stale" : "fresh"
  });
  refreshRateHistory(sourceCurrency, targetCurrency);
  if (amountProblem) return;

  const converted = CurrencyCatalog.formatCurrencyAmount(amount * rate, targetCurrency);
  const cached = result.stale ? describeCachedRate(result) : null;
  const details = [
    `1 ${sourceCurrency} = ${I18n.formatRate(rate)} ${targetCurrency}`,
    result.date ? t("popup.rateDateFull", { date: result.date }) : null,
    result.provider || null,
    cached,
    result.warning || null,
    catalogWarningText() ? t("popup.catalogWarning", { warning: catalogWarningText() }) : null
  ].filter(Boolean).join(" · ");
  const summary = [
    `1 ${sourceCurrency} = ${I18n.formatRate(rate)} ${targetCurrency}`,
    result.date || null,
    cached
  ].filter(Boolean).join(" · ");
  setQuickConversionState(converted, summary, result.warning ? "warning" : "success", details);
}

function setQuickConversionState(result, details, kind, fullDetails = details) {
  quickResultNode.textContent = result;
  quickResultNode.dataset.kind = kind;
  quickRateInfoNode.textContent = details;
  quickRateInfoNode.title = fullDetails;
  if (kind === "warning") quickRateInfoNode.dataset.kind = "warning";
  else delete quickRateInfoNode.dataset.kind;
  if (kind !== "loading") replayAnimation(quickResultNode, "is-updated");
}

// The website's own choice: "auto" (remembered), "quiet" (never offered) or "same",
// which follows the two switches above it.
function currentSiteMode() {
  if (siteStatus?.quiet) return "quiet";
  return siteStatus?.remembered ? "auto" : "same";
}

function sameAsAllSitesHelp() {
  if (!enabledInput.checked) return pausedText();
  if (autoConvertAllSitesInput.checked) return t("popup.siteSameAuto");
  return t(showPagePromptInput.checked ? "popup.siteSameOffer" : "popup.siteSameNothing");
}

function updateEnabledLabel() {
  document.querySelector("#enabledLabel strong").textContent =
    t(enabledInput.checked ? "popup.enable" : "popup.enablePaused");
}

function updateSiteMode() {
  const host = safeUrl(activeTab?.url)?.hostname;
  const mode = currentSiteMode();
  siteModeSelect.value = mode;
  syncSelectMenus();
  siteModeLabelNode.textContent = host ? t("popup.siteOn", { host }) : t("popup.currentPage");
  siteModeLabelNode.title = host || "";
  if (!siteStatus?.ok) {
    siteModeHelpNode.textContent = I18n.localize(siteStatus)?.error || t("popup.cannotRemember");
  } else if (!siteAccess && enabledInput.checked &&
      (mode === "auto" || (mode !== "quiet" && autoConvertAllSitesInput.checked))) {
    siteModeHelpNode.textContent = t("popup.autoNeedsAccess", { host: host || t("popup.thisSite") });
  } else if (mode === "auto") {
    siteModeHelpNode.textContent = enabledInput.checked
      ? t("popup.rememberHelpHost", { host: host || t("popup.thisSite") })
      : pausedText();
  } else {
    siteModeHelpNode.textContent = mode === "quiet" ? t("popup.quietSiteHelp") : sameAsAllSitesHelp();
  }
}

function updateSiteState() {
  updateEnabledLabel();
  updateSiteMode();
  const hostname = activeTab?.url ? safeUrl(activeTab.url)?.hostname : "";
  const automatic = siteStatus?.remembered ||
    (autoConvertAllSitesInput.checked && siteStatus?.ok && !siteStatus?.quiet);
  if (siteStatus?.quiet) {
    siteStateNode.textContent = t("popup.siteQuiet", { host: hostname || t("popup.currentSite") });
    return;
  }
  siteStateNode.textContent = automatic
    ? t(enabledInput.checked ? "popup.siteAutoOn" : "popup.siteAutoPaused", {
      host: hostname || t("popup.currentSite")
    })
    : hostname || t("popup.currentPage");
}

function getActiveOrigin() {
  const url = safeUrl(activeTab?.url);
  return url && /^https?:$/.test(url.protocol) ? url.origin : null;
}

// For the background, which knows only the address: a webpage named like a PDF goes by its site.
function getPageAddress() {
  return pageContentType && pageContentType !== "application/pdf" ? getActiveOrigin() : activeTab?.url;
}

function safeUrl(value) {
  try { return new URL(value); } catch (_error) { return null; }
}

function catalogWarningText() {
  return I18n.localize(catalogResult)?.warning || null;
}

// For a rate reply from the background, which sends the age in milliseconds.
function describeCachedRate(result) {
  const age = result.cached ? I18n.age(result.cacheAgeMs) : null;
  return t(age ? "popup.cachedAge" : "popup.cached", { age });
}

function describeRateFreshness(result) {
  if (result.stale) {
    return [describeCachedRate(result), result.date || null].filter(Boolean).join(" · ");
  }
  return [
    result.date ? t("popup.rateShort", { date: result.date }) : t("popup.latestRate"),
    result.provider || null
  ]
    .filter(Boolean)
    .join(" · ");
}

function normalizeRecentPairs(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const pairs = [];
  for (const entry of value) {
    if (typeof entry?.from !== "string" || typeof entry?.to !== "string") continue;
    const key = `${entry.from}:${entry.to}`;
    if (entry.from === entry.to || seen.has(key)) continue;
    seen.add(key);
    pairs.push({ from: entry.from, to: entry.to });
  }
  return pairs.slice(0, 6);
}

async function storeRecentCurrencies(settings) {
  const candidates = [settings.fromCurrency, settings.toCurrency, ...recentCurrencies]
    .filter((currency) => currency !== "AUTO");
  const nextCurrencies = [...new Set(candidates)].slice(0, 6);
  const nextPairs = normalizeRecentPairs([
    { from: settings.fromCurrency, to: settings.toCurrency },
    ...recentPairs
  ]);
  if (
    JSON.stringify([nextCurrencies, nextPairs]) === JSON.stringify([recentCurrencies, recentPairs])
  ) return;
  recentCurrencies = nextCurrencies;
  recentPairs = nextPairs;
  await ExtensionAPI.storage.local.set({ recentCurrencies, recentPairs });
  populateCurrencyLists();
  renderRecentPairs();
}

async function sendToActivePage(type, payload = {}) {
  if (!activeTab?.id) return { ok: false, error: t("popup.noTab") };
  const unsupportedPage = CurrencyPageAccess.unsupportedPageMessage(activeTab.url, pageContentType);
  if (unsupportedPage) return { ok: false, error: unsupportedPage };
  try {
    await ensureContentScripts(activeTab.id);
    // A page reply can relay a background failure (forgetting a site), whose key
    // only the popup's dictionaries cover.
    return I18n.localize(await ExtensionAPI.tabs.sendMessage(activeTab.id, { type, ...payload })) || {
      ok: false,
      error: t("popup.pageNoResponse")
    };
  } catch (error) {
    console.error("Twinprice could not reach the active page.", error);
    return { ok: false, error: CurrencyPageAccess.describeFailure(activeTab, error, pageContentType) };
  }
}

function errorMessage(error) {
  return error instanceof Error && error.message ? error.message : String(error || t("popup.unknownError"));
}
