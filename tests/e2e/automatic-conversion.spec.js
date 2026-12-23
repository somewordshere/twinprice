const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("./fixtures");
const { chooseSetting, seedExtension } = require("./harness");

const SHOP_URL = "https://automatic-shop.twinprice-fixture.com/catalog";
const SHOP_ORIGIN = new URL(SHOP_URL).origin;
const SHOP_HOST = new URL(SHOP_URL).hostname;
const SHOP_MENU = `On ${SHOP_HOST}`;
const SHOP_HTML = fs.readFileSync(path.resolve(__dirname, "../fixtures/shop.html"), "utf8");
const REMEMBERED = {
  autoConvertSites: { [SHOP_ORIGIN]: true },
  siteSourceCurrencies: { [SHOP_ORIGIN]: "USD" }
};
// Long enough for a page to answer a setting it should have left alone.
const SETTLE_MS = 800;

async function openShop(context, body = SHOP_HTML) {
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body
  }));
  await shop.goto(SHOP_URL);
  return shop;
}

// A click on the toolbar button tells the popup the page's address (activeTab). The same
// document opened in a tab is not told, so the test supplies it.
async function openOptions(context, extensionId, shop) {
  const popup = await context.newPage();
  await popup.addInitScript((url) => {
    const query = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = async (filter) => (await query(filter)).map((tab) => (tab.active ? { ...tab, url } : tab));
    chrome.permissions.request = async () => true;
  }, shop.url());
  await shop.bringToFront();
  await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  await popup.bringToFront();
  await popup.locator("#openPageOptions").click();
  return popup;
}

function saved(extensionWorker, key) {
  return extensionWorker.evaluate(async (name) => (await chrome.storage.sync.get(name))[name], key);
}

function saveDirectly(extensionWorker, area, values) {
  return extensionWorker.evaluate(({ area, values }) => chrome.storage[area].set(values), { area, values });
}

async function pickShape(extensionWorker, popup, shape) {
  await popup.locator(`input[name=convertedShape][value=${shape}]`).evaluate((input) => input.click());
  await expect.poll(() => saved(extensionWorker, "convertedShape")).toBe(shape);
}

function addPrice(shop, text) {
  return shop.evaluate((value) => {
    const price = document.createElement("p");
    price.className = "price";
    price.textContent = value;
    document.body.append(price);
  }, text);
}

for (const [scope, seed] of [
  ["every website", { settings: { autoConvertAllSites: true } }],
  ["this website", { local: REMEMBERED }]
]) {
  test(`restored prices stay restored when another setting changes, with automatic conversion for ${scope}`, async ({
    context,
    extensionWorker,
    extensionId
  }) => {
    await seedExtension(extensionWorker, {
      ...seed,
      settings: { fromCurrency: "USD", showPagePrompt: false, ...seed.settings }
    });
    const shop = await openShop(context);
    const badges = shop.locator("ccp-conversion");
    await expect(badges).not.toHaveCount(0);
    const popup = await openOptions(context, extensionId, shop);
    const restore = popup.getByRole("button", { name: "Restore original prices" });
    await restore.click();
    await expect(badges).toHaveCount(0);
    await expect(restore).toBeHidden();

    await pickShape(extensionWorker, popup, "pill");
    await shop.waitForTimeout(SETTLE_MS);
    await expect(badges).toHaveCount(0);

    await popup.locator("#showPagePromptLabel").click();
    await expect.poll(() => saved(extensionWorker, "showPagePrompt")).toBe(true);
    await shop.waitForTimeout(SETTLE_MS);
    await expect(badges).toHaveCount(0);

    // Asking for a conversion still converts, and a new visit is automatic again.
    await popup.getByRole("button", { name: "Convert page prices" }).click();
    await expect(badges).not.toHaveCount(0);
    await restore.click();
    await expect(badges).toHaveCount(0);
    await shop.reload();
    await expect(badges).not.toHaveCount(0);
  });
}

test("a closed conversion notification stays closed when the look of prices changes", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await openShop(context);
  await shop.locator(".ccp-page-prompt-close").click();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  const popup = await openOptions(context, extensionId, shop);

  await pickShape(extensionWorker, popup, "pill");
  await shop.waitForTimeout(SETTLE_MS);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
});

test("turning off automatic conversion while rates load puts prices back, even after another switch", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true, autoConvertAllSites: true }
  });
  await extensionWorker.evaluate(async () => {
    await chrome.storage.local.remove("ratesCache");
    const answer = globalThis.fetch;
    const released = new Promise((resolve) => { globalThis.__releaseRates = resolve; });
    globalThis.fetch = async (...request) => {
      globalThis.__ratesAsked = true;
      await released;
      return answer(...request);
    };
  });
  const shop = await openShop(context);
  await expect.poll(() => extensionWorker.evaluate(() => globalThis.__ratesAsked)).toBe(true);
  // Watched from here, as the prices may convert for a moment before they go back.
  await shop.evaluate(() => {
    globalThis.__converted = false;
    new MutationObserver(() => {
      if (document.querySelector("ccp-conversion")) globalThis.__converted = true;
    }).observe(document.body, { childList: true, subtree: true });
  });

  await saveDirectly(extensionWorker, "sync", { showPagePrompt: false });
  await shop.waitForTimeout(200);
  await saveDirectly(extensionWorker, "sync", { autoConvertAllSites: false });
  await shop.waitForTimeout(200);
  await extensionWorker.evaluate(() => globalThis.__releaseRates());

  await expect.poll(() => shop.evaluate(() => globalThis.__converted)).toBe(true);
  await shop.waitForTimeout(SETTLE_MS);
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
});

