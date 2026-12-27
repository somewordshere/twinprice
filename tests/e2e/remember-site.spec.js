const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("./fixtures");
const { chooseSetting, seedExtension, waitForAnimations } = require("./harness");

const SHOP_URL = "https://remember-shop.twinprice-fixture.com/catalog?page=2";
const SHOP_ORIGIN = "https://remember-shop.twinprice-fixture.com";
const SHOP_HTML = fs.readFileSync(path.resolve(__dirname, "../fixtures/shop.html"), "utf8");

function serve(page, url, body) {
  return page.route(url, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body
  }));
}

function rememberedSites(extensionWorker) {
  return extensionWorker.evaluate(async () => (
    (await chrome.storage.local.get("autoConvertSites")).autoConvertSites || {}
  ));
}

test("a converted page offers to convert the site on every visit, and the next visit converts by itself", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);

  const prompt = shop.locator(".ccp-page-prompt");
  const remember = prompt.locator(".ccp-page-prompt-remember");
  await expect(prompt).toBeVisible();
  // Nothing has been converted yet, so there is nothing to keep.
  await expect(remember).toBeHidden();

  await prompt.getByRole("button", { name: "Convert prices" }).click();
  await expect(prompt).toHaveAttribute("data-state", "success");
  await expect(remember).toBeVisible();

  await remember.getByRole("button", { name: "Always convert on this site" }).click();
  await expect(remember.locator(".ccp-page-prompt-remember-note"))
    .toHaveText("Done. This site will now convert automatically.");
  await expect(remember).toHaveAttribute("data-state", "success");
  await expect(remember.getByRole("button", { name: "Always convert on this site" })).toBeHidden();
  // Saving the site leaves the converted prices and the Undo button in place.
  await expect(prompt.getByRole("button", { name: "Undo" })).toBeVisible();
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  // The same record the popup's "Convert automatically" choice reads and writes.
  expect(await rememberedSites(extensionWorker)).toEqual({ [SHOP_ORIGIN]: true });

  // The next visit converts without asking.
  await shop.reload();
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
});

test("the offer to keep converting a site is not repeated where it would change nothing", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);

  const prompt = shop.locator(".ccp-page-prompt");
  const remember = prompt.locator(".ccp-page-prompt-remember");
  await prompt.getByRole("button", { name: "Convert prices" }).click();
  await expect(remember).toBeVisible();

  // Undo hides the offer, and converting again brings it back.
  await prompt.getByRole("button", { name: "Undo" }).click();
  await expect(prompt.getByRole("button", { name: "Convert again" })).toBeVisible();
  await expect(remember).toBeHidden();
  await prompt.getByRole("button", { name: "Convert again" }).click();
  await expect(remember).toBeVisible();

  // Once the popup saves the site, a later conversion on it does not offer again.
  await extensionWorker.evaluate(async (origin) => {
    await chrome.storage.local.set({
      autoConvertSites: { [origin]: true },
      siteSourceCurrencies: { [origin]: "USD" }
    });
  }, SHOP_ORIGIN);
  await prompt.getByRole("button", { name: "Undo" }).click();
  await prompt.getByRole("button", { name: "Convert again" }).click();
  await expect(prompt).toHaveAttribute("data-state", "success");
  // Give the status check time to answer before asserting that nothing appeared.
  await shop.waitForTimeout(300);
  await expect(remember).toBeHidden();
});

function quietSites(extensionWorker) {
  return extensionWorker.evaluate(async () => (
    (await chrome.storage.local.get("quietSites")).quietSites || {}
  ));
}

test("'Not on this site' closes the offer, keeps it away on later visits, and Undo brings it back", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);

  const prompt = shop.locator(".ccp-page-prompt");
  const quiet = prompt.getByRole("button", { name: "Not on this site" });
  await expect(quiet).toBeVisible();

  await quiet.click();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  const toast = shop.locator(".ccp-toast");
  await expect(toast).toContainText("Twinprice won't offer to convert on this site.");
  expect(await quietSites(extensionWorker)).toEqual({ [SHOP_ORIGIN]: true });

  // Undo removes the choice and offers the conversion again on the same page.
  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  expect(await quietSites(extensionWorker)).toEqual({});

  // Choosing it again holds across a reload: no offer, nothing converted.
  await shop.locator(".ccp-page-prompt").getByRole("button", { name: "Not on this site" }).click();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  await shop.reload();
  await shop.waitForTimeout(1500);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
});

function pagePromptSetting(extensionWorker) {
  return extensionWorker.evaluate(async () => (
    (await chrome.storage.sync.get("showPagePrompt")).showPagePrompt
  ));
}

