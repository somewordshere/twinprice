const fs = require("node:fs");
const path = require("node:path");
const { test, expect } = require("./fixtures");
const { PROVIDER_CURRENCIES, RATES_BY_BASE } = require("../helpers/extension-state");
const {
  DEFAULT_SHOP_URL: SHOP_URL,
  chooseSetting,
  evaluateRealActionPopup,
  openPopupForPage,
  readShown,
  runContentUiScenario,
  runPageCommand,
  seedExtension,
  waitForAnimations
} = require("./harness");

const UNAPPROVED_SHOP_URL = "https://unapproved-shop.example.test/";
const SHOP_HTML = fs.readFileSync(path.resolve(__dirname, "../fixtures/shop.html"), "utf8");
const SPLIT_PRICE_URL = "https://api.frankfurter.dev/digitec-split-price";
const SPLIT_PRICE_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/digitec-split-price.html"),
  "utf8"
);
const SPLIT_FRACTION_URL = "https://api.frankfurter.dev/allegro-split-fraction";
const SPLIT_FRACTION_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/allegro-split-fraction.html"),
  "utf8"
);
const AMAZON_CODE_URL = "https://api.frankfurter.dev/amazon-currency-code";
const AMAZON_CODE_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/amazon-currency-code.html"),
  "utf8"
);
const AMAZON_DOLLAR_URL = "https://api.frankfurter.dev/amazon-dollar";
const AMAZON_DOLLAR_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/amazon-dollar.html"),
  "utf8"
);
const CERAGEM_URL = "https://api.frankfurter.dev/ceragem-event";
const CERAGEM_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/ceragem-won.html"),
  "utf8"
);
const TAP_AZ_URL = "https://api.frankfurter.dev/tap-az-listing";
const TAP_AZ_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/tap-az-listing.html"),
  "utf8"
);
const TRENDYOL_URL = "https://api.frankfurter.dev/trendyol-lira";
const TRENDYOL_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/trendyol-lira.html"),
  "utf8"
);

const PRICE_SHAPES_URL = "https://api.frankfurter.dev/price-shapes";
const PRICE_SHAPES_HTML = fs.readFileSync(
  path.resolve(__dirname, "../fixtures/price-shapes.html"),
  "utf8"
);

function serveFixture(page, url, body) {
  return page.route(url, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body
  }));
}

// The circle of a switch that is on once covered the checkbox, so a click on it did nothing.
test("a click anywhere on a Page options switch changes it, the circle included", async ({
  context,
  extensionId,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", enabled: true, showPagePrompt: true, autoConvertAllSites: true }
  });
  const activePage = await context.newPage();
  await serveFixture(activePage, SHOP_URL, SHOP_HTML);
  await activePage.goto(SHOP_URL);
  const popup = await openPopupForPage(context, extensionId, activePage);
  await popup.locator("details.page-options").evaluate((node) => { node.open = true; });

  // From the left end to the right end: the circle is at the right when on, at the left when off.
  const clickAt = async (id, share) => {
    const track = popup.locator(`.switch:has(#${id}) .switch-track`);
    await track.scrollIntoViewIfNeeded();
    // The circle slides for 160 ms after a change.
    await track.evaluate((node) => Promise.all(
      node.getAnimations({ subtree: true }).map((animation) => animation.finished.catch(() => {}))
    ));
    const box = await track.boundingBox();
    await popup.mouse.click(box.x + (box.width * share), box.y + (box.height / 2));
  };
  const stored = (id) => extensionWorker.evaluate(
    async (key) => (await chrome.storage.sync.get(key))[key],
    id
  );

  // Turning automatic conversion on asks for access to every website, so it is only turned off.
  await clickAt("autoConvertAllSites", 0.72);
  await expect(popup.locator("#autoConvertAllSites")).not.toBeChecked();
  await expect.poll(() => stored("autoConvertAllSites")).toBe(false);

  for (const id of ["showPagePrompt", "enabled"]) {
    let on = true;
    for (const share of [0.72, 0.28, 0.1, 0.9, 0.5, 0.5]) {
      await clickAt(id, share);
      on = !on;
      await expect(popup.locator(`#${id}`), `${id} clicked at ${share}`).toBeChecked({ checked: on });
      await expect.poll(() => stored(id)).toBe(on);
    }
  }
});

test("real action popup keeps its designed width and scrolls expanded options", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const activePage = await context.newPage();

  const metrics = await evaluateRealActionPopup(
    context,
    extensionWorker,
    activePage,
    `(async () => {
      const waitFor = (condition, description) => new Promise((resolve, reject) => {
        const deadline = performance.now() + 5000;
        const check = () => {
          if (condition()) {
            resolve();
            return;
          }
          if (performance.now() >= deadline) {
            reject(new Error(\`Timed out waiting for \${description}.\`));
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      });
      await waitFor(() => {
        const app = document.querySelector("#popupApp");
        return document.readyState === "complete" && app?.clientWidth > 0 && app.clientHeight > 0;
      }, "the action popup layout");

      const measure = () => {
        const app = document.querySelector("#popupApp");
        const initialScrollTop = app.scrollTop;
        app.scrollTop = app.scrollHeight;
        const maxScrollTop = app.scrollTop;
        app.scrollTop = initialScrollTop;
        return {
          innerWidth,
          bodyWidth: document.body.getBoundingClientRect().width,
          pageScrollWidth: document.documentElement.scrollWidth,
          appClientHeight: app.clientHeight,
          appScrollHeight: app.scrollHeight,
          maxScrollTop
        };
      };

      const closed = measure();
      document.querySelector("#pageOptions").open = true;
      await waitFor(() => {
        const app = document.querySelector("#popupApp");
        return app.scrollHeight > app.clientHeight;
      }, "expanded page options to overflow the popup");
      return { closed, expanded: measure() };
    })()`
  );

  expect(metrics.closed.bodyWidth).toBe(420);
  expect(metrics.closed.appScrollHeight).toBeLessThanOrEqual(metrics.closed.appClientHeight);

  for (const state of [metrics.closed, metrics.expanded]) {
    expect(state.bodyWidth).toBe(420);
    // Test the extension's content width and overflow. Chromium controls the
    // surrounding popup viewport, which can be wider than its 420px document.
    expect(state.innerWidth).toBeGreaterThanOrEqual(state.bodyWidth);
    expect(state.pageScrollWidth).toBeLessThanOrEqual(state.innerWidth);
  }
  expect(metrics.expanded.appClientHeight).toBe(600);
  expect(metrics.expanded.appScrollHeight).toBeGreaterThan(metrics.expanded.appClientHeight);
  expect(metrics.expanded.maxScrollTop).toBeGreaterThan(0);
});

test("website links open and stay clear of footer text", async ({ context, extensionWorker, extensionId }, testInfo) => {
  await seedExtension(extensionWorker);
  const shop = await context.newPage();
  await shop.route(SHOP_URL, route => route.fulfill({ contentType: "text/html", body: SHOP_HTML }));
  await shop.goto(SHOP_URL);
  const popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  for (const colorScheme of ["light", "dark"]) {
    await popup.emulateMedia({ colorScheme });
    await popup.locator("#siteState").evaluate(node => {
      node.textContent = "a-very-long-shopping-website.example.com · automatic conversion on";
    });
    const site = await popup.locator("#siteState").boundingBox();
    const link = await popup.locator(".foot .website-link").boundingBox();
    const shortcut = await popup.locator(".shortcut").boundingBox();
    expect(site.x + site.width + 7).toBeLessThanOrEqual(link.x);
    expect(link.y + link.height + 4).toBeLessThanOrEqual(shortcut.y);
    await popup.locator("#popupApp").screenshot({ path: testInfo.outputPath("popup-" + colorScheme + ".png") });
  }
  await context.route("https://twinprice.com/", route => route.fulfill({ contentType: "text/html", body: "<h1>Twinprice website</h1>" }));
  for (const selector of [".brand-link", ".foot .website-link"]) {
    const opened = context.waitForEvent("page");
    await popup.locator(selector).click();
    const website = await opened;
    await expect(website).toHaveURL("https://twinprice.com/");
    await website.close();
  }
});

test("the rating link appears after five helped pages and stays gone once dismissed", async ({
  context,
  extensionWorker,
  extensionId
}, testInfo) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  const successCount = () => extensionWorker.evaluate(async () => (
    (await chrome.storage.local.get("reviewPrompt")).reviewPrompt?.successCount || 0
  ));

  // Converting the same page again is still one use.
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  await expect.poll(successCount).toBe(1);

  let popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  await expect(popup.locator("#reviewPrompt")).toBeHidden();
  await popup.close();

  for (let page = 2; page <= 5; page += 1) {
    await shop.reload();
    await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
    await expect.poll(successCount).toBe(page);
  }

  popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#reviewPrompt")).toBeVisible();
  await expect(popup.locator("#reviewLink")).toHaveAttribute(
    "href",
    "https://chromewebstore.google.com/detail/mocmiipnkiobjgjkfehpcmlapgjaepfk/reviews"
  );
  for (const colorScheme of ["light", "dark"]) {
    await popup.emulateMedia({ colorScheme });
    await popup.locator(".foot").screenshot({ path: testInfo.outputPath(`review-${colorScheme}.png`) });
  }
  await popup.locator("#dismissReview").click();
  await expect(popup.locator("#reviewPrompt")).toBeHidden();
  await popup.close();

  popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  await expect(popup.locator("#reviewPrompt")).toBeHidden();
});

const reviewState = (extensionWorker) => extensionWorker.evaluate(async () => (
  (await chrome.storage.local.get("reviewPrompt")).reviewPrompt || {}
));

test("the fifth helped page asks how Twinprice works after the result, and 'Yes, rate it' opens the store", async ({
  context,
  extensionWorker
}, testInfo) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  await extensionWorker.evaluate(() => chrome.storage.local.set({ reviewPrompt: { successCount: 4 } }));
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);

  // The result sits in the top-right corner and the ask stacks below it, so the
  // result keeps its place and its Undo.
  const result = shop.locator(".ccp-toast:not(.ccp-review-request)");
  const ask = shop.locator(".ccp-review-request");
  await expect(result).toContainText("Converted");
  await expect(ask).toContainText("Is Twinprice working well for you?");
  await expect(result).toBeVisible();
  // Wait out the ask's half-second fade-in before measuring.
  await expect.poll(() => ask.evaluate((node) => getComputedStyle(node).opacity)).toBe("1");
  const [resultBox, askBox] = [await result.boundingBox(), await ask.boundingBox()];
  const viewport = shop.viewportSize();
  expect(resultBox.y).toBeCloseTo(16, 0);
  expect(viewport.width - (resultBox.x + resultBox.width)).toBeCloseTo(16, 0);
  expect(askBox.y).toBeGreaterThanOrEqual(resultBox.y + resultBox.height + 7);
  expect(askBox.y).toBeLessThanOrEqual(resultBox.y + resultBox.height + 9);
  await shop.screenshot({ path: testInfo.outputPath("review-on-page.png") });
  await expect(ask.locator(".ccp-toast-dismiss"))
    .toHaveAttribute("aria-label", "Don't ask me to rate Twinprice again");
  await expect.poll(async () => (await reviewState(extensionWorker)).askedAt).toBe(5);

  // The extension may not read a Web Store tab's address, so record the request.
  await extensionWorker.evaluate(() => {
    globalThis.openedForTest = [];
    chrome.tabs.create = async ({ url }) => { globalThis.openedForTest.push(url); };
  });
  await ask.getByRole("button", { name: "Yes, rate it" }).click();
  await expect(ask).toHaveCount(0);
  await expect(result).toBeVisible();
  await expect.poll(() => extensionWorker.evaluate(() => globalThis.openedForTest)).toEqual([
    "https://chromewebstore.google.com/detail/mocmiipnkiobjgjkfehpcmlapgjaepfk/reviews"
  ]);
  await expect.poll(async () => (await reviewState(extensionWorker)).rated).toBe(true);

  // A later page converts quietly.
  await shop.reload();
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  await shop.waitForTimeout(8000);
  await expect(shop.getByText("Is Twinprice working well for you?")).toHaveCount(0);
});

