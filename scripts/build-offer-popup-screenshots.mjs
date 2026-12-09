// Builds Chrome Web Store screenshots 02 (the on-page offer), 04 (the popup)
// and 05 (one highlighted price) at 1280x800, sized so their subject still reads when the store shows
// them at 640x400. Companion to scripts/build-first-screenshot.mjs: same tile
// background, type sizes and grayscale text rendering.
//
// The real extension runs from dist/chrome against the fictional capture shop,
// with the round fixture rates and a rate date of the most recent working day.
//
//   npm run prepare:chrome && node scripts/build-offer-popup-screenshots.mjs [--out <dir>]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const require = createRequire(import.meta.url);
const { openPopupForPage, runPageCommand, seedExtension } = require("../tests/e2e/harness");
const { PROVIDER_CURRENCIES, RATES_BY_BASE } = require("../tests/helpers/extension-state");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXTENSION = join(ROOT, "dist/chrome");
const outFlag = process.argv.indexOf("--out");
const OUT = resolve(ROOT, outFlag > -1 ? process.argv[outFlag + 1] : "store/chrome/screenshots/en-next");

// The one origin the extension holds a standing host permission for; see
// tests/capture/screenshots.spec.js.
const SHOP_URL = "https://api.frankfurter.dev/shop/ceramics";
const SHOP_HTML = readFileSync(join(ROOT, "tests/fixtures/capture-shop.html"), "utf8");

const WIDTH = 1280;
const HEIGHT = 800;
const TEXT_ARGS = ["--disable-lcd-text"];

// The most recent working day, as in tests/capture/trial-three-items.spec.js,
// so the rate date in the offer and the popup never looks months old.
function recentRateDate(now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}
const RATE_DATE = recentRateDate();
const PROVIDER = {
  currencies: PROVIDER_CURRENCIES.map((currency) => ({ ...currency, endDate: RATE_DATE })),
  ratesByBase: RATES_BY_BASE,
  rateDate: RATE_DATE
};
const SETTINGS = { fromCurrency: "USD", toCurrency: "EUR" };

// 02: the offer's body text is 10.8px in the page, so the shop is shown at 2x
// (rendered at 2x, so one CSS pixel is two image pixels) and cropped to the
// part around the offer. Two products keep "the page" and its prices in view.
const OFFER = {
  file: "02-convert-offer.png",
  scale: 2,
  shopWidth: 580,
  kicker: "Works where you shop",
  headline: "One click converts the page",
  body: "When Twinprice finds prices, it offers to show them in your currency and tells you the rate first. Undo puts the page back.",
  style: [
    ".grid > .card:nth-child(n+3), .meta, h1, .sub { display: none; }",
    "header { padding: 16px 26px; }",
    // The offer covers the nav from "Textiles" on; hide those links rather
    // than leave half a word showing at the offer's edge.
    "nav span:nth-child(n+2) { visibility: hidden; }",
    "main { padding: 22px 26px 26px; }",
    ".grid { grid-template-columns: repeat(2, 1fr); gap: 22px; }",
    ".thumb { width: 100%; height: 92px; }",
    ".name { font-size: 15px; }",
    ".price { font-size: 22px; white-space: nowrap; }"
  ].join(" ")
};

// 04: the popup at 1.4x, rendered at that density so text stays sharp. It is
// cut below the custom-amount converter: "Page options" and the footer are not
// what this image is about.
const POPUP = {
  file: "04-popup.png",
  scale: 1.4,
  kicker: "Rate first",
  headline: "See the rate before you convert",
  body: "The current reference rate, its date and the last seven days. Page content stays in your browser. To fetch rates, only a currency code is sent."
};

// 05: the same two-product shop as 02, at the same 2x, with the second price
// selected and converted, so its bubble has room on both sides. The other price stays as the shop shows it, which is
// the point: only what you select changes. Extra room under the prices holds
// the conversion bubble.
const HIGHLIGHT = {
  file: "05-highlight-price.png",
  scale: 2,
  shopWidth: 580,
  kicker: "One price at a time",
  headline: "Highlight a price to convert it",
  body: "Select a price to see it in your currency. Nothing else on the page changes.",
  style: [
    ".grid > .card:nth-child(n+3), .meta, h1, .sub { display: none; }",
    "header { padding: 16px 26px; }",
    "main { padding: 22px 26px 26px; }",
    ".grid { grid-template-columns: repeat(2, 1fr); gap: 22px; }",
    ".thumb { width: 100%; height: 72px; }",
    ".name { font-size: 15px; }",
    ".price { font-size: 22px; white-space: nowrap; }"
  ].join(" ")
};

