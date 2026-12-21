(function initializeI18n(global) {
  const FALLBACK = "en";
  const WEBSITE = "https://twinprice.com/";
  // Each language names itself in its own tongue so someone who landed on the
  // wrong one can still find theirs. These never need translating.
  const NATIVE_NAMES = Object.freeze({
    en: "English",
    cs: "Čeština",
    de: "Deutsch",
    es: "Español (España)",
    fr: "Français",
    it: "Italiano",
    ja: "日本語",
    ko: "한국어",
    ms: "Bahasa Melayu",
    nl: "Nederlands",
    pl: "Polski",
    "pt-BR": "Português (Brasil)",
    tr: "Türkçe",
    uk: "Українська",
    "zh-CN": "简体中文"
  });
  const SUPPORTED = Object.freeze(Object.keys(NATIVE_NAMES));
  // twinprice.com is translated into a few languages the add-on itself no longer
  // ships. Links to the website still open those pages, so someone whose browser
  // speaks Indonesian reads the extension in English but its help in Indonesian,
  // and Traditional Chinese readers get the Simplified Chinese interface.
  const WEBSITE_LANGUAGES = Object.freeze([...SUPPORTED, "es-419", "id", "ro", "th", "uz", "vi", "zh-TW"]);
  const AMERICAN_SPANISH_REGIONS = new Set(
    "419 AR BO BR BZ CL CO CR CU DO EC GT HN MX NI PA PE PR PY SV US UY VE".toLowerCase().split(" ")
  );
  const dictionaries = new Map();
  let activeLanguage = FALLBACK;
  let pluralRules = createPluralRules(FALLBACK);

  // Regional variants can share wording with an already registered language.
  function register(language, entries, baseLanguage) {
    dictionaries.set(language, {
      ...dictionaries.get(baseLanguage),
      ...dictionaries.get(language),
      ...entries
    });
  }

  function createPluralRules(language) {
    try {
      return new Intl.PluralRules(language);
    } catch (_error) {
      return new Intl.PluralRules(FALLBACK);
    }
  }

  // Maps any BCP 47 tag ("pt", "uk-UA", "de-CH") to one of the given languages,
  // or null when none fits. Chinese goes by script first, then by region: zh-Hant,
  // Taiwan, Hong Kong and Macau read Traditional characters, everything else
  // Simplified. Spanish from the Americas reads the Latin American pages where they
  // exist and the Spanish (Spain) translation everywhere else.
  function matchLanguage(tag, codes = SUPPORTED) {
    if (typeof tag !== "string" || !tag.trim()) return null;
    const normalized = tag.trim().replace(/_/g, "-").toLowerCase();
    const exact = codes.find((code) => code.toLowerCase() === normalized);
    if (exact) return exact;
    const [primary, ...subtags] = normalized.split("-");
    if (primary === "pt") return "pt-BR";
    if (primary === "es") {
      const region = /^(?:[a-z]{4}-)?([a-z]{2}|\d{3})(?:-|$)/.exec(subtags.join("-"))?.[1];
      return AMERICAN_SPANISH_REGIONS.has(region) && codes.includes("es-419") ? "es-419" : "es";
    }
    // "mo" is the retired tag for Romanian as written in Moldova.
    if (primary === "mo") return codes.includes("ro") ? "ro" : null;
    if (primary === "zh") {
      if (subtags.includes("hans")) return "zh-CN";
      if (subtags.some((subtag) => ["hant", "tw", "hk", "mo"].includes(subtag)) && codes.includes("zh-TW")) return "zh-TW";
      return "zh-CN";
    }
    return codes.find((code) => code.toLowerCase() === primary) || null;
  }

  function browserLanguages() {
    const tags = [];
    try {
      tags.push(global.ExtensionAPI?.i18n?.getUILanguage?.());
    } catch (_error) {
      // Some pages cannot reach the extension i18n API; navigator still answers.
    }
    const preferred = global.navigator?.languages;
    if (Array.isArray(preferred)) tags.push(...preferred);
    tags.push(global.navigator?.language);
    return tags;
  }

  function resolve(preference, codes = SUPPORTED) {
    const explicit = preference && preference !== "auto" ? matchLanguage(preference, codes) : null;
    if (explicit) return explicit;
    for (const tag of browserLanguages()) {
      const match = matchLanguage(tag, codes);
      if (match) return match;
    }
    return FALLBACK;
  }

  // The twinprice.com language for a preference: the chosen interface language,
  // or with "auto" the browser's language, including those only the website has.
  function websiteLanguage(preference) {
    return resolve(preference, WEBSITE_LANGUAGES);
  }

  let activePreference = "auto";

  function setLanguage(preference) {
    activePreference = preference;
    activeLanguage = resolve(preference);
    pluralRules = createPluralRules(activeLanguage);
    return activeLanguage;
  }

  function lookup(key, count) {
    const chain = [dictionaries.get(activeLanguage), dictionaries.get(FALLBACK)];
    const suffixes = count === undefined ? [""] : [`_${pluralRules.select(count)}`, "_other", ""];
    for (const dictionary of chain) {
      if (!dictionary) continue;
      for (const suffix of suffixes) {
        const entry = dictionary[`${key}${suffix}`];
        if (typeof entry === "string") return entry;
      }
    }
    return key;
  }

  function t(key, params = {}) {
    const template = lookup(key, Number.isFinite(params.count) ? params.count : undefined);
    return template.replace(/\{(\w+)\}/g, (placeholder, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : placeholder
    );
  }

  // For strings that wrap markup, such as a sentence around a <kbd> shortcut.
  // Placeholders map to DOM nodes, and word order stays the translator's call.
  function nodes(key, parts = {}) {
    const result = [];
    for (const piece of lookup(key).split(/(\{\w+\})/)) {
      const name = /^\{(\w+)\}$/.exec(piece)?.[1];
      if (name && parts[name]) result.push(parts[name]);
      else if (piece) result.push(piece);
    }
    return result;
  }

  function has(key) {
    return lookup(key) !== key;
  }

  // How old a cached rate is ("3 hours old"), in the active language.
  function age(ageMs) {
    if (!Number.isFinite(ageMs) || ageMs < 0) return t("age.unknown");
    const minutes = Math.floor(ageMs / (60 * 1000));
    if (minutes < 1) return t("age.underMinute");
    if (minutes < 120) return t("age.minutes", { count: minutes });
    const hours = Math.floor(ageMs / (60 * 60 * 1000));
    if (hours < 48) return t("age.hours", { count: hours });
    return t("age.days", { count: Math.floor(ageMs / (24 * 60 * 60 * 1000)) });
  }

  // The background cannot know which language a page shows, so next to its English
  // error or warning it sends a key and parameters (an age travels as ageMs). Pages
  // pass each reply through here before showing anything from it.
  function describe(key, params, fallback) {
    if (!key || !has(key)) return fallback;
    const values = { ...params };
    if (Object.hasOwn(values, "ageMs")) values.age = age(values.ageMs);
    return t(key, values);
  }

  function localize(result) {
    if (!result || typeof result !== "object") return result;
    const localized = { ...result };
    if (result.errorKey) localized.error = describe(result.errorKey, result.errorParams, result.error);
    if (result.warningKey) localized.warning = describe(result.warningKey, result.warningParams, result.warning);
    return localized;
  }

  // Building an Intl.NumberFormat costs far more than using one, and a page's badges
  // ask for the same few formats hundreds of times, so each is built once.
  const numberFormats = new Map();
  function numberFormat(language, options) {
    const key = `${language}|${JSON.stringify(options || {})}`;
    let format = numberFormats.get(key);
    if (!format) {
      format = new Intl.NumberFormat(language, options);
      numberFormats.set(key, format);
    }
    return format;
  }

  function formatNumber(value, options) {
    try {
      return numberFormat(activeLanguage, options).format(value);
    } catch (_error) {
      return numberFormat(FALLBACK, options).format(value);
    }
  }

  // Exchange rates keep a fixed precision (4 decimals, 1 above 1000, 3 significant
  // digits below 0.001) and no grouping, with the active language's decimal mark.
  function formatRate(rate) {
    if (!Number.isFinite(rate)) return "—";
    if (rate >= 1000) return formatNumber(rate, { useGrouping: false, minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (rate >= 0.001) return formatNumber(rate, { useGrouping: false, minimumFractionDigits: 4, maximumFractionDigits: 4 });
    return formatNumber(rate, { useGrouping: false, minimumSignificantDigits: 3, maximumSignificantDigits: 3 });
  }

  // twinprice.com keeps English at the root and every other language in its own folder.
  function websiteUrl(language = websiteLanguage(activePreference), path = "") {
    const code = matchLanguage(language, WEBSITE_LANGUAGES) || FALLBACK;
    return `${WEBSITE}${code === FALLBACK ? "" : `${code}/`}${path}`;
  }

  function apply(root = global.document) {
    if (!root?.querySelectorAll) return;
    for (const node of root.querySelectorAll("[data-i18n]")) {
      node.textContent = t(node.dataset.i18n);
    }
    for (const attribute of ["title", "aria-label", "placeholder"]) {
      const dataName = `data-i18n-${attribute}`;
      for (const node of root.querySelectorAll(`[${dataName}]`)) {
        node.setAttribute(attribute, t(node.getAttribute(dataName)));
      }
    }
    if (root === global.document && global.document.documentElement) {
      global.document.documentElement.lang = activeLanguage;
    }
  }

  function languageOptions() {
    return [
      { value: "auto", label: t("language.auto") },
      ...SUPPORTED.map((code) => ({ value: code, label: NATIVE_NAMES[code] }))
    ];
  }

  global.CurrencyI18n = Object.freeze({
    FALLBACK,
    SUPPORTED,
    WEBSITE_LANGUAGES,
    NATIVE_NAMES,
    register,
    matchLanguage,
    resolve,
    websiteLanguage,
    setLanguage,
    language: () => activeLanguage,
    dictionary: (language) => ({ ...dictionaries.get(language) }),
    t,
    nodes,
    age,
    describe,
    localize,
    formatNumber,
    formatRate,
    websiteUrl,
    apply,
    languageOptions
  });
})(globalThis);
