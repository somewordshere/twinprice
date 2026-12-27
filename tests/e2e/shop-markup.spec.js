// Prices the way shops really build them, from the hunt of 2026-12-23: raised cents, copies
// for screen readers, price filters, units in an element of their own, and shop styles.
const { test, expect } = require("./fixtures");
const { DEFAULT_SHOP_URL, openPopupForPage, runPageCommand, seedExtension } = require("./harness");
const { PROVIDER_CURRENCIES, RATES_BY_BASE } = require("../helpers/extension-state");

// Alone on its page the declared currency is read with certainty; one euro is one unit
// of it, so a badge shows the amount that was read.
function seed(extensionWorker, currency, { settings, local } = {}) {
  return seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", toCurrency: "CHF", language: "en", ...settings },
    local,
    provider: {
      currencies: PROVIDER_CURRENCIES.some(({ code }) => code === currency)
        ? PROVIDER_CURRENCIES
        : [...PROVIDER_CURRENCIES, { code: currency, name: currency }],
      ratesByBase: { ...RATES_BY_BASE, [currency]: { ...RATES_BY_BASE[currency], [currency]: 1, CHF: 1 } }
    }
  });
}

async function openShop(context, body, { currency = "USD", lang = "en-US", url = DEFAULT_SHOP_URL } = {}) {
  const page = await context.newPage();
  await page.route(url, (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="${lang}"><head><meta itemprop="priceCurrency" content="${currency}"></head><body>${body}</body></html>`
  }));
  await page.goto(url);
  return page;
}

const convert = (worker) => runPageCommand(worker, "RUN_SITE_CONVERSION");
// The amounts in the badges of an element, as plain numbers.
const amounts = (page, selector) => page.locator(`${selector} .ccp-badge`).evaluateAll((badges) =>
  badges.map((badge) => Number(badge.shadowRoot.textContent.replace(/[^\d.]/g, ""))));
const SMALL = "font-size:14px";
const HIDDEN = "position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0)";
const RAISED = {
  sup: "$49<sup>99</sup>",
  spans: `<span>$</span><span>49</span><span style="vertical-align:super;${SMALL}">99</span>`,
  allRaised: "<sup>$</sup>49<sup>99</sup>",
  inlineBlock: `$49<span style="display:inline-block;${SMALL}">99</span>`,
  flex: `<span style="display:inline-flex"><span>$</span><span>49</span><span style="${SMALL}">99</span></span>`,
  point: "$49<sup>.99</sup>"
};

test("raised cents belong to the price, alone and in a sentence", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "USD");
  const page = await openShop(context, `<style>p{font:28px sans-serif}</style>
    ${Object.entries(RAISED).map(([id, html]) => `<p id="${id}">${html}</p>`).join("")}
    <p id="thousands">$1,299<sup>95</sup></p>
    <p id="sentence">Now $20<sup>50</sup> instead of $30<sup>75</sup> each</p>
    <p id="note">Costs $49<a href="#n"><sup>12</sup></a></p>
    <p id="year">Costs $49 <b>24</b> months</p>`);
  await convert(extensionWorker);
  await expect(page.locator("#sup .ccp-badge")).toHaveCount(1);
  for (const id of Object.keys(RAISED)) expect(await amounts(page, `#${id}`), id).toEqual([49.99]);
  expect(await amounts(page, "#thousands")).toEqual([1299.95]);
  expect(await amounts(page, "#sentence")).toEqual([20.5, 30.75]);
  // A footnote is not cents, nor is a number of months.
  expect(await amounts(page, "#note")).toEqual([49]);
  expect(await amounts(page, "#year")).toEqual([49]);
  await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
  await expect(page.locator("#sentence")).toHaveText("Now $2050 instead of $3075 each");
  await expect(page.locator("ccp-conversion")).toHaveCount(0);
});

test("a selected price keeps its raised cents apart", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "USD");
  const page = await openShop(context, `<style>p{font:28px sans-serif;margin:34px 10px}</style>
    ${Object.entries(RAISED).map(([id, html]) => `<p><span id="${id}">${html}</span></p>`).join("")}`);
  const control = page.locator(".ccp-selection-popup");
  for (const id of Object.keys(RAISED)) {
    await expect(async () => {
      await page.mouse.click(700, 5);
      const box = await page.locator(`#${id}`).boundingBox();
      await page.mouse.move(box.x - 3, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width + 4, box.y + box.height / 2, { steps: 4 });
      await page.mouse.up();
      await expect(control).toHaveText("Convert selection", { timeout: 1500 });
    }, id).toPass({ timeout: 15_000 });
    await control.click();
    await expect(control, id).toContainText("49.99");
  }
});

