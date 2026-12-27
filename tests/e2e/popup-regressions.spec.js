// The popup and the welcome page, from the hunt of 2026-12-23: searching a currency, typing
// while something is saved, closing the popup on a busy page, and a tab that moves on.
const { test, expect } = require("./fixtures");
const { openPopupForPage, seedExtension } = require("./harness");
const { PROVIDER_CURRENCIES, RATES_BY_BASE } = require("../helpers/extension-state");

const SHOP_A = "https://shop-a.twinprice-fixture.com/a";
const SHOP_B = "https://shop-b.twinprice-fixture.com/b";
const priceOf = (amount) => `<!doctype html><html lang="en-US"><meta itemprop="priceCurrency" content="USD"><p class="price">$${amount}</p></html>`;
const NAMES = { AWG: "Aruban florin", CAD: "Canadian dollar", NAD: "Namibian dollar", RUB: "Russian rouble", UAH: "Ukrainian hryvnia" };

function seed(extensionWorker, { settings, local } = {}) {
  const codes = Object.keys(NAMES);
  return seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", language: "en", ...settings },
    local,
    provider: {
      currencies: [
        ...PROVIDER_CURRENCIES.filter(({ code }) => !NAMES[code]),
        ...Object.entries(NAMES).map(([code, name]) => ({ code, name }))
      ].sort((left, right) => left.code.localeCompare(right.code)),
      ratesByBase: Object.fromEntries(Object.entries(RATES_BY_BASE).map(([base, rates]) => [
        base, { USD: 1.1, ...rates, ...Object.fromEntries(codes.map((code) => [code, 2])) }
      ]))
    }
  });
}

async function serve(page, url, body) {
  await page.route(url, (route) => route.fulfill({ contentType: "text/html; charset=utf-8", body }));
}

async function openShop(context, url = SHOP_A) {
  const shop = await context.newPage();
  await serve(shop, SHOP_A, priceOf("25.00"));
  await serve(shop, SHOP_B, priceOf("30.00"));
  await shop.goto(url);
  return shop;
}

const stored = (extensionWorker, key) => extensionWorker.evaluate(async (name) => (await chrome.storage.sync.get(name))[name], key);

test("typing a currency's code finds that currency first", async ({ context, extensionWorker, extensionId }) => {
  await seed(extensionWorker);
  const popup = await openPopupForPage(context, extensionId, await openShop(context));
  const search = popup.locator("#toCurrencySearch");
  for (const code of ["RUB", "NAD"]) {
    await search.click();
    await search.fill(code);
    await search.press("Enter");
    await expect(search).toHaveValue(code);
    await expect.poll(() => stored(extensionWorker, "toCurrency")).toBe(code);
  }
  await search.click();
  await search.fill("rub");
  await expect(popup.locator("#toCurrencyList [role='option']").first()).toHaveAttribute("data-value", "RUB");
  await expect(popup.locator("#toCurrencyList [role='option'][data-value='AWG']")).toBeVisible();
});

test("text typed in one currency box stays while the other box's choice is saved", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seed(extensionWorker);
  const popup = await openPopupForPage(context, extensionId, await openShop(context));
  await popup.evaluate(() => {
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = async (message) => {
      if (message.type === "UPDATE_SETTINGS") await new Promise((resolve) => setTimeout(resolve, 500));
      return send(message);
    };
  });
  await popup.locator("#fromCurrencySearch").click();
  await popup.locator("#fromCurrencySearch").fill("CHF");
  await popup.locator("#fromCurrencySearch").press("Enter");
  const target = popup.locator("#toCurrencySearch");
  await target.click();
  await target.fill("us");
  await expect.poll(() => stored(extensionWorker, "fromCurrency")).toBe("CHF");
  await popup.waitForTimeout(300);
  await expect(target).toHaveValue("us");
  await target.pressSequentially("d");
  await target.press("Enter");
  await expect(target).toHaveValue("USD");
});

