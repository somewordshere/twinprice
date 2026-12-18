// 2.9.0 guarded every currency marker against letters of eleven scripts, with Unicode
// script classes that are slow to build and compile. Built for all 565 markers at
// once, they cost every page about 0.3 s to load the content scripts in Chrome, and
// converting a page took 5 to 10 times as long as in 2.8.4. These tests keep the
// patterns built up front small and few, and the quick check equal to the full one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

function loadContentScripts({ countRegExps = false } = {}) {
  const context = vm.createContext({ console, URL });
  const counter = { built: 0 };
  if (countRegExps) {
    const NativeRegExp = vm.runInContext("RegExp", context);
    context.RegExp = new Proxy(NativeRegExp, {
      construct(target, args) {
        counter.built += 1;
        return new target(...args);
      }
    });
  }
  context.document = {
    body: { innerText: "" },
    documentElement: { innerHTML: "", lang: "en" },
    querySelectorAll: () => [],
    querySelector: () => null
  };
  context.window = { location: { hostname: "example.com", href: "https://example.com/", pathname: "/" } };
  for (const file of ["src/shared/currencies.js", "src/content/number-parser.js", "src/content/detector.js"]) {
    vm.runInContext(read(file), context, { filename: file });
  }
  return { context, counter };
}

function catalogMarkers(context) {
  return [...new Set(Object.entries(context.CurrencyCatalog.CURRENCY_META).flatMap(([currency, meta]) =>
    [currency, ...(meta.codeSpellings || []), ...meta.symbols, ...(meta.aliases || []), ...(meta.sharedSymbols || [])]
  ))];
}

test("the quick marker check finds every marker the full guards find", () => {
  const { context } = loadContentScripts();
  const { buildMarkerPattern, buildLooseMarkerPattern } = context.CurrencyNumberParser;
  // Latin, accented Latin, Cyrillic, Arabic, Han and Thai letters, a digit, a space,
  // a point and nothing, on either side of each marker.
  const sides = ["", " ", "a", "Z", "é", "д", "ب", "中", "ก", "5", "."];
  for (const marker of catalogMarkers(context)) {
    const full = new RegExp(buildMarkerPattern(marker), "u");
    const loose = new RegExp(buildLooseMarkerPattern(marker), "u");
    for (const before of sides) {
      for (const after of sides) {
        const text = `${before}${marker}${after}`;
        if (full.test(text)) assert.ok(loose.test(text), `${JSON.stringify(text)} for ${JSON.stringify(marker)}`);
      }
    }
  }
});

test("the quick marker check over every marker stays a small pattern", () => {
  const { context } = loadContentScripts();
  const markers = catalogMarkers(context);
  const loose = markers.map(context.CurrencyNumberParser.buildLooseMarkerPattern).join("|");
  const full = markers.map(context.CurrencyNumberParser.buildMarkerPattern).join("|");
  // 2.9.0 joined the full patterns of its 120 currencies: 146,652 characters. With
  // 60 they are still about 80,000.
  assert.ok(full.length > 50000, `full guards: ${full.length}`);
  assert.ok(loose.length < 20000 && loose.length * 4 < full.length, `quick check: ${loose.length} characters`);
  // The converter builds its check from the loose patterns.
  assert.match(read("src/content/converter.js"), /\.map\(CurrencyNumberParser\.buildLooseMarkerPattern\)/);
});

test("loading the detector builds no pattern for a currency the page has not shown", () => {
  const { counter } = loadContentScripts({ countRegExps: true });
  // 2.9.0 built 421 here, one for each currency's own markers among them.
  assert.ok(counter.built < 60, `${counter.built} patterns built while loading`);
});

test("the marker check builds each currency's pattern once", () => {
  const { context, counter } = loadContentScripts({ countRegExps: true });
  const detector = context.CurrencyDetector;
  assert.equal(detector.hasCurrencyMarker("$5", "USD"), true);
  const afterFirst = counter.built;
  assert.equal(detector.hasCurrencyMarker("$6", "USD"), true);
  assert.equal(detector.hasCurrencyMarker("€6", "USD"), false);
  assert.equal(counter.built, afterFirst);
});