async function withExtension(scale, run) {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    deviceScaleFactor: scale,
    viewport: { width: 1180, height: 770 },
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, ...TEXT_ARGS]
  });
  try {
    context.on("page", (page) => {
      if (page.url().includes("onboarding/onboarding.html")) page.close().catch(() => {});
    });
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent("serviceworker");
    return await run(context, worker);
  } finally {
    await context.close();
  }
}

async function openShop(context, viewport, style) {
  const shop = await context.newPage();
  await shop.setViewportSize(viewport);
  await shop.route(SHOP_URL, (route) => route.fulfill({
    status: 200, contentType: "text/html; charset=utf-8", body: SHOP_HTML
  }));
  await shop.goto(SHOP_URL);
  if (style) await shop.addStyleTag({ content: style });
  return shop;
}

async function captureOffer() {
  return withExtension(OFFER.scale, async (context, worker) => {
    await seedExtension(worker, { provider: PROVIDER, settings: { ...SETTINGS, showPagePrompt: true } });
    const shop = await openShop(context, { width: OFFER.shopWidth, height: 600 }, OFFER.style);
    await runPageCommand(worker, "CONTENT_READY", SHOP_URL);
    await runPageCommand(worker, "SHOW_CONVERT_PROMPT", SHOP_URL);
    const prompt = shop.locator(".ccp-page-prompt");
    await prompt.waitFor();
    // Past the entry animation, and kept open: the offer hides itself after a
    // few seconds unless the pointer is over it.
    await prompt.hover();
    await shop.waitForTimeout(600);
    const facts = await shop.evaluate(() => {
      const prompt = document.querySelector(".ccp-page-prompt");
      return {
        rate: prompt.querySelector(".ccp-page-prompt-rate")?.textContent || "",
        message: parseFloat(getComputedStyle(prompt.querySelector(".ccp-page-prompt-message")).fontSize),
        bottom: Math.ceil(document.querySelector("main").getBoundingClientRect().bottom)
      };
    });
    if (!facts.rate.includes(RATE_DATE)) throw new Error(`offer rate line "${facts.rate}" lacks ${RATE_DATE}`);
    // Move the pointer off so no hover tint shows, then shoot at once.
    await shop.mouse.move(2, facts.bottom - 2);
    const png = await shop.screenshot({ clip: { x: 0, y: 0, width: OFFER.shopWidth, height: facts.bottom } });
    return { png, height: facts.bottom, messagePx: facts.message * OFFER.scale };
  });
}

async function captureHighlight() {
  return withExtension(HIGHLIGHT.scale, async (context, worker) => {
    await seedExtension(worker, { provider: PROVIDER, settings: { ...SETTINGS, showPagePrompt: false } });
    const shop = await openShop(context, { width: HIGHLIGHT.shopWidth, height: 600 }, HIGHLIGHT.style);
    await runPageCommand(worker, "CONTENT_READY", SHOP_URL);

    // Drag across the second price, as a shopper would, then accept the offer
    // to convert it. The finished bubble hides itself after a few seconds, so
    // the shot is taken as soon as it shows the result.
    const price = await shop.locator("#p2").boundingBox();
    await shop.mouse.move(price.x + 1, price.y + price.height / 2);
    await shop.mouse.down();
    await shop.mouse.move(price.x + price.width - 1, price.y + price.height / 2, { steps: 12 });
    await shop.mouse.up();
    const bubble = shop.locator(".ccp-selection-popup");
    await bubble.waitFor();
    await bubble.click();
    await shop.locator('.ccp-selection-popup[data-state="success"]').waitFor();
    await shop.waitForTimeout(300);
    const facts = await shop.evaluate(() => {
      const popup = document.querySelector(".ccp-selection-popup");
      const main = document.querySelector("main").getBoundingClientRect();
      return {
        text: popup.textContent.trim(),
        bottom: Math.ceil(Math.max(main.bottom, popup.getBoundingClientRect().bottom + 24))
      };
    });
    if (!facts.text.includes("€")) {
      throw new Error(`selection bubble shows "${facts.text}", not a converted price`);
    }
    const png = await shop.screenshot({ clip: { x: 0, y: 0, width: HIGHLIGHT.shopWidth, height: facts.bottom } });
    return { png, height: facts.bottom, text: facts.text };
  });
}

async function capturePopup() {
  return withExtension(POPUP.scale, async (context, worker) => {
    await seedExtension(worker, { provider: PROVIDER, settings: { ...SETTINGS, showPagePrompt: false } });
    const shop = await openShop(context, { width: 1180, height: 770 });
    const extensionId = new URL(worker.url()).host;
    const popup = await openPopupForPage(context, extensionId, shop);
    await popup.setViewportSize({ width: 420, height: 620 });
    await popup.waitForFunction(() => document.getElementById("rateValue").textContent !== "—");
    await popup.waitForTimeout(1000);
    const facts = await popup.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      // Cut below the custom-amount converter, leaving the same space under
      // it as the body keeps at its side.
      const inset = box("quickConverter").left - document.getElementById("popupApp").getBoundingClientRect().left;
      return {
        meta: document.getElementById("rateMetaText").textContent,
        bottom: Math.ceil(box("quickConverter").bottom + inset)
      };
    });
    if (!facts.meta.includes(RATE_DATE)) throw new Error(`popup rate line "${facts.meta}" lacks ${RATE_DATE}`);
    const png = await popup.screenshot({ clip: { x: 0, y: 0, width: 420, height: facts.bottom } });
    return { png, width: 420, height: facts.bottom };
  });
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

