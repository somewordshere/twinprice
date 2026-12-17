const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const metadata = {
  getAttribute(name) {
    return name === "content" ? "CHF" : null;
  },
  textContent: ""
};
const context = vm.createContext({
  console,
  URL,
  document: {
    body: { innerText: "CHF 1'419.95" },
    documentElement: { innerHTML: "", lang: "de-CH" },
    querySelectorAll(selector) {
      return selector.includes("priceCurrency") ? [metadata] : [];
    },
    querySelector() {
      return null;
    }
  },
  window: {
    location: {
      hostname: "example.ch",
      href: "https://example.ch/product"
    }
  }
});

for (const file of [
  "src/shared/currencies.js",
  "src/content/number-parser.js",
  "src/content/detector.js"
]) {
  vm.runInContext(
    fs.readFileSync(path.join(root, file), "utf8"),
    context,
    { filename: file }
  );
}

function element(className, textContent = "", parentElement = null) {
  return {
    id: "",
    className,
    textContent,
    parentElement,
    getAttribute() {
      return null;
    }
  };
}

const settings = { fromCurrency: "AUTO", toCurrency: "USD" };
const detector = context.CurrencyDetector;
for (const text of ["-10.00 USD", "−10.00 USD", "USD -10.00", "-$10.00", "$-10.00", "−$10.00"]) {
  const matches = detector.findCurrencyMatches(text, { forcedCurrency: "USD" });
  assert.equal(matches.length, 1, text);
  assert.equal(matches[0].amount, -10, text);
  assert.equal(matches[0].raw, text, "the negative sign must stay inside the converted original");
}
// A dash with a space after it, behind other text, is a range or a separator. It is
// not a minus sign, and it stays outside the converted original.
{
  const read = (text, options) => JSON.parse(JSON.stringify(detector.findCurrencyMatches(text, options)
    .map(({ raw, amount }) => [raw.trim(), amount])));
  for (const options of [
    { forcedCurrency: "USD" },
    { pageDetection: { currency: "USD", confidence: "high" } }
  ]) {
    for (const dash of ["-", "−", "–", "—"]) {
      assert.deepEqual(read(`$99 ${dash} $149`, options), [["$99", 99], ["$149", 149]], dash);
      assert.deepEqual(read(`$99 ${dash} $149`, options), [["$99", 99], ["$149", 149]], dash);
      assert.deepEqual(read(`USD 99 ${dash} USD 149`, options), [["USD 99", 99], ["USD 149", 149]], dash);
      assert.deepEqual(read(`99 USD ${dash} 149 USD`, options), [["99 USD", 99], ["149 USD", 149]], dash);
    }
    assert.deepEqual(read("Shirt - $25", options), [["$25", 25]]);
    assert.deepEqual(read("$99\n  - $149", options), [["$99", 99], ["$149", 149]]);
    assert.deepEqual(read("$99 + $5", options), [["$99", 99], ["$5", 5]]);
    assert.deepEqual(read("$99 -$10", options), [["$99", 99], ["-$10", -10]], "a discount beside a price");
    assert.deepEqual(read("Discount -$10", options), [["-$10", -10]]);
    assert.deepEqual(read("- $10", options), [["- $10", -10]]);
    assert.deepEqual(read("  − $10", options), [["− $10", -10]]);
  }
  assert.deepEqual(read("€99 - €149", { forcedCurrency: "EUR" }), [["€99", 99], ["€149", 149]]);
  assert.deepEqual(read("kr. 99 - kr. 149", { forcedCurrency: "DKK" }), [["kr. 99", 99], ["kr. 149", 149]]);
  assert.deepEqual(read("kr 99 - kr 149", { forcedCurrency: "DKK" }), [["kr 99", 99], ["kr 149", 149]]);
}
for (const text of ["CA$100.00", "AU$100.00","HK$100.00", "R$100.00", "MX$100.00"]) {
  assert.equal(detector.findCurrencyMatches(text, { forcedCurrency: "USD" }).length, 0, text);
  assert.equal(detector.findCurrencyMatches(text, { forcedCurrency: "USD", allowBare: true }).length, 0, text);
}
assert.equal(detector.findCurrencyMatches("US$100.00", { forcedCurrency: "USD" })[0].amount, 100);
assert.equal(detector.findCurrencyMatches("価格￥100", { forcedCurrency: "JPY" })[0].amount, 100);
const indianPrice = detector.findCurrencyMatches("1,23,456.78 INR", { forcedCurrency: "INR" });
assert.equal(indianPrice.length, 1);
assert.equal(indianPrice[0].raw, "1,23,456.78 INR");
assert.equal(indianPrice[0].amount, 123456.78);
const arabicPrice = detector.findCurrencyMatches("د.إ ١٬٢٣٤٫٥٦", { forcedCurrency: "AED" });
assert.equal(arabicPrice.length, 1);
assert.equal(arabicPrice[0].amount, 1234.56);
const leadingDecimalPrice = detector.findCurrencyMatches("$.50", { forcedCurrency: "USD" });
assert.equal(leadingDecimalPrice.length, 1);
assert.equal(leadingDecimalPrice[0].amount, 0.5);
for (const malformed of ["1.2.3 USD", "--$10", "10..00 USD"]) {
  assert.equal(
    detector.findCurrencyMatches(malformed, { forcedCurrency: "USD" }).length,
    0,
    `must not convert a substring of malformed input: ${malformed}`
  );
}
const bareIndianPrice = detector.findCurrencyMatches("1,23,456", {
  forcedCurrency: "INR",
  allowBare: true
});
assert.equal(bareIndianPrice.length, 1);
assert.equal(bareIndianPrice[0].amount, 123456);
const fixtures = JSON.parse(
  fs.readFileSync(path.join(root, "tests/fixtures/prices.json"), "utf8")
);

