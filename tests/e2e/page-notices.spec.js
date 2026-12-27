// Twinprice's notices and its selection button on websites that open dialogs, move their
// <body> or restyle every button, from the hunt of 2026-12-23.
const { test, expect } = require("./fixtures");
const { DEFAULT_SHOP_URL, runPageCommand, seedExtension, waitForAnimations } = require("./harness");

const PROMPT = ".ccp-page-prompt";
const CONVERT = ".ccp-page-prompt-action";
const PRICES = `<h1>Shop</h1><p>Helmet <span id="a">$100.00</span></p><p>Bell <span id="b">$20.00</span></p>`;
const settings = (values = {}) => ({ settings: { fromCurrency: "AUTO", showPagePrompt: true, language: "en", ...values } });

async function openShop(context, body, { head = "", bodyAttributes = "" } = {}) {
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="en-US"><head><meta itemprop="priceCurrency" content="USD">${head}</head><body ${bodyAttributes}>${body}</body></html>`
  }));
  await page.goto(DEFAULT_SHOP_URL);
  return page;
}

async function dragOver(page, selector) {
  const box = await page.locator(selector).boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 1, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, y, { steps: 5 });
  await page.mouse.up();
}

async function inWindow(page, locator) {
  const box = await locator.boundingBox();
  const size = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  return box.x >= 0 && box.y >= 0 && box.x + box.width <= size.width && box.y + box.height <= size.height;
}

test("a double click on Convert prices converts and does not undo", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, PRICES);
  await expect(page.locator(".ccp-page-prompt-rate")).toBeVisible();
  const box = await page.locator(CONVERT).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(150);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await page.waitForTimeout(600);
  await expect(page.locator(".ccp-badge")).toHaveCount(2);
  await expect(page.locator(CONVERT)).toHaveText("Undo");
  await page.locator(CONVERT).click();
  await expect(page.locator(".ccp-badge")).toHaveCount(0);
});

test("a website's button rules do not restyle the notices", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const read = async (page) => {
    await waitForAnimations(page);
    return page.locator(`${PROMPT} button, ${PROMPT}`).evaluateAll((elements) => elements.map((element) => {
    const style = getComputedStyle(element);
    const { width, height } = element.getBoundingClientRect();
    return [element.className, Math.round(width), Math.round(height), style.backgroundColor, style.color, style.fontSize,
      style.textTransform, style.borderRadius, style.padding].join(" ");
    }));
  };
  const plain = await openShop(context, PRICES);
  await expect(plain.locator(".ccp-page-prompt-rate")).toBeVisible();
  const expected = await read(plain);
  await plain.close();
  const styled = await openShop(context, PRICES, {
    bodyAttributes: `class="kit-7"`,
    head: `<style>
      .kit-7 button, .kit-7 input[type="button"] { background-color: #61ce70; color: #fff; font-size: 16px; text-transform: uppercase; border-radius: 30px; padding: 15px 30px; }
      button { width: 100% !important; margin: 20px !important; min-height: 48px !important; }
      ::backdrop { background: rgba(0, 0, 0, 0.8); }</style>`
  });
  await expect(styled.locator(".ccp-page-prompt-rate")).toBeVisible();
  expect(await read(styled)).toEqual(expected);
  expect(await styled.locator(PROMPT).evaluate((element) => getComputedStyle(element, "::backdrop").display)).toBe("none");
});

test("notices and the selection button work while a dialog is open, and stay when it closes", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, settings({ showPagePrompt: false }));
  const page = await openShop(context, `${PRICES}<dialog id="d" style="font:28px sans-serif;padding:60px;transform:scale(.9);overflow:hidden">Quick view <span id="q">$33.00</span></dialog>`);
  await page.evaluate(() => document.querySelector("#d").showModal());
  const button = page.locator(".ccp-selection-popup");
  // The page loads its settings asynchronously, so keep selecting until it answers.
  await expect(async () => {
    await page.evaluate(() => window.getSelection().removeAllRanges());
    await dragOver(page, "#q");
    await expect(button).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await button.click({ timeout: 3000 });
  await expect(button).toHaveAttribute("data-state", "success");
  await page.mouse.click(5, 5);

  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await expect(page.locator(".ccp-badge")).toHaveCount(3);
  const undo = page.locator(".ccp-toast-action");
  await undo.click({ trial: true, timeout: 3000 });
  await page.evaluate(() => document.querySelector("#d").close());
  await undo.click({ trial: true, timeout: 3000 });
  // One that opens later does not cover the notice either.
  await page.evaluate(() => document.querySelector("#d").showModal());
  await undo.click({ timeout: 3000 });
  await expect(page.locator(".ccp-badge")).toHaveCount(0);
});

test("a website's popover does not cover the notice or close when its price is converted", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, settings({ showPagePrompt: false }));
  const page = await openShop(context, `${PRICES}<div id="menu" popover style="width:100vw;height:100vh;font:28px sans-serif">Menu <span id="m">$44.00</span></div>`);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  const undo = page.locator(".ccp-toast-action");
  await expect(undo).toBeVisible();
  await page.evaluate(() => document.querySelector("#menu").showPopover());
  await undo.click({ timeout: 3000 });
  await expect(page.locator(".ccp-badge")).toHaveCount(0);

  await page.evaluate(() => document.querySelector("#menu").showPopover());
  await dragOver(page, "#m");
  const button = page.locator(".ccp-selection-popup");
  await button.click({ timeout: 3000 });
  await expect(button).toHaveAttribute("data-state", "success");
  expect(await page.locator("#menu").evaluate((element) => element.matches(":popover-open"))).toBe(true);
});

test("notices stay in the window when <body> has a transform", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings({ showPagePrompt: false }));
  const page = await openShop(context, `<div style="height:1500px"></div>${PRICES}<div style="height:1500px"></div>`, {
    head: "<style>body{transform:translateY(0)}</style>"
  });
  await page.evaluate(() => scrollTo(0, 1400));
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  const notice = page.locator(".ccp-toast");
  await expect(notice).toContainText("Converted 2 prices");
  expect(await inWindow(page, notice)).toBe(true);
  await dragOver(page, "#a .ccp-original");
  const button = page.locator(".ccp-selection-popup");
  await expect(button).toBeVisible();
  expect(await inWindow(page, button)).toBe(true);
});

test("the rating question says what a report sends before it can be sent", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings({ showPagePrompt: false }));
  const page = await openShop(context, PRICES);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await extensionWorker.evaluate(async (url) => {
    const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === url);
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => globalThis.CurrencyPageUi.showReviewRequest({
        onRate: async () => ({ ok: true }),
        onDismiss() {},
        onReport: async () => ({ ok: true }),
        onHelp: async () => ({ ok: true })
      })
    });
  }, DEFAULT_SHOP_URL);
  const ask = page.locator(".ccp-review-request");
  await ask.getByRole("button", { name: "Not really" }).click();
  const report = ask.getByRole("button", { name: "Report this website" });
  await expect(report).toBeVisible();
  await expect(ask).toContainText("Sends api.frankfurter.dev and details of what failed to twinprice.com. Reports are public.");
  await expect(report).toHaveAccessibleDescription(/Reports are public/);
  await report.click();
  await expect(ask).not.toContainText("Reports are public");
});