for (const [how, area, values] of [
  ["the switch is turned off", "sync", { autoConvertAllSites: false }],
  ["another tab stops offering here", "local", { quietSites: { [SHOP_ORIGIN]: true } }]
]) {
  test(`prices converted once rates are back go back too when ${how}`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, {
      settings: { fromCurrency: "USD", showPagePrompt: true, autoConvertAllSites: true }
    });
    await extensionWorker.evaluate(async () => {
      await chrome.storage.local.remove("ratesCache");
      const answer = globalThis.fetch;
      globalThis.__ratesDown = true;
      globalThis.fetch = async (...request) => {
        const url = typeof request[0] === "string" ? request[0] : request[0].url;
        if (globalThis.__ratesDown && url.includes("rates")) throw new TypeError("Failed to fetch");
        return answer(...request);
      };
    });
    const shop = await openShop(context);
    const badges = shop.locator("ccp-conversion");
    // The offer appears once the automatic conversion has failed.
    await expect(shop.locator(".ccp-page-prompt")).toBeVisible({ timeout: 15_000 });
    await expect(badges).toHaveCount(0);

    await extensionWorker.evaluate(() => { globalThis.__ratesDown = false; });
    await addPrice(shop, "$77.00");
    await expect(badges).not.toHaveCount(0);

    await saveDirectly(extensionWorker, area, values);
    await expect(badges).toHaveCount(0);
    await addPrice(shop, "$88.00");
    await shop.waitForTimeout(1500);
    await expect(badges).toHaveCount(0);
  });
}

test("on a page that converted by itself, AUTO knows the currency and the amount converter is there", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "AUTO", autoConvertAllSites: true } });
  const shop = await openShop(context);
  await expect(shop.locator("ccp-conversion")).not.toHaveCount(0);

  const popup = await openOptions(context, extensionId, shop);
  await expect(popup.locator("#quickConverter")).toBeVisible();
  await expect(popup.locator("#quickResult")).toContainText("0,90");
  await expect(popup.locator("#rateFrom")).toHaveText("USD");
  await expect(popup.locator("#rateMetaText")).not.toContainText("Convert once");
  await expect(popup.getByRole("button", { name: "Restore original prices" })).toBeEnabled();
});

test("Restore original prices comes and goes with the prices the page converts by itself", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "AUTO", showPagePrompt: true } });
  const shop = await openShop(context);
  const badges = shop.locator("ccp-conversion");
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  const popup = await openOptions(context, extensionId, shop);
  const restore = popup.getByRole("button", { name: "Restore original prices" });
  await expect(restore).toBeHidden();
  await expect(popup.locator("#quickConverter")).toBeHidden();

  await chooseSetting(popup, SHOP_MENU, "auto");
  await expect(badges).not.toHaveCount(0);
  await expect(restore).toBeEnabled();
  await expect(popup.locator("#quickResult")).toContainText("0,90");
  await chooseSetting(popup, SHOP_MENU, "same");
  await expect(badges).toHaveCount(0);
  await expect(restore).toBeHidden();

  const everywhere = popup.locator("#autoConvertAllSites");
  await everywhere.evaluate((input) => input.click());
  await expect(badges).not.toHaveCount(0);
  await expect(restore).toBeEnabled();
  await everywhere.evaluate((input) => input.click());
  await expect(badges).toHaveCount(0);
  await expect(restore).toBeHidden();
});

test("while Twinprice is paused, the website menu says so instead of promising a notification", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await openShop(context);
  const popup = await openOptions(context, extensionId, shop);
  const help = popup.locator("#siteModeHelp");
  await expect(help).toHaveText("The conversion notification appears here when there are prices.");

  await popup.locator("#enabled").evaluate((input) => input.click());
  await expect(help).toHaveText("Converter is off.");
  await chooseSetting(popup, SHOP_MENU, "auto");
  await expect(help).toHaveText("Converter is off. Automatic conversion is paused; the site choice remains.");
  await popup.locator("#enabled").evaluate((input) => input.click());
  await expect(help).toHaveText(`Converts prices automatically on ${SHOP_HOST}.`);
});

test("saving a setting on a browser page keeps the popup's notice and shows no error", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const page = await context.newPage();
  await page.goto("chrome://version");
  const popup = await openOptions(context, extensionId, page);
  const status = popup.locator("#status");
  await expect(status).toHaveAttribute("data-kind", "warning");
  const notice = await status.textContent();

  await popup.locator("#showPagePromptLabel").click();
  await expect.poll(() => saved(extensionWorker, "showPagePrompt")).toBe(false);
  await popup.waitForTimeout(SETTLE_MS);
  await expect(status).toHaveText(notice);
  await expect(status).toHaveAttribute("data-kind", "warning");
});