for (const fixture of fixtures) {
  const matches = detector.findCurrencyMatches(fixture.text, {
    pageDetection: {
      currency: fixture.pageCurrency,
      confidence: "high"
    }
  });
  assert.equal(matches.length, 1, `expected one match for ${fixture.text}`);
  assert.equal(matches[0].currency, fixture.currency);
  assert.equal(matches[0].amount, fixture.amount);
}

assert.equal(
  detector.findMatchesForContext(
    "AMD 7",
    element("product-title", "AMD 7", element("product-price-layout")),
    settings
  ).length,
  0,
  "word-like currency codes in product names must not be converted in AUTO mode"
);

const linkedProductTitle = element("product-name", "Netflix Gift Card 80 PLN | Code | Top-up");
linkedProductTitle.closest = (selector) => selector === "a[href]" ? linkedProductTitle : null;
assert.equal(
  detector.findMatchesForContext(
    linkedProductTitle.textContent,
    linkedProductTitle,
    settings
  ).length,
  0,
  "currency amounts inside linked product titles must not be converted as sale prices"
);
assert.equal(
  detector.findMatchesForContext(
    linkedProductTitle.textContent,
    linkedProductTitle,
    settings,
    { selection: true }
  ).length,
  1,
  "explicitly selected currency text inside a product title must remain convertible"
);

for (const nonPrice of [
  "May 14 - 16",
  "4.8 out of 5",
  "Save 20%",
  "1920x1080",
  "RTX 5070 Ti",
  "Model 9800X3D"
]) {
  assert.equal(
    detector.findCurrencyMatches(nonPrice, {
      pageDetection: { currency: "USD", confidence: "high" }
    }).length,
    0,
    `must not convert non-price text: ${nonPrice}`
  );
}

assert.equal(
  detector.findMatchesForContext(
    "2 Stück",
    element("stock availability"),
    settings
  ).length,
  0,
  "stock quantities must not be treated as bare prices"
);

assert.equal(
  detector.findMatchesForContext(
    "26",
    element("delivery-date"),
    settings
  ).length,
  0,
  "delivery dates must not be treated as bare prices"
);

const splitPriceContainer = element("product-price", "3 999 ₴");
assert.equal(
  detector.findMatchesForContext(
    "3 999",
    element("price-whole", "3 999", splitPriceContainer),
    settings
  ).length,
  0,
  "a split amount must wait for its sibling currency marker"
);

const splitMatch = detector.findMatchesForContext(
  "3 999 ₴",
  splitPriceContainer,
  settings
);
assert.equal(splitMatch.length, 1);
assert.equal(splitMatch[0].currency, "UAH");
assert.equal(splitMatch[0].amount, 3999);

const compactCodeMatch = detector.findCurrencyMatches("PLN46.19", {
  pageDetection: { currency: "CHF", confidence: "high" }
});
assert.equal(compactCodeMatch.length, 1);
assert.equal(compactCodeMatch[0].currency, "PLN");
assert.equal(compactCodeMatch[0].amount, 46.19);

assert.equal(
  detector.findCurrencyMatches("PLN\u00a079.", {
    pageDetection: { currency: "PLN", confidence: "high" }
  }).length,
  0,
  "a price fragment ending at its decimal separator must wait for its fraction sibling"
);
const completeSplitDecimal = detector.findCurrencyMatches("PLN\u00a079.00", {
  pageDetection: { currency: "PLN", confidence: "high" }
});
assert.equal(completeSplitDecimal.length, 1);
assert.equal(completeSplitDecimal[0].amount, 79);
assert.equal(detector.hasCurrencyMarker("PLN\u00a079.", "PLN"), true);
assert.equal(detector.hasCurrencyMarker("R134 refrigerant", "PLN"), false);

const providerCatalogCodeMatch = detector.findCurrencyMatches("AFN 250", {
  forcedCurrency: "AFN",
  pageDetection: { currency: "CHF", confidence: "high" }
});
assert.equal(providerCatalogCodeMatch.length, 1);
assert.equal(providerCatalogCodeMatch[0].currency, "AFN");
assert.equal(providerCatalogCodeMatch[0].amount, 250);

assert.equal(
  detector.findMatchesForContext(
    "250",
    element("product-price"),
    { fromCurrency: "AFN", toCurrency: "EUR" }
  )[0].currency,
  "AFN",
  "manual provider-catalog currencies should support bare amounts in price elements"
);

// lfmall.co.kr renders "<span>1,064,700</span><span>원</span>". With the source
// currency set to NZD the bare number was read as NZ$ beside its own won sign.
const wonPriceBlock = element("ProductBasic_inner", "37%1,064,700원정보 보기");
assert.equal(
  detector.findMatchesForContext(
    "1,064,700",
    element("ProductBasic_discountPrice", "1,064,700", wonPriceBlock),
    { fromCurrency: "NZD", toCurrency: "PLN" }
  ).length,
  0,
  "a chosen source currency must not claim a bare amount marked as another currency beside it"
);
assert.equal(
  detector.findMatchesForContext(
    "1,064,700",
    element("ProductBasic_discountPrice", "1,064,700", element("ProductBasic_inner", "37%1,064,700")),
    { fromCurrency: "NZD", toCurrency: "PLN" }
  )[0].currency,
  "NZD",
  "a chosen source currency still converts a bare amount with no marker beside it"
);
assert.equal(
  detector.findMatchesForContext(
    "37",
    element("rate price-discount", "37%"),
    { fromCurrency: "NZD", toCurrency: "PLN" }
  ).length,
  0,
  "a discount split into \"37\" and \"%\" text nodes is not a price"
);

assert.equal(
  detector.findCurrencyMatches("9800X3D", {
    pageDetection: { currency: "CHF", confidence: "high" }
  }).length,
  0,
  "numbers embedded in product model names must not be converted"
);