test("the ends of a price filter are not one price", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "EUR");
  const page = await openShop(context, `
    <div id="ends"><div class="bloc" id="filter-price"><div class="sliders noUi-target" id="slider-filter-price"><div class="noUi-base"><div class="noUi-origin"><div class="noUi-handle"><div class="noUi-tooltip">399</div></div></div><div class="noUi-connect"></div><div class="noUi-origin"><div class="noUi-handle"><div class="noUi-tooltip">9100</div></div></div></div></div></div></div>
    <div id="scale"><div class="cp-range-slider__price-range noUi-target"><div class="noUi-base"></div><div class="noUi-pips"><div class="noUi-value">3579</div><div class="noUi-value">15482</div><div class="noUi-value">27386</div><div class="noUi-value">400329</div></div></div></div>
    <p class="price" id="digits"><span>1</span><span>2</span><span>9</span> €</p>
    <p class="price" id="real">399€</p>`, { currency: "EUR", lang: "fr-FR" });
  await convert(extensionWorker);
  await expect(page.locator("#real .ccp-badge")).toHaveCount(1);
  expect(await amounts(page, "#ends")).toEqual([]);
  expect(await amounts(page, "#scale")).toEqual([]);
  // Digits drawn side by side are one number.
  expect(await amounts(page, "#digits")).toEqual([129]);
});

test("the converted price is written where people see it, not in the copy for screen readers", async ({
  context,
  extensionWorker
}) => {
  await seed(extensionWorker, "EUR");
  const page = await openShop(context, `
    <div class="card" id="aliexpress"><span class="copy" style="${HIDDEN}">20,79€</span><span aria-hidden="true">20,79€</span></div>
    <div class="card" id="airbnb"><span aria-hidden="true">€323&nbsp;total</span><span class="copy v43phtg" style="${HIDDEN}">€323 total</span></div>
    <div class="card" id="verkkokauppa"><span class="copy sr_true" style="${HIDDEN}">Hinta 699,99 €.</span><span><data class="stm-price__currentData">699<small>,99</small></data></span></div>
    <div class="card" id="mailchimp"><div aria-hidden="true" style="display:flex;font-size:40px"><div>€</div><div>15</div><div style="font-size:18px">90</div></div><p class="copy screen-reader-only" style="${HIDDEN}"><span>€15.90</span> pro Monat</p></div>`,
  { currency: "EUR", lang: "de" });
  await convert(extensionWorker);
  for (const [id, amount] of Object.entries({ aliexpress: 20.79, airbnb: 323, verkkokauppa: 699.99, mailchimp: 15.9 })) {
    await expect(page.locator(`#${id} .ccp-badge`), id).toHaveCount(1);
    expect(await amounts(page, `#${id}`), id).toEqual([amount]);
    await expect(page.locator(`#${id} .copy .ccp-badge`), id).toHaveCount(0);
    expect(await page.locator(`#${id} .ccp-badge`).evaluate((badge) => badge.getBoundingClientRect().width), id).toBeGreaterThan(20);
  }
});

test("ten thousand yen in an element of its own belongs to the number before it", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "JPY");
  const page = await openShop(context, `
    <p id="car"><span>174</span><span>.7</span> <span>万円</span></p>
    <dl><dd id="plan"><span>176.7</span>万円</dd></dl>
    <div id="rent"><span>10.6</span>万円</div>
    <p id="whole">14.8万円</p>`, { currency: "JPY", lang: "ja" });
  await convert(extensionWorker);
  await expect(page.locator("#whole .ccp-badge")).toHaveCount(1);
  expect(await amounts(page, "#car")).toEqual([1747000]);
  expect(await amounts(page, "#plan")).toEqual([1767000]);
  expect(await amounts(page, "#rent")).toEqual([106000]);
  expect(await amounts(page, "#whole")).toEqual([148000]);
});