test("'Never show this' turns the offer off on every website, and Undo brings it back", async ({
  context,
  extensionWorker
}) => {
  const otherUrl = "https://other-shop.twinprice-fixture.com/catalog";
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  const other = await context.newPage();
  await serve(other, otherUrl, SHOP_HTML);
  await other.goto(otherUrl);
  await expect(other.locator(".ccp-page-prompt")).toBeVisible();
  // Focus keeps the offer from leaving by itself, so only the setting can close it.
  await other.locator(".ccp-page-prompt-action").focus();
  await shop.bringToFront();

  const prompt = shop.locator(".ccp-page-prompt");
  await prompt.getByRole("button", { name: "Never show this" }).click();
  await expect(prompt).toHaveCount(0);
  await expect(other.locator(".ccp-page-prompt")).toHaveCount(0);
  const toast = shop.locator(".ccp-toast");
  await expect(toast).toContainText("The conversion notification won't appear on websites anymore.");
  expect(await pagePromptSetting(extensionWorker)).toBe(false);
  // It is not a choice about this site.
  expect(await quietSites(extensionWorker)).toEqual({});
  // The notice outlives the settings change it caused, so Undo stays reachable.
  await shop.waitForTimeout(500);

  await toast.getByRole("button", { name: "Undo" }).click();
  await expect(prompt).toBeVisible();
  expect(await pagePromptSetting(extensionWorker)).toBe(true);

  await prompt.getByRole("button", { name: "Never show this" }).click();
  await expect(prompt).toHaveCount(0);
  await other.reload();
  await other.waitForTimeout(1500);
  await expect(other.locator(".ccp-page-prompt")).toHaveCount(0);
});

test("the offer's 'Not on this site' and 'Never show this' buttons are gone once the prompt has been used", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);

  const prompt = shop.locator(".ccp-page-prompt");
  await prompt.getByRole("button", { name: "Convert prices" }).click();
  await expect(prompt).toHaveAttribute("data-state", "success");
  await expect(prompt.getByRole("button", { name: "Not on this site" })).toBeHidden();
  await expect(prompt.getByRole("button", { name: "Never show this" })).toBeHidden();
});

test("a site marked 'Not on this site' is skipped by 'Convert all websites automatically'", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true, autoConvertAllSites: true },
    local: { quietSites: { [SHOP_ORIGIN]: true } }
  });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await shop.waitForTimeout(1500);
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  // Another site still converts by itself.
  const other = await context.newPage();
  const otherUrl = "https://other-shop.twinprice-fixture.com/catalog";
  await serve(other, otherUrl, SHOP_HTML);
  await other.goto(otherUrl);
  await expect(other.locator("ccp-conversion").first()).toBeVisible();
});

// A click on the toolbar button tells the popup the page's address (activeTab). The same
// document opened in a tab is not told, so the test supplies it.
async function openPopupKnowingAddress(context, extensionId, shop) {
  const popup = await context.newPage();
  await popup.addInitScript((url) => {
    const query = chrome.tabs.query.bind(chrome.tabs);
    chrome.tabs.query = async (filter) => (await query(filter)).map((tab) => (tab.active ? { ...tab, url } : tab));
  }, shop.url());
  await shop.bringToFront();
  await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  // It has read which tab is active. Browsers slow background tabs down, so each tab
  // is brought to the front before it is used.
  await popup.bringToFront();
  return popup;
}

async function chooseSiteMode(popup, shop, mode) {
  await popup.bringToFront();
  await chooseSetting(popup, `On ${new URL(shop.url()).hostname}`, mode);
}