// Storefronts that price in symbols and never print an ISO code are the reason
// page detection exists; these pin down that a marker only resolves a currency
// when the rest of the page agrees it should.
function detectorForPage({ lang, hostname, bodyText }) {
  const pageContext = vm.createContext({
    console,
    URL,
    document: {
      body: { innerText: bodyText },
      documentElement: { innerHTML: "", lang },
      querySelectorAll: () => [],
      querySelector: () => null
    },
    window: { location: { hostname, href: `https://${hostname}/` } }
  });
  for (const file of [
    "src/shared/currencies.js",
    "src/content/number-parser.js",
    "src/content/detector.js"
  ]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), pageContext, { filename: file });
  }
  return pageContext.CurrencyDetector;
}

// Nothing used to assert what detectPageCurrency concluded, only what matched
// once a conclusion was handed in. Both the lira bug and the sparse-page weakness
// that followed it lived entirely in that gap: the matcher was right and the page
// was never identified. Add a row here whenever a market misbehaves.
const CONFIDENCE_RANK = { low: 0, medium: 1, high: 2 };
const DETECTION_CASES = [
  {
    name: "Turkish storefront pricing in TL",
    lang: "tr",
    hostname: "www.trendyol.com",
    bodyText: "Sepetim 249,90 TL Elbise 1.299,90 TL Ayakkabı 899,00 TL Indirim 79,90 TL",
    currency: "TRY",
    minConfidence: "medium",
    converts: { "1.299,90 TL": "TRY:1299.9" }
  },
  {
    // A product page shows a price once, not a grid of them.
    name: "Turkish product page with a single TL price",
    lang: "tr",
    hostname: "www.trendyol.com",
    bodyText: "Kadın Elbise 1.250,00 TL Sepete Ekle 4,6 (218 değerlendirme)",
    currency: "TRY",
    minConfidence: "medium"
  },
  {
    name: "German recipe measuring in teaspoons",
    lang: "de-DE",
    hostname: "www.chefkoch.de",
    bodyText: "Zutaten: 2 TL Zucker, 1 TL Salz, 3 TL Backpulver, 250 g Mehl, Preis 4,99 €",
    notCurrency: "TRY",
    inert: ["2 TL", "1 TL"]
  },
  {
    name: "Azerbaijani marketplace pricing in manat",
    lang: "az",
    hostname: "tap.az",
    bodyText: "Qiymət, AZN 2 600 ₼ 175 000 ₼ 65 ₼ 350 ₼ 220 ₼",
    currency: "AZN",
    minConfidence: "high",
    converts: { "66 000 ₼": "AZN:66000" }
  },
  {
    name: "English page mentioning a Turkish abbreviation",
    lang: "en-US",
    hostname: "www.example.com",
    bodyText: "TL;DR the 3 TL of sugar note was wrong. Buy it for $19.99 today.",
    notCurrency: "TRY",
    inert: ["3 TL"]
  },
  {
    name: "Swiss shop pricing in francs",
    lang: "de-CH",
    hostname: "www.example.ch",
    bodyText: "Warenkorb CHF 1'419.95 Fr. 89.90 Fr. 24.50 Versand",
    currency: "CHF",
    minConfidence: "medium"
  },
  {
    name: "Polish shop pricing in zloty",
    lang: "pl",
    hostname: "allegro.pl",
    bodyText: "Koszyk 79,00 zł 1 299,00 zł 46,19 zł Dostawa",
    currency: "PLN",
    minConfidence: "medium",
    converts: { "79,00 zł": "PLN:79" }
  },
  {
    // priceme.co.nz: no priceCurrency anywhere, only the domain, the language and
    // a grid of "$" prices. NZD's own symbol is "NZ$", which the page never prints.
    name: "New Zealand price comparison pricing in plain $",
    lang: "en-NZ",
    hostname: "www.priceme.co.nz",
    bodyText: "Smart Watches $497.00 $393.97 $1,283.97 $696.97 $799.90 Compare prices",
    currency: "NZD",
    minConfidence: "medium",
    converts: { "$1,283.97": "NZD:1283.97", "US$5.00": "USD:5" }
  },
  {
    // lfmall.co.kr product page (text captured 2026-10-28): no priceCurrency, only
    // the domain, lang="ko" and "원" prices.
    name: "Korean product page pricing in 원",
    lang: "ko",
    hostname: "www.lfmall.co.kr",
    bodyText: "구매자 귀책 3,000원 6,000원 LF 브랜드 상품 30,000원 이상 무료배송 1,690,000원 37% 1,064,700원 정보 보기",
    currency: "KRW",
    minConfidence: "medium",
    converts: { "1,064,700원": "KRW:1064700" }
  },
  {
    // Only the domain names the krone, so the "kr." prices have to corroborate it.
    name: "Danish shop pricing with kr. before the amount",
    lang: "da",
    hostname: "www.example.dk",
    bodyText: "Før kr. 1.299,00 Nu kr. 999,00 Tilbehør kr.99",
    currency: "DKK",
    minConfidence: "medium",
    converts: { "kr. 1.299,00": "DKK:1299" }
  },
  {
    name: "Australian shop pricing in plain $",
    lang: "en-AU",
    hostname: "www.example.com.au",
    bodyText: "Cart $59.95 $129.00 $8.50 Free delivery",
    currency: "AUD",
    minConfidence: "medium",
    converts: { "$129.00": "AUD:129" }
  },
  {
    name: "Alquiler Argentina lists nightly prices in pesos with a plain $",
    lang: "es",
    hostname: "www.alquilerargentina.com",
    bodyText: "Mar Del Plata $90.000 por noche $70.000 por noche $100.000 por noche",
    currency: "ARS",
    minConfidence: "medium",
    converts: { "$90.000": "ARS:90000", "US$120": "USD:120" }
  },
  {
    name: "Argentine country domain and page locale identify the peso",
    lang: "es-AR",
    hostname: "www.example.com.ar",
    bodyText: "Precio $90.000,50",
    currency: "ARS",
    minConfidence: "medium",
    converts: { "$90.000,50": "ARS:90000.5" }
  },
  {
    name: "A hostname containing Alquiler Argentina does not imply pesos",
    lang: "es",
    hostname: "www.alquilerargentina.com.example.com",
    bodyText: "Precio $90.000",
    inert: ["$90.000"],
    converts: { "ARS 90.000": "ARS:90000", "AR$90.000": "ARS:90000" }
  },
  {
    name: "Chilean shop with only its domain and plain $ prices",
    lang: "es",
    hostname: "www.example.cl",
    bodyText: "Zapatillas $39.990 Polera $ 9.990 Pantalón $24.990 Agregar al carro",
    currency: "CLP",
    minConfidence: "medium",
    converts: {
      "$39.990": "CLP:39990", "$ 1.299.990": "CLP:1299990", "US$120": "USD:120", "CLP 990": "CLP:990"
    },
    inert: ["Samsung CLP-320"]
  },
  {
    name: "Chilean Spanish on a .com names the Chilean peso",
    lang: "es-CL",
    hostname: "www.example.com",
    bodyText: "Zapatillas $39.990 Polera $9.990",
    currency: "CLP",
    minConfidence: "medium",
    converts: { "$39.990": "CLP:39990" }
  },
  {
    name: "Colombian shop with only its domain and plain $ prices",
    lang: "es",
    hostname: "www.example.com.co",
    bodyText: "Celular $ 1.299.900 Camiseta $ 49.900 Agregar al carrito",
    currency: "COP",
    minConfidence: "medium",
    converts: {
      "$ 1.299.900": "COP:1299900", "Galaxy S23 2 $ 3.999.000": "COP:3999000", "USD 120": "USD:120"
    }
  },
  {
    name: "Spanish shop on plain .co is Colombian",
    lang: "es",
    hostname: "www.example.co",
    bodyText: "Celular $1.299.900 Camiseta $49.900",
    currency: "COP",
    minConfidence: "medium",
    converts: { "$49.900": "COP:49900" }
  },
  {
    // .co is sold as a short .com, so it must neither name the peso nor compete
    // with the dollar the language names.
    name: "US shop on plain .co keeps US dollars",
    lang: "en-US",
    hostname: "www.example.co",
    bodyText: "Cart $59.95 $129.00 $8.50 Free shipping",
    currency: "USD",
    minConfidence: "medium",
    converts: { "$129.00": "USD:129" }
  },
  {
    name: "English page on plain .co leaves $ unguessed",
    lang: "en",
    hostname: "www.example.co",
    bodyText: "Cart $59.95 $129.00 $8.50",
    notCurrency: "COP",
    inert: ["$129.00"]
  },
  {
    name: "Mexican shop on plain .co keeps Mexican pesos",
    lang: "es-MX",
    hostname: "www.example.co",
    bodyText: "Carrito $1,299.00 $129.00 $85.00",
    currency: "MXN",
    minConfidence: "medium",
    converts: { "$1,299.00": "MXN:1299" }
  },
  {
    name: "Mexican shop pricing in plain $",
    lang: "es-MX",
    hostname: "www.example.com.mx",
    bodyText: "Carrito $1,299.00 $129.00 $85.00",
    currency: "MXN",
    minConfidence: "medium",
    converts: { "$1,299.00": "MXN:1299", "CL$ 9.990": "CLP:9990", "COL$ 49.900": "COP:49900" }
  },
  {
    name: "Spanish page with plain $ and nothing else to go on",
    lang: "es",
    hostname: "www.example.com",
    bodyText: "Zapatillas $39.990 Polera $9.990 Talla S/36 S/38",
    inert: ["$39.990", "S/36"],
    converts: { "COP 100.000": "COP:100000", "10.000 CLP": "CLP:10000" }
  },
  {
    name: "Peruvian product page with only its domain and one S/ price",
    lang: "es",
    hostname: "www.example.pe",
    bodyText: "Polo de algodón S/ 49.90 Agregar a la bolsa",
    currency: "PEN",
    minConfidence: "medium",
    converts: {
      "S/ 49.90": "PEN:49.9", "S/. 1,299.00": "PEN:1299", "S/.50": "PEN:50", "PEN 50": "PEN:50"
    },
    inert: ["$129.00", "Gel pen 4.99"]
  },
  {
    // CLP is also a printer range and an EU regulation, COP and PEN are words.
    name: "Product words are not Chilean, Colombian or Peruvian prices",
    lang: "de",
    hostname: "www.example.de",
    bodyText: "CLP 1272/2008 CLP 320 Toner CLP COP PEN PEN 12 Stück 4,99 €",
    currency: "EUR",
    minConfidence: "medium",
    converts: { "Gel Pen 4,99 €": "EUR:4.99", "PEN 4,99 €": "EUR:4.99" },
    inert: ["Samsung CLP 320", "Yamaha CLP-745", "CLP 1272/2008", "Beverly Hills Cop 2", "PEN 1,299"]
  },
  {
    name: "US shop pricing in plain $",
    lang: "en-US",
    hostname: "www.example.com",
    bodyText: "Cart $59.95 $129.00 $8.50 Free shipping",
    currency: "USD",
    minConfidence: "medium",
    converts: { "$129.00": "USD:129" }
  },
  {
    // "$" alone names no country, so it must not pick one of the dollars.
    name: "Page with plain $ and nothing else to go on",
    lang: "en",
    hostname: "www.example.com",
    bodyText: "Cart $59.95 $129.00 $8.50",
    inert: ["$129.00"]
  },
  {
    // Croatia adopted the euro in 2023. Its domain and language were missing from
    // the euro lists, so one price left the page at low confidence.
    name: "Croatian product page with a single euro price",
    lang: "hr-HR",
    hostname: "www.example.hr",
    bodyText: "Košarica Cijena 129,99 € Dodaj u košaricu",
    currency: "EUR",
    minConfidence: "medium"
  },
  {
    // Bulgaria has used the euro since 2026-01-01.
    name: "Bulgarian product page with a single euro price",
    lang: "bg",
    hostname: "www.example.bg",
    bodyText: "Количка Цена 59,90 € Добави",
    currency: "EUR",
    minConfidence: "medium"
  },
  {
    // innerText applies text-transform, so a capitalised "Try it free" reads "TRY".
    name: "English page with capitalised TRY buttons",
    lang: "en",
    hostname: "www.example.com",
    bodyText: "TRY IT FREE Plans from $19.99 TRY NOW Compare plans TRY PRO",
    notCurrency: "TRY"
  },
  {
    name: "Electronics page naming AMD processors",
    lang: "en",
    hostname: "www.example.com",
    bodyText: "AMD Ryzen 7 laptop $899.00 AMD Radeon graphics AMD Ryzen 9 desktop",
    notCurrency: "AMD"
  },
  {
    // Once the page language names the lira, the code corroborates it.
    name: "Turkish page writing the lira as a code",
    lang: "tr",
    hostname: "www.example.com",
    bodyText: "Price 1.250,00 TRY Shipping 79,90 TRY Total 1.329,90 TRY",
    currency: "TRY",
    minConfidence: "medium"
  },
  {
    // Both the domain and the language name a dollar, so "$" corroborates neither.
    name: "New Zealand domain with a US page language",
    lang: "en-US",
    hostname: "www.example.co.nz",
    bodyText: "Cart $59.95 $129.00 $8.50",
    inert: ["$129.00"]
  },
  {
    // eBay's search results name no currency: lang="en", a .com and bare "$" prices.
    name: "eBay US search results",
    lang: "en",
    hostname: "www.ebay.com",
    bodyText: "Under $310.00 $310.00 to $390.00 Over $390.00 iPhone 15 $289.99 to $419.99 From $275.49",
    currency: "USD",
    minConfidence: "medium",
    converts: { "From $275.49": "USD:275.49" }
  },
  {
    // A listing priced in another currency keeps its own code.
    name: "eBay US listing priced in pounds",
    lang: "en",
    hostname: "ebay.com",
    bodyText: "Vintage watch GBP 120.00 Leather strap $25.00 Watch box $15.00",
    currency: "USD",
    minConfidence: "medium",
    converts: { "GBP 120.00": "GBP:120", "$25.00": "USD:25" }
  },
  {
    // Only ebay.com: another .com with the same page still names no currency.
    name: "Unknown .com search results",
    lang: "en",
    hostname: "www.example.com",
    bodyText: "Under $310.00 $310.00 to $390.00 Over $390.00 iPhone 15 $289.99 to $419.99 From $275.49",
    inert: ["From $275.49"]
  },
  {
    name: "eBay UK keeps its own currency",
    lang: "en-GB",
    hostname: "www.ebay.co.uk",
    bodyText: "Vintage watch £120.00 Leather strap £25.00 Watch box £15.00",
    currency: "GBP",
    minConfidence: "medium"
  },
  // Chinese shops, from the 2026-12-16 sweep of fifteen of them. NetEase Yanxuan,
  // Dangdang and 1688 set no lang; Vmall and Pinduoduo set zh-Hans.
  {
    name: "Chinese shop with no lang, Simplified text and ¥ prices (NetEase Yanxuan)",
    lang: "",
    hostname: "www.example.com",
    bodyText: "网易严选 新品首发 人气推荐 ¥29.9 ¥49.9 限时购 满99减10 ¥20.9 加入购物车 9.9元包邮 爆款直降",
    currency: "CNY",
    minConfidence: "medium",
    converts: {
      "¥29.9": "CNY:29.9", "￥ 1,299": "CNY:1299", "9.9元": "CNY:9.9", "1.5万元": "CNY:15000",
      "¥99起": "CNY:99", "到手价¥199": "CNY:199"
    },
    // "¥1.5万" is 15,000 yuan, never 1.5; the count unit is only read before 元.
    inert: ["¥1.5万", "iPhone15元"]
  },
  {
    name: "zh-Hans names the yuan (Huawei Vmall, Pinduoduo)",
    lang: "zh-Hans",
    hostname: "www.example.com",
    bodyText: "现价¥4299 ¥399 ¥14999",
    currency: "CNY",
    minConfidence: "medium",
    converts: { "现价¥4299": "CNY:4299", "立减5元": "CNY:5" }
  },
  {
    name: "Japanese shop with no lang keeps ¥ unresolved, even with kanji such as 会 and 国",
    lang: "",
    hostname: "www.example.com",
    bodyText: "会員登録 国内送料無料 ¥1,280 カートに入れる ¥3,980 ポイント10倍 お気に入り 新着アイテム 万能バッグ",
    notCurrency: "CNY",
    inert: ["1,990元"]
  },
  {
    name: "Taiwanese shop in Traditional Chinese does not read 元 as yuan",
    lang: "",
    hostname: "www.example.com",
    bodyText: "會員專區 購物車 優惠價 1,990元 限時搶購 滿千送百 運費說明 這個價格 們 為 國 買 價",
    notCurrency: "CNY",
    inert: ["1,990元"]
  },
  {
    name: "1688 serves foreign visitors an English page that still prices in yuan",
    lang: "",
    hostname: "detail.1688.com",
    bodyText: "Find Goods Hot selling women's bag ¥ 9 ¥ 7 ¥ 103.95 ¥ 300 Wholesale price",
    currency: "CNY",
    minConfidence: "high",
    converts: { "¥ 103.95": "CNY:103.95" }
  },
  {
    name: "Apple's Chinese store writes RMB before the amount",
    lang: "zh-CN",
    hostname: "www.apple.com.cn",
    bodyText: "购买 iPhone RMB 15,999 起 或 RMB 667/月 (24 期) 起 RMB 9999 起",
    currency: "CNY",
    minConfidence: "medium",
    converts: { "RMB 15,999": "CNY:15999", "RMB 9999 起": "CNY:9999", "1,299 RMB": "CNY:1299" },
    inert: ["RMBS 100"]
  },
  {
    name: "A hostname that only contains jd.com does not imply yuan",
    lang: "en",
    hostname: "jd.com.example.org",
    bodyText: "Price ¥1,280",
    notCurrency: "CNY",
    inert: ["¥1,280"]
  },
  // Taiwanese shops, from the 2026-12-17 detection audit. PChome, momo, books.com.tw,
  // Ruten and Tsannkuen print "$" and 元 for NT dollars and converted nothing.
  {
    name: "Taiwanese shop with $ and 元 prices (PChome, momo, books.com.tw)",
    lang: "zh-TW",
    hostname: "24h.pchome.com.tw",
    bodyText: "限時瘋搶 $8,222 $9,999 $8,690 熱銷排行 優惠價: 79 折, 395 元",
    currency: "TWD",
    minConfidence: "medium",
    converts: {
      "$8,222": "TWD:8222", "$ 1,990": "TWD:1990", "售價：$990": "TWD:990", "395 元": "TWD:395",
      "1,290元": "TWD:1290", "NT$1,290": "TWD:1290", "NTD 1,290": "TWD:1290", "NTD$1,290": "TWD:1290",
      "新台幣1,290": "TWD:1290", "台幣 1,290": "TWD:1290", "TWD 1,290": "TWD:1290"
    },
    inert: ["79 折"]
  },
  {
    // zh-Hant names no region, so the domain and the "$" prices decide.
    name: "Taiwanese marketplace in zh-Hant (Ruten)",
    lang: "zh-Hant",
    hostname: "www.ruten.com.tw",
    bodyText: "熱門商品 $2,700 $5,270 $399 運費",
    currency: "TWD",
    minConfidence: "medium",
    converts: { "$2,700": "TWD:2700" }
  },
  {
    name: "Taiwanese electronics chain on .com with no lang (Tsannkuen)",
    lang: "",
    hostname: "www.tk3c.com",
    bodyText: "燦坤快3網路旗艦店 $3990 $2688 $20900 $18810",
    currency: "TWD",
    minConfidence: "medium",
    converts: { "$3990": "TWD:3990" }
  },
  {
    name: "Hong Kong shop keeps $ as Hong Kong dollars",
    lang: "zh-HK",
    hostname: "www.example.com",
    bodyText: "會員價 $1,290 $990 $2,490",
    currency: "HKD",
    minConfidence: "medium",
    converts: { "$1,290": "HKD:1290" },
    inert: ["1,290元"]
  },
  {
    // "PHP 8.4" made php.net a peso page; even the year in "19 Nov 2026" converted.
    name: "PHP documentation is not priced in Philippine pesos",
    lang: "en",
    hostname: "www.php.net",
    bodyText: "PHP 8.4.28 Released! 19 Nov 2026 All PHP 8.4 users are encouraged to upgrade. " +
      "PHP 8.3.37 Released! All PHP 8.3 users PHP 8.2 users",
    notCurrency: "PHP",
    inert: ["All PHP 8.4 users", "PHP 7.4"]
  },
  {
    name: "Philippine shop writing the peso as PHP and Php",
    lang: "en-PH",
    hostname: "www.example.com.ph",
    bodyText: "Sale ₱1,299 PHP 499 Php 2,499",
    currency: "PHP",
    minConfidence: "medium",
    converts: { "PHP 499": "PHP:499", "Php 1,299": "PHP:1299", "₱1,299": "PHP:1299" }
  },
  {
    // A grouped amount is a price even where nothing else names the peso.
    name: "PHP with a grouped amount on an unknown page",
    lang: "en",
    hostname: "www.example.com",
    bodyText: "Deals of the day",
    converts: { "PHP 1,299": "PHP:1299" },
    inert: ["PHP 499"]
  },
  {
    // Moldova writes Romanian but prices in Moldovan lei, which Twinprice does not know.
    name: "Moldovan page in Romanian is not priced in Romanian lei",
    lang: "ro-MD",
    hostname: "www.example.md",
    bodyText: "Telefoane 1 290 lei 999 lei 4 599 lei",
    notCurrency: "RON",
    inert: ["1 290 lei"]
  },
  {
    name: "Croatian page language still names the euro",
    lang: "hr-HR",
    hostname: "www.example.com",
    bodyText: "Košarica 59,90 € 29,90 €",
    currency: "EUR",
    minConfidence: "medium"
  }
];

