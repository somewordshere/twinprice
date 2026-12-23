const { test, expect } = require("./fixtures");
const { seedExtension, runPageCommand, openPopupForPage, DEFAULT_SHOP_URL } = require("./harness");
const { PROVIDER_CURRENCIES } = require("../helpers/extension-state");

// Bugs found in the review of 2026-12-23, each in the page or the popup as a person meets it.

async function openShop(context, body, { currency = "USD", lang = "en-US" } = {}) {
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="${lang}"><head><meta itemprop="priceCurrency" content="${currency}"></head><body>${body}</body></html>`
  }));
  await page.goto(DEFAULT_SHOP_URL);
  return page;
}

const settings = (values = {}) => ({ settings: { fromCurrency: "AUTO", toCurrency: "EUR", ...values } });
const badges = (page, selector = "") => page.locator(`${selector} .ccp-badge`.trim());
const convert = (extensionWorker) => runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");

function saveUsdToEurRate(extensionWorker, rate) {
  return extensionWorker.evaluate(async (value) => {
    const { ratesCache } = await chrome.storage.local.get("ratesCache");
    ratesCache.bases.USD.rates.EUR = value;
    ratesCache.bases.USD.fetchedAt = new Date().toISOString();
    await chrome.storage.local.set({ ratesCache });
  }, rate);
}

function toolbarNumber(extensionWorker) {
  return extensionWorker.evaluate(async (url) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === url);
    return chrome.action.getBadgeText({ tabId: tab.id });
  }, DEFAULT_SHOP_URL);
}

test("a range keeps both its prices however often the page is converted", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, "<p id=\"loft\">Loft $80-120 a night</p><p id=\"job\">Job $50K-$70K</p>");
  const both = ["≈ 72,00 €", "≈ 108,00 €"];

  await convert(extensionWorker);
  await expect(badges(page, "#loft")).toHaveText(both);
  await expect(badges(page, "#job")).toHaveText(["≈ 45.000,00 €", "≈ 63.000,00 €"]);
  await convert(extensionWorker);
  await expect(badges(page, "#loft")).toHaveText(both);

  await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
  await expect(page.locator("#loft")).toHaveText("Loft $80-120 a night");
  // The text is back in one piece, as the site wrote it.
  expect(await page.locator("#loft").evaluate((node) => node.childNodes.length)).toBe(1);
  await convert(extensionWorker);
  await expect(badges(page, "#loft")).toHaveText(both);

  await saveUsdToEurRate(extensionWorker, 0.5);
  await expect(badges(page, "#loft")).toHaveText(["≈ 40,00 €", "≈ 60,00 €"]);
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ toCurrency: "CHF" }));
  await expect(badges(page, "#loft")).toHaveText(["≈ CHF 64.00", "≈ CHF 96.00"]);
});

test("the far end of a tight range is not a negative price", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, "<p id=\"won\">10,000원-20,000원</p>", { currency: "KRW", lang: "ko" });
  await convert(extensionWorker);
  await expect(badges(page, "#won")).toHaveText(["≈ 5,00 €", "≈ 10,00 €"]);
});

test("a tab left open converts with the newest saved rate", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings({ showPagePrompt: true }));
  const page = await openShop(context, "<p class=\"price\">$100.00</p>");
  await expect(page.locator(".ccp-page-prompt-rate")).toContainText("0.9");
  await saveUsdToEurRate(extensionWorker, 0.5);
  await convert(extensionWorker);
  await expect(badges(page)).toHaveText("≈ 50,00 €");
});

for (const displayMode of ["beside", "replace"]) {
  test(`a size word in an element of its own is part of the price in ${displayMode} mode`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, settings({ displayMode }));
    const body = "<p id=\"gdp\">GDP $31.856<span>&nbsp;</span>trillion, up from $2 in 1950</p>" +
      "<p id=\"deal\">Deal $5 <b>million</b> now</p>";
    const page = await openShop(context, body);
    const before = await page.locator("#gdp").textContent();
    const result = await convert(extensionWorker);
    expect(result.count).toBe(3);
    await expect(badges(page, "#gdp")).toHaveText(["≈ 28.670.400.000.000,00 €", "≈ 1,80 €"]);
    const deal = page.locator("#deal");
    if (displayMode === "replace") {
      expect((await deal.innerText()).replace(/\s+/g, " ")).toBe("Deal≈ 4.500.000,00 € now");
      await expect(page.locator("#gdp")).not.toContainText("trillion", { useInnerText: true });
    } else {
      expect((await deal.innerText()).replace(/\s+/g, " ")).toBe("Deal $5 million≈ 4.500.000,00 € now");
      expect((await page.locator("#gdp").innerText()).replace(/\s+/g, " "))
        .toBe("GDP $31.856 trillion≈ 28.670.400.000.000,00 €, up from $2≈ 1,80 € in 1950");
    }
    expect(await toolbarNumber(extensionWorker)).toBe("3");

    await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
    await expect(page.locator("ccp-conversion")).toHaveCount(0);
    expect(await page.locator("#gdp").textContent()).toBe(before);
    expect(await deal.evaluate((node) => node.outerHTML)).toBe("<p id=\"deal\">Deal $5 <b>million</b> now</p>");
  });
}

test("the toolbar number counts prices the page adds later", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, "<p class=\"price\">$10.00</p><div id=\"more\"></div>");
  await convert(extensionWorker);
  await expect.poll(() => toolbarNumber(extensionWorker)).toBe("1");
  await page.evaluate(() => {
    document.querySelector("#more").innerHTML = "<p class=\"price\">$20.00</p><p class=\"price\">$30.00</p>";
  });
  await expect(badges(page)).toHaveCount(3);
  await expect.poll(() => toolbarNumber(extensionWorker)).toBe("3");
});

test("highlighted code is left alone like plain code", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context,
    "<p id=\"shop\">$10.00</p><pre id=\"block\"><code>cost = <span>\"$100\"</span></code></pre>" +
    "<p id=\"inline\">Set <code><span class=\"price\"><i>$</i><i>5.00</i></span></code></p>");
  await convert(extensionWorker);
  await expect(badges(page, "#shop")).toHaveText("≈ 9,00 €");
  await expect(badges(page, "#block")).toHaveCount(0);
  await expect(badges(page, "#inline")).toHaveCount(0);
});

test("right-click conversion works on text selected in a frame or a field", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, "<p id=\"own\">$10.00</p>");
  const click = (selectionText) => extensionWorker.evaluate(async ({ url, text }) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === url);
    await CurrencyPageActions.handleContextMenuClick({ menuItemId: "convert-selection", selectionText: text }, tab);
  }, { url: DEFAULT_SHOP_URL, text: selectionText });

  await click("$40.00");
  await expect(page.locator(".ccp-toast")).toContainText("$40.00 (USD) = 36,00 €");
  // An older selection in the page does not stand in for the one that was clicked.
  await page.evaluate(() => window.getSelection().selectAllChildren(document.querySelector("#own")));
  await click("$50.00");
  await expect(page.locator(".ccp-toast")).toContainText("$50.00 (USD) = 45,00 €");
  await click("$10.00");
  await expect(page.locator(".ccp-toast")).toContainText("$10.00 (USD) = 9,00 €");
});

test("the popup reads amounts below one, and finds currencies in a Turkish browser", async ({
  context, extensionWorker, extensionId
}) => {
  const usDollar = PROVIDER_CURRENCIES.find(({ code }) => code === "USD");
  const rupee = { ...usDollar, code: "INR", name: "Indian Rupee", symbol: "₹" };
  await seedExtension(extensionWorker, {
    ...settings({ fromCurrency: "USD" }),
    provider: { currencies: [...PROVIDER_CURRENCIES, rupee] }
  });
  const page = await openShop(context, "<p>Shop</p>");
  // A Turkish browser lowercases "I" as "ı".
  await context.addInitScript(() => {
    const lower = String.prototype.toLocaleLowerCase;
    String.prototype.toLocaleLowerCase = function toTurkishLowerCase() { return lower.call(this, "tr"); };
  });
  const popup = await openPopupForPage(context, extensionId, page);
  await popup.locator("#quickAmount").fill("0.125");
  await expect(popup.locator("#quickResult")).toHaveText("0,11 €");
  await popup.locator("#quickAmount").fill("1,250");
  await expect(popup.locator("#quickResult")).toHaveText("1.125,00 €");

  const source = popup.getByRole("combobox", { name: "Source currency", exact: true });
  await source.click();
  await source.fill("indian");
  await expect(popup.locator("[role='option']:visible")).toHaveText([/INR/]);
});