test("the popup's website menu switches between its three choices, and 'same' follows the switches", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  const host = new URL(SHOP_URL).hostname;
  const popup = await openPopupKnowingAddress(context, extensionId, shop);
  await popup.locator("#openPageOptions").click();
  const menu = popup.getByRole("combobox", { name: `On ${host}`, exact: true });
  const help = popup.locator("#siteModeHelp");
  await expect(menu).toHaveText("Same as all websites");
  await expect(help).toHaveText("The conversion notification appears here when there are prices.");

  await chooseSiteMode(popup, shop, "auto");
  await expect(menu).toHaveText("Convert automatically");
  await expect(menu).toBeFocused();
  await expect(help).toContainText(`Converts prices automatically on ${host}.`);
  expect(await rememberedSites(extensionWorker)).toEqual({ [SHOP_ORIGIN]: true });
  await shop.bringToFront();
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();

  await chooseSiteMode(popup, shop, "quiet");
  await expect(menu).toHaveText("Don't offer here");
  await expect(popup.locator("#status")).toHaveText(`Twinprice won't offer to convert on ${host}.`);
  expect(await rememberedSites(extensionWorker)).toEqual({});
  expect(await quietSites(extensionWorker)).toEqual({ [SHOP_ORIGIN]: true });
  await shop.bringToFront();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  await chooseSiteMode(popup, shop, "same");
  await expect(popup.locator("#status")).toHaveText("The conversion notification appears here when there are prices.");
  expect(await quietSites(extensionWorker)).toEqual({});

  // The notification has its own switch, and "same" says what follows from it.
  await popup.getByRole("checkbox", { name: "Show conversion notification" }).uncheck();
  await expect(help).toContainText("Nothing appears on the page.");
  expect(await pagePromptSetting(extensionWorker)).toBe(false);

  await chooseSiteMode(popup, shop, "auto");
  await shop.bringToFront();
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  await chooseSiteMode(popup, shop, "same");
  await expect(help).toContainText("Nothing appears on the page.");
  await shop.bringToFront();
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
});

test("a website set back to 'same' keeps converting while every website converts automatically", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true, autoConvertAllSites: true },
    local: { autoConvertSites: { [SHOP_ORIGIN]: true } }
  });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  const label = `On ${new URL(SHOP_URL).hostname}`;
  const popup = await openPopupKnowingAddress(context, extensionId, shop);
  await popup.locator("#openPageOptions").click();
  await expect(popup.getByRole("combobox", { name: label, exact: true })).toHaveText("Convert automatically");
  await chooseSiteMode(popup, shop, "same");
  await expect(popup.locator("#status")).toHaveText("Prices are converted automatically here too.");
  await expect.poll(() => rememberedSites(extensionWorker)).toEqual({});
  await shop.bringToFront();
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
});

const REMEMBERED = {
  autoConvertSites: { [SHOP_ORIGIN]: true },
  siteSourceCurrencies: { [SHOP_ORIGIN]: "USD" }
};
const EURO_HTML = `<!doctype html><html lang="de"><head><title>Shop</title>
  <script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","offers":{"@type":"Offer","price":"89.00","priceCurrency":"EUR"}}</script>
  </head><body><h1>Schuh</h1><p class="price">89,00 €</p></body></html>`;

for (const { button, notice } of [
  { button: "Never show this", notice: "The conversion notification won't appear on websites anymore." },
  { button: "Not on this site", notice: "Twinprice won't offer to convert on this site." }
]) {
  test(`'${button}' keeps its Undo on a website that converts automatically but had nothing to convert`, async ({
    context,
    extensionWorker
  }) => {
    await seedExtension(extensionWorker, {
      settings: { fromCurrency: "USD", showPagePrompt: true },
      local: REMEMBERED
    });
    const shop = await context.newPage();
    await serve(shop, SHOP_URL, EURO_HTML);
    await shop.goto(SHOP_URL);
    const prompt = shop.locator(".ccp-page-prompt");
    const toast = shop.locator(".ccp-toast");
    // It waits three seconds for prices that load late.
    await expect(toast).toContainText("Could not find the manually selected currency (USD)", { timeout: 12_000 });

    await prompt.getByRole("button", { name: button }).click();
    await expect(toast).toContainText(notice);
    // The page hears of the saved choice after the notice appears.
    await shop.waitForTimeout(800);
    await expect(toast).toContainText(notice);
    await expect(prompt).toHaveCount(0);
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect(prompt).toBeVisible();
    expect(await extensionWorker.evaluate(() => (
      chrome.storage.local.get(["autoConvertSites", "siteSourceCurrencies", "quietSites"])
    ))).toEqual({ ...REMEMBERED, quietSites: {} });

    // The website converts by itself again, as before.
    await shop.unroute(SHOP_URL);
    await serve(shop, SHOP_URL, SHOP_HTML);
    await shop.reload();
    await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  });
}

