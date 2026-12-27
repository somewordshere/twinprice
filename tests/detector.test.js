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
      "S/ 49.90": "PEN:49.9", "S/. 1,299.00": "PEN:1299", "S/.50": "PEN:50", "PEN 50": "PEN:50",
      // The sol is never written "$": a "$" price on a page in soles is in US dollars.
      "$129.00": "USD:129"
    },
    inert: ["Gel pen 4.99"]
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
    // Templates write "en-US" everywhere: the country's domain names the dollar.
    name: "New Zealand domain with a US page language",
    lang: "en-US",
    hostname: "www.example.co.nz",
    bodyText: "Cart $59.95 $129.00 $8.50",
    currency: "NZD",
    minConfidence: "medium",
    converts: { "$129.00": "NZD:129" }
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
      // A unit straight after an amount with a sign before it sizes it too.
      "¥1.5万": "CNY:15000", "¥5亿": "CNY:500000000",
      "¥99起": "CNY:99", "到手价¥199": "CNY:199"
    },
    inert: ["iPhone15元"]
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
    // Moldova writes Romanian but prices in Moldovan lei, about a quarter of a
    // Romanian leu each. Twinprice does not read Moldovan lei, so they stay as written.
    name: "Moldovan page in Romanian is not read as Romanian lei",
    lang: "ro-MD",
    hostname: "www.example.md",
    bodyText: "Telefoane 1 290 lei 999 lei 4 599 lei",
    notCurrency: "RON",
    inert: ["1 290 lei"]
  },
  {
    // The same in Romanian with no region: the .md domain outranks the language.
    name: "Moldovan page with lang=\"ro\" is not read as Romanian lei",
    lang: "ro",
    hostname: "www.example.md",
    bodyText: "Telefoane 1 290 lei 999 lei 4 599 lei",
    notCurrency: "RON",
    inert: ["1 290 lei"]
  },
  {
    // Belarus writes its roubles as Russia does, often under lang="ru".
    name: "Belarusian page in Russian is not read as Russian roubles",
    lang: "ru",
    hostname: "www.21vek.by",
    bodyText: "Холодильник 1 299,00 р. Чайник 89,90 руб.",
    notCurrency: "RUB",
    inert: ["1 299,00 р.", "89,90 руб."]
  },
  {
    // A Russian page on a domain of no other country is still in roubles.
    name: "Russian page on a .com is priced in roubles",
    lang: "ru",
    hostname: "www.example.com",
    bodyText: "Холодильник 41 299 руб. Чайник 2 890 руб.",
    currency: "RUB",
    minConfidence: "medium",
    converts: { "41 299 руб.": "RUB:41299" }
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
    // Size letters written straight after an amount with a symbol.
    ["USD", "$2.3M", [["$2.3M", 2300000]]],
    ["USD", "$50K salary", [["$50K", 50000]]],
    ["USD", "$1.2bn", [["$1.2bn", 1200000000]]],
    ["GBP", "£5m deal", [["£5m", 5000000]]],
    ["INR", "₹5L", [["₹5L", 500000]]],
    ["INR", "₹2Cr", [["₹2Cr", 20000000]]],
    ["IDR", "Rp150rb", [["Rp150rb", 150000]]],
    ["IDR", "Rp1,5jt", [["Rp1,5jt", 1500000]]],
    // Other letters touching the number leave it alone, and so do size letters a
    // currency does not use.
    ["USD", "$5Mbps", []],
    ["USD", "$5L", []],
    ["EUR", "€5m²", []]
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
    // A range takes its one "kr." for both ends, and that "kr." still ends it.
    expectPrices("Fragt 99-149 kr. 3 stk på lager", [["99", 99], ["149 kr", 149]]);
    expectPrices("Fragt 99-149,- kr. 3 stk på lager", [["99", 99], ["149,- kr", 149]]);
    for (const text of [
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

// Audit 2026-12-17: pages in currencies Twinprice did not know, and local
// spellings of ones it did. Each row is a page as its shop writes it.
function detectorForDocument({ lang = "", hostname, pathname = "/", bodyText = "", metas = [], scripts = [], jsonLd = [] }) {
  const pageContext = vm.createContext({
    console,
    URL,
    document: {
      body: { innerText: bodyText },
      documentElement: { innerHTML: "", lang },
      querySelectorAll(selector) {
        if (selector === "script:not([type='application/ld+json'])") {
          return scripts.map((textContent) => ({ textContent }));
        }
        if (selector === "script[type='application/ld+json']") {
          return jsonLd.map((data) => ({ textContent: JSON.stringify(data) }));
        }
        return metas
          .filter((meta) => selector.split(",").includes(meta.selector))
          .map((meta) => ({
            getAttribute: (name) => (meta.attributes ? meta.attributes[name] ?? null : name === "content" ? meta.content : null),
            textContent: ""
          }));
      },
      querySelector(selector) {
        const meta = metas.find((candidate) => candidate.selector === selector);
        return meta ? { getAttribute: (name) => (name === "content" ? meta.content : null) } : null;
      }
    },
    window: { location: { hostname, href: `https://${hostname}${pathname}`, pathname } }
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

{
  const readAll = (pageDetector, text) => pageDetector.findCurrencyMatches(text)
    .map((match) => `${match.raw.trim()}=${match.currency}:${match.amount}`)
    .join(" | ");
  for (const [name, page, currency, converts] of [
    ["Russia", { lang: "ru-RU", hostname: "www.mvideo.ru", bodyText: "Смартфон 89 999 ₽ Наушники 4 999 ₽" }, "RUB",
      { "89 999 ₽": "89 999 ₽=RUB:89999", "1 299 руб.": "1 299 руб=RUB:1299", "от 999 р.": "999 р.=RUB:999", "Один дин": "" }],
    ["Dominican Republic", { lang: "es-DO", hostname: "www.plazalama.com.do", bodyText: "Arroz RD$ 125.00 Aceite RD$ 389.00" }, "DOP",
      { "RD$ 125.00": "RD$ 125.00=DOP:125", "$ 95.00": "$ 95.00=DOP:95" }],
    ["Senegal", { lang: "fr-SN", hostname: "www.example.sn", bodyText: "Téléphone 89 900 FCFA Écouteurs 9 900 FCFA" }, "XOF",
      { "9 900 F CFA": "9 900 F CFA=XOF:9900" }],
    ["Ivory Coast", { lang: "fr", hostname: "www.jumia.ci", bodyText: "Téléphone 89 900 FCFA Écouteurs 9 900 FCFA" }, "XOF", {}],
    ["Cameroon", { lang: "fr-CM", hostname: "www.example.cm", bodyText: "Téléphone 89 900 FCFA Écouteurs 9 900 FCFA" }, "XAF",
      { "89 900 FCFA": "89 900 FCFA=XAF:89900" }],
    ["Algeria", { lang: "fr-DZ", hostname: "www.example.dz", bodyText: "Téléphone 45 000 DA Écouteurs 2 500 DA" }, "DZD",
      { "45 000 DA": "45 000 DA=DZD:45000" }],
    // Local spellings of currencies Twinprice already knew.
    ["India", { lang: "en-IN", hostname: "www.cardekho.com", bodyText: "Swift Rs. 6.49 Lakh Baleno Rs. 6.66 Lakh" }, "INR",
      { "Rs. 6.49 Lakh": "Rs. 6.49 Lakh=INR:649000", "Rs.1,299/-": "Rs.1,299=INR:1299" }],
    ["Egypt", { lang: "en-EG", hostname: "www.example.com.eg", bodyText: "Phone LE 12,999 Earbuds 1,299 L.E." }, "EGP",
      { "LE 12,999": "LE 12,999=EGP:12999", "1,299 L.E.": "1,299 L.E.=EGP:1299" }],
    ["Egypt in Arabic", { lang: "ar-EG", hostname: "www.example.com.eg", bodyText: "هاتف 12,999 جنيه سماعات 1,299 جنيه" }, "EGP", {}],
    ["Bangladesh", { lang: "en-BD", hostname: "www.example.com.bd", bodyText: "Phone Tk 24,999 Earbuds Tk. 1,999" }, "BDT",
      { "Tk. 1,999": "Tk. 1,999=BDT:1999" }],
    ["Kazakhstan", { lang: "ru-KZ", hostname: "kaspi.kz", bodyText: "Смартфон 189 990 тг Наушники 19 990 тг" }, "KZT",
      { "189 990 тг": "189 990 тг=KZT:189990" }],
    ["Nigeria", { lang: "en-NG", hostname: "www.jumia.com.ng", bodyText: "Phone N129,900 Earbuds N12,900.00" }, "NGN",
      { "N129,900": "N129,900=NGN:129900", "N12,900.00": "N12,900.00=NGN:12900", "N95": "" }],
    ["Israel", { lang: "en-IL", hostname: "www.ksp.co.il", bodyText: "Phone NIS 2,990 Earbuds 299 NIS Cable ₪49" }, "ILS",
      { "NIS 2,990": "NIS 2,990=ILS:2990" }],
    ["Israel in Hebrew", { lang: "he-IL", hostname: "www.example.co.il", bodyText: "טלפון 2,990 ש\"ח אוזניות 299 ש״ח" }, "ILS",
      { "49 שקלים": "49 שקלים=ILS:49" }],
    ["Kenya", { lang: "en-KE", hostname: "www.jumia.co.ke", bodyText: "Phone Kshs 24,999 Earbuds KSh 1,999" }, "KES",
      { "Kshs. 1,999": "Kshs. 1,999=KES:1999" }],
    ["Vietnam", { lang: "vi-VN", hostname: "tiki.vn", bodyText: "Điện thoại 4.990.000đ Tai nghe 199.000 đ" }, "VND",
      { "4.990.000đ": "4.990.000đ=VND:4990000", "99.000 VNĐ": "99.000 VNĐ=VND:99000", "199.000 đồng": "199.000 đồng=VND:199000" }],
    ["Thailand", { lang: "th-TH", hostname: "www.example.co.th", bodyText: "โทรศัพท์ 12,990 บาท หูฟัง 1,290 บาท" }, "THB",
      { "12,990 บาท": "12,990 บาท=THB:12990", "1,290.-": "1,290.-=THB:1290" }],
    ["Germany, Euro written out", { lang: "de-DE", hostname: "www.example.de", bodyText: "Preis 29,99 Euro Versand 4,95 Euro" }, "EUR",
      { "29,99 Euro": "29,99 Euro=EUR:29.99", "Euro 2024": "", "2€99": "2€99=EUR:2.99" }],
    ["eBay", { lang: "en-US", hostname: "www.ebay.com", bodyText: "Item US $29.99 Shipping US $12.00" }, "USD",
      { "US $29.99": "US $29.99=USD:29.99", "C $12.00": "C $12.00=CAD:12", "AU $40.00": "AU $40.00=AUD:40" }],
    ["Argentina, dollars", { lang: "es-AR", hostname: "www.example.com.ar", bodyText: "Auto U$S 25.000 Moto $ 1.500.000" }, "ARS",
      { "U$S 25.000": "U$S 25.000=USD:25000" }],
    ["Emirates", { lang: "en-AE", hostname: "www.example.ae", bodyText: "Phone Dhs 2,999 Earbuds AED 299" }, "AED",
      { "Dhs. 299": "Dhs. 299=AED:299" }],
    ["Saudi Arabia", { lang: "ar-SA", hostname: "www.example.sa", bodyText: "هاتف \u20c1 2,999 سماعات 299 ريال" }, "SAR",
      { "\u20c1 2,999": "\u20c1 2,999=SAR:2999", "299 ريال": "299 ريال=SAR:299" }],
    ["Sweden", { lang: "sv-SE", hostname: "www.example.se", bodyText: "Tv 4 990 kr Hörlurar 1 390:- Kabel 99:-" }, "SEK",
      { "1 390:-": "1 390:-=SEK:1390", "2 990,-": "2 990,-=SEK:2990" }],
    ["Norway", { lang: "nb-NO", hostname: "www.elkjop.no", bodyText: "TV 9 990,- Hodetelefoner 1 490,- kr 99" }, "NOK",
      { "9 990,-": "9 990,-=NOK:9990", "Kl. 10.-12.": "" }],
    ["Switzerland", { lang: "de-CH", hostname: "www.digitec.ch", bodyText: "Fernseher CHF 999.- Kopfhörer 29.-" }, "CHF",
      { "29.-": "29.-=CHF:29", "CHF 999.-": "CHF 999.-=CHF:999" }],
    ["United States, cents", { lang: "en-US", hostname: "www.example.com", bodyText: "Gum 99¢ Soda $1.25 Chips $2.49" }, "USD",
      { "99¢": "99¢=USD:0.99", "only 50 ¢": "50 ¢=USD:0.5" }],
    ["Britain, pence", { lang: "en-GB", hostname: "www.tesco.com", bodyText: "Milk £1.45 Bread £1.10 Eggs £2.20" }, "GBP",
      { "Banana 25p each": "25p=GBP:0.25", "Page 5p2": "" }]
  ]) {
    const pageDetector = detectorForDocument(page);
    const detection = pageDetector.getPageCurrencyDetection();
    assert.equal(detection.currency, currency, `${name}: expected ${currency}, got ${detection.currency}`);
    assert.notEqual(detection.confidence, "low", `${name}: confidence is low`);
    for (const [text, expected] of Object.entries(converts)) {
      assert.equal(readAll(pageDetector, text), expected, `${name}: ${text}`);
    }
  }

  // Review 2026-12-21: "р." also abbreviates sizes, "times" and labels on rouble
  // pages, and a bare "CFA" names a football division, an exam and a rate's unit.
  const russian = detectorForDocument({ lang: "ru-RU", hostname: "www.wildberries.ru", bodyText: "Платье 2 499 ₽ Куртка 5 999 ₽" });
  for (const [text, expected] of Object.entries({
    "Платье, р. 46": "",
    "Куртка р. 52-54": "",
    "р.48": "",
    "Размеры: 44 р., 46 р., 48 р.": "",
    "в 2 р. дешевле": "",
    "в 1,5 р. больше": "",
    "Артикул 4607 р.": "",
    "ГОСТ 2 р.": "",
    "№ 5 р.": "",
    "1/2 р.": "",
    "д. 5, кв. 12 р.": "",
    "стр. 5 р.": "",
    "Река р. 5": "",
    "р. 48 (M)": "",
    // Prices beside those words still convert.
    "Размер 48. Цена 2 999 р.": "2 999 р.=RUB:2999",
    "обошлось в 500 р.": "500 р.=RUB:500",
    "на 500 р. больше": "500 р.=RUB:500",
    "Цена 1 290 р. за шт.": "1 290 р.=RUB:1290",
    "от 999 р.": "999 р.=RUB:999",
    // Kopecks after whole roubles belong to the price.
    "99 руб. 90 коп.": "99 руб. 90 коп.=RUB:99.9",
    "1 299 р. 99 к.": "1 299 р. 99 к.=RUB:1299.99",
    "1 299 ₽ 50 коп.": "1 299 ₽ 50 коп.=RUB:1299.5",
    "5 рублей 5 копеек": "5 рублей 5 копеек=RUB:5.05",
    "1 299,99 ₽ 50 коп.": "1 299,99 ₽=RUB:1299.99",
    // "2 к. кв." is a two-room flat, not two kopecks.
    "Аренда 25 000 руб. 2 к. кв.": "25 000 руб=RUB:25000",
    "25 000 ₽ 3 к. квартира": "25 000 ₽=RUB:25000",
    "25 000 руб. 12 к. кв.": "25 000 руб=RUB:25000",
    "1 299 р. 99 к. за шт.": "1 299 р. 99 к.=RUB:1299.99"
  })) {
    assert.equal(readAll(russian, text), expected, `Russia: ${text}`);
  }
  const senegal = detectorForDocument({ lang: "fr-SN", hostname: "www.example.sn", bodyText: "Téléphone 89 900 FCFA" });
  const cameroon = detectorForDocument({ lang: "en-CM", hostname: "www.example.cm", bodyText: "Phone 89,900 FCFA" });
  for (const [pageDetector, text, expected] of [
    [senegal, "Le club évolue en CFA 2", ""],
    [senegal, "CFA 2 et CFA 3", ""],
    [senegal, "1 CFA = 0,0015 €", "0,0015 €=EUR:0.0015"],
    [senegal, "1 FCFA = 0,0015 €", "0,0015 €=EUR:0.0015"],
    [senegal, "CFA 500", "CFA 500=XOF:500"],
    [senegal, "50 F CFA", "50 F CFA=XOF:50"],
    // French writes these spaces, and browsers' own price formatting does.
    [senegal, "15 000 F\u202fCFA", "15 000 F\u202fCFA=XOF:15000"],
    [senegal, "15\u202f000\u00a0F\u202fCFA", "15\u202f000\u00a0F\u202fCFA=XOF:15000"],
    [senegal, "15 000 F\u00a0CFA", "15 000 F\u00a0CFA=XOF:15000"],
    [cameroon, "15 000 F\u202fCFA", "15 000 F\u202fCFA=XAF:15000"],
    [cameroon, "Level 2 CFA", ""],
    [cameroon, "CFA 25,000", "CFA 25,000=XAF:25000"]
  ]) {
    assert.equal(readAll(pageDetector, text), expected, `CFA: ${text}`);
  }

  // "RD $" with a space is the Dominican peso on any page, but "3rd $5" is an
  // ordinal before the page's dollar.
  const american = detectorForDocument({ lang: "en-US", hostname: "www.example.com", bodyText: "Shoes $49.99 Shirt $19.99" });
  const mexican = detectorForDocument({ lang: "es-MX", hostname: "www.example.com.mx", bodyText: "Playera $299 Gorra $199" });
  const dominican = detectorForDocument({ lang: "es-DO", hostname: "www.example.com.do", bodyText: "Arroz RD$ 125.00 Aceite RD$ 389.00" });
  for (const [pageDetector, text, expected] of [
    [american, "RD $ 125", "RD $ 125=DOP:125"],
    [american, "Cost: RD $500 (about $8.50)", "RD $500=DOP:500 | $8.50=USD:8.5"],
    [american, "the 3rd $5 bill", "$5=USD:5"],
    [american, "3RD $5 off", "$5=USD:5"],
    [mexican, "RD $1,250.00", "RD $1,250.00=DOP:1250"],
    [dominican, "Precio RD $1,250.00", "RD $1,250.00=DOP:1250"]
  ]) {
    assert.equal(readAll(pageDetector, text), expected, `RD $: ${text}`);
  }

  // A word several countries share names the country that follows it, and a
  // country whose money the catalog lacks leaves no amount.
  const shared = (lang, hostname, bodyText) => detectorForDocument({ lang, hostname, bodyText });
  const algeria = shared("ar-DZ", "www.example.dz", "هاتف 45000 دج سماعات 2500 دج");
  const iraq = shared("ar-IQ", "www.example.iq", "هاتف 250,000 د.ع سماعات 25,000 د.ع");
  const kuwait = shared("ar-KW", "www.example.com.kw", "هاتف 250 د.ك سماعات 25 د.ك");
  const saudi = shared("ar-SA", "www.example.sa", "هاتف 2,999 ر.س سماعات 299 ريال");
  const emirates = shared("ar-AE", "www.example.ae", "هاتف 2,999 د.إ سماعات 299 درهم");
  const morocco = shared("fr-MA", "www.example.ma", "Téléphone 4 500 DH Écouteurs 250 dirhams");
  const argentina = shared("es-AR", "www.example.com.ar", "Remera $ 15.000 Gorra $ 9.000");
  const chile = shared("es-CL", "www.example.cl", "Polera $ 15.000 Gorro $ 9.000");
  const quebec = shared("fr-CA", "www.example.ca", "Chandail 29,99 $ Casquette 19,99 $");
  const taiwan = shared("zh-TW", "www.example.com.tw", "商品 $1,290 $990");
  const china = shared("zh-CN", "www.example.cn", "商品 ¥99 ¥199");
  for (const [pageDetector, text, expected] of [
    [algeria, "100 دينار كويتي", "100 دينار كويتي=KWD:100"],
    [algeria, "100 دينار أردني", "100 دينار أردني=JOD:100"],
    [algeria, "100 دينار تونسي", ""],
    [algeria, "500 دينار جزائري", "500 دينار جزائري=DZD:500"],
    [algeria, "100 دينار", "100 دينار=DZD:100"],
    [iraq, "100 دينار كويتي", "100 دينار كويتي=KWD:100"],
    [iraq, "100 دينار بحريني", "100 دينار بحريني=BHD:100"],
    [argentina, "100 pesos colombianos", "100 pesos colombianos=COP:100"],
    [argentina, "100 pesos filipinos", "100 pesos filipinos=PHP:100"],
    [quebec, "100 dollars US", "100 dollars US=USD:100"],
    [china, "100元港币", "100元港币=HKD:100"],
    [china, "100元美金", "100元美金=USD:100"],
    [kuwait, "250,000 دينار عراقي", "250,000 دينار عراقي=IQD:250000"],
    [saudi, "100 ريال قطري", "100 ريال قطري=QAR:100"],
    [saudi, "100 ريال عماني", "100 ريال عماني=OMR:100"],
    [saudi, "100 ريال يمني", ""],
    [emirates, "100 درهم مغربي", "100 درهم مغربي=MAD:100"],
    [morocco, "100 dirhams émiratis", "100 dirhams émiratis=AED:100"],
    [argentina, "100 pesos chilenos", "100 pesos chilenos=CLP:100"],
    [argentina, "100 pesos uruguayos", ""],
    [chile, "100 pesos argentinos", "100 pesos argentinos=ARS:100"],
    [mexican, "125 pesos dominicanos", "125 pesos dominicanos=DOP:125"],
    [dominican, "1,250 pesos mexicanos", "1,250 pesos mexicanos=MXN:1250"],
    [dominican, "125 pesos", "125 pesos=DOP:125"],
    [quebec, "100 dollars américains", "100 dollars américains=USD:100"],
    [quebec, "100 dollars australiens", "100 dollars australiens=AUD:100"],
    [quebec, "100 dollars", "100 dollars=CAD:100"],
    [taiwan, "100元人民幣", "100元人民幣=CNY:100"],
    [taiwan, "100元港幣", "100元港幣=HKD:100"],
    [taiwan, "100元", "100元=TWD:100"],
    [china, "100元台币", "100元台币=TWD:100"]
  ]) {
    assert.equal(readAll(pageDetector, text), expected, `country word: ${text}`);
  }
}

// Where a currency's spelling is also a word, it stays a word on a page that is
// not in that currency.
{
  const pageDetector = detectorForDocument({
    lang: "en-US",
    hostname: "www.example.com",
    bodyText: "Laptop $899.00 Mouse $29.00 Monitor $199.00"
  });
  for (const text of [
    "5 km", "N95 mask", "Q3 2026", "CAD 2024 course", "NIS 2 directive", "TSH 4.5",
    "CFP 2027", "din 5", "Br 5", "Bs 5", "DA 5", "DT 5", "Euro 2024", "LE 5", "Tk 5",
    "5 lek", "Den 5", "Gs 5", "EUR 2024"
  ]) assert.equal(pageDetector.findCurrencyMatches(text).length, 0, text);
  // Codes that are words count only on a page in their currency.
  for (const text of ["RUB 5", "MAD 2"]) {
    assert.equal(
      pageDetector.findMatchesForContext(text, element("", text), { fromCurrency: "AUTO", toCurrency: "EUR" }).length,
      0,
      text
    );
  }
  // A grouped amount after a code is a price, whatever year it looks like.
  assert.equal(
    pageDetector.findCurrencyMatches("CAD 2,024").map((match) => `${match.currency}:${match.amount}`).join(),
    "CAD:2024"
  );
  assert.equal(
    pageDetector.findCurrencyMatches("C$899.00").map((match) => `${match.currency}:${match.amount}`).join(),
    "CAD:899",
    "C$ is Canadian on a page that is not Nicaraguan"
  );
  const canadian = detectorForDocument({ lang: "en-CA", hostname: "www.example.ca", bodyText: "Desk $199.00" });
  assert.equal(
    canadian.findCurrencyMatches("CAD 2024").map((match) => `${match.currency}:${match.amount}`).join(),
    "CAD:2024",
    "on a page in Canadian dollars a code before a year-like number is still a price"
  );
  const russian = detectorForDocument({ lang: "ru-RU", hostname: "www.example.ru", bodyText: "Телевизор 89 999 ₽ Кабель 1 999 ₽" });
  assert.equal(russian.findCurrencyMatches("RUB 2024 tour").length, 0, "a code that is a word, before a year");
  assert.equal(
    russian.findCurrencyMatches("RUB 2.024").map((match) => `${match.currency}:${match.amount}`).join(),
    "RUB:2024"
  );
}

// Page signals: Shopify's og:price:currency and Shopify.currency, unquoted
// script keys, og:locale, underscores and three-letter codes in lang, euro
// regions, and a country in the address of a site on a generic domain.
{
  const detect = (page) => {
    const { currency, confidence } = detectorForDocument(page).getPageCurrencyDetection();
    return `${currency}/${confidence}`;
  };
  assert.equal(detect({
    hostname: "www.example.com",
    metas: [{ selector: "meta[property='og:price:currency']", content: "NZD" }],
    bodyText: "Jacket $199.00"
  }).split("/")[0], "NZD");
  assert.equal(detect({
    hostname: "www.example.com",
    scripts: ['Shopify.currency = {"active":"KES","rate":"1.0"};'],
    bodyText: "Phone KSh1,299.00"
  }).split("/")[0], "KES");
  assert.equal(detect({
    hostname: "www.example.com",
    scripts: ["gtag('event', 'view_item', {currency: 'TWD', value: 1290});"],
    lang: "zh-TW",
    bodyText: "手機 $1,290"
  }).split("/")[0], "TWD");
  assert.equal(detect({
    hostname: "www.example.com",
    metas: [{ selector: "meta[property='og:locale']", content: "en_NZ" }],
    bodyText: "Jacket $199.00 Boots $249.00"
  }).split("/")[0], "NZD");
  assert.equal(detect({ lang: "en_AU", hostname: "www.example.com", bodyText: "Desk $199.00 Chair $99.00" }).split("/")[0], "AUD");
  assert.equal(detect({ lang: "heb", hostname: "www.example.com", bodyText: "טלפון 2,990 ₪" }).split("/")[0], "ILS");
  for (const lang of ["de-DE", "el-GR", "et-EE", "fi", "sk", "sr-ME"]) {
    assert.equal(detect({ lang, hostname: "www.example.com", bodyText: "Produkt 29,99 € Versand 4,95 €" }).split("/")[0], "EUR", lang);
  }
  for (const [hostname, pathname, currency] of [
    ["nz.iherb.com", "/", "NZD"],
    ["www.nike.com", "/nz/", "NZD"],
    ["www.lego.com", "/zh-tw/", "TWD"],
    ["www.clasohlson.com", "/se/", "SEK"],
    ["www.example.com", "/pa/", null],
    ["es.example.com", "/", null]
  ]) {
    const { currency: found } = detectorForDocument({ hostname, pathname, bodyText: "Item $129.00" }).getPageCurrencyDetection();
    if (currency) assert.equal(found, currency, `${hostname}${pathname}`);
    else assert.notEqual(found, "PAB", `${hostname}${pathname}`);
  }
  // A theme's default og:locale yields to the country domain (Plaza Lama, .do).
  assert.equal(detect({
    lang: "es",
    hostname: "plazalama.com.do",
    metas: [{ selector: "meta[property='og:locale']", content: "es_CO" }],
    bodyText: "Arroz $65,995 Aceite $9,995 Leche $95,995"
  }).split("/")[0], "DOP");
  // CarDekho prints "Rs" on a .com under lang="en".
  {
    const cardekho = detectorForDocument({ lang: "en", hostname: "www.cardekho.com", bodyText: "Rs8.47 - 15.95 Lakh Rs7.87 - 13.96 Lakh" });
    assert.equal(cardekho.getPageCurrencyDetection().currency, "INR");
    assert.equal(
      cardekho.findCurrencyMatches("Rs8.47 - 15.95 Lakh").map((match) => `${match.currency}:${match.amount}`).join(),
      "INR:847000,INR:1595000"
    );
  }
  // A Russian-language page on .kz prices in tenge, not roubles.
  assert.equal(detect({ lang: "ru", hostname: "kaspi.kz", bodyText: "Смартфон 189 990 ₸" }).split("/")[0], "KZT");
  // Countries that use the US dollar.
  for (const hostname of ["www.example.com.ec", "www.example.com.sv", "www.example.com.pa", "www.example.pr"]) {
    assert.equal(detect({ lang: "es", hostname, bodyText: "Celular $299.00 Audífonos $29.00" }).split("/")[0], "USD", hostname);
  }
}

// Ranges written with one symbol, and East Asian amounts in several units.
{
  const read = (text, currency) => detector.findCurrencyMatches(text, { pageDetection: { currency, confidence: "high" } })
    .map(({ raw, amount }) => `${raw.trim()}=${amount}`)
    .join(" | ");
  assert.equal(read("¥99-199", "CNY"), "¥99=99 | 199=199");
  assert.equal(read("99-199元", "CNY"), "99=99 | 199元=199");
  assert.equal(read("$5 - 10 left", "USD"), "$5=5");
  assert.equal(read("$10 - 15%", "USD"), "$10=10");
  assert.equal(read("$99 - 555-1234", "USD"), "$99=99");
  assert.equal(read("XB-500 €", "EUR"), "");
  assert.equal(read("1万5千円", "JPY"), "1万5千円=15000");
  assert.equal(read("1億2000万円", "JPY"), "1億2000万円=120000000");
  assert.equal(read("5千円", "JPY"), "5千円=5000");
  assert.equal(read("1百万円", "JPY"), "1百万円=1000000");
  assert.equal(read("3억 5천만원", "KRW"), "3억 5천만원=350000000");
  assert.equal(read("1만5000원", "KRW"), "1만5000원=15000");
  // A unit after an amount with a sign before it, and grouped parts between units.
  assert.equal(read("¥5千", "JPY"), "¥5千=5000");
  assert.equal(read("¥3万", "JPY"), "¥3万=30000");
  assert.equal(read("$68萬", "TWD"), "$68萬=680000");
  assert.equal(read("$1,288萬", "TWD"), "$1,288萬=12880000");
  assert.equal(read("₩5만", "KRW"), "₩5만=50000");
  assert.equal(read("1億2,000万円", "JPY"), "1億2,000万円=120000000");
  assert.equal(read("3억 5,000만원", "KRW"), "3억 5,000만원=350000000");
  // Won, yen and yuan only after the amount: these are words.
  for (const [text, currency] of [
    ["회원 1,234명", "KRW"], ["병원 24시간", "KRW"], ["직원 50명", "KRW"], ["半円3つ", "JPY"],
    ["楕円 2個セット", "JPY"], ["関東一円 5店舗", "JPY"], ["公元2026年", "CNY"], ["单元 3 室", "CNY"],
    ["公元525年", "TWD"]
  ]) assert.equal(read(text, currency), "", text);
  // Japanese shops end a price with a dash; a hyphen into a word still ends nothing.
  assert.equal(read("¥1,298-", "JPY"), "¥1,298=1298");
  assert.equal(read("$5-ish", "USD"), "");
  assert.equal(read("$5-$10", "USD"), "$5=5 | $10=10");
  // A hyphen after a symbol in letters is a dash; one after a word joins it.
  assert.equal(read("in Rs-299 / box", "PKR"), "Rs-299=299");
  assert.equal(read("Yamaha YZF-R1", "ZAR"), "");
  assert.equal(read("USD -10.00", "EUR"), "USD -10.00=-10");
  // No amount starts with a zero followed by more digits.
  assert.equal(read("Call £ 0800 123 456", "GBP"), "");
  assert.equal(read("£ 020 7946 0958", "GBP"), "");
  assert.equal(read("00 ₽", "RUB"), "", "the cents of a split price");
  assert.equal(read("£0.99", "GBP"), "£0.99=0.99");
  // Nor, before a symbol, with its decimal separator: the kopecks of a split price.
  assert.equal(read(",00 ₽", "RUB"), "");
  assert.equal(read("3 499,00 ₽", "RUB"), "3 499,00 ₽=3499");
  assert.equal(read("$.50", "USD"), "$.50=0.5");
  // A code written onto a whole number is a model name, except on a page in that currency.
  assert.equal(read("PHILIPS BHD837/10", "RUB"), "");
  assert.equal(read("USD29 deal", "EUR"), "");
  assert.equal(read("PLN46.19", "EUR"), "PLN46.19=46.19");
  assert.equal(read("BHD837", "BHD"), "BHD837=837");
}

// The second detection audit (2026-12-17).
{
  const detector = detectorForDocument({ hostname: "www.example.com" });
  const read = (text, currency) => detector.findCurrencyMatches(text, { pageDetection: { currency, confidence: "high" } })
    .map(({ raw, amount, currency: found }) => `${raw.trim()}=${found}:${amount}`)
    .join(" | ");

  // Size words and letters set off by a space, in many languages.
  for (const [text, currency, expected] of [
    ["₹ 85 L", "INR", "₹ 85 L=INR:8500000"],
    ["Rs 50 L", "PKR", "Rs 50 L=PKR:5000000"],
    ["₹ 2 Arab", "INR", "₹ 2 Arab=INR:2000000000"],
    ["₹ 25 हज़ार", "INR", "₹ 25 हज़ार=INR:25000"],
    ["฿ 3.5 ล้าน", "THB", "฿ 3.5 ล้าน=THB:3500000"],
    ["$5 bln", "AUD", "$5 bln=AUD:5000000000"],
    ["$2.5 tn", "AUD", "$2.5 tn=AUD:2500000000000"],
    ["$5 M", "AUD", "$5 M=AUD:5000000"],
    ["£30 K", "GBP", "£30 K=GBP:30000"],
    ["Rp 1,5 M", "IDR", "Rp 1,5 M=IDR:1500000000"],
    ["R$ 5 bi", "BRL", "R$ 5 bi=BRL:5000000000"],
    ["R$ 300 mi", "BRL", "R$ 300 mi=BRL:300000000"],
    ["R$ 1,2 tri", "BRL", "R$ 1,2 tri=BRL:1200000000000"],
    ["$1.5 mdp", "MXN", "$1.5 mdp=MXN:1500000"],
    ["€5 εκατ.", "EUR", "€5 εκατ.=EUR:5000000"],
    ["€5 mds", "EUR", "€5 mds=EUR:5000000000"],
    ["500 e Ft", "HUF", "500 e Ft=HUF:500000"],
    ["15 tr ₫", "VND", "15 tr ₫=VND:15000000"],
    ["$5.000 MM", "COP", "$5.000 MM=COP:5000000000"],
    ["1,5 million d'euros", "EUR", "1,5 million d'euros=EUR:1500000"],
    // "MN" and "M.N." after a peso price are moneda nacional, not millions.
    ["$1,299 MN", "MXN", "$1,299 MN=MXN:1299"],
    ["$1,299 M.N.", "MXN", "$1,299 M.N.=MXN:1299"],
    // Clothing sizes, sweets and millimetres are not sizes of the amount.
    ["$19.99 M L XL", "USD", "$19.99=USD:19.99"],
    ["$5 M&Ms", "USD", "$5=USD:5"],
    ["$5 mm", "AUD", ""],
    ["Bohrer 5 mm € 2,99", "EUR", "€ 2,99=EUR:2.99"]
  ]) assert.equal(read(text, currency), expected, text);

  // Dinars with three decimals: a comma groups thousands.
  assert.equal(read("JD 12,500", "JOD"), "JD 12,500=JOD:12500");
  assert.equal(read("KD 49.5", "KWD"), "KD 49.5=KWD:49.5");

  // Codes that are also words, abbreviations or events.
  for (const [text, currency, expected] of [
    ["RON 95 octane", "MYR", ""],
    ["Super RON 95: 1,72 €", "EUR", "1,72 €=EUR:1.72"],
    ["100 RON", "RON", "100 RON=RON:100"],
    ["CNY 2026 Collection", "SGD", ""],
    ["AMD 760 chipset", "AMD", ""],
    ["INR 500 per month", "INR", "INR 500=INR:500"],
    ["ZOLL AED 3 Defibrillator £1,895", "GBP", "£1,895=GBP:1895"],
    ["COP16 en Cali", "COP", ""],
    ["la COP 16", "COP", ""],
    ["USD/JPY 155.23", "USD", ""],
    ["NOK 4.65 +0.02 (+0.43%)", "USD", ""],
    ["Gel 2 Stück 3,99 €", "EUR", "3,99 €=EUR:3.99"],
    ["Chf 2 Probe 5 €", "EUR", "5 €=EUR:5"]
  ]) assert.equal(read(text, currency), expected, text);

  // Symbols spelled in capitals that also name models.
  assert.equal(read("Audi R8", "ZAR"), "");
  assert.equal(read("BMW R 1250 GS", "ZAR"), "");
  assert.equal(read("Nike KD17", "KWD"), "");
  assert.equal(read("R99", "ZAR"), "R99=ZAR:99");
  assert.equal(read("KD 17.500", "KWD"), "KD 17.500=KWD:17.5");

  // A dollar code beside "$" names the dollar on any page; "$" after a letter is
  // another spelling, not the page's dollar.
  for (const [text, currency, expected] of [
    ["$49.99 USD", "CAD", "$49.99 USD=USD:49.99"],
    ["AUD $49.99", "USD", "AUD $49.99=AUD:49.99"],
    ["29,99 $ US", "CAD", "29,99 $ US=USD:29.99"],
    ["CDN$ 79.99", "USD", "CDN$ 79.99=CAD:79.99"],
    ["Mex$ 1,399", "USD", "Mex$ 1,399=MXN:1399"],
    ["$29.99 Dlls", "MXN", "$29.99 Dlls=USD:29.99"],
    ["美金$100", "TWD", "美金$100=USD:100"],
    ["USD$1,290", "TWD", "USD$1,290=USD:1290"],
    ["Z$ 1,000", "USD", ""],
    ["L＄ 500", "USD", ""],
    ["＄1,290", "TWD", "＄1,290=TWD:1290"],
    ["￦29,900", "KRW", "￦29,900=KRW:29900"]
  ]) assert.equal(read(text, currency), expected, text);

  // Digits of other scripts, and the dot after a rupee sign written in one.
  for (const [text, currency, expected] of [
    ["₹१,२९९", "INR", "₹१,२९९=INR:1299"],
    ["৳১,২৯৯", "BDT", "৳১,২৯৯=BDT:1299"],
    ["১২০৳", "BDT", "১২০৳=BDT:120"],
    ["฿๑,๒๙๙", "THB", "฿๑,๒๙๙=THB:1299"],
    ["रु. १२,९९९", "INR", "रु. १२,९९९=INR:12999"],
    ["ரூ. 49,000", "LKR", "ரூ. 49,000=LKR:49000"],
    ["රු. 49,000", "LKR", "රු. 49,000=LKR:49000"]
  ]) assert.equal(read(text, currency), expected, text);

  // Characters that take no room are read as spaces, and the badge keeps the page's text.
  const [wrapped] = detector.findCurrencyMatches("1\u200b299,99 €", { pageDetection: { currency: "EUR", confidence: "high" } });
  assert.equal(wrapped.raw, "1\u200b299,99 €");
  assert.equal(wrapped.amount, 1299.99);
  // Inside a number one joins it: never 0.99, and the badge keeps the page's text.
  assert.equal(read("29\u00ad,99 €", "EUR"), "29\u00ad,99 €=EUR:29.99", "a soft hyphen never leaves 0.99");
  assert.equal(read("1\u200b299\u200b,99 € und 5 €", "EUR"), "1\u200b299\u200b,99 €=EUR:1299.99 | 5 €=EUR:5");
  assert.equal(read("\u0662\u0669\u0669\u200f ر.س", "SAR"), "\u0662\u0669\u0669\u200f ر.س=SAR:299");

  // Local words and endings.
  for (const [text, currency, expected] of [
    ["1299 ლ", "GEL", "1299 ლ=GEL:1299"],
    ["5 ლიტრი", "GEL", ""],
    ["129,000 دينار", "IQD", "129,000 دينار=IQD:129000"],
    ["129,000 دينار", "USD", ""],
    ["1 299,-", "PLN", "1 299,-=PLN:1299"],
    ["Rp. 1.299.000", "IDR", "Rp. 1.299.000=IDR:1299000"],
    ["29.99 US dollars", "EUR", "29.99 US dollars=USD:29.99"]
  ]) assert.equal(read(text, currency), expected, text);
}

// Page signals from the second audit.
{
  const detected = (page) => detectorForDocument(page).getPageCurrencyDetection();
  // Country codes and old codes some sites write as the page language.
  for (const [lang, currency] of [["kr", "KRW"], ["jp", "JPY"], ["ua", "UAH"], ["iw", "ILS"], ["cn", "CNY"], ["bn", "BDT"]]) {
    assert.equal(detected({ lang, hostname: "shop.example.com" }).currency, currency, lang);
  }
  for (const [hostname, currency] of [
    ["www.example.fo", "DKK"], ["www.example.co.zw", "USD"]
  ]) assert.equal(detected({ hostname }).currency, currency, hostname);
  // Shops' own names for currencies in their product data.
  for (const [content, currency] of [["RMB", "CNY"], ["NTD", "TWD"], ["TL", "TRY"]]) {
    const page = { hostname: "shop.example.com", metas: [{ selector: "meta[itemprop='priceCurrency']", content }] };
    assert.equal(detected(page).currency, currency, content);
  }
  // A currency switcher's choices and a header's list of codes name no currency.
  const switcher = detected({
    hostname: "shop.example.com",
    lang: "en",
    bodyText: "Sale $49.99",
    metas: ["NZD", "AUD", "USD", "EUR", "GBP"].map((code) => ({ selector: "[data-currency]", attributes: { "data-currency": code } }))
  });
  assert.ok(!switcher.signals.includes("structured metadata"), JSON.stringify(switcher));
  const listed = detected({ hostname: "shop.example.com", lang: "en", bodyText: "USD EUR GBP AUD NZD CAD Sale $49.95" });
  assert.ok(!listed.signals.includes("visible currency code"), JSON.stringify(listed));
  // Fuel octane in a page about fuel is not a page in lei.
  const octane = detected({ hostname: "en.wikipedia.org", lang: "en", bodyText: "92 RON, 95 RON, 98 RON and 100 RON fuel" });
  assert.notEqual(octane.currency, "RON");
}

// Fixes from the second audit's rerun on 49e2cfd (2026-12-17).
{
  const readOn = (page, text, currency) => detectorForDocument(page)
    .findCurrencyMatches(text, { pageDetection: { currency, confidence: "high" } })
    .map(({ raw, amount, currency: found }) => `${raw.trim()}=${found}:${amount}`)
    .join(" | ");

  // Three-decimal dinars: a comma groups thousands the English way, but after
  // thousands grouped with spaces, after four digits or on a page that writes
  // decimals with a comma it is the decimal point.
  const kuwait = { lang: "ar-KW", hostname: "shop.example.com.kw" };
  for (const [text, currency, expected] of [
    ["KD 1,250", "KWD", "KD 1,250=KWD:1250"],
    ["JD 12,500", "JOD", "JD 12,500=JOD:12500"],
    ["1,875 JD", "JOD", "1,875 JD=JOD:1875"],
    ["KD 12.500", "KWD", "KD 12.500=KWD:12.5"],
    ["1 299,990 KWD", "KWD", "1 299,990 KWD=KWD:1299.99"],
    ["1\u202f234\u202f567,500 BHD", "BHD", "1\u202f234\u202f567,500 BHD=BHD:1234567.5"],
    ["1299,990 OMR", "OMR", "1299,990 OMR=OMR:1299.99"],
    ["49,000 KWD", "KWD", "49,000 KWD=KWD:49000"]
  ]) assert.equal(readOn(kuwait, text, currency), expected, text);
  for (const lang of ["fr-FR", "es", "de"]) {
    assert.equal(readOn({ lang, hostname: "www.example.com" }, "49,000 KWD", "KWD"), "49,000 KWD=KWD:49", lang);
    assert.equal(readOn({ lang, hostname: "www.example.com" }, "1,299.990 KWD", "KWD"), "1,299.990 KWD=KWD:1299.99", lang);
  }
  assert.equal(readOn({ lang: "en", hostname: "www.example.com" }, "49,000 KWD", "KWD"), "49,000 KWD=KWD:49000");

  const page = { lang: "en", hostname: "www.example.com" };
  for (const [text, currency, expected] of [
    // Quotes, dates and versions.
    ["395.20USD/INR", "USD", ""],
    ["JPY16/12", "JPY", ""],
    ["$ 2.0 beta", "GBP", ""],
    // "Euro" as an emission class, "L" as a size.
    ["Petron Blaze 100 Euro 4M", "PHP", ""],
    ["Euro 6 diesel", "EUR", ""],
    ["₹ 299 L size T-shirt", "INR", "₹ 299=INR:299"],
    // Dollars on a page in a currency never written with "$".
    ["＄12.99", "JPY", "＄12.99=USD:12.99"],
    // The Philippine peso's "P" beside an amount written as a price.
    ["P 49.00", "PHP", "P 49.00=PHP:49"],
    ["P1,299.00", "PHP", "P1,299.00=PHP:1299"],
    // Model names, roads and age ratings.
    ["Nike KD 16", "KWD", ""],
    ["Polo S/36", "PEN", ""],
    ["Take the R21 to OR Tambo", "ZAR", ""],
    ["Age restriction: R18", "ZAR", ""],
    ["only R8 per km", "ZAR", "R8=ZAR:8"],
    // Octane after a fuel word, on a page in lei.
    ["Benzină 95 RON, 7,49 lei/litru", "RON", "7,49 lei=RON:7.49"],
    // Sizes carried by the sign.
    ["k€ 45", "EUR", "k€ 45=EUR:45000"],
    ["45 k€", "EUR", "45 k€=EUR:45000"],
    ["MM$ 5.000", "CLP", "MM$ 5.000=CLP:5000000000"],
    ["1,5 M$", "CAD", "1,5 M$=CAD:1500000"],
    ["2 G$", "CAD", "2 G$=CAD:2000000000"],
    ["45 k$", "CAD", "45 k$=CAD:45000"],
    ["₹ 50 L - 1 Cr", "INR", "₹ 50 L=INR:5000000 | 1 Cr=INR:10000000"],
    // Kanji numerals, dollar and cent words.
    ["五千円", "JPY", "五千円=JPY:5000"],
    ["一万円", "JPY", "一万円=JPY:10000"],
    ["三千五百円", "JPY", "三千五百円=JPY:3500"],
    ["一元化", "CNY", ""],
    ["29.99 dollars", "USD", "29.99 dollars=USD:29.99"],
    ["29.99 dollars", "EUR", "29.99 dollars=USD:29.99"],
    ["99 cents", "USD", "99 cents=USD:0.99"],
    // A price that ends a sentence or a list, but not a day number.
    ["It costs $71,000.", "USD", "$71,000=USD:71000"],
    ["$1,299, $999", "USD", "$1,299=USD:1299 | $999=USD:999"],
    ["fra kr. 3. december", "DKK", ""]
  ]) assert.equal(readOn(page, text, currency), expected, `${text} on a ${currency} page`);

  // Codes beside a duration, a maker's name or a fund's name are not prices.
  const none = { currency: null, confidence: "low" };
  const readPlain = (text) => detectorForDocument(page).findCurrencyMatches(text, { pageDetection: none })
    .map(({ raw, amount, currency }) => `${raw.trim()}=${currency}:${amount}`).join(" | ");
  assert.equal(readPlain("CHF 3 months after MI"), "");
  assert.equal(readPlain("ZOLL AED 3"), "");
  assert.equal(readPlain("USD 52.10 (ProShares Ultra Semiconductors)"), "");
  assert.equal(readPlain("USD 52.10 (incl. VAT)"), "USD 52.10=USD:52.1");
  assert.equal(readPlain("CHF 3"), "CHF 3=CHF:3");
  // Malaysian ringgit on a .org, when written as a price; "rm" alone is a command.
  assert.equal(readPlain("priced from RM71,000"), "RM71,000=MYR:71000");
  assert.equal(readPlain("RM2.05 per litre"), "RM2.05=MYR:2.05");
  assert.equal(readPlain("rm -rf 5"), "");
  assert.equal(readPlain("RM89"), "");

  // Sites that price a .com in pesos or in US dollars.
  for (const [hostname, lang, bodyText, currency] of [
    ["www.alkosto.com", "es", "Televisor $ 1.299.900 Nevera $ 459.900", "COP"],
    ["ayoubcomputers.com", "en", "Laptop $599.00 Phone $1,249.00", "USD"]
  ]) {
    assert.equal(detectorForDocument({ hostname, lang, bodyText }).getPageCurrencyDetection().currency, currency, hostname);
  }

  // Product data that gives the currency as "$" names the US dollar, or the one the page names.
  const dollarData = [{ "@type": "Product", offers: { "@type": "Offer", price: 49.99, priceCurrency: "$" } }];
  assert.equal(detectorForDocument({ hostname: "shop.example.com", lang: "en", jsonLd: dollarData }).getPageCurrencyDetection().currency, "USD");
  assert.equal(detectorForDocument({ hostname: "shop.example.com.au", lang: "en", jsonLd: dollarData }).getPageCurrencyDetection().currency, "AUD");
}

// Detection audit, round 3 (2026-12-17). Each row is text as a page writes it,
// read on a page in that currency.
{
  const pages = new Map();
  const pageFor = (hostname, lang) => {
    const key = `${hostname} ${lang}`;
    if (!pages.has(key)) pages.set(key, detectorForDocument({ hostname, lang }));
    return pages.get(key);
  };
  const read = ([hostname, lang, currency], text) => pageFor(hostname, lang)
    .findCurrencyMatches(text, { pageDetection: { currency, confidence: "high" } })
    .map((match) => `${match.amount} ${match.currency}`)
    .join("; ");
  const us = ["www.example.com", "en-US", "USD"];
  const de = ["www.example.de", "de-DE", "EUR"];
  const nl = ["www.example.nl", "nl-NL", "EUR"];
  const uk = ["www.example.co.uk", "en-GB", "GBP"];
  const au = ["www.example.com.au", "en-AU", "AUD"];
  const india = ["www.example.in", "en-IN", "INR"];
  const saudi = ["www.example.sa", "en-SA", "SAR"];
  const egypt = ["www.example.eg", "en-EG", "EGP"];
  for (const [page, text, expected] of [
    // A price before a full stop, a comma or a plus sign.
    [us, "Tickets are $25. Parking is $10.", "25 USD; 10 USD"],
    [us, "It costs $5, then $7 after March.", "5 USD; 7 USD"],
    [us, "The new phone is $1,299.99.", "1299.99 USD"],
    [de, "Es kostet €5. Danach €7,50.", "5 EUR; 7.5 EUR"],
    [us, "$59.99$23.99+", "59.99 USD; 23.99 USD"],
    [us, "Spend $50+ for free shipping", "50 USD"],
    [us, "$5+3", ""],
    // A number after a price is not more of it.
    [us, "Cheeseburger $2.39 300 Cal", "2.39 USD"],
    [us, "$1,299 500 pcs", "1299 USD"],
    [de, "€2,99 250 g", "2.99 EUR"],
    [india, "₹ 99.00 500 g", "99 INR"],
    [us, "$1 299 999", "1299999 USD"],
    [de, "1 299,99 €", "1299.99 EUR"],
    // Three decimals in a unit price, after a zero, before a size word, or after a
    // comma on a page that writes decimals with one.
    [us, "Regular $3.499/gal", "3.499 USD"],
    [us, "$0.165 per kWh", "0.165 USD"],
    [uk, "£1.459 per litre", "1.459 GBP"],
    [de, "Super E10 1,789 €", "1.789 EUR"],
    [de, "0,289 €/kWh", "0.289 EUR"],
    [nl, "€ 2,335", "2.335 EUR"],
    [de, "1.299 €", "1299 EUR"],
    [["www.example.de", "de-DE", "EUR"], "Das iPhone kostet $1,299", "1299 USD"],
    [us, "Exports $3.430 trillion", "3430000000000 USD"],
    [us, "$2,345.678", "2345.678 USD"],
    // Exchange rates and coins.
    [us, "$1.0842", "1.0842 USD"],
    [us, "SHIB $0.00001234", "0.00001234 USD"],
    [us, "BTC $97,123.4567", "97123.4567 USD"],
    [de, "0,2516 €/kWh", "0.2516 EUR"],
    // Ranges with a word between the ends, or a size letter on the far end.
    [us, "from $110 to $170 million", "110000000 USD; 170000000 USD"],
    [us, "$5 to 10 people", "5 USD"],
    [us, "Salary $80–100k", "80000 USD; 100000 USD"],
    // Words that end like a foreign dollar's prefix.
    [us, "Basic $9/mo", "9 USD"],
    [us, "Africa $25", "25 USD"],
    [au, "Plus $9.99", "9.99 AUD"],
    [us, "C $5", "5 CAD"],
    // Bank statements, salaries and crores.
    [india, "Balance ₹ 12,345.67 Cr", "12345.67 INR"],
    [india, "INR 12,345.67 CR", "12345.67 INR"],
    [india, "₹ 1.13 Cr", "11300000 INR"],
    [india, "₹ 1,200 Cr", "12000000000 INR"],
    [india, "₹12 LPA", "1200000 INR"],
    [india, "₹ 8.5 LPA", "850000 INR"],
    // Model names.
    [india, "Audi RS5 price", ""],
    [india, "RS232 Cable Rs. 450", "450 INR"],
    [india, "Rs.499", "499 INR"],
    [saudi, "Yamaha SR400", ""],
    [saudi, "Lego SR-71 Blackbird", ""],
    [saudi, "SR 400", "400 SAR"],
    [egypt, "Toyota Corolla LE 2024", ""],
    [egypt, "LE 2,500", "2500 EGP"],
    // Airports, scores, frame rates and TeX.
    [us, "18:20 HKD – 21:05 HND", ""],
    [us, "PKR 12:10", ""],
    [us, "ARS 2 - 1 CHE", ""],
    [us, "Standings: ARS 86 pts", ""],
    [us, "SAR +1.234", ""],
    [de, "Super RON 95: 1,72 €", "1.72 EUR"],
    [uk, "It records 4K 60p and 8K 30p RAW, and 1080/50p.", ""],
    [uk, "Milk 60p", "0.6 GBP"],
    [us, "Let $n = 3$", ""],
    [us, "$x^2 + 5$", ""],
    [us, "$3$ apples cost $5", "5 USD"],
    // Unit prices in pence and cents.
    [uk, "145.9p/litre", "1.459 GBP"],
    [us, "16.5¢/kWh", "0.165 USD"],
    [au, "Unleaded 191.9c/L", "1.919 AUD"],
    [de, "28,9 ct/kWh", "0.289 EUR"],
    [us, "5c", ""],
    // Rents, salaries and sizes.
    [uk, "£1,200pcm", "1200 GBP"],
    [uk, "£35kpa", "35000 GBP"],
    [uk, "£5pads", ""],
    [de, "60–70 T€", "60000 EUR; 70000 EUR"],
    [de, "45-55k €", "45000 EUR; 55000 EUR"],
    [us, "$45-60/hr", "45 USD; 60 USD"],
    [us, "$5 - 10 apples", "5 USD"],
    [india, "₹ 25,000 - 35,000 a month", "25000 INR; 35000 INR"],
    [india, "₹ 99 500 g", "99 INR"],
    [["www.example.co.za", "en-ZA", "ZAR"], "R 1,299", "1299 ZAR"],
    [["www.example.ru", "ru-RU", "RUB"], "RUB 1,500", "1500 RUB"],
    // The year prices are measured in.
    [us, "Real GDP (in 2009 dollars)", ""],
    [us, "in constant 2015 USD", ""],
    [us, "It costs 2000 dollars", "2000 USD"],
    // Four or more decimals follow only the page's own decimal mark: eMAG's
    // "1.299<sup>99</sup> Lei" run together is not 1.3 lei.
    [["www.emag.ro", "ro-RO", "RON"], "1.29999 Lei", ""],
    [["www.emag.ro", "ro-RO", "RON"], "1.299,99 Lei", "1299.99 RON"],
    [de, "1.29999 €", ""],
    [de, "0,0003343 €", "0.0003343 EUR"],
    [de, "1,0842 €", "1.0842 EUR"],
    [us, "$1,29999", ""],
    [us, "BTC $67,000.1234", "67000.1234 USD"],
    [us, "version 1.29999 $", ""]
  ]) {
    assert.equal(read(page, text), expected, `${page[0]}: ${text}`);
  }

  // The rial sign is the page's riyal or rial, and nothing on a page in neither.
  assert.equal(read(saudi, "Price ﷼ 21.95"), "21.95 SAR");
  assert.equal(
    detectorForDocument({ hostname: "www.example.com", lang: "en" }).findCurrencyMatches("15,000 ﷼").length,
    0
  );

  // Facebook's "ar_AR" names no country: it is not Argentina.
  const arabic = detectorForDocument({
    hostname: "www.example.net",
    lang: "ar",
    metas: [{ selector: "meta[property='og:locale']", content: "ar_AR" }],
    bodyText: "سعر الهاتف $2,650 والشحن $25.00"
  }).getPageCurrencyDetection();
  assert.notEqual(arabic.currency, "ARS");
}
// Detection bugs found after round 3 (2026-12-18).
{
  const pages = new Map();
  const pageFor = (hostname, lang) => {
    const key = `${hostname} ${lang}`;
    if (!pages.has(key)) pages.set(key, detectorForDocument({ hostname, lang }));
    return pages.get(key);
  };
  const read = ([hostname, lang, currency], text) => pageFor(hostname, lang)
    .findCurrencyMatches(text, { pageDetection: { currency, confidence: "high" } })
    .map((match) => `${match.amount} ${match.currency}`)
    .join("; ");
  const us = ["www.example.com", "en-US", "USD"];
  const de = ["www.example.de", "de-DE", "EUR"];
  const nl = ["www.example.nl", "nl-NL", "EUR"];
  const fr = ["www.example.fr", "fr-FR", "EUR"];
  const uk = ["www.example.co.uk", "en-GB", "GBP"];
  const ch = ["www.example.ch", "de-CH", "CHF"];
  const india = ["www.example.in", "en-IN", "INR"];
  const brazil = ["www.example.com.br", "pt-BR", "BRL"];
  const argentina = ["www.example.com.ar", "es-AR", "ARS"];
  const japan = ["www.example.jp", "ja-JP", "JPY"];
  const china = ["www.example.cn", "zh-CN", "CNY"];
  for (const [page, text, expected] of [
    // A count, size or article number before a symbol written before its own amount.
    [nl, "Set van 2 € 9,99", "9.99 EUR"],
    [brazil, "Leve 3 R$ 10,00", "10 BRL"],
    [india, "Pack of 2 ₹ 499", "499 INR"],
    [india, "Set of 4 Rs 1,299", "1299 INR"],
    [argentina, "Zapatillas talle 42 $ 25.990", "25990 ARS"],
    [de, "Größe 36-38 € 19,99", "19.99 EUR"],
    [us, "Pack of 2 $ 9.99", "9.99 USD"],
    [nl, "Melk 1 l € 1,29", "1.29 EUR"],
    [nl, "Art. 0123 € 19,99", "19.99 EUR"],
    [nl, "Vertrek 10:45 € 12,99", "12.99 EUR"],
    [de, "Modell 2024 € 1.299", "1299 EUR"],
    [de, "19,99 € 24,99 €", "19.99 EUR; 24.99 EUR"],
    [de, "99 € 79 €", "99 EUR; 79 EUR"],
    [de, "2 € 50", "2 EUR"],
    [de, "Preis: 5 € 10 Stück", "5 EUR"],
    [de, "100 USD 92.50 EUR", "100 USD; 92.5 EUR"],
    // A unit letter before such a symbol.
    [de, "Kabel 5 m € 9,99", "9.99 EUR"],
    [de, "Stoff 2,50 m € 12,99", "12.99 EUR"],
    [de, "1,5 Mio. €", "1500000 EUR"],
    // Words that start with a size word.
    [us, "$50 bi-weekly", "50 USD"],
    [us, "Pay $50 bi weekly", "50 USD"],
    [us, "$1,200 bi-annual", "1200 USD"],
    [us, "$30 tri-fold wallet", "30 USD"],
    [us, "$150 MD visit", "150 USD"],
    [us, "$500 TN sales tax", "500 USD"],
    [us, "$1.2 tn", "1200000000000 USD"],
    [brazil, "R$ 5 bi", "5000000000 BRL"],
    [brazil, "US$ 1,2 bi", "1200000000 USD"],
    [brazil, "R$ 50 bi-semanal", "50 BRL"],
    [fr, "2 Md€", "2000000000 EUR"],
    [fr, "1,5 Mds €", "1500000000 EUR"],
    // A near end above the far one keeps its own size.
    [us, "$500 to $10K", "500 USD; 10000 USD"],
    [us, "$900 - $1.2M", "900 USD; 1200000 USD"],
    [us, "$300 - 1.5K", "300 USD; 1500 USD"],
    [us, "$110 to $170 million", "110000000 USD; 170000000 USD"],
    [us, "$80–100k", "80000 USD; 100000 USD"],
    [de, "500 - 10k €", "500 EUR; 10000 EUR"],
    // Price notes in brackets, not fund names.
    [ch, "CHF 49.90 (Inkl. MwSt.)", "49.9 CHF"],
    [us, "USD 49.99 (Sale Price)", "49.99 USD"],
    [fr, "EUR 29,99 (Prix TTC)", "29.99 EUR"],
    [uk, "GBP 25 (Gift Card)", "25 GBP"],
    // A count after a code price is not a quote table; more rates or a league table are.
    [de, "EUR 19,99 2 Stück", "19.99 EUR"],
    [de, "1.299,00 EUR 2 Stück", "1299 EUR"],
    [de, "19,99 USD 24,99 USD", "19.99 USD; 24.99 USD"],
    [us, "JPY 161.25 165.30", ""],
    [uk, "ARS 38 26 8 4 91 29 +62 86", ""],
    // Several, a dozen-odd or how many tens of thousands.
    [japan, "十数万円", ""],
    [japan, "数十万円", ""],
    [japan, "何万円もする", ""],
    [china, "几千元", ""],
    [japan, "十万円", "100000 JPY"],
    // SFR and LPS in capitals.
    [fr, "Forfait SFR 100 Go", ""],
    [fr, "Les clients SFR 2 mois offerts", ""],
    [de, "LPS 50 Test", ""],
    [ch, "SFr. 49.90", "49.9 CHF"],
    [ch, "sFr. 49.90", "49.9 CHF"],
    // Words after a "$" price that start with a dollar code.
    [us, "$15 COP costume", "15 USD"],
    [us, "$20 COP-CAR toy", "20 USD"],
    [us, "$1,200 MXN per night", "1200 MXN"],
    [us, "$49.99 CAD Free shipping", "49.99 CAD"]
  ]) {
    assert.equal(read(page, text), expected, `${page[0]}: ${text}`);
  }

  // Abbreviations between words do not name the page's dollar; a picker, "in CAD" and
  // a code beside an amount still do.
  const detected = (options) => detectorForDocument(options).getPageCurrencyDetection();
  for (const [hostname, lang, bodyText, expected] of [
    ["health.example.com", "en-US", "Coronary artery disease (CAD). CAD patients pay $1,200 for a stress test. Untreated CAD.", "USD"],
    ["blog.example.com", "en", "Best CAD software 2026. Free CAD tools. CAD for beginners. Fusion 360 costs $680 per year.", null],
    ["rehab.example.com", "en-US", "Alcohol use disorder (AUD) is common. AUD treatment works. People with AUD pay $1,500.", "USD"],
    ["blog.example.com", "en", "SGD vs Adam. Tuning SGD. Momentum SGD. An RTX 4090 costs $1,599.", null],
    ["fans.example.com", "en-US", "TWD season 11. TWD comics. Best TWD merch: the bat replica is $49.99.", "USD"],
    ["shop.example.com", "en", "CAD ▾\nShop all\n$49.99\n$59.99", "CAD"],
    ["shop.example.com", "en", "All prices in CAD. $49.99 $59.99", "CAD"],
    ["shop.example.com", "en", "Jacket $49.99 CAD\nBoots $129.99 CAD", "CAD"]
  ]) assert.equal(detected({ hostname, lang, bodyText }).currency, expected, bodyText);

  // A label in the address whose language names the same currency still counts.
  const polish = detected({ hostname: "pl.example.com", lang: "pl", bodyText: "Cena 49,99 zł" });
  assert.equal(polish.currency, "PLN");
  assert.ok(polish.signals.includes("country in address"), polish.signals.join());

  // A bare number in a "total" or "amount" element is a count when a count word
  // follows it or a quantity label comes before it.
  const euroPage = detectorForDocument({
    hostname: "www.example.de",
    lang: "de-DE",
    bodyText: "Jacke 49,99 € Schuhe 79,99 €",
    jsonLd: [{ "@type": "Product", offers: { "@type": "Offer", price: 49.99, priceCurrency: "EUR" } }]
  });
  assert.equal(euroPage.getPageCurrencyDetection().confidence, "high");
  const bare = (className, text, parentText) => euroPage.findMatchesForContext(
    text,
    element(className, text, element("", parentText)),
    { fromCurrency: "AUTO", toCurrency: "USD" }
  ).map((match) => `${match.amount} ${match.currency}`).join("; ");
  assert.equal(bare("total-count", "128", "128 Ergebnisse"), "");
  assert.equal(bare("search-results__total", "1.234", "1.234 Produkte gefunden"), "");
  assert.equal(bare("total", "3", "3 Artikel im Warenkorb"), "");
  assert.equal(bare("product-amount", "2", "Menge: 2 Stück"), "");
  assert.equal(bare("total", "49,99", "Summe 49,99"), "49.99 EUR");
}

// Review of 2026-12-23: ranges written tight, size letters before a slash, amounts below
// one, French cents after a spaced euro sign, and a chosen dollar beside another's code.
{
  const reader = (currency, lang, hostname) => {
    const page = detectorForDocument({
      hostname,
      lang,
      metas: [{ selector: "meta[itemprop='priceCurrency']", content: currency }]
    });
    assert.equal(page.getPageCurrencyDetection().currency, currency);
    return (text, fromCurrency = "AUTO") => {
      const matches = page.findMatchesForContext(text, element("", text), { fromCurrency, toCurrency: "CHF" });
      for (const match of matches) {
        assert.equal(text.slice(match.index, match.index + match.raw.length), match.raw, "the page's own text is kept");
      }
      return matches.map((match) => match.amount).join(" ");
    };
  };
  const us = reader("USD", "en-US", "www.example.com");
  const german = reader("EUR", "de-DE", "www.example.de");
  const french = reader("EUR", "fr-FR", "www.example.fr");
  const irish = reader("EUR", "en-IE", "www.example.ie");
  const indian = reader("INR", "en-IN", "www.example.in");
  for (const [read, text, expected] of [
    // The far end is not negative.
    [german, "10€-20€", "10 20"],
    [german, "1.299,00 €-1.499,00 €", "1299 1499"],
    [german, "10€-€20", "10 20"],
    [german, "5 Mio. €-10 Mio. €", "5000000 10000000"],
    [reader("KRW", "ko", "www.example.kr"), "10,000원-20,000원", "10000 20000"],
    [reader("VND", "vi", "www.example.vn"), "199.000₫-299.000₫", "199000 299000"],
    // Nor left out.
    [us, "$50K-$70K", "50000 70000"],
    [us, "5$-10$", "5 10"],
    [us, "$50/hr-$70/hr", "50 70"],
    [us, "$5 million-$10 million", "5000000 10000000"],
    [reader("PLN", "pl", "www.example.pl"), "10 zł-20 zł", "10 20"],
    [reader("IDR", "id", "www.example.co.id"), "Rp15.000-Rp20.000", "15000 20000"],
    [reader("JPY", "ja", "www.example.jp"), "3,000〜5,000円", "3000 5000"],
    // A size letter set off by a space, before a hyphen or a slash.
    [us, "$5 M-$10 M", "5000000 10000000"],
    [us, "$50 K/year", "50000"],
    [indian, "₹50 L-₹1 Cr", "5000000 10000000"],
    [indian, "₹85 L/acre", "8500000"],
    // Clothing sizes and other words after a hyphen or a slash are still not sizes of money.
    [us, "$19.99 M-XL", "19.99"],
    [us, "$19.99 M-$24.99 L", "19.99"],
    [us, "$19.99 M/L", "19.99"],
    [us, "$5-555-1234", ""],
    [german, "UVP 20€ -5€", "20 -5"],
    // Below one, three digits are decimals at both ends.
    [us, "$0.125-0.250", "0.125 0.25"],
    [german, "0,125-0,250 €", "0.125 0.25"],
    [german, "1,789-1,899 €", "1.789 1.899"],
    // "12 €50" is 12.50 in French, and a count and a price elsewhere.
    [french, "Menu 12 €50", "12.5"],
    [french, "1 299 €50", "1299.5"],
    [french, "Menu 12 € et 15 €", "12 15"],
    [irish, "Pack of 12 €50", "50"]
  ]) assert.equal(read(text), expected, text);

  assert.equal(us("$49.99 CAD", "USD"), "");
  assert.equal(us("AUD $49.99", "USD"), "");
  assert.equal(us("100 dollars canadiens", "USD"), "");
  assert.equal(us("$49.99 USD", "USD"), "49.99");
  assert.equal(us("$49.99", "USD"), "49.99");
}

// A browser in Turkish lowercases "I" to "ı", which hid markers written with one.
{
  const turkish = vm.createContext({
    console,
    URL,
    document: {
      body: { innerText: "" },
      documentElement: { innerHTML: "", lang: "en-US" },
      querySelectorAll: () => [],
      querySelector: () => null
    },
    window: { location: { hostname: "www.example.com", href: "https://www.example.com/", pathname: "/" } }
  });
  vm.runInContext(
    "const lower = String.prototype.toLocaleLowerCase;" +
    "String.prototype.toLocaleLowerCase = function () { return lower.call(this, 'tr'); };",
    turkish
  );
  for (const file of ["src/shared/currencies.js", "src/content/number-parser.js", "src/content/detector.js"]) {
    vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), turkish);
  }
  const read = (text) => turkish.CurrencyDetector.findCurrencyMatches(text)
    .map((match) => `${match.amount} ${match.currency}`).join("; ");
  assert.equal(read("RUPIAH 5000"), "5000 IDR");
  assert.equal(read("NIS 2"), "");
}

// Hunt of 2026-12-23: amounts read wrongly on the pages of real shops.
{
  const pageIn = (lang, currency) => {
    const detector = detectorForDocument({ lang, hostname: "shop.example.com", jsonLd: [{ priceCurrency: currency }] });
    const element = { id: "", className: "", textContent: "", parentElement: null, childNodes: [], getAttribute: () => null, closest: () => null };
    return (text, fromCurrency = "AUTO") => detector
      .findMatchesForContext(text, element, { fromCurrency, toCurrency: "XXX" })
      .map((match) => `${match.amount} ${match.currency}`).join(" + ");
  };
  const german = pageIn("de-DE", "EUR");
  const french = pageIn("fr-FR", "EUR");
  const russian = pageIn("ru-RU", "RUB");
  const czech = pageIn("cs-CZ", "CZK");
  const polish = pageIn("pl-PL", "PLN");
  const swedish = pageIn("sv-SE", "SEK");
  const indian = pageIn("en-IN", "INR");
  const canadian = pageIn("en-CA", "CAD");
  const american = pageIn("en-US", "USD");
  const mexican = pageIn("es-MX", "MXN");
  const chinese = pageIn("zh-CN", "CNY");
  for (const [read, text, expected] of [
    // The size word after a range counts once for each end.
    [german, "35-40 k€", "35000 EUR + 40000 EUR"],
    [french, "35 - 40 k€ brut", "35000 EUR + 40000 EUR"],
    [german, "60-70 T€", "60000 EUR + 70000 EUR"],
    [german, "5 - 10 Mio. €", "5000000 EUR + 10000000 EUR"],
    // A number that ends a name is no price, the start of a range is.
    [german, "iPhone 15 - 999 €", "999 EUR"],
    [german, "iPhone 15-999 €", "999 EUR"],
    [german, "Windows 11 – 145 €", "145 EUR"],
    [german, "Größe 42 - 129,99 €", "129.99 EUR"],
    [german, "Levi's 501 - 89 €", "89 EUR"],
    [polish, "Audi A4 2019 - 65 900 zł", "65900 PLN"],
    [swedish, "Storlek 36-38 - 299 kr", "299 SEK"],
    [german, "20 - 30 €", "20 EUR + 30 EUR"],
    [german, "ab 20 - 30 €", "20 EUR + 30 EUR"],
    [german, "Hotel 80-120 €", "80 EUR + 120 EUR"],
    [german, "Damen 19,99 - 29,99 €", "19.99 EUR + 29.99 EUR"],
    [russian, "Гонорар 500 - 800 ₽", "500 RUB + 800 RUB"],
    // Only South Asian money is grouped in twos.
    [russian, "iPhone 15 79 990 ₽", "79990 RUB"],
    [czech, "iPhone 15 23 990 Kč", "23990 CZK"],
    [polish, "Rozmiar 42 12 990 zł", "12990 PLN"],
    [russian, "Квартира 14 119 990 ₽", "14119990 RUB"],
    [indian, "₹15 79 990", "1579990 INR"],
    [indian, "₹5 00 000 - 6 00 000", "500000 INR + 600000 INR"],
    // A range names its dollar once.
    [canadian, "$100-$200 USD", "100 USD + 200 USD"],
    [canadian, "$20 to $30 USD", "20 USD + 30 USD"],
    [american, "CAD $1,299.00 - $1,499.00", "1299 CAD + 1499 CAD"],
    [mexican, "$1,299 - $1,499 USD", "1299 USD + 1499 USD"],
    [american, "AUD $5-10", "5 AUD + 10 AUD"],
    [canadian, "$100 - $73 USD", "100 CAD + 73 USD"],
    [canadian, "Was $20 - Now $35 USD", "20 CAD + 35 USD"],
    [canadian, "$20 - $30", "20 CAD + 30 CAD"],
    // Both ends of a range count, whatever stands around them.
    [chinese, "8.98万-12.98万元", "89800 CNY + 129800 CNY"],
    [german, "EUR 20-30", "20 EUR + 30 EUR"],
    [american, "$20-30.", "20 USD + 30 USD"],
    [american, "$20-30 each", "20 USD + 30 USD"],
    [american, "$5-10 left", ""],
    // The code written after "$" names the dollar.
    [mexican, "$20.00 usd", "20 USD"],
    // Cents after an apostrophe, and a number of reviews after a price.
    [french, "5'50 €", "5.5 EUR"],
    [german, "1.299'50 €", "1299.5 EUR"],
    [american, "$49 500 reviews", "49 USD"],
    [indian, "₹5 lakh crore", "5000000000000 INR"],
    // Counted things are no prices.
    [swedish, "243 produkter", ""]
  ]) assert.equal(read(text), expected, text);
  for (const [code, price] of [["TRY", "TRY 250"], ["MAD", "MAD 250"], ["RUB", "250 RUB"], ["AMD", "AMD 250"]]) {
    assert.equal(pageIn("en-US")(price, code), `250 ${code}`, `${price} with ${code} chosen`);
  }
  assert.equal(american("$100-$200 CAD", "USD"), "", "US dollars chosen, and the range is in Canadian ones");
  assert.equal(american("$100-$200", "USD"), "100 USD + 200 USD");
}

// Shops in countries whose money Twinprice does not have. A page language with a region
// ("ru-RU" in Belarus, "en-US" in Jamaica) made it the money of that region.
for (const [hostname, lang, bodyText, price] of [
  ["shop.example.by", "ru-RU", "Кроссовки 129 руб.\nШапка 29 руб.\nНоски 5,90 руб.", "129 руб."],
  ["shop.example.md", "ro-RO", "Pantofi 499 lei\nX 99 lei\nY 5 lei", "499 lei"],
  ["shop.example.com.jm", "en-US", "Shoes $4,999\nBoots $8,999\nHat $1,999", "$4,999"],
  ["shop.example.tt", "en-US", "Shoes $4,999\nBoots $8,999\nHat $1,999", "$4,999"],
  ["shop.example.com.na", "en-US", "Shoes $4,999\nBoots $8,999\nHat $1,999", "$4,999"],
  ["shop.example.mu", "en-IN", "Rs 499\nRs 99\nRs 1,299", "Rs 499"]
]) {
  const pageDetector = detectorForDocument({ lang, hostname, bodyText });
  assert.equal(pageDetector.getPageCurrencyDetection().currency || null, null, `${hostname} in ${lang}`);
  assert.equal(pageDetector.findCurrencyMatches(price).length, 0, `${price} on ${hostname}`);
}

// The low findings of the hunt of 2026-12-23. The price class is where bare numbers count.
{
  const reader = (lang, currency) => {
    const pageDetector = detectorForDocument({
      lang, hostname: "www.example.com", jsonLd: [{ priceCurrency: currency }]
    });
    return (text, className = "", fromCurrency = "AUTO") => pageDetector.findMatchesForContext(
      text, element(className, text), { fromCurrency, toCurrency: "XXX" }
    ).map(({ amount, currency: code }) => `${amount} ${code}`).join(" + ");
  };
  const american = reader("en-US", "USD");
  const swedish = reader("sv-SE", "SEK");
  const danish = reader("da-DK", "DKK");
  const german = reader("de-DE", "EUR");
  const french = reader("fr-FR", "EUR");
  const swiss = reader("de-CH", "CHF");
  const egyptian = reader("ar-EG", "EGP");
  for (const [read, text, expected, className] of [
    // Sterling and the Sudanese pound share Egypt's word.
    [egyptian, "100 جنيه إسترليني", "100 GBP"],
    [egyptian, "100 جنيه استرليني", "100 GBP"],
    [egyptian, "100 جنيه سوداني", ""],
    [egyptian, "100 جنيه", "100 EGP"],
    // A street, a state and a clothing size are no millions.
    [american, "$1,500 Mill Valley", "1500 USD"],
    [american, "$1,200 Mill St", "1200 USD"],
    [american, "$15 MN residents", "15 USD"],
    [american, "Mens tee $19.99 M Black", "19.99 USD"],
    [american, "$45 M 10-12", "45 USD"],
    [american, "$5 M", "5000000 USD"],
    [american, "$2.35 M Series A", "2350000 USD"],
    [american, "$5 mill", "5000000 USD"],
    // A date, a time, a score and a number of pieces in a price element.
    [american, "12/24/2026", "", "price"],
    [american, "10:30", "", "price"],
    [american, "4.8 / 5", "", "price"],
    [american, "3 x 19.99", "19.99 USD", "price"],
    [american, "19.99", "19.99 USD", "price"],
    [american, "11.6\"", "", "price-labels"],
    [american, "18”", "", "price-labels"],
    [american, "“19.99”", "19.99 USD", "price"],
    // Öre after a colon.
    [swedish, "12:90 kr", "12.9 SEK"],
    [swedish, "Pris 1 299:50 kr", "1299.5 SEK"],
    [swedish, "129:- kr", "129 SEK"],
    // Minus signs.
    [swiss, "CHF-25.00", "-25 CHF"],
    [egyptian, "\u061c-\u200f٢٥٫٠٠ ج.م.\u200f", "-25 EGP"],
    [reader("en-IN", "INR"), "Rs-299", "299 INR"],
    // Punctuation and notes around a price.
    [american, "$1,299.99.", "1299.99 USD"],
    [american, "$9.99²", "9.99 USD"],
    [american, "$5.00,$6.00", "5 USD + 6 USD"],
    [american, "$2.5-million", "2500000 USD"],
    [german, "20 euro cents", "0.2 EUR"],
    [german, "9,99 €¹", "9.99 EUR"],
    [german, "10,-€-20,-€", "10 EUR + 20 EUR"],
    [french, "1 299 CNY", "1299 CNY"],
    [danish, "kr. 99-kr. 149", "99 DKK + 149 DKK"],
    // How much a rate moved.
    [swiss, "CHF+0.06420%", ""],
    [american, "USD/CHF+0.06420%", ""]
  ]) assert.equal(read(text, className), expected, text);
}

console.log("detector tests passed");
