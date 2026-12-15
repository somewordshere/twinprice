// Renders the Chrome Web Store small promo tile (440x280).
//
// Same approach as build-icons.mjs: Chromium already ships with Playwright, so
// the tile is rasterized in a real renderer instead of adding an image library.
// Colors are the extension's own — the icon gradient and the default converted
// price badge — so the tile matches what a user actually sees after installing.
//
// The tile shows a product card as it looks on a shop page after conversion: the
// original price with the "≈" badge right beside it. That pairing is what the
// extension does and what the name means. The tagline is the first store
// screenshot's headline, on one line so it stays readable when the store shows
// the tile at half size. The product, price, badge and background match that
// screenshot so the tile and the screenshots read as one set.
//
// The store shows one promo tile in every language (unlike screenshots, it
// cannot be localized), so the copy is English. Dollars to yen is used because
// the converted number is obviously different even at thumbnail size. Windows
// ClearType is switched off so text edges stay grey on the blue background.
//
// Layout, chosen on 2026-12-15 after review: the tagline first, the card right
// under it as its proof, and a small logo and name at the bottom. That is the
// same claim-then-proof order as the first screenshot, and it puts the reason
// to click ahead of a brand name shoppers don't know yet. Every gap people
// see is 30px: tile edge, tagline, card, logo, tile edge, and both sides. The
// script measures them after rendering and refuses to write an uneven tile.
//
//   node scripts/build-promo-tile.mjs [--out store/chrome/promo]

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WIDTH = 440;
const HEIGHT = 280;

// src/icons + scripts/build-icons.mjs
const BRAND = "#1b3fbf";
const BRAND_DEEP = "#16327e";
const BRAND_LIGHT = "#2350d8";
const GLYPH = "#ffffff";
// CurrencySettings.DEFAULTS converted-price appearance
const BADGE_TEXT = "#166534";
const BADGE_FILL = "#dcfce7";
const BADGE_EDGE = "#bbf7d0";

const markup = `
<style>
  html, body { margin: 0; padding: 0; }
  body {
    width: ${WIDTH}px;
    height: ${HEIGHT}px;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    padding: 26px 30px 30px;
    box-sizing: border-box;
    /* The screenshots' gradient: dark at the top left, lighter at the bottom right. */
    background: linear-gradient(152deg, ${BRAND_DEEP} 0%, ${BRAND} 58%, ${BRAND_LIGHT} 100%);
    font-family: "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
    color: ${GLYPH};
    overflow: hidden;
  }
  /* The brand row sits at the bottom, small: the tagline and prices lead. */
  .brand { display: flex; align-items: center; gap: 8px; margin-top: auto; }
  .mark { display: block; flex: none; }
  .name {
    font-size: 18px;
    font-weight: 700;
    letter-spacing: -.017em;
    line-height: 1;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 28px;
    padding: 21px 20px 22px;
    border-radius: 12px;
    background: #ffffff;
    color: #101725;
    box-shadow: 0 16px 32px -10px rgba(6, 12, 32, .6), 0 2px 6px rgba(6, 12, 32, .25);
  }
  .product {
    font-size: 14px;
    font-weight: 500;
    line-height: 1;
    color: #5a6b87;
  }
  /* The row spans the card, so the space right of the badge equals the left padding. */
  .prices {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-variant-numeric: tabular-nums;
  }
  /* Both amounts at one size, as in the screenshots: neither is the lesser one. */
  .price {
    font-size: 40px;
    font-weight: 700;
    letter-spacing: -.02em;
    line-height: 1;
    white-space: nowrap;
  }
  .twin {
    background: ${BADGE_FILL};
    color: ${BADGE_TEXT};
    box-shadow: inset 0 0 0 1px ${BADGE_EDGE};
    font-size: 40px;
    font-weight: 700;
    letter-spacing: -.02em;
    line-height: 1;
    padding: 5px 10px;
    border-radius: .3em;
    white-space: nowrap;
  }
  .tag {
    margin: 0;
    font-size: 25px;
    font-weight: 700;
    letter-spacing: -.015em;
    line-height: 1;
    white-space: nowrap;
  }
</style>

<p class="tag">Your price, right beside theirs</p>

<div class="card">
  <span class="product">Stoneware carafe</span>
  <div class="prices">
    <span class="price">$68.00</span>
    <span class="twin">≈ ¥10,200</span>
  </div>
</div>

<div class="brand">
  <svg class="mark" width="28" height="28" viewBox="0 0 48 48" aria-hidden="true">
    <defs>
      <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="rgba(255,255,255,.22)"/>
        <stop offset="1" stop-color="rgba(255,255,255,.10)"/>
      </linearGradient>
    </defs>
    <rect width="48" height="48" rx="11" fill="url(#tile)"/>
    <rect x=".75" y=".75" width="46.5" height="46.5" rx="10.4"
          fill="none" stroke="rgba(255,255,255,.34)" stroke-width="1.5"/>
    <g fill="none" stroke="${GLYPH}" stroke-width="4.2"
       stroke-linecap="round" stroke-linejoin="round">
      <path d="M31.5 15.5H21a5.25 5.25 0 0 0 0 10.5h6a5.25 5.25 0 0 1 0 10.5H16"/>
      <path d="M24 9.5v29"/>
    </g>
  </svg>
  <span class="name">Twinprice</span>
</div>
`;

