(function initializeOnboardingPage(global) {
  const api = global.ExtensionAPI;
  const messages = global.CurrencyMessages;
  const I18n = global.CurrencyI18n;
  const t = I18n.t;

  const currencySelect = document.getElementById("homeCurrency");
  const languageSelect = document.getElementById("language");
  const currencyNote = document.getElementById("currencyNote");
  const activateButton = document.getElementById("activateTabs");
  const tabsNote = document.getElementById("tabsNote");
  const finishButton = document.getElementById("finish");
  const doneNote = document.getElementById("doneNote");
  const factThreeBody = document.getElementById("fact3Body");
  const helpNote = document.getElementById("helpNote");
  const helpLink = document.getElementById("helpLink");
  const modeAsk = document.getElementById("modeAsk");
  const modeAll = document.getElementById("modeAll");
  const modeNote = document.getElementById("modeNote");

  let currencyNames = null;
  let currencyDetails = new Map();
  let currencyCodes = [];
  let selectedCurrency = null;
  // Each note remembers what it says, not just the words, so a language change
  // can say the same thing again in the new language.
  const noteContent = new Map();

  const languageSaver = createSaver(saveLanguage);
  const currencySaver = createSaver(saveHomeCurrency);

  applyLanguage("auto");
  start();

  async function start() {
    activateButton.addEventListener("click", activateOpenTabs);
    finishButton.addEventListener("click", finish);
    currencySelect.addEventListener("change", () => {
      // At once, not when it is saved: a change of the language draws the menu again.
      selectedCurrency = currencySelect.value;
      currencySaver.save();
    });
    languageSelect.addEventListener("change", () => {
      applyLanguage(languageSelect.value);
      languageSaver.save();
    });
    window.addEventListener("pagehide", () => {
      currencySaver.flush();
      languageSaver.flush();
    });
    modeAsk.addEventListener("change", saveMode);
    modeAll.addEventListener("change", saveMode);
    await loadCurrencies();
  }

  function applyLanguage(preference) {
    I18n.setLanguage(preference);
    currencyNames = createCurrencyNames();
    I18n.apply();
    // The same options are kept, so that someone typing in the menu can go on.
    const languages = I18n.languageOptions();
    if (languageSelect.options.length !== languages.length) {
      languageSelect.replaceChildren(...languages.map(() => document.createElement("option")));
    }
    languages.forEach(({ value, label }, index) => {
      languageSelect.options[index].value = value;
      languageSelect.options[index].textContent = label;
    });
    languageSelect.value = preference;
    factThreeBody.replaceChildren(...I18n.nodes("onboarding.fact3Body", {
      code: Object.assign(document.createElement("code"), { textContent: "USD" })
    }));
    const link = helpLink.cloneNode(false);
    link.href = I18n.websiteUrl(undefined, "#faq");
    link.textContent = t("onboarding.helpLink");
    helpNote.replaceChildren(...I18n.nodes("onboarding.helpNote", { link }));
    renderCurrencyOptions();
    for (const [element, content] of noteContent) renderNote(element, content);
  }

  function createCurrencyNames() {
    try {
      return new Intl.DisplayNames([I18n.language()], { type: "currency" });
    } catch (_error) {
      // A browser without currency display names still gets plain ISO codes.
      return null;
    }
  }

  async function loadCurrencies() {
    const [catalog, settings] = await Promise.all([
      send({ type: messages.GET_CURRENCIES }),
      send({ type: messages.GET_SETTINGS })
    ]);

    const language = settings?.settings?.language;
    if (language && language !== languageSelect.value) applyLanguage(language);
    languageSelect.disabled = !settings?.ok;
    const automatic = settings?.settings?.autoConvertAllSites === true;
    modeAll.checked = automatic;
    modeAsk.checked = !automatic;
    modeAsk.disabled = !settings?.ok;
    modeAll.disabled = !settings?.ok;

    if (!catalog?.ok || !Array.isArray(catalog.currencies) || !catalog.currencies.length) {
      setNoteText(currencyNote, I18n.localize(catalog)?.error || t("onboarding.currenciesFailed"), "error");
      return;
    }

    selectedCurrency = settings?.settings?.toCurrency;
    currencyDetails = new Map((catalog.details || []).map((currency) => [currency.code, currency]));
    currencyCodes = catalog.currencies;
    renderCurrencyOptions();
    currencySelect.disabled = false;

    // initializeDefaults() already guessed from the browser's region. Saying so
    // turns a silent default into a decision the user can confirm or correct.
    if (selectedCurrency) {
      setNote(currencyNote, "onboarding.currencyGuessed", { currency: () => describe(selectedCurrency) });
    } else {
      setNote(currencyNote, "onboarding.currencyChoose");
    }
  }

  function renderCurrencyOptions() {
    if (!currencyCodes.length) return;
    currencySelect.replaceChildren(...currencyCodes.map((code) => {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = describe(code);
      option.selected = code === selectedCurrency;
      return option;
    }));
  }

  // Typing "usd" in a menu chooses three times, and an arrow key held down many times. The
  // first choice is saved at once and then the newest one, until nothing is left to save.
  function createSaver(save) {
    let saving = false;
    let waiting = false;
    async function run() {
      waiting = true;
      if (saving) return;
      saving = true;
      while (waiting) {
        waiting = false;
        await save();
        if (waiting) await new Promise((resolve) => window.setTimeout(resolve, 300));
      }
      saving = false;
    }
    // The page is closing.
    function flush() {
      if (!waiting) return;
      waiting = false;
      save();
    }
    return { save: run, flush };
  }

  async function saveLanguage() {
    const language = languageSelect.value;
    const result = await send({ type: messages.UPDATE_SETTINGS, payload: { language } });
    if (!result?.ok && languageSelect.value === language) {
      setNoteText(currencyNote, I18n.localize(result)?.error || t("onboarding.languageFailed"), "error");
    }
  }

  async function saveHomeCurrency() {
    const toCurrency = currencySelect.value;
    selectedCurrency = toCurrency;
    const result = await send({ type: messages.UPDATE_SETTINGS, payload: { toCurrency } });
    // Another one was chosen meanwhile, and its answer is the one that counts.
    if (currencySelect.value !== toCurrency) return;

    if (!result?.ok) {
      setNoteText(currencyNote, I18n.localize(result)?.error || t("onboarding.currencyFailed"), "error");
      if (result?.settings?.toCurrency) {
        selectedCurrency = result.settings.toCurrency;
        currencySelect.value = selectedCurrency;
      }
      return;
    }
    setNote(currencyNote, "onboarding.currencySaved", { currency: () => describe(toCurrency) }, "ok");
  }

  // "Convert every site automatically" needs access to every website, so it asks
  // inside the click, as the popup's own switch does. Refused, it stays on "Ask".
  async function saveMode() {
    const automatic = modeAll.checked;
    if (automatic) {
      let granted = false;
      try {
        granted = await api.permissions.request({ origins: ["http://*/*", "https://*/*"] });
      } catch (_error) {
        granted = false;
      }
      if (!granted) {
        modeAsk.checked = true;
        setNote(modeNote, "onboarding.modeNeedsAccess", {}, "error");
        return;
      }
    }
    modeAsk.disabled = true;
    modeAll.disabled = true;
    const result = await send({ type: messages.UPDATE_SETTINGS, payload: { autoConvertAllSites: automatic } });
    modeAsk.disabled = false;
    modeAll.disabled = false;
    if (!result?.ok) {
      const saved = result?.settings?.autoConvertAllSites === true;
      modeAll.checked = saved;
      modeAsk.checked = !saved;
      setNoteText(modeNote, I18n.localize(result)?.error || t("onboarding.modeFailed"), "error");
      return;
    }
    setNote(modeNote, automatic ? "onboarding.modeAllSaved" : "onboarding.modeAskSaved", {}, "ok");
  }

  async function activateOpenTabs() {
    activateButton.disabled = true;
    setNote(tabsNote, "onboarding.tabsAllow");
    try {
      // Keep the permission request directly in the button's user gesture.
      const granted = await api.permissions.request({ origins: ["http://*/*", "https://*/*"] });
      if (!granted) {
        setNote(tabsNote, "onboarding.tabsDenied", {}, "error");
        return;
      }
      setNote(tabsNote, "onboarding.tabsSwitching");
      const result = await send({ type: messages.ACTIVATE_OPEN_TABS });
      if (!result?.ok) {
        setNoteText(tabsNote, I18n.localize(result)?.error || t("onboarding.tabsFailed"), "error");
        return;
      }
      summarizeActivation(result);
    } catch (error) {
      setNoteText(
        tabsNote,
        error instanceof Error ? error.message : t("onboarding.tabsPermissionFailed"),
        "error"
      );
    } finally {
      activateButton.disabled = false;
    }
  }

  function summarizeActivation({ activated = 0, skipped = 0 }) {
    if (!activated && !skipped) return setNote(tabsNote, "onboarding.tabsNone", {}, "ok");
    if (!activated) return setNote(tabsNote, "onboarding.tabsNoneActivated", {}, "ok");
    // Two sentences with a count each; plural forms differ per count, so they are
    // separate messages joined here rather than one string with two numbers.
    const parts = [{ key: "onboarding.tabsActivated", params: { count: activated } }];
    if (skipped) parts.push({ key: "onboarding.tabsSkipped", params: { count: skipped } });
    return setNoteParts(tabsNote, parts, "ok");
  }

  async function finish() {
    try {
      const tab = await api.tabs.getCurrent();
      if (tab?.id) {
        await api.tabs.remove(tab.id);
        return;
      }
    } catch (_error) {
      // Closing our own tab is a convenience, never a requirement.
    }
    setNote(doneNote, "onboarding.done", {}, "ok");
  }

  function describe(code) {
    // The rate provider names currencies in English only, so another language
    // asks the browser for a native name first and keeps the provider's as backup.
    const native = I18n.language() === "en" ? null : displayName(code);
    let name = native || currencyDetails.get(code)?.name;
    if (!name || name === code) name = displayName(code);
    return name && name !== code ? `${code} — ${name}` : code;
  }

  function displayName(code) {
    try {
      return currencyNames?.of?.(code) || null;
    } catch (_error) {
      return null;
    }
  }

  // Params may be functions so a note that names a currency can be re-rendered
  // after the language (and therefore the currency's name) changes.
  function renderNote(element, { key, params, parts, text, state }) {
    const resolve = (entries) => Object.fromEntries(Object.entries(entries || {}).map(
      ([name, value]) => [name, typeof value === "function" ? value() : value]
    ));
    if (parts) {
      element.textContent = parts.map((part) => t(part.key, resolve(part.params))).join(" ");
    } else {
      element.textContent = key ? t(key, resolve(params)) : text;
    }
    if (state) element.dataset.state = state;
    else delete element.dataset.state;
  }

  function setNote(element, key, params = {}, state) {
    const content = { key, params, state };
    noteContent.set(element, content);
    renderNote(element, content);
  }

  function setNoteParts(element, parts, state) {
    const content = { parts, state };
    noteContent.set(element, content);
    renderNote(element, content);
  }

  function setNoteText(element, text, state) {
    const content = { text, state };
    noteContent.set(element, content);
    renderNote(element, content);
  }

  async function send(message) {
    try {
      return await api.runtime.sendMessage(message);
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
})(globalThis);