for (const testCase of DETECTION_CASES) {
  const pageDetector = detectorForPage(testCase);
  const detection = pageDetector.getPageCurrencyDetection();

  if (testCase.currency) {
    assert.equal(
      detection.currency,
      testCase.currency,
      `${testCase.name}: expected ${testCase.currency}, got ${detection.currency}`
    );
    assert.ok(
      CONFIDENCE_RANK[detection.confidence] >= CONFIDENCE_RANK[testCase.minConfidence],
      `${testCase.name}: confidence ${detection.confidence} is below ${testCase.minConfidence}`
    );
  }
  if (testCase.notCurrency) {
    assert.notEqual(
      detection.currency,
      testCase.notCurrency,
      `${testCase.name}: must not be read as ${testCase.notCurrency}`
    );
  }
  for (const [text, expected] of Object.entries(testCase.converts || {})) {
    assert.equal(
      pageDetector.findCurrencyMatches(text)
        .map((match) => `${match.currency}:${match.amount}`)
        .join(),
      expected,
      `${testCase.name}: ${text} must convert`
    );
  }
  for (const text of testCase.inert || []) {
    assert.equal(
      pageDetector.findCurrencyMatches(text).length,
      0,
      `${testCase.name}: ${text} must not be treated as money`
    );
  }
}

