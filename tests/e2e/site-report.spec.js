const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("./fixtures");
const { openPopupForPage, runPageCommand, seedExtension } = require("./harness");

const BROKEN_SHOP_URL = "https://broken-shop.twinprice-fixture.com/basket?order=4417";
// The harness finds a tab by its address, which the extension can read only on a
// site it may access, so this page borrows the rate provider's host.
const EMPTY_SHOP_URL = "https://api.frankfurter.dev/empty-catalog?session=88";
const SHOP_HTML = fs.readFileSync(path.resolve(__dirname, "../fixtures/shop.html"), "utf8");
const EMPTY_HTML = "<!doctype html><html lang=\"en\"><body><h1>Catalog</h1><p>Nothing for sale here today.</p></body></html>";

function serve(page, url, body) {
  return page.route(url, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body
  }));
}

function reportsSent(extensionWorker) {
  return extensionWorker.evaluate(() => globalThis.__ccpReports || []);
}

test("a failed conversion in the on-page prompt offers a report that sends only the hostname", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, BROKEN_SHOP_URL, SHOP_HTML);
  await shop.goto(BROKEN_SHOP_URL);

  const prompt = shop.locator(".ccp-page-prompt");
  const report = prompt.locator(".ccp-page-prompt-report");
  await expect(prompt).toBeVisible();
  // Nothing has failed yet, so there is nothing to report.
  await expect(report).toBeHidden();

  // The shop takes its prices away before the press, so the conversion finds none.
  await shop.evaluate(() => {
    for (const node of document.body.querySelectorAll(":scope > :not(.ccp-page-prompt)")) node.remove();
  });
  await prompt.getByRole("button", { name: "Convert prices" }).click();
  await expect(prompt).toHaveAttribute("data-state", "error");
  await expect(report).toBeVisible();
  await expect(report.locator(".ccp-page-prompt-report-note"))
    .toHaveText("Sends broken-shop.twinprice-fixture.com and details of what failed to twinprice.com. Reports are public.");

  // Left unticked, the address stays out of the report.
  await expect(report.getByRole("checkbox", { name: "Include this page's address: broken-shop.twinprice-fixture.com/basket" }))
    .not.toBeChecked();
  await report.getByRole("button", { name: "Report this website" }).click();
  await expect(report.locator(".ccp-page-prompt-report-note")).toHaveText("Thanks! The website was reported.");
  await expect(report).toHaveAttribute("data-state", "success");
  await expect(report.getByRole("button", { name: "Report this website" })).toBeHidden();

  const reports = await reportsSent(extensionWorker);
  expect(reports).toEqual([{
    site: "broken-shop.twinprice-fixture.com",
    reason: "no-prices",
    version: require("../../package.json").version,
    browser: "chrome",
    to: "EUR",
    language: "en",
    from: "USD",
    detected: "USD",
    confidence: "high"
  }]);
  expect(JSON.stringify(reports)).not.toContain("basket");
  expect(JSON.stringify(reports)).not.toContain("4417");

  // Failing again offers the button again, but one report per page is enough.
  await prompt.getByRole("button", { name: "Try again" }).click();
  await expect(report.getByRole("button", { name: "Report this website" })).toBeVisible();
  await report.getByRole("button", { name: "Report this website" }).click();
  await expect(report.locator(".ccp-page-prompt-report-note")).toHaveText("Thanks! The website was reported.");
  expect(await reportsSent(extensionWorker)).toHaveLength(1);

  // Unless it now includes the address, which the first report left out. Once is
  // enough for that too.
  for (let press = 0; press < 2; press += 1) {
    await prompt.getByRole("button", { name: "Try again" }).click();
    await report.getByRole("checkbox").click();
    await report.getByRole("button", { name: "Report this website" }).click();
    await expect(report.locator(".ccp-page-prompt-report-note")).toHaveText("Thanks! The website was reported.");
    const sent = await reportsSent(extensionWorker);
    expect(sent).toHaveLength(2);
    expect(sent[1].page).toBe("/basket");
  }
});

test("a conversion that stops with an unexpected error still offers the report", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serve(shop, EMPTY_SHOP_URL, SHOP_HTML);
  await shop.goto(EMPTY_SHOP_URL);
  const prompt = shop.locator(".ccp-page-prompt");
  await expect(prompt.locator(".ccp-page-prompt-rate")).toBeVisible();

  // Drop the rate the prompt already fetched and let the next request fail.
  await extensionWorker.evaluate(async (url) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === url);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        CurrencyPageConverter.configure({ ...CurrencySettings.DEFAULTS, fromCurrency: "USD" });
        const send = chrome.runtime.sendMessage.bind(chrome.runtime);
        chrome.runtime.sendMessage = (message) => message.type === "GET_RATES"
          ? Promise.reject(new Error("The message port closed."))
          : send(message);
      }
    });
  }, EMPTY_SHOP_URL);

  await prompt.getByRole("button", { name: "Convert prices" }).click();
  await expect(prompt).toHaveAttribute("data-state", "error");
  await prompt.getByRole("button", { name: "Report this website" }).click();
  await expect(prompt).toContainText("Thanks! The website was reported.");
  expect(await reportsSent(extensionWorker)).toEqual([
    expect.objectContaining({ reason: "failed", from: "USD", detected: "USD" })
  ]);
});