test("a website's choice is saved at once, also when its page is busy", async ({ context, extensionWorker, extensionId }) => {
  const origin = new URL(SHOP_A).origin;
  await seed(extensionWorker, {
    local: { autoConvertSites: { [origin]: true }, siteSourceCurrencies: { [origin]: "USD" } }
  });
  const shop = await openShop(context);
  await expect(shop.locator(".ccp-badge")).toHaveCount(1);
  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.locator("#pageOptions summary").click();
  await expect(popup.locator("#siteMode")).toHaveValue("auto");
  // The page does not answer for five seconds.
  await shop.evaluate(() => {
    setTimeout(() => { const until = Date.now() + 5000; while (Date.now() < until); }, 0);
  });
  await popup.locator("#siteModeButton").click();
  await popup.locator("#siteModeList [data-value='same']").click();
  await popup.locator("#showPagePromptLabel").click();
  // Long before the page answers, also on a computer that is busy itself.
  await popup.waitForTimeout(2000);
  await popup.close();
  expect(await extensionWorker.evaluate(async () => (await chrome.storage.local.get("autoConvertSites")).autoConvertSites)).toEqual({});
  expect(await stored(extensionWorker, "showPagePrompt")).toBe(true);
});

test("the popup follows its tab to another website", async ({ context, extensionWorker, extensionId }) => {
  await seed(extensionWorker);
  const shop = await openShop(context);
  const popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#siteState")).toContainText("shop-a.twinprice-fixture.com");
  await shop.goto(SHOP_B);
  await expect(popup.locator("#siteState")).toContainText("shop-b.twinprice-fixture.com");
  await popup.locator("#pageOptions summary").click();
  await expect(popup.locator("#siteModeButton")).toBeEnabled();
  await popup.locator("#siteModeButton").click();
  await popup.locator("#siteModeList [data-value='auto']").click();
  await expect.poll(() => extensionWorker.evaluate(async () => (await chrome.storage.local.get("autoConvertSites")).autoConvertSites))
    .toEqual({ "https://shop-b.twinprice-fixture.com": true });
});

test("a popup opened before a slow page arrives can convert it once it has", async ({ context, extensionWorker, extensionId }) => {
  await seed(extensionWorker);
  const shop = await context.newPage();
  let answer;
  await shop.route(SHOP_A, async (route) => {
    await new Promise((resolve) => { answer = resolve; });
    await route.fulfill({ contentType: "text/html; charset=utf-8", body: priceOf("25.00") });
  });
  const loading = shop.goto(SHOP_A);
  await expect.poll(() => Boolean(answer)).toBe(true);
  const popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#convertSite")).toBeDisabled();
  answer();
  await loading;
  await expect(popup.locator("#convertSite")).toBeEnabled();
  await popup.locator("#convertSite").click();
  await expect(shop.locator(".ccp-badge")).toHaveCount(1);
});

test("the welcome page's menus can be used from the keyboard", async ({ context, extensionWorker, extensionId }) => {
  await seed(extensionWorker);
  const setup = await context.newPage();
  await setup.goto(`chrome-extension://${extensionId}/onboarding/onboarding.html`);
  const currency = setup.locator("#homeCurrency");
  await expect(currency).toBeEnabled();
  await currency.focus();
  await setup.keyboard.type("usd", { delay: 120 });
  await expect(currency).toBeFocused();
  await expect(currency).toHaveValue("USD");
  await expect(setup.locator("#currencyNote")).toContainText("USD");
  await expect.poll(() => stored(extensionWorker, "toCurrency")).toBe("USD");

  const language = setup.locator("#language");
  await language.focus();
  await setup.keyboard.type("de", { delay: 120 });
  await expect(language).toBeFocused();
  await expect(language).toHaveValue("de");
  await expect.poll(() => stored(extensionWorker, "language")).toBe("de");
  await expect(currency).toHaveValue("USD");
});