test("× on the page's rating ask ends it, in the popup too", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  await extensionWorker.evaluate(() => chrome.storage.local.set({ reviewPrompt: { successCount: 12 } }));
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);

  const ask = shop.locator(".ccp-review-request");
  await expect(ask).toContainText("Is Twinprice working well for you?");
  await ask.locator(".ccp-toast-dismiss").click();
  await expect(ask).toHaveCount(0);
  await expect.poll(async () => (await reviewState(extensionWorker)).dismissed).toBe(true);

  const popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  await expect(popup.locator("#reviewPrompt")).toBeHidden();
});

test("'Not really' on the rating ask ends it and offers the site report and help instead of the store", async ({
  context,
  extensionWorker
}, testInfo) => {
  // More than half of the usual limit is the wait below.
  test.setTimeout(60_000);
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  await extensionWorker.evaluate(() => chrome.storage.local.set({ reviewPrompt: { successCount: 4 } }));
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);

  const ask = shop.locator(".ccp-review-request");
  await expect(ask).toContainText("Is Twinprice working well for you?");
  await ask.getByRole("button", { name: "Not really" }).click();
  await expect(ask).toContainText("Sorry about that.");
  await expect(ask.getByRole("button", { name: "Yes, rate it" })).toHaveCount(0);
  await expect(ask.getByRole("button", { name: "Report this website" })).toBeVisible();
  await expect.poll(async () => (await reviewState(extensionWorker)).dismissed).toBe(true);
  await shop.screenshot({ path: testInfo.outputPath("review-not-really.png") });

  // Answered, the ask stays until the shopper is done with it.
  await shop.waitForTimeout(16000);
  await expect(ask).toBeVisible();

  // The report carries the currency details, like one from the prompt or the popup.
  await ask.getByRole("button", { name: "Report this website" }).click();
  await expect(ask).toContainText("Thanks! The website was reported.");
  expect(await extensionWorker.evaluate(() => globalThis.__ccpReports)).toEqual([
    expect.objectContaining({ reason: "failed", from: "USD", detected: "USD" })
  ]);

  await extensionWorker.evaluate(() => {
    globalThis.openedForTest = [];
    chrome.tabs.create = async ({ url }) => { globalThis.openedForTest.push(url); };
  });
  await ask.getByRole("button", { name: "Get help" }).click();
  await expect(ask).toHaveCount(0);
  await expect.poll(() => extensionWorker.evaluate(() => globalThis.openedForTest))
    .toEqual(["https://twinprice.com/#faq"]);
  expect((await reviewState(extensionWorker)).rated).not.toBe(true);
});

test("the popup shows how many prices Twinprice has converted, counting each page once", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);

  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  const stats = () => extensionWorker.evaluate(async () => (await chrome.storage.local.get("usageStats")).usageStats);
  await expect.poll(async () => (await stats())?.prices).toBe(1);
  expect((await stats()).pages).toBe(1);

  await extensionWorker.evaluate(() => chrome.storage.local.set({
    usageStats: { prices: 1234, pages: 40, since: "2026-11-02" }
  }));
  let popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#usageLine")).toHaveText("1,234 prices converted since Nov 2, 2026");
  await popup.close();

  await extensionWorker.evaluate(() => chrome.storage.sync.set({ language: "de" }));
  popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#usageLine")).toHaveText("1.234 Preise umgerechnet seit 02.11.2026");

  await extensionWorker.evaluate(() => chrome.storage.local.remove("usageStats"));
  await popup.close();
  popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("html")).toHaveAttribute("lang", "de");
  await expect(popup.locator("#usageLine")).toBeHidden();
});

test("prices a shop loads after the first pass count as a helped page", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, "<!doctype html><html lang=\"en-US\"><body><main></main></body></html>");
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  expect((await reviewState(extensionWorker)).successCount || 0).toBe(0);

  await shop.evaluate(() => {
    document.querySelector("main").innerHTML = "<p class=\"price\">$25.00</p>";
  });
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(1);
  await expect.poll(async () => (await reviewState(extensionWorker)).successCount).toBe(1);
});

for (const button of ["left", "middle"]) {
  test(`a ${button} click on Rate it opens the store and the rating link stays gone`, async ({
    context,
    extensionWorker,
    extensionId
  }) => {
    await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
    await extensionWorker.evaluate(() => chrome.storage.local.set({ reviewPrompt: { successCount: 5 } }));
    const shop = await context.newPage();
    await serveFixture(shop, SHOP_URL, SHOP_HTML);
    await shop.goto(SHOP_URL);

    let popup = await openPopupForPage(context, extensionId, shop);
    await expect(popup.locator("#reviewPrompt")).toBeVisible();
    await expect(popup.locator("#reviewLink")).toHaveAttribute("target", "_blank");
    // Chromium keeps tests from intercepting the Web Store's own address, so the
    // click goes to a stand-in page that needs no network (a tab opened by a middle
    // click starts before request interception applies to it).
    await expect(popup.locator("#reviewLink")).toHaveAttribute(
      "href",
      "https://chromewebstore.google.com/detail/mocmiipnkiobjgjkfehpcmlapgjaepfk/reviews"
    );
    const standIn = `chrome-extension://${extensionId}/popup/popup.html?review-stand-in`;
    await popup.locator("#reviewLink").evaluate((link, url) => { link.href = url; }, standIn);
    const opened = context.waitForEvent("page");
    await popup.locator("#reviewLink").click({ button });
    await expect(await opened).toHaveURL(standIn);

    // A middle click fires auxclick rather than click; both must count as rating.
    await expect(popup.locator("#reviewPrompt")).toBeHidden();
    await expect.poll(() => extensionWorker.evaluate(async () =>
      (await chrome.storage.local.get("reviewPrompt")).reviewPrompt?.rated
    )).toBe(true);
    await popup.close();

    popup = await openPopupForPage(context, extensionId, shop);
    await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
    await expect(popup.locator("#reviewPrompt")).toBeHidden();
  });
}

test("automatically detects prices and offers conversion on an ordinary website", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await shop.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(UNAPPROVED_SHOP_URL);

  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  await expect(shop.locator(".ccp-page-prompt")).toContainText("Convert visible prices");
  // The offer states the rate it would apply before the user accepts it.
  await expect(shop.locator(".ccp-page-prompt-rate")).toBeVisible();
  await expect(shop.locator(".ccp-page-prompt-rate")).toHaveText(/^1 USD = 0\.9000 EUR/);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
});

async function openUnapprovedShop(context) {
  const shop = await context.newPage();
  await shop.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(UNAPPROVED_SHOP_URL);
  return shop;
}

test("an untouched conversion offer leaves the page after six seconds", async ({
  context,
  extensionWorker
}) => {
  test.setTimeout(30000);
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await openUnapprovedShop(context);
  const prompt = shop.locator(".ccp-page-prompt");

  await expect(prompt).toBeVisible();
  await shop.waitForTimeout(4000);
  await expect(prompt).toBeVisible();
  await expect(prompt).toHaveCount(0, { timeout: 4000 });
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
});

test("a notice shown beside the offer stacks below it, then glides up when the offer closes", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  const prompt = shop.locator(".ccp-page-prompt");
  await expect(prompt).toBeVisible();

  // The right-click action with nothing selected answers with a plain notice.
  await runPageCommand(extensionWorker, "CONVERT_SELECTION", SHOP_URL);
  const notice = shop.locator(".ccp-toast");
  await expect(notice).toContainText("Select a price first");
  // Measure once the offer's entrance (a slight scale) has finished.
  await prompt.evaluate((node) => Promise.all(node.getAnimations().map((animation) => animation.finished)));
  expect((await prompt.boundingBox()).y).toBeCloseTo(16, 0);
  // An 8px gap, give or take the whole-pixel rounding of the offer's height. On a slow
  // computer the notice is still gliding to its place here.
  await expect.poll(async () => {
    const [promptBox, noticeBox] = [await prompt.boundingBox(), await notice.boundingBox()];
    return Math.abs(noticeBox.y - (promptBox.y + promptBox.height + 8));
  }).toBeLessThanOrEqual(2);

  await shop.locator(".ccp-page-prompt-close").click();
  await expect(prompt).toHaveCount(0);
  await expect.poll(async () => (await notice.boundingBox()).y).toBeCloseTo(16, 0);
});

test("the conversion result with Undo leaves after eight seconds, but not from under the pointer", async ({
  context,
  extensionWorker
}) => {
  test.setTimeout(45000);
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  const result = shop.locator(".ccp-toast:not(.ccp-review-request)");

  // Untouched, it is still there at five seconds and gone by ten.
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  await expect(result).toContainText("Converted");
  await expect(result.locator(".ccp-toast-action")).toHaveText("Undo");
  await shop.waitForTimeout(5000);
  await expect(result).toHaveCount(1);
  await expect(result).toHaveCount(0, { timeout: 5000 });
  // Leaving does not undo anything: the converted prices stay.
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']").first()).toBeVisible();

  // Pointed at, it outlasts its eight seconds, and Undo still works.
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);
  await expect(result).toContainText("Converted");
  await result.hover();
  await shop.waitForTimeout(9000);
  await expect(result).toHaveCount(1);
  await result.locator(".ccp-toast-action").click();
  await expect(result).toHaveCount(0);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
});

// Headless Chrome reports every tab as visible, even a background one. The content
// scripts read document.visibilityState in the extension's isolated world, so a
// script run in that world can make the tab look hidden or shown to them.
async function setTabHidden(extensionWorker, url, hidden) {
  await extensionWorker.evaluate(async ({ url, hidden }) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === url);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      args: [hidden],
      func: (isHidden) => {
        Object.defineProperty(document, "visibilityState", {
          configurable: true,
          get: () => (isHidden ? "hidden" : "visible")
        });
        document.dispatchEvent(new Event("visibilitychange"));
      }
    });
  }, { url, hidden });
}

test("an offer in a background tab waits there until the tab is looked at", async ({
  context,
  extensionWorker
}) => {
  test.setTimeout(40000);
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  const prompt = shop.locator(".ccp-page-prompt");
  await expect(prompt).toBeVisible();

  // Hidden, the countdown stops: the offer outlasts its six seconds.
  await setTabHidden(extensionWorker, SHOP_URL, true);
  await shop.waitForTimeout(8000);
  await expect(prompt).toHaveCount(1);

  // Looked at, it carries on with what was left and then leaves.
  await setTabHidden(extensionWorker, SHOP_URL, false);
  await shop.waitForTimeout(2500);
  await expect(prompt).toHaveCount(1);
  await expect(prompt).toHaveCount(0, { timeout: 6000 });
});

test("a rating ask earned in a background tab appears when the tab is looked at", async ({
  context,
  extensionWorker
}) => {
  test.setTimeout(30000);
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  await extensionWorker.evaluate(() => chrome.storage.local.set({ reviewPrompt: { successCount: 4 } }));
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  await setTabHidden(extensionWorker, SHOP_URL, true);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SHOP_URL);

  // The fifth page has earned the ask, but nobody is looking: it waits.
  await expect.poll(async () => (await reviewState(extensionWorker)).askedAt).toBe(5);
  await shop.waitForTimeout(4000);
  const ask = shop.locator(".ccp-review-request");
  await expect(ask).toHaveCount(0);

  await setTabHidden(extensionWorker, SHOP_URL, false);
  await expect(ask).toContainText("Is Twinprice working well for you?");
});