const outDir = (() => {
  const flag = process.argv.indexOf("--out");
  return resolve(ROOT, flag === -1 ? "store/chrome/promo" : process.argv[flag + 1]);
})();

mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ args: ["--disable-lcd-text"] });
try {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.setContent(markup);
  // Nothing may run past the tile's edges or out of its card.
  const overflow = await page.evaluate(() => [...document.querySelectorAll(".brand, .card, .prices, .tag")]
    .filter((node) => node.scrollWidth > node.clientWidth + 1
      || node.getBoundingClientRect().right > innerWidth - 20
      || node.getBoundingClientRect().bottom > innerHeight - 18)
    .map((node) => node.className));
  if (overflow.length) throw new Error(`promo tile overflows: ${overflow.join(", ")}`);
  const png = await page.screenshot();
  // The gaps people see must be even: tile edge to tagline, tagline to card,
  // card to logo and logo to tile edge all match the 30px side margin. The
  // tagline's top is measured by its ink and its bottom by its baseline, because
  // the eye reads the line the letters sit on, not the tails of g and p. That
  // way line height can't hide a gap.
  const boxes = await page.evaluate(() => {
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    // A zero-height inline block sits on the baseline, so its bottom is the baseline.
    const probe = document.createElement("span");
    probe.style.cssText = "display:inline-block;width:0;height:0";
    document.querySelector(".tag").append(probe);
    const baseline = probe.getBoundingClientRect().bottom;
    probe.remove();
    return { card: rect(".card"), mark: rect(".mark"), price: rect(".price"), twin: rect(".twin"), baseline };
  });
  const inkRows = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const { data, width, height } = ctx.getImageData(0, 0, img.width, img.height);
    const rows = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        if (data[i] > 150 && data[i + 1] > 150 && data[i + 2] > 150) { rows.push(y); break; }
      }
    }
    return rows;
  }, `data:image/png;base64,${png.toString("base64")}`);
  const tagInk = inkRows.filter((y) => y < boxes.card.top);
  const gaps = {
    "top edge to tagline": tagInk[0],
    "tagline to card": Math.round(boxes.card.top - boxes.baseline),
    "card to logo": Math.round(boxes.mark.top - boxes.card.bottom),
    "logo to bottom edge": Math.round(HEIGHT - boxes.mark.bottom),
    "left edge": Math.round(boxes.card.left),
    "right edge": Math.round(WIDTH - boxes.card.right)
  };
  console.log(Object.entries(gaps).map(([k, v]) => `${k} ${v}px`).join(", "));
  const inside = {
    "card left to price": Math.round(boxes.price.left - boxes.card.left),
    "badge to card right": Math.round(boxes.card.right - boxes.twin.right)
  };
  console.log(Object.entries(inside).map(([k, v]) => `${k} ${v}px`).join(", "));
  if (Math.abs(inside["card left to price"] - inside["badge to card right"]) > 1) {
    throw new Error(`promo card is lopsided: ${JSON.stringify(inside)}`);
  }
  const uneven = Object.entries(gaps).filter(([, v]) => Math.abs(v - 30) > 1);
  if (uneven.length) throw new Error(`promo tile gaps are uneven: ${uneven.map(([k, v]) => `${k} ${v}px`).join(", ")}`);
  const file = resolve(outDir, `small-promo-tile-${WIDTH}x${HEIGHT}.png`);
  writeFileSync(file, png);
  console.log(`wrote ${file} (${png.length} bytes)`);
} finally {
  await browser.close();
}
