// Builds a candidate first Chrome Web Store screenshot (1280x800) that leads
// with the result: shop prices with the shopper's currency beside them, and
// labels that say which is which.
//
// Same approach as the other store images: the real extension converts the
// fictional capture shop in Playwright's Chromium, using the round fixture
// rates. The shop is rendered at 2x so it stays sharp when shown large.
//
//   npm run prepare:chrome && node scripts/build-first-screenshot.mjs [--out <dir>]

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const require = createRequire(import.meta.url);
const { runPageCommand, seedExtension } = require("../tests/e2e/harness");

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const EXTENSION = join(ROOT, "dist/chrome");
const outFlag = process.argv.indexOf("--out");
const OUT = resolve(ROOT, outFlag > -1 ? process.argv[outFlag + 1] : "store/chrome/screenshots/en-next");
const FILE = "01-beside-original.png";

// The one origin the extension holds a standing host permission for; see
// tests/capture/screenshots.spec.js.
const SHOP_URL = "https://api.frankfurter.dev/shop/ceramics";
const SHOP_HTML = readFileSync(join(ROOT, "tests/fixtures/capture-shop.html"), "utf8");

const WIDTH = 1280;
const HEIGHT = 800;
// The same two-product shop at the same 2x as screenshots 02 and 05, so the
// shop doesn't change size from one image to the next.
const SHOP_WIDTH = 580;
const SCALE = 2;
// How wide the shop appears in the tile. The prices are the point, so the shop
// gets nearly the full width instead of sharing it with a text column.
const SHOT_WIDTH = 1160;

const COPY = {
  kicker: "Currency converter for shopping",
  headline: "Your price, right beside theirs",
  body: "Twinprice adds your currency beside each price on the page. The shop’s price stays visible.",
  // "In your currency" rather than "Your price": the amount is a reference
  // conversion, not what the shopper's bank will charge.
  shopLabel: "Shop’s price",
  yourLabel: "In your currency"
};

// Windows draws text with ClearType, whose colour fringes show on the blue
// background; grayscale anti-aliasing keeps the edges clean.
const TEXT_ARGS = ["--disable-lcd-text"];

// Two products, as in 02 and 05, with room under the prices for the labels the
// tile adds.
const SHOP_STYLE = [
  ".grid > .card:nth-child(n+3), .meta, h1, .sub { display: none; }",
  "header { padding: 16px 26px; }",
  "main { padding: 22px 26px 48px; }",
  ".grid { grid-template-columns: repeat(2, 1fr); gap: 22px; }",
  ".thumb { width: 100%; height: 72px; }",
  ".name { font-size: 15px; }",
  ".price { font-size: 22px; white-space: nowrap; }"
].join(" ");