test("currency words convert in small and in capital letters", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "EUR");
  const words = ["29 euro", "29 euros", "29 EUROS", "29 Euros", "29 евро", "256 599 euro"];
  const page = await openShop(context, `${words.map((text, index) => `<div id="w${index}">${text}</div>`).join("")}
    <div id="none">The europium sample weighs 29 grams</div>`, { currency: "EUR", lang: "bg" });
  await convert(extensionWorker);
  await expect(page.locator("#w0 .ccp-badge")).toHaveCount(1);
  for (const [index, text] of words.entries()) {
    expect(await amounts(page, `#w${index}`), text).toEqual([text.startsWith("256") ? 256599 : 29]);
  }
  await expect(page.locator("#none .ccp-badge")).toHaveCount(0);
});

test("a shop's own rules for the spans in its prices leave its price as it was", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "USD");
  const page = await openShop(context, `<style>
      .price { color: rgb(255, 255, 255); background: #004797; font: 700 16px/26px Arial }
      .price span { display: flex; width: 50px; font-size: 8px; color: rgb(200, 200, 200); background: #fff }
      :not(:defined) { visibility: hidden }
    </style><p class="price" id="styled">$1,699.03</p><p class="price" id="hidden" style="visibility:hidden">$20.00</p>`);
  const look = () => page.locator("#styled").evaluate((price) => {
    const style = getComputedStyle(price.querySelector(".ccp-original") || price);
    return { color: style.color, size: style.fontSize, visibility: style.visibility };
  });
  const before = await look();
  await convert(extensionWorker);
  await expect(page.locator("#styled .ccp-badge")).toBeVisible();
  await expect(page.locator("#styled .ccp-original")).toHaveText("$1,699.03");
  expect(await look()).toEqual(before);
  // A price the shop hides stays hidden.
  await expect(page.locator("#hidden")).toBeHidden();
  for (const badge of await page.locator("#hidden .ccp-badge").all()) await expect(badge).toBeHidden();
});

test("a price sold out in place leaves with its converted price", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "PLN");
  const page = await openShop(context, `<p id="sold">Od 5,00 zł dzisiaj</p><p id="kept">10,00 zł</p>`, { currency: "PLN", lang: "pl-PL" });
  await convert(extensionWorker);
  await expect(page.locator("#sold .ccp-badge")).toHaveCount(1);
  await page.locator("#sold").evaluate((element) => { element.firstChild.data = "Wyprzedane "; });
  await expect(page.locator("#sold")).toHaveText("Wyprzedane");
  await expect(page.locator("#kept .ccp-badge")).toHaveCount(1);
  await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
  await expect(page.locator("#sold")).toHaveText("Wyprzedane");
});

test("prices that load late on a remembered website bring no 'No prices found'", async ({ context, extensionWorker }) => {
  const url = "https://late-shop.twinprice-fixture.com/catalog";
  await seed(extensionWorker, "USD", {
    settings: { showPagePrompt: true },
    local: { autoConvertSites: { [new URL(url).origin]: true } }
  });
  const load = (delay) => `<h1>Shop</h1><div id="list">Loading</div><script>setTimeout(() => {
    document.querySelector("#list").innerHTML = "<p>Helmet <span>$100.00</span></p><p>Bell <span>$20.00</span></p>";
  }, ${delay})</script>`;
  const notices = async (page) => [await page.locator(".ccp-toast").count(), await page.locator(".ccp-page-prompt").count()];

  const soon = await openShop(context, load(1500), { url });
  await expect(soon.locator(".ccp-badge")).toHaveCount(2);
  await soon.waitForTimeout(2500);
  expect(await notices(soon)).toEqual([0, 0]);
  await soon.close();

  // Later still, the notice comes first and leaves when the prices convert.
  const late = await openShop(context, load(5000), { url });
  await expect(late.locator(".ccp-toast")).toBeVisible();
  await expect(late.locator(".ccp-badge")).toHaveCount(2);
  await expect.poll(() => notices(late)).toEqual([0, 0]);
});