test("leaving 'Convert automatically' brings back the source currency for every website", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  const source = () => extensionWorker.evaluate(async () => (
    (await chrome.storage.sync.get("fromCurrency")).fromCurrency
  ));
  for (const mode of ["same", "quiet"]) {
    await seedExtension(extensionWorker, {
      settings: { fromCurrency: "AUTO", showPagePrompt: true },
      local: { ...REMEMBERED, quietSites: {} }
    });
    const shop = await context.newPage();
    await serve(shop, SHOP_URL, SHOP_HTML);
    await shop.goto(SHOP_URL);
    await expect(shop.locator("ccp-conversion").first()).toBeVisible();
    await expect.poll(() => extensionWorker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true });
      return chrome.action.getBadgeText({ tabId: tab.id });
    })).not.toBe("");
    const popup = await openPopupKnowingAddress(context, extensionId, shop);
    await popup.locator("#openPageOptions").click();
    await expect(popup.locator("#fromCurrency")).toHaveValue("USD");
    await expect(popup.locator("#clearPage")).toBeVisible();

    // A setting changed before the website's choice is saved must not carry it along.
    await popup.evaluate((value) => {
      const menu = document.querySelector("#siteMode");
      menu.value = value;
      menu.dispatchEvent(new Event("change"));
      const theme = document.querySelector("#theme");
      theme.value = "dark";
      theme.dispatchEvent(new Event("change"));
    }, mode);
    await expect(popup.locator("#fromCurrency")).toHaveValue("AUTO");
    await expect.poll(() => extensionWorker.evaluate(async () => (
      (await chrome.storage.sync.get("theme")).theme
    ))).toBe("dark");
    expect(await source()).toBe("AUTO");
    await expect(popup.locator("#clearPage")).toBeHidden();
    await expect(shop.locator("ccp-conversion")).toHaveCount(0);

    await chooseSetting(popup, "App theme", "light");
    await expect.poll(() => extensionWorker.evaluate(async () => (
      (await chrome.storage.sync.get("theme")).theme
    ))).toBe("light");
    expect(await source()).toBe("AUTO");
    await popup.close();
    await shop.close();
  }
});

test("'Don't offer here' takes back automatic conversions but keeps ones made by hand", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true, autoConvertAllSites: true }
  });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await expect(shop.locator("ccp-conversion").first()).toBeVisible();
  const popup = await openPopupKnowingAddress(context, extensionId, shop);
  await popup.locator("#openPageOptions").click();
  await chooseSiteMode(popup, shop, "quiet");
  await expect(popup.locator("#clearPage")).toBeHidden();
  await shop.bringToFront();
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
  await shop.evaluate(() => {
    const price = document.createElement("p");
    price.className = "price";
    price.textContent = "$77.00";
    document.body.append(price);
  });
  await shop.waitForTimeout(1200);
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);

  // Asked for by hand, the page converts, and choosing "Don't offer here" on it stays quiet.
  const other = await context.newPage();
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ autoConvertAllSites: false }));
  await extensionWorker.evaluate(() => chrome.storage.local.set({ quietSites: {} }));
  await serve(other, SHOP_URL, SHOP_HTML);
  await other.goto(SHOP_URL);
  await other.locator(".ccp-page-prompt").getByRole("button", { name: "Convert prices" }).click();
  await expect(other.locator("ccp-conversion").first()).toBeVisible();
  await extensionWorker.evaluate((origin) => (
    chrome.storage.local.set({ quietSites: { [origin]: true } })
  ), SHOP_ORIGIN);
  await other.waitForTimeout(800);
  await expect(other.locator("ccp-conversion").first()).toBeVisible();
});

test("the website menu stays in place while it saves, and the popup cannot scroll past its end", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "AUTO", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  const popup = await openPopupKnowingAddress(context, extensionId, shop);
  await popup.setViewportSize({ width: 420, height: 600 });
  await popup.locator("#openPageOptions").click();
  await popup.locator("#popupApp").evaluate((app) => { app.scrollTop = 200; });
  await popup.locator("#siteModeButton").focus();
  const top = () => popup.locator("#siteModeButton").evaluate((button) => button.getBoundingClientRect().top);
  await waitForAnimations(popup);
  const before = await top();
  for (const mode of ["auto", "quiet", "same"]) {
    // Set from the page, because Playwright scrolls to an element before it clicks it.
    await popup.evaluate((value) => {
      const menu = document.querySelector("#siteMode");
      menu.value = value;
      menu.dispatchEvent(new Event("change", { bubbles: true }));
    }, mode);
    await expect(popup.locator("#siteModeButton")).toBeEnabled();
    await popup.waitForTimeout(400);
    expect(Math.abs(await top() - before), mode).toBeLessThan(1.5);
  }

  await popup.mouse.move(200, 300);
  for (let turn = 0; turn < 10; turn += 1) {
    await popup.mouse.wheel(0, 300);
    await popup.waitForTimeout(60);
  }
  expect(await popup.evaluate(() => ({
    page: document.scrollingElement.scrollTop,
    end: Math.round(document.querySelector("#popupApp").getBoundingClientRect().bottom)
  }))).toEqual({ page: 0, end: 600 });
});