async function captureShop() {
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    deviceScaleFactor: SCALE,
    viewport: { width: SHOP_WIDTH, height: 700 },
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`, ...TEXT_ARGS]
  });
  try {
    context.on("page", (page) => {
      if (page.url().includes("onboarding/onboarding.html")) page.close().catch(() => {});
    });
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent("serviceworker");
    await seedExtension(worker, {
      settings: { fromCurrency: "USD", toCurrency: "EUR", showPagePrompt: false }
    });

    const shop = await context.newPage();
    await shop.route(SHOP_URL, (route) => route.fulfill({
      status: 200, contentType: "text/html; charset=utf-8", body: SHOP_HTML
    }));
    await shop.goto(SHOP_URL);
    await shop.addStyleTag({ content: SHOP_STYLE });
    await runPageCommand(worker, "CONTENT_READY", SHOP_URL);
    await runPageCommand(worker, "RUN_SITE_CONVERSION", SHOP_URL);
    await shop.locator(".ccp-conversion").first().waitFor();
    const dismissToast = shop.locator(".ccp-toast-dismiss");
    if (await dismissToast.isVisible()) await dismissToast.click();
    await shop.waitForTimeout(700);

    const conversions = await shop.locator(".ccp-conversion").count();
    if (conversions !== 2) throw new Error(`expected 2 converted prices, found ${conversions}`);

    // Where the first original price and its conversion sit, for the labels.
    const marks = await shop.evaluate(() => {
      const box = (node) => {
        const rect = node.getBoundingClientRect();
        return { x: rect.left, y: rect.top, width: rect.width, height: rect.height };
      };
      // The extension wraps each price in <ccp-conversion>: the shop's amount
      // in .ccp-original, the shopper's in .ccp-badge.
      const card = document.querySelector(".grid > .card");
      const original = card.querySelector(".ccp-original");
      const badge = card.querySelector(".ccp-badge");
      if (!original?.getClientRects().length || !badge) {
        throw new Error("the first product's original price or conversion was not found");
      }
      return {
        original: box(original),
        converted: box(badge),
        bottom: Math.ceil(document.querySelector("main").getBoundingClientRect().bottom)
      };
    });
    const png = await shop.screenshot({ clip: { x: 0, y: 0, width: SHOP_WIDTH, height: marks.bottom } });
    return { png, marks };
  } finally {
    await context.close();
  }
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function tileMarkup(shot, marks) {
  const k = SHOT_WIDTH / SHOP_WIDTH;
  const shotHeight = Math.round(marks.bottom * k);
  // A label sits under each amount, joined to it by a short line. Both hang
  // from the lower of the two amounts, so they line up.
  const top = Math.max(marks.original.y + marks.original.height, marks.converted.y + marks.converted.height) * k;
  // The headline column has the same width as in 02 and 05, so the body text
  // starts at the same place in every image with this layout.
  const headlineColumn = 700;
  // The tick drops from the middle of the amount. The shop's label starts at
  // the amount's left edge and the shopper's ends at the pill's right edge, so
  // the two captions keep a clear gap between them instead of reading as one.
  const label = (mark, text, tone, align) => {
    const centre = (mark.x + mark.width / 2) * k;
    const edge = align === "start" ? mark.x * k : (SHOT_WIDTH - (mark.x + mark.width) * k);
    const side = align === "start" ? "left" : "right";
    return `<span class="tick ${tone}" style="left:${centre.toFixed(1)}px;top:${top.toFixed(1)}px"></span>` +
      `<span class="label ${tone}" style="${side}:${edge.toFixed(1)}px;top:${top.toFixed(1)}px">${escapeHtml(text)}</span>`;
  };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
    display: flex; flex-direction: column; justify-content: center; gap: 34px;
    padding: 0 60px;
    background: linear-gradient(152deg, #16327e 0%, #1b3fbf 58%, #2350d8 100%);
    color: #fff;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
  }
  .copy { display: grid; grid-template-columns: ${headlineColumn}px 1fr; align-items: end; }
  .kicker {
    font-size: 17px; font-weight: 600; letter-spacing: .12em;
    text-transform: uppercase; color: #a9bef5; margin-bottom: 12px;
  }
  h1 { font-size: 48px; line-height: 1.05; letter-spacing: -.025em; font-weight: 700; white-space: nowrap; }
  p { font-size: 20px; line-height: 1.45; color: #d5e0fb; padding-bottom: 3px; text-wrap: balance; }
  .stage { position: relative; width: ${SHOT_WIDTH}px; height: ${shotHeight}px; }
  .stage img {
    width: ${SHOT_WIDTH}px; height: ${shotHeight}px; display: block; border-radius: 12px;
    box-shadow: 0 40px 80px -24px rgba(6, 12, 32, .65), 0 6px 18px rgba(6, 12, 32, .3);
  }
  /* Plain captions rather than pills, so they read as notes about the
     screenshot and not as something the extension adds to the page. */
  .tick {
    position: absolute; width: 3px; height: 16px; margin: 6px 0 0 -1.5px; border-radius: 1.5px;
  }
  .label {
    position: absolute; margin-top: 24px; white-space: nowrap;
    font-size: 22px; font-weight: 650; line-height: 1.3;
  }
  .tick.shop { background: #6b6b78; }
  .label.shop { color: #3f3f4a; }
  .tick.yours { background: #166534; }
  .label.yours { color: #166534; }
</style></head><body>
<div class="copy">
  <div class="lead">
    <div class="kicker">${escapeHtml(COPY.kicker)}</div>
    <h1>${escapeHtml(COPY.headline)}</h1>
  </div>
  <p>${escapeHtml(COPY.body)}</p>
</div>
<div class="stage">
  <img src="data:image/png;base64,${shot.toString("base64")}" alt="">
  ${label(marks.original, COPY.shopLabel, "shop", "start")}
  ${label(marks.converted, COPY.yourLabel, "yours", "end")}
</div>
</body></html>`;
}

const { png: shot, marks } = await captureShop();
const browser = await chromium.launch({ args: TEXT_ARGS });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.setContent(tileMarkup(shot, marks));
  await page.waitForTimeout(150);
  const fit = await page.evaluate(() => {
    const stage = document.querySelector(".stage").getBoundingClientRect();
    const copy = document.querySelector(".copy").getBoundingClientRect();
    const labels = [...document.querySelectorAll(".label")].map((node) => node.getBoundingClientRect().bottom);
    return { top: Math.round(copy.top), bottom: Math.round(stage.bottom), labels: labels.map(Math.round), copyWidth: Math.round(copy.width) };
  });
  if (fit.top < 30 || fit.bottom > 770) console.warn(`! layout is tight: copy top ${fit.top}px, shop bottom ${fit.bottom}px`);
  if (Math.max(...fit.labels) > fit.bottom) console.warn("! a label hangs below the shop");
  mkdirSync(OUT, { recursive: true });
  const tile = await page.screenshot({ clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
  writeFileSync(join(OUT, FILE), tile);
  console.log(`wrote ${join(OUT, FILE)} (${(tile.length / 1024).toFixed(0)}KB)`, fit);
} finally {
  await browser.close();
}