test("a shortcut conversion that finds nothing offers the report in its notice", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serve(shop, EMPTY_SHOP_URL, EMPTY_HTML);
  await shop.goto(EMPTY_SHOP_URL);

  const result = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", EMPTY_SHOP_URL);
  expect(result.ok).toBe(false);
  expect(result.reportReason).toBe("no-prices");

  const toast = shop.locator(".ccp-toast");
  await expect(toast).toContainText("Sends api.frankfurter.dev and details of what failed to twinprice.com. Reports are public.");
  const address = toast.getByRole("checkbox", { name: "Include this page's address: api.frankfurter.dev/empty-catalog" });
  await expect(address).not.toBeChecked();
  await address.click();
  await expect(address).toBeChecked();
  await toast.getByRole("button", { name: "Report this website" }).click();
  await expect(shop.locator(".ccp-toast-message")).toHaveText("Thanks! The website was reported.");
  expect(await reportsSent(extensionWorker)).toEqual([
    expect.objectContaining({ site: "api.frankfurter.dev", reason: "no-prices", browser: "chrome", from: "USD", page: "/empty-catalog" })
  ]);
  expect(JSON.stringify(await reportsSent(extensionWorker))).not.toContain("88");
});

test("no report is offered when the page uses another currency than the one picked by hand", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serve(shop, EMPTY_SHOP_URL, `<!doctype html><html lang="en-GB"><body><h1>Catalogue</h1>
    <p class="price">£49.99</p><p class="price">£120.00</p><p class="price">£8.50</p></body></html>`);
  await shop.goto(EMPTY_SHOP_URL);

  const result = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", EMPTY_SHOP_URL);
  expect(result.ok).toBe(false);
  expect(result.detectedCurrency).toBe("GBP");
  expect(result.reportReason).toBeNull();
  const toast = shop.locator(".ccp-toast");
  await expect(toast).toContainText("Could not find the manually selected currency (USD) on this page.");
  await expect(toast.getByRole("button", { name: "Report this website" })).toHaveCount(0);

  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.getByRole("button", { name: "Convert page prices" }).click();
  await expect(popup.locator("#status")).not.toBeEmpty();
  await expect(popup.getByRole("button", { name: "Convert page prices" })).toBeEnabled();
  await expect(popup.locator("#reportSite")).toBeHidden();
});

test("the popup offers a report after converting nothing, and shows a refused report", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serve(shop, EMPTY_SHOP_URL, EMPTY_HTML);
  await shop.goto(EMPTY_SHOP_URL);

  const popup = await openPopupForPage(context, extensionId, shop);
  const report = popup.locator("#reportSite");
  await expect(report).toBeHidden();
  await popup.getByRole("button", { name: "Convert page prices" }).click();
  await expect(popup.locator("#status")).toContainText("No supported prices found on this page.");
  await expect(report).toBeVisible();
  await expect(popup.locator("#reportSiteNote")).toHaveText("Sends api.frankfurter.dev and details of what failed to twinprice.com. Reports are public.");
  const address = popup.getByRole("checkbox", { name: "Include this page's address: api.frankfurter.dev/empty-catalog" });
  await expect(address).not.toBeChecked();
  await address.check();

  await extensionWorker.evaluate(() => { globalThis.__ccpReportStatus = 429; });
  await popup.getByRole("button", { name: "Report this website" }).click();
  await expect(popup.locator("#reportSiteNote")).toHaveText("Too many reports in a short time. Try again in a minute.");
  await expect(report).toHaveAttribute("data-state", "error");

  await extensionWorker.evaluate(() => { globalThis.__ccpReportStatus = 200; });
  await popup.getByRole("button", { name: "Report this website" }).click();
  await expect(popup.locator("#reportSiteNote")).toHaveText("Thanks! The website was reported.");
  await expect(popup.getByRole("button", { name: "Report this website" })).toBeHidden();
  const reports = await reportsSent(extensionWorker);
  expect(reports).toHaveLength(2);
  expect(reports[1]).toEqual(expect.objectContaining({ site: "api.frankfurter.dev", reason: "no-prices", to: "EUR", page: "/empty-catalog" }));
});

test("the popup drops the report offer once another currency is chosen", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serve(shop, EMPTY_SHOP_URL, EMPTY_HTML);
  await shop.goto(EMPTY_SHOP_URL);
  const popup = await openPopupForPage(context, extensionId, shop);
  const report = popup.locator("#reportSite");
  await popup.getByRole("button", { name: "Convert page prices" }).click();
  await expect(report).toBeVisible();

  const source = popup.getByRole("combobox", { name: "Source currency", exact: true });
  await source.click();
  await source.fill("CHF");
  await popup.getByRole("option", { name: /^CHF/ }).click();
  await expect(report).toBeHidden();
});

test("the popup sends one report per page, and another only when it adds the address", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serve(shop, EMPTY_SHOP_URL, EMPTY_HTML);
  await shop.goto(EMPTY_SHOP_URL);

  const reportAgain = async (popup, { address = false } = {}) => {
    await popup.getByRole("button", { name: "Convert page prices" }).click();
    const button = popup.getByRole("button", { name: "Report this website" });
    await expect(button).toBeVisible();
    if (address) await popup.locator("#reportAddress").check();
    await button.click();
    await expect(popup.locator("#reportSiteNote")).toHaveText("Thanks! The website was reported.");
  };
  let popup = await openPopupForPage(context, extensionId, shop);
  await reportAgain(popup);
  await reportAgain(popup);
  expect(await reportsSent(extensionWorker)).toHaveLength(1);

  // The page keeps count, so a popup opened later knows about it as well.
  await popup.close();
  popup = await openPopupForPage(context, extensionId, shop);
  await reportAgain(popup);
  expect(await reportsSent(extensionWorker)).toHaveLength(1);
  await reportAgain(popup, { address: true });
  await reportAgain(popup, { address: true });
  const reports = await reportsSent(extensionWorker);
  expect(reports).toHaveLength(2);
  expect(reports[1].page).toBe("/empty-catalog");
});