// A source currency chosen by hand reads its shared "$" too, but still not the "$"
// inside another dollar's own symbol.
{
  const read = (text) => detector.findCurrencyMatches(text, { forcedCurrency: "NZD" })
    .map((match) => `${match.currency}:${match.amount}`)
    .join();
  assert.equal(read("Now $497.00"), "NZD:497");
  assert.equal(read("NZ$497.00"), "NZD:497");
  assert.equal(read("US$497.00"), "", "US$ is not a New Zealand dollar");
  assert.equal(read("A$497.00"), "", "A$ is not a New Zealand dollar");
}

// The same for Chile, Colombia and Peru, on a page that says nothing.
{
  const read = (text, forcedCurrency) => detector.findCurrencyMatches(text, { forcedCurrency })
    .map((match) => `${match.currency}:${match.amount}`)
    .join();
  for (const currency of ["CLP", "COP"]) {
    for (const [text, amount] of [
      ["$10.000", 10000],
      ["$ 100.000", 100000],
      ["$1.299.990", 1299990],
      [`${currency} 100.000`, 100000],
      [`100.000 ${currency}`, 100000],
      [`${currency}$ 10.000`, 10000],
      ["$10.000,50", 10000.5],
      ["15 $ 10.000", 10000],
      ["10.000 $", 10000]
    ]) assert.equal(read(text, currency), `${currency}:${amount}`, `${currency}: ${text}`);
    for (const text of ["US$ 50", "MX$ 50", "AR$ 90.000", currency === "CLP" ? "COL$ 5.000" : "CL$ 5.000"]) {
      assert.equal(read(text, currency), "", `${currency}: ${text}`);
    }
  }
  for (const [text, amount] of [
    ["S/ 50.00", 50],
    ["S/50", 50],
    ["S/. 50.00", 50],
    ["S/.50", 50],
    ["S/ 1,299.90", 1299.9],
    ["PEN 50", 50],
    ["Pack x 2 S/ 50.00", 50]
  ]) assert.equal(read(text, "PEN"), `PEN:${amount}`, text);
  for (const text of ["XS/50", "S/M", "$ 50.00"]) assert.equal(read(text, "PEN"), "", text);
}