const BASE_STYLE = `
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    background: linear-gradient(152deg, #16327e 0%, #1b3fbf 58%, #2350d8 100%);
    color: #fff;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
  }
  .kicker {
    font-size: 17px; font-weight: 600; letter-spacing: .12em;
    text-transform: uppercase; color: #a9bef5; margin-bottom: 12px;
  }
  h1 { font-size: 48px; line-height: 1.05; letter-spacing: -.025em; font-weight: 700; }
  p { font-size: 20px; line-height: 1.45; color: #d5e0fb; text-wrap: pretty; }
  .shot {
    display: block; border-radius: 12px;
    box-shadow: 0 40px 80px -24px rgba(6, 12, 32, .65), 0 6px 18px rgba(6, 12, 32, .3);
  }`;

// The same top layout as the first image, for 02 and 05: copy above, the shop
// below it at full width.
function topMarkup(tile, shot) {
  const shotWidth = tile.shopWidth * tile.scale;
  const shotHeight = shot.height * tile.scale;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${BASE_STYLE}
  body { display: flex; flex-direction: column; justify-content: center; gap: 34px; padding: 0 60px; }
  .copy { display: grid; grid-template-columns: 700px 1fr; align-items: end; }
  h1 { white-space: nowrap; }
  p { padding-bottom: 3px; }
  .shot { width: ${shotWidth}px; height: ${shotHeight}px; }
</style></head><body>
<div class="copy">
  <div class="lead">
    <div class="kicker">${escapeHtml(tile.kicker)}</div>
    <h1>${escapeHtml(tile.headline)}</h1>
  </div>
  <p>${escapeHtml(tile.body)}</p>
</div>
<img class="shot" src="data:image/png;base64,${shot.png.toString("base64")}" alt="">
</body></html>`;
}

// Copy on the left, the popup on the right: the popup is too tall for the top
// layout at this size.
function popupMarkup(shot) {
  const shotWidth = Math.round(shot.width * POPUP.scale);
  const shotHeight = Math.round(shot.height * POPUP.scale);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>${BASE_STYLE}
  body { display: grid; grid-template-columns: 1fr ${shotWidth}px; align-items: center; gap: 70px; padding: 0 92px 0 60px; }
  h1 { text-wrap: balance; margin-bottom: 22px; }
  .shot { width: ${shotWidth}px; height: ${shotHeight}px; }
</style></head><body>
<div class="copy">
  <div class="kicker">${escapeHtml(POPUP.kicker)}</div>
  <h1>${escapeHtml(POPUP.headline)}</h1>
  <p>${escapeHtml(POPUP.body)}</p>
</div>
<img class="shot" src="data:image/png;base64,${shot.png.toString("base64")}" alt="">
</body></html>`;
}

async function renderTile(browser, markup, file) {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.setContent(markup);
  await page.waitForTimeout(150);
  const fit = await page.evaluate(() => {
    const rect = (node) => node.getBoundingClientRect();
    const shot = rect(document.querySelector(".shot"));
    const copy = rect(document.querySelector(".copy"));
    return {
      top: Math.round(Math.min(shot.top, copy.top)),
      bottom: Math.round(Math.max(shot.bottom, copy.bottom)),
      right: Math.round(Math.max(shot.right, copy.right))
    };
  });
  if (fit.top < 30 || fit.bottom > HEIGHT - 30 || fit.right > WIDTH - 40) {
    console.warn(`! ${file}: layout is tight`, fit);
  }
  const tile = await page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  await page.close();
  writeFileSync(join(OUT, file), tile);
  console.log(`wrote ${join(OUT, file)} (${(tile.length / 1024).toFixed(0)}KB)`, fit);
}

const offer = await captureOffer();
const highlight = await captureHighlight();
const popup = await capturePopup();
console.log(`rate date ${RATE_DATE}; offer body text ${offer.messagePx}px on the tile; selection shows "${highlight.text}"`);
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: TEXT_ARGS });
try {
  await renderTile(browser, topMarkup(OFFER, offer), OFFER.file);
  await renderTile(browser, topMarkup(HIGHLIGHT, highlight), HIGHLIGHT.file);
  await renderTile(browser, popupMarkup(popup), POPUP.file);
} finally {
  await browser.close();
}