test("the offer waits while it is pointed at, and a pressed offer stays with its result", async ({
  context,
  extensionWorker
}) => {
  test.setTimeout(45000);
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await openUnapprovedShop(context);
  const prompt = shop.locator(".ccp-page-prompt");
  await expect(prompt).toBeVisible();

  // Pointed at, it stays past six seconds, then counts down again once left.
  await prompt.hover();
  await shop.waitForTimeout(7000);
  await expect(prompt).toBeVisible();
  await shop.mouse.move(0, 0);
  await shop.waitForTimeout(3000);
  await expect(prompt).toBeVisible();
  await expect(prompt).toHaveCount(0, { timeout: 5000 });

  // A fresh offer that is pressed shows its result and Undo until closed.
  await shop.reload();
  await expect(prompt).toBeVisible();
  const sizeBefore = await prompt.evaluate((node) => [node.offsetWidth, node.offsetHeight]);
  await shop.locator(".ccp-page-prompt-action").click();
  await expect(prompt).toHaveAttribute("data-state", "success");
  // The success edge is 2px, and the card does not grow to make room for it.
  await expect(prompt).toHaveCSS("border-top-width", "2px");
  expect((await prompt.evaluate((node) => node.offsetWidth))).toBe(sizeBefore[0]);
  await shop.mouse.move(0, 0);
  await shop.waitForTimeout(7000);
  await expect(prompt).toBeVisible();
  await expect(shop.locator(".ccp-page-prompt-action")).toHaveText("Undo");
});

test("converts marked prices split across neutral, obfuscated elements", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: {
      convertedTextColor: "#0f172a",
      convertedBackgroundColor: "#f8fafc",
      convertedShape: "square"
    }
  });

  const shop = await context.newPage();
  await shop.route(SPLIT_PRICE_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SPLIT_PRICE_HTML
  }));
  await shop.goto(SPLIT_PRICE_URL);

  const conversion = await runPageCommand(
    extensionWorker,
    "RUN_SITE_CONVERSION",
    SPLIT_PRICE_URL
  );
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(1);
  expect(conversion.detectedCurrency).toBe("CHF");
  await expect(shop.locator("#digitec-price ccp-conversion")).toContainText("474");
  const splitBadge = shop.locator("#digitec-price .ccp-badge");
  await expect(splitBadge).toHaveCSS("color", "rgb(15, 23, 42)");
  await expect(splitBadge).toHaveCSS("background-color", "rgb(248, 250, 252)");
  await expect(splitBadge).toHaveAttribute("data-ccp-shape", "square");

  const allegro = await context.newPage();
  await allegro.route(SPLIT_FRACTION_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SPLIT_FRACTION_HTML
  }));
  await allegro.goto(SPLIT_FRACTION_URL);

  const splitFractionConversion = await runPageCommand(
    extensionWorker,
    "RUN_SITE_CONVERSION",
    SPLIT_FRACTION_URL
  );
  expect(splitFractionConversion.ok).toBe(true);
  expect(splitFractionConversion.count).toBe(1);
  expect(splitFractionConversion.detectedCurrency).toBe("PLN");
  const allegroPrice = allegro.locator("#allegro-price");
  expect(await allegroPrice.evaluate((element) =>
    [...element.children].slice(0, 2).map((child) => child.textContent)
  )).toEqual(["PLN\u00a079.", "00"]);
  await expect(allegro.locator("#allegro-price > ccp-conversion")).toHaveCount(1);
  await expect(allegro.locator("#allegro-row > ccp-conversion")).toHaveCount(0);
  await expect(allegro.locator("#allegro-title ccp-conversion")).toHaveCount(0);
});

// Server-rendered React writes an interpolated price as "1 299<!-- --> $": no
// child elements, and two text nodes that carry no price on their own. Reading
// only whole text nodes and only element-split prices missed every one of them.
test("converts a price the site split across bare text nodes", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html>
      <head><meta property="product:price:currency" content="USD"></head>
      <body><main>
        <p id="react-price" class="product-price">1 299<!-- --> $</p>
      </main></body>`
  }));
  await shop.goto(SHOP_URL);

  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(1);
  await expect(shop.locator("#react-price .ccp-badge")).toContainText("1.169,10");
});

// doz.pl's homepage tiles write "44,99 zł" as a bare integer span and a "99 zł"
// span, with no separator. The second span looked like a whole price, so every
// tile was converted as 99 zł while the product page, one text node, was right.
test("converts a price whose integer and fraction sit in separate elements", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html>
      <html lang="pl"><body><main>
        <div id="tile" class="product-tile__prices">
          <div class="product-tile__price">
            <span class="product-tile__price-major">44</span>
            <span class="product-tile__price-minor">99 zł</span>
          </div>
        </div>
        <span id="wide" class="tile-wide__price"><b class="tile-wide__price-int">29</b><span class="tile-wide__price-dec">79 zł</span></span>
        <p id="quantity" class="basket-line"><span class="basket-line__qty">2</span> <span class="basket-line__total">100 zł</span></p>
      </main></body></html>`
  }));
  await shop.goto(SHOP_URL);

  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(3);
  await expect(shop.locator("#tile .ccp-badge")).toHaveCount(1);
  await expect(shop.locator("#tile .ccp-badge")).toContainText("10,57");
  await expect(shop.locator("#wide .ccp-badge")).toHaveCount(1);
  await expect(shop.locator("#wide .ccp-badge")).toContainText("7,00");
  await expect(shop.locator("#quantity .ccp-badge")).toContainText("23,50");
});

test("converted-only hides a price the site split across elements", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { displayMode: "beside" } });
  const shop = await context.newPage();
  await shop.route(SPLIT_PRICE_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SPLIT_PRICE_HTML
  }));
  await shop.goto(SPLIT_PRICE_URL);

  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", SPLIT_PRICE_URL);
  expect(conversion.count).toBe(1);
  // Rendered text, not textContent: "converted only" hides the original rather
  // than deleting it, so only innerText shows what a visitor actually reads.
  const priceHost = shop.locator("#digitec-price");
  await expect(priceHost).toContainText("439", { useInnerText: true });

  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "replace" }));
  await expect(priceHost).not.toContainText("439", { useInnerText: true });
  await expect(shop.locator("#digitec-price .ccp-badge")).toBeVisible();

  // Switching back has to hand the site its own markup back, untouched.
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "beside" }));
  await expect(priceHost).toContainText("439", { useInnerText: true });
  await expect(shop.locator("#digitec-price > span.yAa8UXh")).toHaveText(/CHF/);
});

test("re-offers conversion after an in-page route change", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", showPagePrompt: true } });
  const shop = await context.newPage();
  await shop.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(UNAPPROVED_SHOP_URL);

  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  await shop.locator(".ccp-page-prompt-close").click();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  // A single-page app swaps its whole catalogue without reloading the document,
  // so the offer made at document_idle would otherwise be the only one ever made.
  await shop.evaluate(() => history.pushState({}, "", "/route-two"));
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();

  await shop.locator(".ccp-page-prompt-close").click();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  await shop.evaluate(() => { window.location.hash = "#reviews"; });
  // Long enough for the route poll to have run: a plain anchor is not a
  // navigation and must not bring the dismissed offer back.
  await shop.waitForTimeout(2000);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
});

// One row per way a storefront has been seen to draw a price. The suite only held
// tidy markup before, which is how a price split across two bare text nodes
// shipped unconverted; a new shape found in the wild belongs here.
const PRICE_SHAPES = [
  { id: "shape-single", note: "one text node", converted: "9,00" },
  { id: "shape-comment-prefix", note: "React comment after the symbol", converted: "10,80" },
  { id: "shape-comment-suffix", note: "React comment before the symbol", converted: "22,50" },
  { id: "shape-elements", note: "symbol and amount in sibling elements", converted: "27,00" },
  { id: "shape-fraction", note: "fraction in its own element", converted: "11,25" },
  { id: "shape-nbsp", note: "non-breaking space after the symbol", converted: "36,00" },
  { id: "shape-narrow-nbsp", note: "narrow no-break thousands separator", converted: "1.260,00" },
  { id: "shape-nested", note: "symbol nested inside the amount", converted: "89,10" }
];
const PRICE_NOISE = ["noise-rating", "noise-stock", "noise-model", "noise-percent"];

test("converts every price shape a storefront draws, and nothing else", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "AUTO", toCurrency: "EUR" } });
  const shop = await context.newPage();
  await serveFixture(shop, PRICE_SHAPES_URL, PRICE_SHAPES_HTML);
  await shop.goto(PRICE_SHAPES_URL);

  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", PRICE_SHAPES_URL);
  expect(conversion.ok).toBe(true);
  expect(conversion.detectedCurrency).toBe("USD");

  for (const shape of PRICE_SHAPES) {
    await expect(
      shop.locator(`#${shape.id} .ccp-badge`),
      `${shape.id} (${shape.note}) must convert`
    ).toContainText(shape.converted);
  }
  for (const id of PRICE_NOISE) {
    await expect(
      shop.locator(`#${id} ccp-conversion`),
      `${id} must not be treated as a price`
    ).toHaveCount(0);
  }
});

// A display mode and a rendering path are independent choices, and the suite used
// to test the option against one path only. "Converted only" was therefore fully
// broken on split prices through a release without a single test going red, so
// both modes are now asserted against both paths.
test("both display modes render correctly on both rendering paths", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { displayMode: "beside" } });
  const shop = await context.newPage();
  await serveFixture(shop, PRICE_SHAPES_URL, PRICE_SHAPES_HTML);
  await shop.goto(PRICE_SHAPES_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", PRICE_SHAPES_URL);

  const inlinePath = shop.locator("#shape-single");
  const appendedPath = shop.locator("#shape-elements");

  // Rendered text, not textContent: "converted only" hides the original rather
  // than deleting it, so only innerText shows what a visitor actually reads.
  for (const [mode, showsOriginal] of [["beside", true], ["replace", false], ["beside", true]]) {
    await extensionWorker.evaluate((displayMode) => chrome.storage.sync.set({ displayMode }), mode);
    for (const [name, locator, original, converted] of [
      ["inline", inlinePath, "$10.00", "9,00"],
      ["appended", appendedPath, "$30.00", "27,00"]
    ]) {
      const shown = () => readShown(locator);
      await expect.poll(shown, `${name} path must always show the conversion in ${mode}`).toContain(converted);
      if (showsOriginal) {
        await expect.poll(shown, `${name} path must show the original in ${mode}`).toContain(original);
      } else {
        await expect.poll(shown, `${name} path must hide the original in ${mode}`).not.toContain(original);
      }
    }
  }
});

// Undo has to give the page back exactly as it was found. This matters more since
// "converted only" started moving the site's own nodes to hide them: a restore
// that puts them back in the wrong place, or not at all, is silent damage to
// someone else's page.
test("undo restores the page's original markup byte for byte", async ({
  context,
  extensionWorker
}) => {
  for (const displayMode of ["beside", "replace"]) {
    await seedExtension(extensionWorker, { settings: { displayMode } });
    const shop = await context.newPage();
    await serveFixture(shop, PRICE_SHAPES_URL, PRICE_SHAPES_HTML);
    await shop.goto(PRICE_SHAPES_URL);

    const before = await shop.locator("main").innerHTML();
    const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", PRICE_SHAPES_URL);
    expect(conversion.count).toBeGreaterThan(0);
    expect(await shop.locator("main").innerHTML()).not.toBe(before);

    await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION", PRICE_SHAPES_URL);
    expect(
      await shop.locator("main").innerHTML(),
      `undo in ${displayMode} mode must restore the original markup`
    ).toBe(before);
    await shop.close();
  }
});

// The four faults reported together on 2026-08-27, each pinned against the markup
// of the site that exposed it rather than a structural stand-in.