// A price already in the target currency is dropped from conversion, but a selection can
// still ask for it, so the UI can say "already in EUR" instead of staying silent.
{
  const euroPrice = element("price", "€89.00");
  const toEuro = { fromCurrency: "AUTO", toCurrency: "EUR" };
  assert.equal(
    detector.findMatchesForContext("€89.00", euroPrice, toEuro, { selection: true }).length,
    0,
    "a selected price in the target currency has nothing to convert"
  );
  const kept = detector.findMatchesForContext("€89.00", euroPrice, toEuro, {
    selection: true,
    keepTarget: true
  });
  assert.equal(kept.length, 1, "keepTarget must report the price in the target currency");
  assert.equal(kept[0].currency, "EUR");
  assert.equal(
    detector.findMatchesForContext("€89.00", euroPrice, { fromCurrency: "AUTO", toCurrency: "USD" }, {
      selection: true,
      keepTarget: true
    }).length,
    1,
    "keepTarget must not change prices that already convert"
  );
}

// Korean shops write won as 원 after the amount, count large amounts in ten-thousands
// (만) and hundred-millions (억), and attach particles such as 부터 ("from") straight
// to the currency. Japanese does the same with 円, 万 and から.
{
  const read = (text) => JSON.parse(JSON.stringify(detector.findCurrencyMatches(text)
    .map(({ raw, amount, currency }) => [raw, amount, currency])));
  assert.deepEqual(read("월 58,000원"), [["58,000원", 58000, "KRW"]]);
  assert.deepEqual(read("290만원"), [["290만원", 2900000, "KRW"]]);
  assert.deepEqual(read("1.5만 원"), [["1.5만 원", 15000, "KRW"]]);
  assert.deepEqual(read("3억원"), [["3억원", 300000000, "KRW"]]);
  assert.deepEqual(read("월 6,000원부터"), [["6,000원", 6000, "KRW"]]);
  assert.deepEqual(read("가격 12,000원입니다"), [["12,000원", 12000, "KRW"]]);
  assert.deepEqual(read("1,000円から"), [["1,000円", 1000, "JPY"]]);
  assert.deepEqual(read("1万円"), [["1万円", 10000, "JPY"]]);
  assert.deepEqual(read("건강 습관 3원칙"), [], "원칙 is a word, not won");
  assert.deepEqual(read("2원리"), [], "원리 is a word, not won");
  assert.deepEqual(read("5 Rpm"), [], "a Latin symbol still may not run on into a word");
  assert.deepEqual(read("5원3"), [], "a digit may not follow the currency");
}

