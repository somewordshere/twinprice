(function initializeCurrencySettings(global) {
  const DEFAULTS = Object.freeze({
    enabled: true,
    fromCurrency: "AUTO",
    toCurrency: "EUR",
    theme: "system",
    language: "auto",
    displayMode: "beside",
    convertedTextColor: "#166534",
    convertedBackgroundColor: "#dcfce7",
    convertedShape: "rounded",
    showConvertedBackground: true,
    showPagePrompt: true,
    autoConvertAllSites: false
  });
  const KEYS = Object.freeze(Object.keys(DEFAULTS));
  const DISPLAY_MODES = Object.freeze(["beside", "replace"]);
  const THEMES = Object.freeze(["system", "light", "dark"]);
  // "auto" follows the language of the browser, and the rest are the interface
  // languages that ship translations (see shared/translations-*.js). A test keeps
  // the two in step.
  const LANGUAGES = Object.freeze([
    "auto", "en", "cs", "de", "es", "fr", "it", "ja", "ko", "ms", "nl", "pl", "pt-BR", "tr", "uk", "zh-CN"
  ]);
  const CONVERTED_SHAPES = Object.freeze(["square", "rounded", "pill"]);
  const SHAPE_RADII = Object.freeze({
    square: "0",
    rounded: "0.35em",
    pill: "999px"
  });
  const RATE_AFFECTING_KEYS = Object.freeze(["enabled", "fromCurrency", "toCurrency"]);
  const PRESENTATION_KEYS = Object.freeze([
    "displayMode",
    "convertedTextColor",
    "convertedBackgroundColor",
    "convertedShape",
    "showConvertedBackground"
  ]);
  const HEX_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

  function sanitize(value, supportedCodes = []) {
    const codes = normalizedCodes(supportedCodes);
    const fromOptions = new Set(["AUTO", ...codes]);
    return {
      enabled: typeof value?.enabled === "boolean" ? value.enabled : DEFAULTS.enabled,
      fromCurrency: fromOptions.has(value?.fromCurrency)
        ? value.fromCurrency
        : DEFAULTS.fromCurrency,
      toCurrency: codes.includes(value?.toCurrency)
        ? value.toCurrency
        : DEFAULTS.toCurrency,
      theme: THEMES.includes(value?.theme) ? value.theme : DEFAULTS.theme,
      language: LANGUAGES.includes(value?.language) ? value.language : DEFAULTS.language,
      displayMode: DISPLAY_MODES.includes(value?.displayMode)
        ? value.displayMode
        : DEFAULTS.displayMode,
      convertedTextColor: normalizeHexColor(value?.convertedTextColor) ||
        DEFAULTS.convertedTextColor,
      convertedBackgroundColor: normalizeHexColor(value?.convertedBackgroundColor) ||
        DEFAULTS.convertedBackgroundColor,
      convertedShape: CONVERTED_SHAPES.includes(value?.convertedShape)
        ? value.convertedShape
        : DEFAULTS.convertedShape,
      showConvertedBackground: typeof value?.showConvertedBackground === "boolean"
        ? value.showConvertedBackground
        : DEFAULTS.showConvertedBackground,
      showPagePrompt: typeof value?.showPagePrompt === "boolean"
        ? value.showPagePrompt
        : DEFAULTS.showPagePrompt,
      autoConvertAllSites: typeof value?.autoConvertAllSites === "boolean"
        ? value.autoConvertAllSites
        : DEFAULTS.autoConvertAllSites
    };
  }

  function normalizeSnapshot(value, supportedCodes = null) {
    if (!value || typeof value !== "object" ||
        typeof value.enabled !== "boolean" ||
        typeof value.fromCurrency !== "string" ||
        typeof value.toCurrency !== "string" ||
        !THEMES.includes(value.theme) ||
        !LANGUAGES.includes(value.language) ||
        !DISPLAY_MODES.includes(value.displayMode) ||
        !normalizeHexColor(value.convertedTextColor) ||
        !normalizeHexColor(value.convertedBackgroundColor) ||
        !CONVERTED_SHAPES.includes(value.convertedShape) ||
        typeof value.showConvertedBackground !== "boolean" ||
        typeof value.showPagePrompt !== "boolean" ||
        typeof value.autoConvertAllSites !== "boolean") {
      return null;
    }

    if (supportedCodes !== null) {
      const codes = normalizedCodes(supportedCodes);
      if ((value.fromCurrency !== "AUTO" && !codes.includes(value.fromCurrency)) ||
          !codes.includes(value.toCurrency)) {
        return null;
      }
    }

    return {
      enabled: value.enabled,
      fromCurrency: value.fromCurrency,
      toCurrency: value.toCurrency,
      theme: value.theme,
      language: value.language,
      displayMode: value.displayMode,
      convertedTextColor: normalizeHexColor(value.convertedTextColor),
      convertedBackgroundColor: normalizeHexColor(value.convertedBackgroundColor),
      convertedShape: value.convertedShape,
      showConvertedBackground: value.showConvertedBackground,
      showPagePrompt: value.showPagePrompt,
      autoConvertAllSites: value.autoConvertAllSites
    };
  }

  function snapshotEquals(left, right) {
    return Boolean(left && right) && KEYS.every((key) => left[key] === right[key]);
  }

  function normalizeAppearance(value) {
    return {
      convertedTextColor: normalizeHexColor(value?.convertedTextColor) ||
        DEFAULTS.convertedTextColor,
      convertedBackgroundColor: normalizeHexColor(value?.convertedBackgroundColor) ||
        DEFAULTS.convertedBackgroundColor,
      convertedShape: CONVERTED_SHAPES.includes(value?.convertedShape)
        ? value.convertedShape
        : DEFAULTS.convertedShape,
      showConvertedBackground: value?.showConvertedBackground !== false
    };
  }

  function normalizeHexColor(value) {
    return typeof value === "string" && HEX_COLOR_PATTERN.test(value)
      ? value.toLowerCase()
      : null;
  }

  // Chrome reports only the keys whose value changed. Firefox reports every key that
  // was written, and the settings are always written together.
  function changesInclude(changes, keys) {
    return Boolean(changes) && keys.some((key) =>
      Object.hasOwn(changes, key) && changes[key]?.oldValue !== changes[key]?.newValue
    );
  }

  function normalizedCodes(supportedCodes) {
    return Array.isArray(supportedCodes)
      ? [...new Set(supportedCodes.filter((code) => typeof code === "string"))]
      : [];
  }

  global.CurrencySettings = Object.freeze({
    DEFAULTS,
    KEYS,
    THEMES,
    LANGUAGES,
    CONVERTED_SHAPES,
    SHAPE_RADII,
    RATE_AFFECTING_KEYS,
    PRESENTATION_KEYS,
    sanitize,
    normalizeSnapshot,
    snapshotEquals,
    normalizeAppearance,
    normalizeHexColor,
    changesInclude
  });
})(globalThis);