test("a currency chosen with the mouse closes its list, and every theme and language can be clicked", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seed(extensionWorker, "USD", { settings: { fromCurrency: "USD" } });
  const page = await openShop(context, `<p class="price">$25.00</p>`);
  const popup = await openPopupForPage(context, extensionId, page);
  await popup.setViewportSize({ width: 420, height: 600 });
  await popup.locator("#toCurrencySearch").click();
  await popup.locator("#toCurrencyList [data-value='EUR']").click();
  await expect.poll(() => extensionWorker.evaluate(async () => (await chrome.storage.sync.get("toCurrency")).toCurrency)).toBe("EUR");
  await popup.waitForTimeout(500);
  await expect(popup.locator("#toCurrencyList")).toBeHidden();

  await popup.locator("#pageOptions summary").click();
  for (const id of ["theme", "language"]) {
    await popup.locator(`#${id}Button`).click();
    // With the wheel only: Playwright's own clicks scroll to places a mouse cannot reach.
    const button = await popup.locator(`#${id}Button`).boundingBox();
    const reached = new Set();
    let total = 0;
    for (let turn = 0; turn < 25; turn += 1) {
      const seen = await popup.locator(`#${id}List`).evaluate((list) => [...list.children].map((choice) => {
        const box = choice.getBoundingClientRect();
        return document.elementFromPoint(box.x + 12, box.y + box.height / 2) === choice;
      }));
      total = seen.length;
      seen.forEach((visible, index) => visible && reached.add(index));
      if (reached.size === total) break;
      await popup.mouse.move(button.x + 20, Math.min(button.y + button.height + 20, 590));
      await popup.mouse.wheel(0, 40);
      await popup.waitForTimeout(60);
    }
    expect(total, id).toBeGreaterThan(2);
    expect(reached.size, id).toBe(total);
    await popup.keyboard.press("Escape");
  }
});

test("small cents after the euro sign belong to the price", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "EUR");
  const page = await openShop(context, `<div class="price" id="a"> 1&nbsp;299€<sup>95</sup></div><p id="b">849€95</p>`, {
    currency: "EUR", lang: "fr-FR"
  });
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await expect(page.locator(".ccp-badge")).toHaveCount(2);
  expect(await amounts(page, "#a")).toEqual([1299.95]);
  expect(await amounts(page, "#b")).toEqual([849.95]);
});

test("star ratings and the number of products are no prices", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "SEK");
  const words = ["Produkte", "produits", "produkter", "varor", "träffar", "tuotetta", "produktů", "termék", "produse", "ürün", "προϊόντα", "товарів", "منتج", "items"];
  const page = await openShop(context, `<div class="rate-item"><div class="rate-item__total">4.9</div></div>
    ${words.map(() => `<div><p class="total-count"></p></div>`).join("")}<p id="price">4 995 kr</p>
    <script>document.querySelectorAll(".total-count").forEach((count, index) => count.append("243", " " + ${JSON.stringify(words)}[index]));</script>`, {
    currency: "SEK", lang: "sv-SE"
  });
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(await amounts(page, "#price")).toEqual([4995]);
  await expect(page.locator(".ccp-badge")).toHaveCount(1);
});

test("a sale price keeps its decimals when they stand in an element of their own", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "SEK");
  const page = await openShop(context, `<div id="x"><span class="plp-price"><span aria-hidden="true">
    <span class="plp-price__nowrap"><span class="plp-price__integer">3 496</span></span><span class="plp-price__decimal"><span class="plp-price__separator">,</span>50</span></span>
    <span style="${HIDDEN}">Pris 3496,50</span></span></div>`, { currency: "SEK", lang: "sv-SE" });
  await convert(extensionWorker);
  await expect.poll(() => amounts(page, "#x")).toEqual([3496.5]);
});

test("a price in a box without a font size gets a converted price one can read", async ({ context, extensionWorker }) => {
  await seed(extensionWorker, "USD");
  const page = await openShop(context, `<div id="x" class="price" style="font-size:0"><span style="font-size:20px">$</span><span style="font-size:28px">49</span><span style="font-size:14px">.99</span></div>`);
  await convert(extensionWorker);
  await expect(page.locator("#x .ccp-badge")).toHaveCount(1);
  expect((await page.locator("#x .ccp-badge").boundingBox()).width).toBeGreaterThan(40);
});