// Amounts written with a word for their size. Read without it, "$1.5 million" was
// $1.50 and a car at "₹ 6.49 lakh" cost six rupees.
{
  const read = (text, currency, options = { pageDetection: { currency, confidence: "high" } }) =>
    JSON.parse(JSON.stringify(detector.findCurrencyMatches(text, options)
      .map(({ raw, amount, currency: found }) => [raw.trim(), amount, found])));
  for (const [currency, text, prices] of [
    ["USD", "$1.5 million", [["$1.5 million", 1500000]]],
    ["USD", "$1.2 billion", [["$1.2 billion", 1200000000]]],
    ["USD", "US$3 trillion", [["US$3 trillion", 3000000000000]]],
    ["USD", "$4.5 mln", [["$4.5 mln", 4500000]]],
    // The near end of a range takes the far end's size word.
    ["USD", "$1.2 - 1.5 million", [["$1.2", 1200000], ["1.5 million", 1500000]]],
    ["USD", "$1.2 - $1.5 million", [["$1.2", 1200000], ["$1.5 million", 1500000]]],
    ["USD", "$99 - $149", [["$99", 99], ["$149", 149]]],
    ["INR", "₹ 6.49 Lakh", [["₹ 6.49 Lakh", 649000]]],
    ["INR", "₹ 6.49 - 9.64 Lakh", [["₹ 6.49", 649000], ["9.64 Lakh", 964000]]],
    ["INR", "₹1.2 Cr", [["₹1.2 Cr", 12000000]]],
    ["INR", "INR 1.5 crore", [["INR 1.5 crore", 15000000]]],
    ["INR", "₹ 2 करोड़", [["₹ 2 करोड़", 20000000]]],
    ["EUR", "€ 1,5 Mio.", [["€ 1,5 Mio.", 1500000]]],
    ["EUR", "1,5 Mio. €", [["1,5 Mio. €", 1500000]]],
    ["EUR", "2 Mrd. €", [["2 Mrd. €", 2000000000]]],
    ["EUR", "3,5 Tsd. €", [["3,5 Tsd. €", 3500]]],
    ["BRL", "R$ 15 mil", [["R$ 15 mil", 15000]]],
    ["BRL", "R$ 2 bilhões", [["R$ 2 bilhões", 2000000000]]],
    ["CZK", "5 mil. Kč", [["5 mil. Kč", 5000000]]],
    ["IDR", "Rp 2 juta", [["Rp 2 juta", 2000000]]],
    ["IDR", "Rp 150 rb", [["Rp 150 rb", 150000]]],
    ["PLN", "5 tys. zł", [["5 tys. zł", 5000]]],
    ["TRY", "5 bin TL", [["5 bin TL", 5000]]],
    // "mil" is a thousand in Spanish and a million in Czech: a dollar or euro amount
    // with it is dropped rather than guessed.
    ["USD", "$5 mil", []],
    ["EUR", "€ 15 mil", []],
    // A bank statement's "CR" is a credit and "bin" is a word outside Turkish.
    ["USD", "$500.00 CR", [["$500.00", 500]]],
    ["USD", "$25 bin", [["$25", 25]]],
    // Touching words are still left alone, not misread.
    ["USD", "$2.3M", []]
  ]) assert.deepEqual(read(text, currency), prices.map(([raw, amount]) => [raw, amount, currency]), text);

  assert.deepEqual(
    read("6.49 lakh", "INR", { forcedCurrency: "INR", allowBare: true }),
    [["6.49 lakh", 649000, "INR"]],
    "a bare amount takes its size word too"
  );

  // A measurement unit after the number makes it a measurement: GSMArena lists every
  // phone's specific absorption rate as "SAR 1.26 W/kg".
  assert.deepEqual(read("SAR 1.26 W/kg (head) 0.64 W/kg (body)", "EUR"), []);
  assert.deepEqual(read("SHOWER GEL 500 ml", "EUR"), []);
  assert.deepEqual(read("R 50 cm", "ZAR"), []);
  assert.deepEqual(read("SAR 1,299", "EUR"), [["SAR 1,299", 1299, "SAR"]]);
}