test("reported: tap.az converts manat prices React split across text nodes", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, TAP_AZ_URL, TAP_AZ_HTML);
  await shop.goto(TAP_AZ_URL);

  // Discovery reads textContent and so always saw these prices; conversion read
  // one text node at a time and saw none. The offer appearing and then finding
  // nothing to convert is the exact reported symptom.
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", TAP_AZ_URL);
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(2);
  expect(conversion.detectedCurrency).toBe("AZN");
  await expect(shop.locator("#listing-price-one .ccp-badge")).toContainText("33.000,00");
  await expect(shop.locator("#listing-price-two .ccp-badge")).toContainText("75,00");
  // An amount inside a linked product title is not a price on offer.
  await expect(shop.locator(".ad-card-title ccp-conversion")).toHaveCount(0);
});

test("reported: Amazon converts prices shown as a currency code, not only as a symbol", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, AMAZON_CODE_URL, AMAZON_CODE_HTML);
  await shop.goto(AMAZON_CODE_URL);

  // Each price is its screen-reader copy and its visible copy in one element. Read
  // together, "PLN 34.98PLN34.98" matched nothing, so the main price was skipped and
  // the page did not offer to convert. The per-count and list prices keep their
  // visible copy whole inside aria-hidden, which the text pass never converts.
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", AMAZON_CODE_URL);
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(3);
  expect(conversion.detectedCurrency).toBe("PLN");
  await expect(shop.locator("#main-price .ccp-badge")).toContainText("8,22");
  await expect(shop.locator("#unit-price .ccp-badge")).toContainText("4,11");
  await expect(shop.locator("#list-price .ccp-badge")).toContainText("9,16");
  // The product title above the price stays as it is.
  await expect(shop.locator("h2 ccp-conversion")).toHaveCount(0);
});

test("reported: Amazon US converts its $ prices when only the page language names the dollar", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, AMAZON_DOLLAR_URL, AMAZON_DOLLAR_HTML);
  await shop.goto(AMAZON_DOLLAR_URL);

  // "$" is shared by several currencies and lang="en-us" alone left the page at
  // low confidence, so every dollar price was skipped and the offer quoted złoty.
  await expect(shop.locator(".ccp-page-prompt-rate")).toHaveText(/^1 USD = 0\.9000 EUR/);
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", AMAZON_DOLLAR_URL);
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(5);
  await expect(shop.locator("#main-price .ccp-badge")).toContainText("8,07");
  await expect(shop.locator("#unit-price .ccp-badge")).toContainText("4,04");
  await expect(shop.locator("#list-price .ccp-badge")).toContainText("8,99");
  await expect(shop.locator("#second-price .ccp-badge")).toContainText("17,99");
  await expect(shop.locator(".a-popover .ccp-badge")).toContainText("23,50");
});

test("reported: Alquiler Argentina offers and converts nightly peso prices", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { showPagePrompt: true, language: "en" },
    provider: {
      currencies: [
        ...PROVIDER_CURRENCIES,
        { code: "ARS", name: "Argentine Peso", symbol: "$" }
      ].sort((left, right) => left.code.localeCompare(right.code)),
      ratesByBase: { ...RATES_BY_BASE, ARS: { ARS: 1, EUR: 0.001 } }
    }
  });
  const url = "https://www.alquilerargentina.com/Buenos-Aires/Mar-Del-Plata/_F:07%7C12%7C2026-10%7C12%7C2026/";
  const shop = await context.newPage();
  await serveFixture(shop, url, `<!doctype html><html lang="es"><head>
    <link rel="canonical" href="https://www.alquilerargentina.com/Buenos-Aires/Mar-Del-Plata/">
    </head><body><a href="/alojamientos/kz40.html">
      <h2>Alquiler Ambiente Integrado</h2>
      <div class="MuiBox-root"><div><div><p class="MuiTypography-root">$90.000</p></div></div>
      <p>por noche,<!-- -->2<!-- --> <!-- -->personas</p></div>
    </a></body></html>`);
  await shop.goto(url);

  await expect(shop.locator(".ccp-page-prompt-rate")).toHaveText(/^1 ARS = 0\.0010 EUR/);
  await shop.locator(".ccp-page-prompt-action").click();
  await expect(shop.locator(".MuiTypography-root .ccp-badge")).toContainText("90,00");
});

test("reported: Ceragem converts won written as 원, in ten-thousands and before a particle", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, CERAGEM_URL, CERAGEM_HTML);
  await shop.goto(CERAGEM_URL);

  // Only ₩ and KRW were known, so the page offered nothing to convert at all.
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", CERAGEM_URL);
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(4);
  expect(conversion.detectedCurrency).toBe("KRW");
  await expect(shop.locator("#purchase-original .ccp-badge")).toContainText("1.450,00");
  await expect(shop.locator("#purchase-price .ccp-badge")).toContainText("1.400,00");
  await expect(shop.locator("#subscription-original .ccp-badge")).toContainText("29,00");
  await expect(shop.locator("#subscription-price .ccp-badge")).toContainText("3,00");
  await expect(shop.locator("#subscription-price")).toContainText("부터");
  // "3원칙" is "three principles", not three won.
  await expect(shop.locator(".event_title ccp-conversion")).toHaveCount(0);
});

test("reported: Trendyol converts lira written as TL", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await context.newPage();
  await serveFixture(shop, TRENDYOL_URL, TRENDYOL_HTML);
  await shop.goto(TRENDYOL_URL);

  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", TRENDYOL_URL);
  expect(conversion.ok).toBe(true);
  expect(conversion.detectedCurrency).toBe("TRY");
  await expect(shop.locator("#lira-price .ccp-badge")).toContainText("25,00");
  await expect(shop.locator("#lira-price-split .ccp-badge")).toContainText("17,98");
  // A review count is not a price, whatever the page currency is.
  await expect(shop.locator(".rating-line ccp-conversion")).toHaveCount(0);
});

test("reported: converted-only hides a manat price on a real listing", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { displayMode: "beside" } });
  const shop = await context.newPage();
  await serveFixture(shop, TAP_AZ_URL, TAP_AZ_HTML);
  await shop.goto(TAP_AZ_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION", TAP_AZ_URL);

  // Rendered text, not textContent: "converted only" hides the original rather
  // than deleting it, so only innerText shows what a visitor actually reads.
  const price = shop.locator("#listing-price-one");
  await expect(price).toContainText("66 000", { useInnerText: true });

  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "replace" }));
  await expect(price).not.toContainText("66 000", { useInnerText: true });
  await expect.poll(() => readShown(price)).toContain("33.000,00");

  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "beside" }));
  await expect(price).toContainText("66 000", { useInnerText: true });
});

test("reported: the offer returns after an in-page route change on a listing", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { showPagePrompt: true } });
  const shop = await context.newPage();
  await serveFixture(shop, TAP_AZ_URL, TAP_AZ_HTML);
  await shop.goto(TAP_AZ_URL);

  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  await shop.locator(".ccp-page-prompt-close").click();
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  await shop.evaluate(() => history.pushState({}, "", "/elanlar/dasinmaz-emlak"));
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
});

test("off-state popup turns on and converts the active page with one click", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, {
    settings: { enabled: false, fromCurrency: "USD" }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  const ready = await runPageCommand(extensionWorker, "CONTENT_READY");
  expect(ready.ok).toBe(true);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);

  const popup = await openPopupForPage(context, extensionId, shop);
  const convertButton = popup.getByRole("button", { name: "Turn on and convert page" });
  await expect(convertButton).toBeVisible();
  await expect(popup.locator("#pageOptions")).not.toHaveAttribute("open", "");

  await convertButton.click();

  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("enabled")).enabled
  )).toBe(true);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(1);
  await expect(shop.locator("#initial")).toContainText("90,00");
  await expect(popup.locator("#enabled")).toBeChecked();
  await expect(popup.getByRole("button", { name: "Convert page prices" })).toBeVisible();
  await expect(popup.locator("#status")).toContainText("Converted 1 price");
  await expect(popup.locator("#clearPage")).toBeVisible();

  await popup.locator("#clearPage").click();
  await expect(popup.locator("#clearPage")).toBeHidden();
  await expect(popup.locator("#convertSite")).toBeFocused();
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
});

test("offers conversion when a dynamic page adds a price later", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true }
  });

  const shop = await context.newPage();
  await shop.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><main><h1>Dynamic shop</h1><div id='price-slot'></div></main>"
  }));
  await shop.goto(UNAPPROVED_SHOP_URL);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  await shop.locator("#price-slot").evaluate((element) => {
    element.className = "product-price";
    element.textContent = "$125.00";
  });
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
});

test("converting all websites automatically converts without a prompt or a message", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true, autoConvertAllSites: true }
  });
  const shop = await context.newPage();
  await shop.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(UNAPPROVED_SHOP_URL);

  await expect(shop.locator("#initial")).toContainText("90,00");
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(1);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  await expect(shop.locator(".ccp-toast")).toHaveCount(0);

  // A page whose prices arrive later converts as soon as they appear.
  const later = await context.newPage();
  await later.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><main><h1>Dynamic shop</h1><div id='price-slot'></div></main>"
  }));
  await later.goto(UNAPPROVED_SHOP_URL);
  await later.locator("#price-slot").evaluate((element) => {
    element.className = "product-price";
    element.textContent = "$125.00";
  });
  await expect(later.locator("#price-slot .ccp-badge")).toContainText("112,50");
  await expect(later.locator(".ccp-page-prompt")).toHaveCount(0);
  await expect(later.locator(".ccp-toast")).toHaveCount(0);
});

test("the popup turns converting all websites on and off", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true }
  });
  const shop = await context.newPage();
  await shop.route(UNAPPROVED_SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(UNAPPROVED_SHOP_URL);
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();

  // Headless Chromium cannot answer the native site-access prompt, so only that
  // approval is stubbed: declined first, then granted.
  const popup = await context.newPage();
  await popup.addInitScript(() => {
    window.grantAccess = false;
    chrome.permissions.request = async (request) => {
      window.requestedAccess = request;
      return window.grantAccess;
    };
  });
  await shop.bringToFront();
  await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
  await expect(popup.getByRole("heading", { name: "twinprice.com" })).toBeVisible();
  await popup.locator("#openPageOptions").click();
  const allSites = popup.getByRole("checkbox", { name: "Convert all websites automatically" });
  await expect(allSites).not.toBeChecked();

  await allSites.click();
  await expect(popup.locator("#status")).toContainText("Twinprice needs access to all websites");
  await expect(allSites).not.toBeChecked();
  expect(await popup.evaluate(() => window.requestedAccess)).toEqual({
    origins: ["http://*/*", "https://*/*"]
  });
  expect(await extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("autoConvertAllSites")).autoConvertAllSites
  )).toBe(false);

  await popup.evaluate(() => { window.grantAccess = true; });
  await allSites.check();
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("autoConvertAllSites")).autoConvertAllSites
  )).toBe(true);
  await expect(popup.locator("#status")).toHaveText("Automatic conversion is on for all websites.");
  await expect(shop.locator("#initial")).toContainText("90,00");
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  await expect(shop.locator(".ccp-toast")).toHaveCount(0);

  // Turning it off takes back what it converted and offers the page again.
  await allSites.uncheck();
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("autoConvertAllSites")).autoConvertAllSites
  )).toBe(false);
  await expect(popup.locator("#status")).toContainText("Automatic conversion is off for all websites.");
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
});

test("continues converting mutations inside a late-added open shadow root", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><main><h1>Shadow shop</h1></main>"
  }));
  await shop.goto(SHOP_URL);
  expect((await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION")).ok).toBe(false);

  await shop.evaluate(() => {
    const host = document.createElement("section");
    host.id = "late-shadow-host";
    host.attachShadow({ mode: "open" }).innerHTML =
      '<p id="late-shadow-price" class="product-price">Shadow: $10.00</p>';
    document.body.appendChild(host);
  });
  const shadowPrice = shop.locator("#late-shadow-price");
  await expect(shadowPrice.locator(".ccp-badge")).toContainText("9,00");

  await shadowPrice.evaluate((element) => {
    element.textContent = "Shadow updated: $20.00";
  });
  await expect(shadowPrice.locator(".ccp-badge")).toContainText("18,00");

  const shadowWrapper = shadowPrice.locator("ccp-conversion[data-ccp-owned='true']");
  await shadowWrapper.evaluate((element) => {
    element.dataset.presentationIdentity = "late-shadow";
  });
  await extensionWorker.evaluate(() => chrome.storage.sync.set({
    convertedTextColor: "#123456"
  }));
  await expect(shadowPrice.locator(".ccp-badge")).toHaveCSS("color", "rgb(18, 52, 86)");
  await expect(shadowWrapper).toHaveAttribute("data-presentation-identity", "late-shadow");
});

