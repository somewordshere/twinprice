const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.resolve(__dirname, "../src/shared/settings.js"), "utf8"),
  context,
  { filename: "src/shared/settings.js" }
);
const settings = context.CurrencySettings;

test("shared settings schema sanitizes every persisted field", () => {
  const actual = settings.sanitize({
    enabled: "yes",
    fromCurrency: "BTC",
    toCurrency: "DOGE",
    theme: "neon",
    language: "klingon",
    displayMode: "html",
    convertedTextColor: "#ABCDEF",
    convertedBackgroundColor: "invalid",
    convertedShape: "cloud",
    showConvertedBackground: "no",
    showPagePrompt: "yes",
    autoConvertAllSites: "yes"
  }, ["EUR", "USD"]);

  assert.deepEqual(JSON.parse(JSON.stringify(actual)), {
    enabled: true,
    fromCurrency: "AUTO",
    toCurrency: "EUR",
    theme: "system",
    language: "auto",
    displayMode: "beside",
    convertedTextColor: "#abcdef",
    convertedBackgroundColor: "#dcfce7",
    convertedShape: "rounded",
    showConvertedBackground: true,
    showPagePrompt: true,
    autoConvertAllSites: false
  });
});

test("shared settings schema validates and compares complete snapshots", () => {
  const snapshot = {
    ...JSON.parse(JSON.stringify(settings.DEFAULTS)),
    fromCurrency: "USD",
    theme: "dark",
    convertedTextColor: "#ABCDEF"
  };
  const normalized = settings.normalizeSnapshot(snapshot, ["EUR", "USD"]);

  assert.equal(normalized.convertedTextColor, "#abcdef");
  assert.equal(settings.snapshotEquals(normalized, { ...normalized }), true);
  assert.equal(settings.normalizeSnapshot({ ...snapshot, convertedShape: "cloud" }), null);
  assert.equal(settings.normalizeSnapshot({ ...snapshot, theme: "neon" }), null);
  assert.equal(settings.normalizeSnapshot({ ...snapshot, language: "klingon" }), null);
  assert.equal(settings.normalizeSnapshot({ ...snapshot, autoConvertAllSites: "yes" }), null);
  assert.equal(
    settings.normalizeSnapshot({ ...snapshot, autoConvertAllSites: true }).autoConvertAllSites,
    true
  );
  assert.equal(settings.normalizeSnapshot({ ...snapshot, language: "uk" }).language, "uk");
  assert.equal(settings.normalizeSnapshot({ ...snapshot, toCurrency: "JPY" }, ["EUR", "USD"]), null);
});

test("shared settings schema classifies rate and presentation changes", () => {
  assert.equal(settings.changesInclude(
    { convertedShape: { oldValue: "rounded", newValue: "pill" } },
    settings.PRESENTATION_KEYS
  ), true);
  assert.equal(settings.changesInclude(
    { convertedShape: { oldValue: "rounded", newValue: "pill" } },
    settings.RATE_AFFECTING_KEYS
  ), false);
});

test("a key written with the value it already had is not a change, which is how Firefox reports it", () => {
  const changes = {
    enabled: { oldValue: true, newValue: true },
    language: { oldValue: "auto", newValue: "auto" },
    showPagePrompt: { oldValue: true, newValue: false }
  };
  assert.equal(settings.changesInclude(changes, settings.RATE_AFFECTING_KEYS), false);
  assert.equal(settings.changesInclude(changes, ["language"]), false);
  assert.equal(settings.changesInclude(changes, ["showPagePrompt"]), true);
  assert.equal(settings.changesInclude({ enabled: { newValue: true } }, ["enabled"]), true);
});