// Danish shops write "kr. 99", with the abbreviation's dot before the amount. The same
// dot can end a sentence, and then the next number is not a price.
for (const currency of ["DKK", "NOK", "SEK"]) {
  for (const [mode, options] of [
    ["known", { pageDetection: { currency, confidence: "high" } }],
    ["forced", { forcedCurrency: currency }]
  ]) {
    const read = (text) => JSON.parse(JSON.stringify(detector.findCurrencyMatches(text, options)
      .map(({ raw, amount, currency: found }) => [raw.trim(), amount, found])));
    const expectPrices = (text, prices) => assert.deepEqual(
      read(text),
      prices.map(([raw, amount]) => [raw, amount, currency]),
      `${mode} ${currency}: ${text}`
    );

    for (const [text, amount] of [
      ["kr. 1.299,00", 1299],
      ["kr.1.299,00", 1299],
      ["kr. 1.299", 1299],
      ["kr. 99", 99],
      ["kr.99", 99],
      ["kr. 99", 99],
      ["Kr. 99,50", 99.5],
      ["kr. 99,-", 99],
      ["-kr. 99", -99],
      ["kr 1.299,00", 1299],
      ["kr 99", 99]
    ]) expectPrices(text, [[text, amount]]);

    // A dot after the symbol that follows an amount stays outside the price.
    expectPrices("1.299,00 kr.", [["1.299,00 kr", 1299]]);
    expectPrices("1.299 kr.", [["1.299 kr", 1299]]);
    expectPrices("1.299,00 kr. 999,00 kr.", [["1.299,00 kr", 1299], ["999,00 kr", 999]]);
    expectPrices("Før kr. 1.299,00 Nu kr. 999,00", [["kr. 1.299,00", 1299], ["kr. 999,00", 999]]);
    expectPrices("Fra kr. 99 inkl. moms", [["kr. 99", 99]]);

    expectPrices("Fragt 29 kr. 3 stk på lager", [["29 kr", 29]]);
    expectPrices("Fragt 29,- kr. 3 stk på lager", [["29,- kr", 29]]);
    expectPrices("149 kr.5", [["149 kr", 149]]);
    // "mio." sizes the amount, and its "kr." still ends it: the 3 is not a price.
    expectPrices("Omsætning 2 mio. kr. 3 ejere", [["2 mio. kr", 2000000]]);
    for (const text of [
      "Fragt 99-149 kr. 3 stk på lager",
      "Fragt 99-149,- kr. 3 stk på lager",
      "Alle priser er i kr. 2 stk på lager",
      "Spar mange kr. 30 dages returret",
      "kr. 3. december",
      "skr. 99"
    ]) expectPrices(text, []);
  }
}
for (const pageDetection of [
  { currency: null, confidence: "low" },
  { currency: "EUR", confidence: "high" },
  { currency: "DKK", confidence: "low" }
]) {
  assert.equal(
    detector.findCurrencyMatches("kr. 99", { pageDetection }).length,
    0,
    "kr. names no currency by itself"
  );
}

// "<b>29</b> kr. 3 stk": the text node alone reads as "kr. 3".
{
  const kroner = { fromCurrency: "DKK", toCurrency: "USD" };
  const read = (previousText, text) => {
    const parent = element("", `${previousText}${text}`);
    parent.childNodes = [{ nodeValue: text, previousSibling: { textContent: previousText } }];
    return detector.findMatchesForContext(text, parent, kroner).map((match) => match.amount).join();
  };
  assert.equal(read("29", " kr. 3 stk"), "", "the amount before it owns the kr.");
  assert.equal(read("1.299,00", " kr. 3 stk"), "");
  assert.equal(read("Nu", " kr. 99"), "99", "a label before it is not an amount");
  assert.equal(read("kr. 149", " kr. 99"), "99", "nor is a price with its own kr.");
}

console.log("detector tests passed");