test("rescans the full document when an SPA route changes", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", showPagePrompt: false }
  });
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html>
      <head><meta property="product:price:currency" content="USD">
        <style>#next-route-price { display: none; }</style></head>
      <body>
        <main>
          <p id="initial-route-price" class="product-price">Initial: $10.00</p>
          <p id="next-route-price" class="product-price">Next route: $20.00</p>
        </main>
        <aside id="route-mutation-slot"></aside>
      </body>`
  }));
  await shop.goto(SHOP_URL);

  const initialResult = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(initialResult.ok).toBe(true);
  expect(initialResult.count).toBe(1);
  const initialBadge = shop.locator("#initial-route-price .ccp-badge");
  await expect(initialBadge).toContainText("9,00");

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalSpaRateService = globalThis.CurrencyRateService;
    globalThis.__ccpSpaRateBase = null;
    globalThis.CurrencyRateService = Object.freeze({
      ...globalThis.CurrencyRateService,
      getRates: async (baseCurrency) => {
        if (baseCurrency !== "MXN") {
          return globalThis.__ccpOriginalSpaRateService.getRates(baseCurrency);
        }
        globalThis.__ccpSpaRateBase = baseCurrency;
        return {
          ok: true,
          rates: { MXN: 1, EUR: 0.05 },
          date: "2026-07-10",
          provider: "SPA route test rate"
        };
      }
    });
  });

  try {
    await shop.evaluate(() => {
      history.pushState({}, "", "/spa-route-two");
      document.querySelector("meta[property='product:price:currency']").content = "MXN";
      // Visibility attributes now deliberately trigger conversion. A CSSOM
      // change keeps this test's reveal outside MutationObserver so it can
      // still exercise startWatching before the first observed route mutation.
      document.styleSheets[0].deleteRule(0);
    });

    // Exercise the idempotent startWatching path between pushState and the first
    // observable route mutation. It must not accept the new URL prematurely.
    await extensionWorker.evaluate(() => chrome.storage.sync.set({
      convertedTextColor: "#123456"
    }));
    await expect(initialBadge).toHaveCSS("color", "rgb(18, 52, 86)");
    // Being shown is enough for a hidden price, and it is in the new page's currency.
    await expect(shop.locator("#next-route-price .ccp-badge")).toContainText("1,00");

    await shop.locator("#route-mutation-slot").evaluate((element) => {
      const unrelated = document.createElement("span");
      unrelated.textContent = "Route UI ready";
      element.appendChild(unrelated);
    });

    const routeBadge = shop.locator("#next-route-price .ccp-badge");
    await expect(routeBadge).toContainText("1,00");
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpSpaRateBase
    )).toBe("MXN");
  } finally {
    await extensionWorker.evaluate(() => {
      if (globalThis.__ccpOriginalSpaRateService) {
        globalThis.CurrencyRateService = globalThis.__ccpOriginalSpaRateService;
      }
      delete globalThis.__ccpOriginalSpaRateService;
      delete globalThis.__ccpSpaRateBase;
    });
  }
});

test("an explicit full scan escalates an in-flight mutation subset scan", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><main><h1>Queued shop</h1></main>"
  }));
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalEscalationRateService = globalThis.CurrencyRateService;
    globalThis.__ccpEscalationRateRequested = false;
    globalThis.__ccpEscalationRate = new Promise((resolve) => {
      globalThis.__ccpReleaseEscalationRate = () => resolve({
        ok: true,
        rates: { USD: 1, EUR: 0.9 },
        date: "2026-07-10",
        provider: "Escalation test rate"
      });
    });
    globalThis.CurrencyRateService = Object.freeze({
      ...globalThis.CurrencyRateService,
      getRates: async () => {
        globalThis.__ccpEscalationRateRequested = true;
        return globalThis.__ccpEscalationRate;
      }
    });
  });

  try {
    await shop.evaluate(() => {
      const subset = document.createElement("p");
      subset.id = "subset-price";
      subset.className = "product-price";
      subset.textContent = "Subset: $10.00";
      document.body.appendChild(subset);
    });
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpEscalationRateRequested
    )).toBe(true);

    await shop.evaluate(() => {
      const fullOnly = document.createElement("p");
      fullOnly.id = "full-only-price";
      fullOnly.className = "product-price";
      fullOnly.textContent = "Full only: $20.00";
      document.body.appendChild(fullOnly);
    });
    await extensionWorker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((candidate) => candidate.url === url);
      if (!tab?.id) throw new Error(`Could not find test page tab: ${url}`);
      globalThis.__ccpEscalatedFullConversion = chrome.tabs.sendMessage(tab.id, {
        type: "RUN_SITE_CONVERSION"
      });
    }, SHOP_URL);
    await extensionWorker.evaluate(() => globalThis.__ccpReleaseEscalationRate());
    const result = await extensionWorker.evaluate(() => globalThis.__ccpEscalatedFullConversion);

    expect(result.ok).toBe(true);
    expect(result.count).toBe(2);
    await expect(shop.locator("#subset-price .ccp-badge")).toContainText("9,00");
    await expect(shop.locator("#full-only-price .ccp-badge")).toContainText("18,00");
  } finally {
    await extensionWorker.evaluate(() => {
      globalThis.__ccpReleaseEscalationRate?.();
      globalThis.CurrencyRateService = globalThis.__ccpOriginalEscalationRateService;
      delete globalThis.__ccpOriginalEscalationRateService;
      delete globalThis.__ccpEscalationRateRequested;
      delete globalThis.__ccpEscalationRate;
      delete globalThis.__ccpReleaseEscalationRate;
      delete globalThis.__ccpEscalatedFullConversion;
    });
  }
});

test("page prompt and keyboard-selection control restore focus on Escape", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: true }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  const initialPrompt = shop.locator(".ccp-page-prompt");
  await expect(initialPrompt).toBeVisible();
  await initialPrompt.getByRole("button", { name: "Dismiss currency converter" }).click();
  await shop.evaluate(() => {
    const focusAnchor = document.createElement("button");
    focusAnchor.id = "focus-anchor";
    focusAnchor.textContent = "Focus anchor";
    document.body.prepend(focusAnchor);
    focusAnchor.focus();
  });

  await runPageCommand(extensionWorker, "SHOW_CONVERT_PROMPT");
  const prompt = shop.locator(".ccp-page-prompt");
  await expect(prompt).toBeVisible();
  await prompt.getByRole("button", { name: "Convert prices" }).focus();
  await shop.keyboard.press("Escape");
  await expect(prompt).toHaveCount(0);
  await expect(shop.locator("#focus-anchor")).toBeFocused();

  expect(await runContentUiScenario(extensionWorker, "selection-success")).toEqual({ ok: true });
  await shop.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("initial"));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });

  const selectionControl = shop.locator(".ccp-selection-popup");
  await shop.keyboard.down("Shift");
  await shop.keyboard.press("ArrowRight");
  await expect(selectionControl).toHaveCount(0);
  await shop.keyboard.up("Shift");
  await expect(selectionControl).toBeVisible();
  await expect(selectionControl).toBeFocused();
  await expect(selectionControl).toHaveAttribute(
    "aria-label",
    "Convert selected USD price to EUR"
  );
  await expect(selectionControl).toHaveAttribute("aria-live", "polite");
  await expect(selectionControl).toHaveAttribute("aria-atomic", "true");

  await shop.keyboard.press("Shift");
  await expect(selectionControl).toBeVisible();
  await expect(selectionControl).toBeFocused();

  await selectionControl.press("Enter");
  await expect(selectionControl).toHaveAttribute("aria-busy", "true");
  await expect(selectionControl).toHaveAttribute(
    "aria-label",
    "Converting selected USD price to EUR"
  );
  expect(await runContentUiScenario(
    extensionWorker,
    "complete-selection-success"
  )).toEqual({ ok: true });
  await expect(selectionControl).toHaveAttribute(
    "aria-label",
    "Converted selected USD price to EUR 90.00"
  );
  await expect(selectionControl).toHaveAttribute("data-state", "success");
  await expect(selectionControl).not.toHaveAttribute("aria-busy", "true");
  await shop.keyboard.press("Escape");
  await expect(selectionControl).toHaveCount(0);
  await expect(shop.locator("#focus-anchor")).toBeFocused();
});

test("transient page actions recover and announce rejected callbacks", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  expect((await runPageCommand(extensionWorker, "SHOW_CONVERT_PROMPT")).ok).toBe(true);
  await shop.evaluate(() => {
    const focusAnchor = document.createElement("button");
    focusAnchor.id = "rejection-focus-anchor";
    focusAnchor.textContent = "Rejection focus anchor";
    document.body.prepend(focusAnchor);
    focusAnchor.focus();
  });
  expect(await runContentUiScenario(extensionWorker, "rejected-actions")).toEqual({ ok: true });

  const prompt = shop.locator(".ccp-page-prompt");
  const promptMessage = prompt.locator(".ccp-page-prompt-message");
  await prompt.getByRole("button", { name: "Convert prices" }).click();
  await expect(prompt.getByRole("button", { name: "Try again" })).toBeEnabled();
  await expect(promptMessage).toHaveText(
    "Prices could not be converted. Conversion callback rejected"
  );
  await expect(prompt).toHaveAttribute("data-state", "error");

  expect(await runContentUiScenario(extensionWorker, "undo-rejection")).toEqual({ ok: true });
  await prompt.getByRole("button", { name: "Try again" }).click();
  await expect(prompt.getByRole("button", { name: "Undo" })).toBeEnabled();
  await prompt.getByRole("button", { name: "Undo" }).click();
  await expect(prompt.getByRole("button", { name: "Try undo again" })).toBeEnabled();
  await expect(promptMessage).toHaveText(
    "Original prices could not be restored. Restore callback rejected"
  );
  await expect(prompt).toHaveAttribute("data-state", "error");
  await prompt.getByRole("button", { name: "Dismiss currency converter" }).click();
  await expect(shop.locator("#rejection-focus-anchor")).toBeFocused();

  await shop.evaluate(() => {
    const range = document.createRange();
    range.selectNodeContents(document.getElementById("initial"));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  });
  await shop.keyboard.press("Shift");
  const selectionControl = shop.locator(".ccp-selection-popup");
  await expect(selectionControl).toHaveAttribute(
    "aria-label",
    "Convert selected USD price to EUR"
  );
  await selectionControl.press("Enter");
  await expect(selectionControl).toBeEnabled();
  await expect(selectionControl).toHaveAttribute("data-state", "error");
  await expect(selectionControl).toHaveAttribute(
    "aria-label",
    "Selection conversion failed: Selection could not be converted. Selection callback rejected"
  );
  await expect(selectionControl).not.toHaveAttribute("aria-busy", "true");
  await shop.keyboard.press("Escape");
  await expect(shop.locator("#rejection-focus-anchor")).toBeFocused();

  expect(await runContentUiScenario(extensionWorker, "toast-rejection")).toEqual({ ok: true });
  const toast = shop.locator(".ccp-toast");
  const toastAction = toast.getByRole("button", { name: "Undo" });
  await toastAction.click();
  await expect(toastAction).toBeEnabled();
  await expect(toast).toHaveAttribute("data-state", "error");
  await expect(toast.locator(".ccp-toast-message")).toHaveText(
    "Undo failed. Toast callback rejected"
  );
  await expect(toast.locator(".ccp-toast-message")).toHaveAttribute("aria-live", "polite");
  await toast.getByRole("button", { name: "Dismiss conversion result" }).click();
  await expect(shop.locator("#rejection-focus-anchor")).toBeFocused();
});

test("restoring prices invalidates in-flight and queued conversions", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  await runPageCommand(extensionWorker, "CONTENT_READY");

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalRateService = globalThis.CurrencyRateService;
    globalThis.__ccpDelayedRate = new Promise((resolve) => {
      globalThis.__ccpReleaseDelayedRate = () => resolve({
        ok: true,
        rates: { USD: 1, EUR: 0.9 },
        date: "2026-07-10",
        provider: "Delayed test rate"
      });
    });
    globalThis.__ccpDelayedRateRequested = false;
    globalThis.CurrencyRateService = Object.freeze({
      ...globalThis.CurrencyRateService,
      getRates: async () => {
        globalThis.__ccpDelayedRateRequested = true;
        return globalThis.__ccpDelayedRate;
      }
    });
  });

  try {
    await extensionWorker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((candidate) => candidate.url === url);
      if (!tab?.id) throw new Error(`Could not find test page tab: ${url}`);
      globalThis.__ccpInflightConversion = chrome.tabs.sendMessage(tab.id, {
        type: "RUN_SITE_CONVERSION"
      });
    }, SHOP_URL);

    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpDelayedRateRequested
    )).toBe(true);

    await extensionWorker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((candidate) => candidate.url === url);
      if (!tab?.id) throw new Error(`Could not find test page tab: ${url}`);
      globalThis.__ccpQueuedConversion = chrome.tabs.sendMessage(tab.id, {
        type: "RUN_SITE_CONVERSION"
      });
    }, SHOP_URL);

    const cleared = await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
    expect(cleared.ok).toBe(true);
    await extensionWorker.evaluate(() => globalThis.__ccpReleaseDelayedRate());
    const [conversion, queuedConversion] = await extensionWorker.evaluate(
      () => Promise.all([
        globalThis.__ccpInflightConversion,
        globalThis.__ccpQueuedConversion
      ])
    );
    expect(conversion.cancelled).toBe(true);
    expect(queuedConversion.cancelled).toBe(true);
    await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
    await expect(shop.locator("#initial")).toHaveText("Price: $100.00");
  } finally {
    await extensionWorker.evaluate(() => {
      globalThis.__ccpReleaseDelayedRate?.();
      globalThis.CurrencyRateService = globalThis.__ccpOriginalRateService;
      delete globalThis.__ccpOriginalRateService;
      delete globalThis.__ccpDelayedRate;
      delete globalThis.__ccpReleaseDelayedRate;
      delete globalThis.__ccpDelayedRateRequested;
      delete globalThis.__ccpInflightConversion;
      delete globalThis.__ccpQueuedConversion;
    });
  }
});

test("Restore suppresses stale settings-reload page actions", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  expect((await runPageCommand(extensionWorker, "SHOW_CONVERT_PROMPT")).ok).toBe(true);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalCatalogService = globalThis.CurrencyCatalogService;
    globalThis.__ccpDelayedCatalogRequested = false;
    globalThis.__ccpDelayedCatalog = new Promise((resolve) => {
      globalThis.__ccpReleaseDelayedCatalog = resolve;
    });
    globalThis.CurrencyCatalogService = Object.freeze({
      ...globalThis.CurrencyCatalogService,
      getCachedCurrencies: async () => {
        globalThis.__ccpDelayedCatalogRequested = true;
        await globalThis.__ccpDelayedCatalog;
        return globalThis.__ccpOriginalCatalogService.getCachedCurrencies();
      },
      getCurrencies: async () => {
        globalThis.__ccpDelayedCatalogRequested = true;
        await globalThis.__ccpDelayedCatalog;
        return globalThis.__ccpOriginalCatalogService.getCurrencies();
      }
    });
  });

  try {
    await extensionWorker.evaluate(() => chrome.storage.sync.set({
      displayMode: "replace",
      showPagePrompt: true
    }));
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpDelayedCatalogRequested
    )).toBe(true);

    const cleared = await extensionWorker.evaluate(async (url) => {
      const tabs = await chrome.tabs.query({});
      const tab = tabs.find((candidate) => candidate.url === url);
      if (!tab?.id) throw new Error(`Could not find test page tab: ${url}`);
      return chrome.tabs.sendMessage(tab.id, {
        type: "CLEAR_SITE_CONVERSION",
        suppressPrompt: true
      });
    }, SHOP_URL);
    expect(cleared.ok).toBe(true);

    await extensionWorker.evaluate(() => globalThis.__ccpReleaseDelayedCatalog());
    const selectionResult = await runPageCommand(extensionWorker, "CONVERT_SELECTION");
    expect(selectionResult.ok).toBe(false);
    await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
    await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
  } finally {
    await extensionWorker.evaluate(() => {
      globalThis.__ccpReleaseDelayedCatalog?.();
      globalThis.CurrencyCatalogService = globalThis.__ccpOriginalCatalogService;
      delete globalThis.__ccpOriginalCatalogService;
      delete globalThis.__ccpDelayedCatalogRequested;
      delete globalThis.__ccpDelayedCatalog;
      delete globalThis.__ccpReleaseDelayedCatalog;
    });
  }
});

test("coalesced settings reload reconverts existing prices to the final pair", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  expect((await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION")).ok).toBe(true);
  const conversion = shop.locator("#initial ccp-conversion");
  await expect(conversion).toHaveAttribute("data-display-mode", "beside");
  await expect(conversion.locator(".ccp-badge")).toHaveAttribute("title", /to EUR/);

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalCatalogService = globalThis.CurrencyCatalogService;
    globalThis.__ccpDelayedCatalogRequested = false;
    globalThis.__ccpDelayedCatalog = new Promise((resolve) => {
      globalThis.__ccpReleaseDelayedCatalog = resolve;
    });
    globalThis.CurrencyCatalogService = Object.freeze({
      ...globalThis.CurrencyCatalogService,
      getCachedCurrencies: async () => {
        globalThis.__ccpDelayedCatalogRequested = true;
        await globalThis.__ccpDelayedCatalog;
        return globalThis.__ccpOriginalCatalogService.getCachedCurrencies();
      },
      getCurrencies: async () => {
        globalThis.__ccpDelayedCatalogRequested = true;
        await globalThis.__ccpDelayedCatalog;
        return globalThis.__ccpOriginalCatalogService.getCurrencies();
      }
    });
  });

  try {
    await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "replace" }));
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpDelayedCatalogRequested
    )).toBe(true);
    await extensionWorker.evaluate(() => chrome.storage.sync.set({ toCurrency: "CHF" }));
    await extensionWorker.evaluate(() => globalThis.__ccpReleaseDelayedCatalog());

    const selectionResult = await runPageCommand(extensionWorker, "CONVERT_SELECTION");
    expect(selectionResult.ok).toBe(false);
    await expect(conversion).toHaveAttribute("data-display-mode", "replace");
    await expect(conversion.locator(".ccp-badge")).toHaveAttribute("title", /to CHF/);
  } finally {
    await extensionWorker.evaluate(() => {
      globalThis.__ccpReleaseDelayedCatalog?.();
      globalThis.CurrencyCatalogService = globalThis.__ccpOriginalCatalogService;
      delete globalThis.__ccpOriginalCatalogService;
      delete globalThis.__ccpDelayedCatalogRequested;
      delete globalThis.__ccpDelayedCatalog;
      delete globalThis.__ccpReleaseDelayedCatalog;
    });
  }
});

test("failed reloads and removed site preferences stop stale page conversion", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  expect((await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION")).ok).toBe(true);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(1);

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalCatalogService = globalThis.CurrencyCatalogService;
    globalThis.__ccpFailedCatalogRequested = false;
    globalThis.CurrencyCatalogService = Object.freeze({
      ...globalThis.CurrencyCatalogService,
      getCachedCurrencies: async () => {
        globalThis.__ccpFailedCatalogRequested = true;
        throw new Error("Forced settings reload failure");
      },
      getCurrencies: async () => {
        globalThis.__ccpFailedCatalogRequested = true;
        throw new Error("Forced settings reload failure");
      }
    });
  });

  try {
    await extensionWorker.evaluate(() => chrome.storage.sync.set({ toCurrency: "CHF" }));
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpFailedCatalogRequested
    )).toBe(true);
    const failedSelection = await runPageCommand(extensionWorker, "CONVERT_SELECTION");
    expect(failedSelection.ok).toBe(false);
    expect(failedSelection.error).toBe("Extension is turned off.");
    await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);

    await shop.evaluate(() => {
      const price = document.createElement("p");
      price.id = "after-failed-reload";
      price.textContent = "After failed reload: $30.00";
      document.body.appendChild(price);
    });
    await shop.waitForTimeout(250);
    await expect(shop.locator("#after-failed-reload ccp-conversion")).toHaveCount(0);

    await extensionWorker.evaluate(() => {
      globalThis.CurrencyCatalogService = globalThis.__ccpOriginalCatalogService;
    });
    const reconverted = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
    expect(reconverted.ok).toBe(true);
    await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(2);

    const origin = new URL(SHOP_URL).origin;
    await extensionWorker.evaluate(
      ({ origin }) => chrome.storage.local.set({
        autoConvertSites: { [origin]: true },
        siteSourceCurrencies: { [origin]: "USD" }
      }),
      { origin }
    );
    await shop.waitForTimeout(100);
    await runPageCommand(extensionWorker, "CONVERT_SELECTION");
    await extensionWorker.evaluate(() => chrome.storage.local.set({
      autoConvertSites: {},
      siteSourceCurrencies: {}
    }));
    await shop.waitForTimeout(100);
    await runPageCommand(extensionWorker, "CONVERT_SELECTION");
    await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);

    await shop.evaluate(() => {
      const price = document.createElement("p");
      price.id = "after-forget";
      price.textContent = "After forget: $45.00";
      document.body.appendChild(price);
    });
    await shop.waitForTimeout(250);
    await expect(shop.locator("#after-forget ccp-conversion")).toHaveCount(0);
  } finally {
    await extensionWorker.evaluate(() => {
      globalThis.CurrencyCatalogService = globalThis.__ccpOriginalCatalogService;
      delete globalThis.__ccpOriginalCatalogService;
      delete globalThis.__ccpFailedCatalogRequested;
    });
  }
});

test("rapid popup changes remain consistent across close and validation races", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker);

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);

  await extensionWorker.evaluate(() => {
    globalThis.__ccpOriginalRateService = globalThis.CurrencyRateService;
    globalThis.__ccpDelayedRateRequested = false;
    globalThis.__ccpDelayedPopupRate = new Promise((resolve) => {
      globalThis.__ccpReleaseDelayedPopupRate = () => resolve({
        ok: true,
        // USD is quoted here so it stays selectable as a target: the popup now
        // narrows the target list to quotable currencies from first paint.
        rates: { CHF: 1, EUR: 1.08, USD: 1.1 },
        date: "2026-07-10",
        provider: "Delayed popup test rate"
      });
    });
    globalThis.CurrencyRateService = Object.freeze({
      ...globalThis.CurrencyRateService,
      getRates: async () => {
        globalThis.__ccpDelayedRateRequested = true;
        return globalThis.__ccpDelayedPopupRate;
      }
    });
    globalThis.__ccpObservedPopupUpdates = [];
    globalThis.__ccpObservedPopupSettingsReads = 0;
    globalThis.__ccpPopupUpdateObserver = (message, sender) => {
      if (message?.type === "UPDATE_SETTINGS") {
        globalThis.__ccpObservedPopupUpdates.push(structuredClone(message.payload));
      }
      // Scoped to the popup: the welcome page reads settings too, and counting
      // its read here made this assertion depend on onboarding timing.
      if (message?.type === "GET_SETTINGS" && sender?.url?.includes("popup/popup.html")) {
        globalThis.__ccpObservedPopupSettingsReads += 1;
      }
    };
    chrome.runtime.onMessage.addListener(globalThis.__ccpPopupUpdateObserver);
  });

  try {
    const popup = await openPopupForPage(context, extensionId, shop);
    await expect(popup.locator("#fromCurrency")).toBeEnabled();
    await popup.evaluate(() => {
      const source = document.getElementById("fromCurrency");
      source.value = "CHF";
      source.dispatchEvent(new Event("change", { bubbles: true }));

      const displayMode = document.getElementById("displayMode");
      displayMode.value = "replace";
      displayMode.dispatchEvent(new Event("change", { bubbles: true }));
    });

    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpObservedPopupUpdates?.length
    )).toBe(2);
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpDelayedRateRequested
    )).toBe(true);
    await popup.close();

    const reopenedPopup = await openPopupForPage(context, extensionId, shop);
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpObservedPopupSettingsReads
    )).toBe(2);
    await extensionWorker.evaluate(() => globalThis.__ccpReleaseDelayedPopupRate());
    await expect.poll(() => extensionWorker.evaluate(async () => {
      const settings = await chrome.storage.sync.get(["fromCurrency", "displayMode"]);
      return `${settings.fromCurrency}:${settings.displayMode}`;
    })).toBe("CHF:replace");
    await expect(reopenedPopup.getByRole(
      "combobox",
      { name: "Source currency", exact: true }
    )).toHaveValue(/^CHF/);
    await expect(reopenedPopup.locator("#displayMode")).toHaveValue("replace");
    await expect(reopenedPopup.locator("#displayModeButton")).toHaveText("Converted only");

    await extensionWorker.evaluate(() => {
      globalThis.__ccpSecondDelayedRateRequested = false;
      globalThis.__ccpSecondDelayedPopupRate = new Promise((resolve) => {
        globalThis.__ccpReleaseSecondDelayedPopupRate = () => resolve({
          ok: true,
          rates: { USD: 1, EUR: 0.9 },
          date: "2026-07-10",
          provider: "Second delayed popup test rate"
        });
      });
      globalThis.CurrencyRateService = Object.freeze({
        ...globalThis.CurrencyRateService,
        getRates: async () => {
          globalThis.__ccpSecondDelayedRateRequested = true;
          return globalThis.__ccpSecondDelayedPopupRate;
        }
      });
    });
    await reopenedPopup.evaluate(() => {
      const source = document.getElementById("fromCurrency");
      source.value = "USD";
      source.dispatchEvent(new Event("change", { bubbles: true }));

      const target = document.getElementById("toCurrency");
      target.value = "USD";
      target.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpObservedPopupUpdates?.length
    )).toBe(3);
    await expect.poll(() => extensionWorker.evaluate(
      () => globalThis.__ccpSecondDelayedRateRequested
    )).toBe(true);
    await extensionWorker.evaluate(() => globalThis.__ccpReleaseSecondDelayedPopupRate());
    await expect.poll(() => extensionWorker.evaluate(async () => {
      const settings = await chrome.storage.sync.get(["fromCurrency", "toCurrency"]);
      return `${settings.fromCurrency}:${settings.toCurrency}`;
    })).toBe("USD:EUR");
    await expect(reopenedPopup.getByRole(
      "combobox",
      { name: "Source currency", exact: true }
    )).toHaveValue(/^USD/);
    await expect(reopenedPopup.getByRole(
      "combobox",
      { name: "Target currency", exact: true }
    )).toHaveValue(/^EUR/);
    await expect(reopenedPopup.locator("#status")).toContainText("Choose two different currencies");
  } finally {
    await extensionWorker.evaluate(() => {
      globalThis.__ccpReleaseDelayedPopupRate?.();
      globalThis.__ccpReleaseSecondDelayedPopupRate?.();
      if (globalThis.__ccpPopupUpdateObserver) {
        chrome.runtime.onMessage.removeListener(globalThis.__ccpPopupUpdateObserver);
      }
      globalThis.CurrencyRateService = globalThis.__ccpOriginalRateService;
      delete globalThis.__ccpOriginalRateService;
      delete globalThis.__ccpDelayedRateRequested;
      delete globalThis.__ccpDelayedPopupRate;
      delete globalThis.__ccpReleaseDelayedPopupRate;
      delete globalThis.__ccpObservedPopupUpdates;
      delete globalThis.__ccpObservedPopupSettingsReads;
      delete globalThis.__ccpPopupUpdateObserver;
      delete globalThis.__ccpSecondDelayedRateRequested;
      delete globalThis.__ccpSecondDelayedPopupRate;
      delete globalThis.__ccpReleaseSecondDelayedPopupRate;
    });
  }
});

test("popup theme follows the system and persists explicit choices", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { theme: "system" } });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);

  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.emulateMedia({ colorScheme: "dark" });
  await popup.getByText("Page options", { exact: true }).click();
  const theme = popup.getByRole("combobox", { name: "App theme", exact: true });

  await expect(theme).toHaveText("Match system");
  await expect(popup.locator("#theme")).toHaveValue("system");
  await expect(popup.locator("html")).toHaveCSS("background-color", "rgb(15, 22, 34)");

  // The dropdown opens the same styled list as the currency fields and closes on a choice.
  await theme.click();
  await expect(theme).toHaveAttribute("aria-expanded", "true");
  await expect(popup.locator("#themeList [role='option']")).toHaveText(["Match system", "Light", "Dark"]);
  await expect(popup.locator("#themeList [aria-selected='true']")).toHaveText("Match system");
  await popup.locator("#themeList [data-value='light']").click();
  await expect(theme).toHaveAttribute("aria-expanded", "false");
  await expect(popup.locator("#themeList")).toBeHidden();
  await expect(theme).toHaveText("Light");
  await expect(popup.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(popup.locator("html")).toHaveCSS("background-color", "rgb(246, 248, 252)");
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("theme")).theme
  )).toBe("light");

  await popup.close();
  const reopenedPopup = await openPopupForPage(context, extensionId, shop);
  await reopenedPopup.emulateMedia({ colorScheme: "light" });
  await reopenedPopup.getByText("Page options", { exact: true }).click();
  const reopenedTheme = reopenedPopup.getByRole("combobox", { name: "App theme", exact: true });
  await expect(reopenedTheme).toHaveText("Light");
  await expect(reopenedPopup.locator("#theme")).toHaveValue("light");

  // The keyboard works too: open, move down one choice, confirm.
  await reopenedTheme.focus();
  await reopenedPopup.keyboard.press("ArrowDown");
  await expect(reopenedTheme).toHaveAttribute("aria-expanded", "true");
  await reopenedPopup.keyboard.press("ArrowDown");
  await reopenedPopup.keyboard.press("Enter");
  await expect(reopenedTheme).toHaveAttribute("aria-expanded", "false");
  await expect(reopenedTheme).toHaveText("Dark");
  await expect(reopenedPopup.locator("html")).toHaveCSS("background-color", "rgb(15, 22, 34)");
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("theme")).theme
  )).toBe("dark");
});

test("converted price appearance previews live, persists, and styles the page", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  await shop.evaluate(() => {
    const host = document.createElement("div");
    host.id = "shadow-price-host";
    host.attachShadow({ mode: "open" }).innerHTML = '<p id="shadow-price">Shadow price: $20.00</p>';
    document.body.appendChild(host);
  });

  const initialConversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(initialConversion.ok).toBe(true);
  const convertedBadge = shop.locator("#initial .ccp-badge");
  const shadowBadge = shop.locator("#shadow-price .ccp-badge");
  await expect(convertedBadge).toHaveCSS("color", "rgb(22, 101, 52)");
  await expect(shadowBadge).toHaveCSS("background-color", "rgb(220, 252, 231)");
  const appearanceConversion = shop.locator("#initial ccp-conversion");
  await appearanceConversion.evaluate((element) => {
    element.dataset.appearancePreservationCheck = "same-conversion";
  });

  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.setViewportSize({ width: 440, height: 600 });
  await popup.getByText("Page options", { exact: true }).click();
  const appearanceGroup = popup.getByRole("group", {
    name: "Converted price appearance",
    exact: true
  });
  await expect(appearanceGroup).toBeVisible();
  const beforePreview = popup.locator(".preview-before");
  const afterPreview = popup.locator("#appearancePreview");
  const textHex = popup.getByRole("textbox", { name: "Text color hex value" });
  const backgroundHex = popup.getByRole("textbox", { name: "Background color hex value" });
  expect(await popup.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await popup.setViewportSize({ width: 420, height: 600 });
  expect(await popup.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await expect(afterPreview).toBeVisible();
  await popup.setViewportSize({ width: 440, height: 600 });

  await expect(beforePreview).toHaveCSS("color", "rgb(21, 128, 61)");
  await textHex.fill("#FFFFFF");
  await expect(afterPreview).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(popup.locator("#appearanceContrast")).toContainText("fails WCAG AA");
  expect(await extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("convertedTextColor")).convertedTextColor
  )).toBe("#166534");

  await textHex.blur();
  await backgroundHex.fill("#111827");
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("convertedTextColor")).convertedTextColor
  )).toBe("#ffffff");
  await expect(backgroundHex).toHaveValue("#111827");
  await expect(afterPreview).toHaveCSS("background-color", "rgb(17, 24, 39)");
  await expect(popup.locator("#appearanceContrast")).toContainText("passes WCAG AAA");
  await expect(convertedBadge).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(shadowBadge).toHaveCSS("color", "rgb(255, 255, 255)");
  await backgroundHex.blur();
  await popup.getByText("Pill", { exact: true }).click();
  await expect(popup.getByRole("radio", { name: "Pill" })).toBeChecked();
  await expect(afterPreview).toHaveCSS("border-radius", "999px");
  await expect.poll(() => extensionWorker.evaluate(async () => {
    const settings = await chrome.storage.sync.get([
      "convertedTextColor",
      "convertedBackgroundColor",
      "convertedShape"
    ]);
    return `${settings.convertedTextColor}:${settings.convertedBackgroundColor}:${settings.convertedShape}`;
  })).toBe("#ffffff:#111827:pill");

  await popup.close();
  const reopenedPopup = await openPopupForPage(context, extensionId, shop);
  await reopenedPopup.getByText("Page options", { exact: true }).click();
  await expect(reopenedPopup.getByRole("textbox", { name: "Text color hex value" })).toHaveValue("#FFFFFF");
  await expect(reopenedPopup.getByRole("textbox", { name: "Background color hex value" })).toHaveValue("#111827");
  await expect(reopenedPopup.getByRole("radio", { name: "Pill" })).toBeChecked();

  await expect(convertedBadge).toHaveCSS("color", "rgb(255, 255, 255)");
  await expect(convertedBadge).toHaveCSS("background-color", "rgb(17, 24, 39)");
  await expect(convertedBadge).toHaveAttribute("data-ccp-shape", "pill");
  await expect(shadowBadge).toHaveAttribute("data-ccp-shape", "pill");
  await expect(appearanceConversion).toHaveAttribute(
    "data-appearance-preservation-check",
    "same-conversion"
  );

  await chooseSetting(reopenedPopup, "Price display", "replace");
  await expect(shop.locator("#shadow-price .ccp-original")).toHaveCSS("display", "none");

  await reopenedPopup.getByRole("button", { name: "Reset appearance" }).click();
  await expect.poll(() => extensionWorker.evaluate(async () => {
    const settings = await chrome.storage.sync.get([
      "convertedTextColor",
      "convertedBackgroundColor",
      "convertedShape"
    ]);
    return `${settings.convertedTextColor}:${settings.convertedBackgroundColor}:${settings.convertedShape}`;
  })).toBe("#166534:#dcfce7:rounded");
  await expect(convertedBadge).toHaveCSS("color", "rgb(22, 101, 52)");
  await expect(shadowBadge).toHaveCSS("background-color", "rgb(220, 252, 231)");
  await expect(appearanceConversion).toHaveAttribute(
    "data-appearance-preservation-check",
    "same-conversion"
  );
  await expect(reopenedPopup.getByRole("button", { name: "Reset appearance" })).toBeFocused();
});

test("a setting that leaves the currencies alone does not redo the rate, the lists or the page check", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "USD", toCurrency: "EUR", showPagePrompt: false },
    // Saved by any earlier use of the popup; the first save would reorder the lists.
    local: {
      recentCurrencies: ["USD", "EUR"],
      recentPairs: [{ from: "USD", to: "EUR" }]
    }
  });
  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><html lang=\"en-US\"><body><p>Nothing for sale here</p></body></html>"
  }));
  await shop.goto(SHOP_URL);
  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.setViewportSize({ width: 440, height: 600 });
  await expect(popup.locator("#quickResult")).toContainText("0,90");
  await popup.getByText("Page options", { exact: true }).click();

  const inPage = (func) => extensionWorker.evaluate(async ({ url, source }) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === url);
    const func = source === "count"
      ? () => {
        globalThis.__walks = 0;
        const createTreeWalker = document.createTreeWalker.bind(document);
        document.createTreeWalker = (root, what, ...rest) => {
          if (root === document.body && what === NodeFilter.SHOW_TEXT) globalThis.__walks += 1;
          return createTreeWalker(root, what, ...rest);
        };
      }
      : () => globalThis.__walks;
    const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func });
    return result;
  }, { url: SHOP_URL, source: func });
  await inPage("count");

  await popup.evaluate(() => {
    globalThis.__changes = [];
    const watch = (selector) => new MutationObserver((records) => {
      globalThis.__changes.push(...records.map(() => selector));
    }).observe(document.querySelector(selector), { childList: true, characterData: true, subtree: true });
    ["#fromCurrency", "#toCurrency", "#quickResult", "#rateValue"].forEach(watch);
  });

  const promptSwitch = popup.locator("#showPagePrompt");
  const top = () => popup.locator("#showPagePromptLabel").evaluate((node) => node.getBoundingClientRect().top);
  await popup.locator("#showPagePromptLabel").scrollIntoViewIfNeeded();
  await waitForAnimations(popup);
  const topBefore = await top();
  await popup.locator("#showPagePromptLabel").click();
  await expect(promptSwitch).toBeChecked();
  await expect(popup.locator("#status")).not.toBeEmpty();
  expect(Math.abs(await top() - topBefore)).toBeLessThanOrEqual(1);
  // The popup and the saved setting both reach the page; only one reads it.
  await expect.poll(() => inPage("read")).toBeGreaterThan(0);
  await popup.waitForTimeout(500);
  const pageReads = await inPage("read");

  for (const checked of [false, true, false]) {
    await popup.locator("#showPagePromptLabel").click();
    await expect.poll(() => extensionWorker.evaluate(async () =>
      (await chrome.storage.sync.get("showPagePrompt")).showPagePrompt
    )).toBe(checked);
  }
  await popup.waitForTimeout(500);
  expect(await popup.evaluate(() => globalThis.__changes)).toEqual([]);
  expect(await inPage("read")).toBe(pageReads * 2);
  expect(pageReads).toBe(1);

  // A new pair still gets its own rate.
  const targetCurrency = popup.getByRole("combobox", { name: "Target currency", exact: true });
  await targetCurrency.click();
  await targetCurrency.fill("CHF");
  await popup.getByRole("option", { name: /^CHF/ }).click();
  await expect(popup.locator("#rateValue")).toHaveText("0.8000");
  await expect(popup.locator("#rateTo")).toHaveText("CHF");
});

test("colors are picked inside the popup and saved, and the background can be turned off", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD" } });
  const shop = await context.newPage();
  await serveFixture(shop, SHOP_URL, SHOP_HTML);
  await shop.goto(SHOP_URL);
  expect((await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION")).ok).toBe(true);
  const badge = shop.locator(".ccp-badge").first();
  const stored = (key) => extensionWorker.evaluate(async (name) => (await chrome.storage.sync.get(name))[name], key);

  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.getByText("Page options", { exact: true }).click();
  const panel = popup.locator("#colorPanel");
  const textColor = popup.locator("#convertedTextColor");
  const backgroundColor = popup.locator("#convertedBackgroundColor");
  await expect(panel).toBeHidden();

  // The browser's own picker must not open: in Firefox on Windows it closes the popup.
  await popup.evaluate(() => {
    document.addEventListener("click", (event) => {
      if (event.target.type === "color") window.__nativePickerBlocked = event.defaultPrevented;
    });
  });
  await textColor.click();
  expect(await popup.evaluate(() => window.__nativePickerBlocked)).toBe(true);
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "#1D4ED8" }).click();
  await expect(popup.locator("#convertedTextColorHex")).toHaveValue("#1D4ED8");
  await expect.poll(() => stored("convertedTextColor")).toBe("#1d4ed8");
  await expect(badge).toHaveCSS("color", "rgb(29, 78, 216)");

  // The other color input takes the panel over, and the sliders work from the keyboard.
  await backgroundColor.click();
  await expect(panel).toBeVisible();
  await popup.locator("#colorLightness").focus();
  await popup.keyboard.press("Home");
  await expect.poll(() => stored("convertedBackgroundColor")).toBe("#000000");
  await popup.keyboard.press("End");
  await expect.poll(() => stored("convertedBackgroundColor")).toBe("#ffffff");
  expect(await stored("convertedTextColor")).toBe("#1d4ed8");
  await popup.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(backgroundColor).toBeFocused();

  const toggle = popup.getByRole("checkbox", { name: "Show a background behind converted prices" });
  await backgroundColor.click();
  await toggle.uncheck();
  await expect(panel).toBeHidden();
  await expect(backgroundColor).toBeDisabled();
  await expect(popup.getByRole("radio", { name: "Pill" })).toBeDisabled();
  await expect(popup.locator("#appearancePreview")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect.poll(() => stored("showConvertedBackground")).toBe(false);
  await expect(badge).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(badge).toHaveCSS("box-shadow", "none");
  await expect(badge).toHaveCSS("color", "rgb(29, 78, 216)");

  // Turning it back on brings the chosen background back.
  await toggle.check();
  await expect(badge).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(badge).not.toHaveCSS("box-shadow", "none");
  await expect(popup.getByRole("radio", { name: "Pill" })).toBeEnabled();
});

test("real extension popup, injection, dynamic conversion, and undo work together", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker);

  const shop = await context.newPage();
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);

  const popup = await openPopupForPage(context, extensionId, shop);
  await popup.setViewportSize({ width: 440, height: 600 });
  await expect(popup.getByText("Twinprice is on", { exact: true })).toBeHidden();
  await expect(popup.getByRole("button", { name: "Favorite target currency" })).toHaveCount(0);
  await expect(popup.locator("#clearPage")).toBeHidden();
  await expect(popup.locator("#clearSite")).toBeHidden();
  await expect(popup.locator("#pageOptions")).not.toHaveAttribute("open", "");
  await expect(popup.getByRole("combobox", { name: "Source currency", exact: true })).toHaveValue("AUTO");
  await expect(popup.locator("#fromCurrency option").first()).toHaveText("AUTO");
  await expect(popup.getByRole("combobox", { name: "Target currency", exact: true })).toHaveValue(/^EUR/);
  expect(await popup.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);

  // The amount row waits for a source currency; the header says how to get one.
  await expect(popup.locator("#rateMetaText")).toHaveText("Convert once so AUTO can identify the source currency.");
  await expect(popup.locator("#quickConverter")).toBeHidden();
  const sourceCurrency = popup.getByRole("combobox", { name: "Source currency", exact: true });
  await sourceCurrency.click();
  await sourceCurrency.fill("USD");
  await popup.getByRole("option", { name: /^USD/ }).click();
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("fromCurrency")).fromCurrency
  )).toBe("USD");
  await expect(sourceCurrency).toHaveValue(/^USD/);
  await expect(popup.locator("#quickConverter")).toBeVisible();
  await expect(popup.locator("#quickResult")).toContainText("0,90");
  await popup.getByRole("textbox", { name: "Amount", exact: true }).fill("25");
  await expect(popup.locator("#quickResult")).toContainText("22,50");
  await expect(popup.locator("#quickRateInfo")).toContainText("1 USD = 0.9000 EUR");
  await expect(popup.locator("#quickRateInfo")).toHaveAttribute("title", /Frankfurter/);
  await expect(popup.locator("#fromCurrency option[value='AFN']")).toHaveCount(1);
  await expect(popup.locator("#toCurrency option[value='AFN']")).toHaveCount(0);

  // The live rate hero reads from the same rate response as the amount row.
  await expect(popup.locator("#rateFrom")).toHaveText("USD");
  await expect(popup.locator("#rateTo")).toHaveText("EUR");
  await expect(popup.locator("#rateValue")).toHaveText("0.9000");
  await expect(popup.locator("#fromCurrencyDisc")).toHaveText("$");
  await expect(popup.locator("#toCurrencyDisc")).toHaveText("€");

  await popup.getByText("Page options", { exact: true }).click();
  await expect(popup.locator("#pageOptions")).toHaveAttribute("open", "");
  await expect(popup.getByText("Twinprice is on", { exact: true })).toBeVisible();
  await chooseSetting(popup, "Price display", "replace");
  await expect(popup.getByRole("combobox", { name: "Price display", exact: true })).toHaveText("Converted only");
  await expect.poll(() => extensionWorker.evaluate(async () =>
    (await chrome.storage.sync.get("displayMode")).displayMode
  )).toBe("replace");
  await popup.close();
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "beside" }));

  await shop.evaluate(() => globalThis.addLargeCatalog());
  const conversionStartedAt = Date.now();
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  const conversionDurationMs = Date.now() - conversionStartedAt;
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(2);
  expect(conversion.scannedTextNodes).toBeLessThanOrEqual(5000);
  expect(conversion.inspectedTextNodes).toBeLessThanOrEqual(20000);
  expect(conversionDurationMs).toBeLessThan(4000);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(2);
  await expect(shop.locator("#initial")).toContainText("90,00");
  await expect(shop.locator("#large-price")).toContainText("36,00");
  await expect(shop.locator("#hidden-price ccp-conversion")).toHaveCount(0);
  await expect(shop.locator(".ccp-badge").first()).toHaveAttribute("title", /1 USD = 0\.9000 EUR.*Frankfurter/);

  const initialConversion = shop.locator("#initial ccp-conversion");
  await initialConversion.evaluate((element) => {
    element.dataset.preservationCheck = "same-conversion";
  });
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ showPagePrompt: true }));
  await runPageCommand(extensionWorker, "SHOW_CONVERT_PROMPT");
  await expect(initialConversion).toHaveAttribute("data-preservation-check", "same-conversion");
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);

  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "replace" }));
  await expect(initialConversion).toHaveAttribute("data-display-mode", "replace");
  await expect(initialConversion).toHaveAttribute("data-preservation-check", "same-conversion");
  await expect(initialConversion.locator(".ccp-original")).toBeHidden();
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ displayMode: "beside" }));
  await expect(initialConversion).toHaveAttribute("data-display-mode", "beside");
  await expect(initialConversion.locator(".ccp-original")).toBeVisible();

  await shop.evaluate(() => globalThis.addDynamicPrice());
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(3);
  await expect(shop.locator("#dynamic")).toContainText("22,50");

  const cleared = await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
  expect(cleared.ok).toBe(true);
  await expect(shop.locator("ccp-conversion[data-ccp-owned='true']")).toHaveCount(0);
  await expect(shop.locator("#initial")).toHaveText("Price: $100.00");
  await expect(shop.locator("#large-price")).toHaveText("Large catalog price: $40.00");
  await expect(shop.locator("#dynamic")).toHaveText("Later price: $25.00");
});
