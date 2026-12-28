// What a website does to its own page after its prices were converted: frameworks write
// into their text nodes, take them away or copy them, and some routers replace <body>.
const { test, expect } = require("./fixtures");
const { openPopupForPage, readShown, runPageCommand, seedExtension } = require("./harness");

// The one website the extension may read from without a click, so its tab can be found.
const SHOP_URL = "https://api.frankfurter.dev/changing-shop";
// Twinprice never remembers that one, since it is where the rates come from.
const REMEMBERED_SHOP_URL = "https://changing-shop.twinprice-fixture.com/catalog";
const REMEMBERED_SHOP_ORIGIN = new URL(REMEMBERED_SHOP_URL).origin;

async function openShop(context, body, { lang = "en-US", url = SHOP_URL } = {}) {
  const shop = await context.newPage();
  shop.errors = [];
  shop.on("pageerror", (error) => shop.errors.push(error.message));
  await shop.route(`${url}*`, (route) => route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="${lang}"><head><meta itemprop="priceCurrency" content="USD"></head><body>${body}</body></html>`
  }));
  await shop.goto(url);
  return shop;
}

const convert = (worker) => runPageCommand(worker, "RUN_SITE_CONVERSION", SHOP_URL);
const restore = (worker) => runPageCommand(worker, "CLEAR_SITE_CONVERSION", SHOP_URL);
const badgeText = (worker, url = SHOP_URL) => worker.evaluate(async (address) => {
  const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url === address);
  return chrome.action.getBadgeText({ tabId: tab.id });
}, url);
const textNodes = (page, selector) => page.locator(selector).evaluate((element) =>
  [...element.childNodes].map((node) => node.nodeName + ":" + node.textContent));
const replaceBody = (page, html) => page.evaluate((markup) => {
  const body = document.createElement("body");
  body.innerHTML = markup;
  document.body.replaceWith(body);
}, html);

test("a price a website changes in its own text is converted again, and restoring shows the new one", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `
    <p id="alone">$25.00</p>
    <p id="inside">From $10.00 each, was $20.00</p>
    <p id="pieces">Total: <!-- --></p>
    <p id="sold">$30.00</p>`);
  // React, Vue, Angular and Svelte keep the text node they made and write into it.
  await shop.evaluate(() => {
    document.querySelector("#pieces").append("$5.00");
    window.nodes = Object.fromEntries([...document.querySelectorAll("p")].map((p) => [p.id, p.lastChild]));
  });
  await convert(extensionWorker);
  await expect(shop.locator("#alone")).toHaveText(/^\$25\.00≈ 22,50/);
  await expect(shop.locator("#inside")).toHaveText(/^From \$10\.00≈ 9,00.€ each, was \$20\.00≈ 18,00/);

  await shop.evaluate(() => {
    window.nodes.alone.data = "$40.00";
    window.nodes.inside.nodeValue = "From $30.00 each";
    window.nodes.pieces.textContent = "$6.00";
    window.nodes.sold.data = "Sold out";
  });
  await expect(shop.locator("#alone")).toHaveText(/^\$40\.00≈ 36,00.€$/);
  await expect(shop.locator("#inside")).toHaveText(/^From \$30\.00≈ 27,00.€ each$/);
  await expect(shop.locator("#pieces")).toHaveText(/^Total: \$6\.00≈ 5,40.€$/);
  await expect(shop.locator("#sold")).toHaveText("Sold out");

  await restore(extensionWorker);
  expect(await textNodes(shop, "#alone")).toEqual(["#text:$40.00"]);
  expect(await textNodes(shop, "#inside")).toEqual(["#text:From $30.00 each"]);
  expect(await shop.evaluate(() => Object.entries(window.nodes).every(([id, node]) => document.getElementById(id).lastChild === node))).toBe(true);
});

test("a website can take away, move and put back the text whose price is converted", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `
    <p id="gone"><b>Sale</b>$25.00 today</p>
    <p id="from">$35.00</p><p id="to"></p>
    <p id="order">$45.00<i>new</i></p>`);
  await shop.evaluate(() => {
    window.gone = document.querySelector("#gone").lastChild;
    window.moved = document.querySelector("#from").firstChild;
    window.reordered = document.querySelector("#order").firstChild;
  });
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(3);
  await shop.evaluate(() => {
    document.querySelector("#gone").removeChild(window.gone);
    document.querySelector("#to").appendChild(window.moved);
    document.querySelector("#order").appendChild(window.reordered);
  });
  await expect(shop.locator("#gone")).toHaveText("Sale");
  await expect(shop.locator("#from")).toHaveText("");
  await expect(shop.locator("#to")).toHaveText(/^\$35\.00≈ 31,50.€$/);
  await expect(shop.locator("#order")).toHaveText(/^new\$45\.00≈ 40,50.€$/);
  // Put back later, the node still says everything the website wrote into it.
  await shop.evaluate(() => document.querySelector("#gone").appendChild(window.gone));
  await expect(shop.locator("#gone")).toHaveText(/^Sale\$25\.00≈ 22,50.€ today$/);
  // Its element is put aside first, and the text alone comes back from there later.
  await shop.evaluate(() => {
    window.aside = document.querySelector("#to");
    window.aside.remove();
  });
  await shop.waitForTimeout(300);
  await shop.evaluate(() => document.querySelector("#from").appendChild(window.moved));
  await expect(shop.locator("#from")).toHaveText(/^\$35\.00≈ 31,50.€$/);
  await restore(extensionWorker);
  expect(await textNodes(shop, "#from")).toEqual(["#text:$35.00"]);
  expect(await textNodes(shop, "#order")).toEqual(["I:new", "#text:$45.00"]);
  expect(shop.errors).toEqual([]);
});

test("a price and its size word in two elements change together", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p id="deal">Paid $4.5 <b>million</b> in cash</p>`);
  await shop.evaluate(() => {
    window.amount = document.querySelector("#deal").firstChild;
    window.word = document.querySelector("#deal b").firstChild;
  });
  await convert(extensionWorker);
  await expect(shop.locator("#deal")).toHaveText(/^Paid \$4\.5 million≈ 4\.050\.000,00.€ in cash$/);
  await shop.evaluate(() => { window.amount.data = "Paid $6 "; });
  await expect(shop.locator("#deal")).toHaveText(/^Paid \$6 million≈ 5\.400\.000,00.€ in cash$/);
  await shop.evaluate(() => { window.word.data = "thousand"; });
  await expect(shop.locator("#deal")).toHaveText(/^Paid \$6 thousand≈ 5\.400,00.€ in cash$/);
  await restore(extensionWorker);
  await expect(shop.locator("#deal")).toHaveText("Paid $6 thousand in cash");
});

test("prices stay when a translator or a tidy-up works on the text around them", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `
    <p id="tidied">$25.00</p>
    <p id="wrapped">Costs $35.00 today</p>
    <p id="written">Costs $45.00 today</p>`);
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(3);
  await shop.evaluate(() => {
    document.querySelector("#tidied").normalize();
    // Google Translate puts each text in <font> elements; others write into the text.
    for (const node of [...document.querySelector("#wrapped").childNodes]) {
      if (node.nodeType !== 3 || !node.data.trim()) continue;
      const font = document.createElement("font");
      font.append(node.data.replace("Costs", "Kostet").replace("today", "heute"));
      node.replaceWith(font);
    }
    for (const node of document.querySelector("#written").childNodes) {
      if (node.nodeType === 3) node.data = node.data.replace("Costs", "Kostet").replace("today", "heute");
    }
  });
  await shop.waitForTimeout(1200);
  await expect(shop.locator("#tidied")).toHaveText(/^\$25\.00≈ 22,50.€$/);
  await expect(shop.locator("#wrapped")).toHaveText(/^Kostet \$35\.00≈ 31,50.€ heute$/);
  await expect(shop.locator("#written")).toHaveText(/^Kostet \$45\.00≈ 40,50.€ heute$/);
  await restore(extensionWorker);
  await expect(shop.locator("#tidied")).toHaveText("$25.00");
  await expect(shop.locator("#wrapped")).toHaveText("Kostet $35.00 heute");
  expect(await textNodes(shop, "#written")).toEqual(["#text:Kostet $45.00 heute"]);
});

test("a script that guards its price is left alone instead of fought", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p id="guarded">$25.00</p><p id="other">$35.00</p>`);
  await shop.evaluate(() => {
    const node = document.querySelector("#guarded").firstChild;
    window.writes = 0;
    new MutationObserver(() => {
      if (node.data === "$25.00") return;
      window.writes += 1;
      node.data = "$25.00";
    }).observe(document.querySelector("#guarded"), { characterData: true, childList: true, subtree: true });
  });
  await convert(extensionWorker);
  await expect(shop.locator("#other .ccp-badge")).toHaveCount(1);
  await shop.waitForTimeout(1500);
  const writes = await shop.evaluate(() => window.writes);
  await shop.waitForTimeout(700);
  expect(await shop.evaluate(() => window.writes)).toBe(writes);
  await expect(shop.locator("#guarded")).toHaveText("$25.00");
});

test("prices keep converting after a website replaces its body, and the notice stays", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p class="price">$25.00</p>`);
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(1);
  await replaceBody(shop, `<p id="new" class="price">$50.00</p>`);
  await expect(shop.locator("#new")).toHaveText(/^\$50\.00≈ 45,00/);
  await shop.evaluate(() => document.body.insertAdjacentHTML("beforeend", `<p id="late">$70.00</p>`));
  await expect(shop.locator("#late")).toHaveText(/^\$70\.00≈ 63,00/);
  await expect.poll(() => badgeText(extensionWorker)).toBe("2");
  const undo = shop.locator(".ccp-toast").getByRole("button", { name: "Undo" });
  await undo.click();
  await expect(shop.locator("#new")).toHaveText("$50.00");
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
});

test("a page opened by replacing the body gets its own offer, even when its prices come late", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, { settings: { showPagePrompt: true } });
  const shop = await openShop(context, `<p class="price">$25.00</p>`);
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  // The address changes first, the body follows, and the prices come last.
  await shop.evaluate(() => history.pushState({}, "", "/changing-shop-product"));
  await shop.waitForTimeout(300);
  await replaceBody(shop, `<p id="slot">Loading</p>`);
  await shop.waitForTimeout(500);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
  await shop.evaluate(() => { document.querySelector("#slot").innerHTML = `<span class="price">$70.00</span>`; });
  await expect(shop.locator(".ccp-page-prompt")).toBeVisible();
  // Closed on this page, it stays closed when only the body is redrawn.
  await shop.locator(".ccp-page-prompt-close").click();
  await replaceBody(shop, `<p class="price">$70.00</p>`);
  await shop.waitForTimeout(1500);
  await expect(shop.locator(".ccp-page-prompt")).toHaveCount(0);
});

for (const [name, options] of [
  ["a website set to convert automatically", { local: { autoConvertSites: { [REMEMBERED_SHOP_ORIGIN]: true } } }],
  ["'Convert all websites automatically'", { settings: { autoConvertAllSites: true } }]
]) {
  test(`${name} converts the next page when it replaces the body`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, options);
    const shop = await openShop(context, `<p class="price">$25.00</p>`, { url: REMEMBERED_SHOP_URL });
    await expect(shop.locator(".ccp-badge")).toHaveCount(1);
    await shop.evaluate(() => history.pushState({}, "", "/changing-shop-product"));
    await replaceBody(shop, `<p id="slot">Loading</p>`);
    await shop.waitForTimeout(1300);
    await shop.evaluate(() => { document.querySelector("#slot").innerHTML = `<span class="price">$70.00</span>`; });
    await expect(shop.locator("#slot")).toHaveText(/^\$70\.00≈ 63,00/);
  });
}

test("copies a website makes of converted prices follow the currency and are restored with the rest", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const split = `<span class="price"><b>$</b><b>19</b><sup>99</sup></span>`;
  const shop = await openShop(context, `
    <div id="slides"><p class="slide">Now $25.00 only</p></div><div id="copies"></div>
    <div id="html"><p>$35.00</p></div><div id="splits">${split}</div>`);
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(3);
  await shop.evaluate(() => {
    document.querySelector("#copies").append(document.querySelector(".slide").cloneNode(true));
    document.querySelector("#splits").append(document.querySelector(".price").cloneNode(true));
    const list = document.querySelector("#html");
    list.innerHTML += "<p>$45.00</p>";
  });
  await expect(shop.locator("#html")).toHaveText(/^\$35\.00≈ 31,50.€\$45\.00≈ 40,50.€$/);

  await extensionWorker.evaluate(() => chrome.storage.sync.set({ toCurrency: "CHF" }));
  await expect(shop.locator("#copies")).toHaveText(/^Now \$25\.00≈ CHF.20\.00 only$/);
  await expect(shop.locator("#html")).toHaveText(/^\$35\.00≈ CHF.28\.00\$45\.00≈ CHF.36\.00$/);
  await expect(shop.locator(".ccp-badge")).toHaveCount(6);
  await expect(shop.locator(".ccp-badge", { hasText: "€" })).toHaveCount(0);

  await restore(extensionWorker);
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
  await expect(shop.locator("#copies")).toHaveText("Now $25.00 only");
  await expect(shop.locator("#html")).toHaveText("$35.00$45.00");
  await expect(shop.locator("#splits")).toHaveText("$1999$1999");
});

test("a copied price shown as 'converted only' gets its original back", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { displayMode: "replace" } });
  const shop = await openShop(context, `
    <div id="a"><span class="price"><b>$</b><b>19</b><sup>99</sup></span></div>
    <div id="b"><span class="price">$<!-- -->29.00</span></div>`);
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(2);
  await shop.evaluate(() => {
    for (const box of document.querySelectorAll("div")) if (box.id) box.append(box.firstElementChild.cloneNode(true));
  });
  await restore(extensionWorker);
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
  expect(await shop.evaluate(() => [...document.querySelectorAll(".price")].map((price) => price.innerText.replace(/\s/g, ""))))
    .toEqual(["$1999", "$1999", "$29.00", "$29.00"]);
  expect(await shop.evaluate(() => document.querySelectorAll("[style]").length)).toBe(0);
});

test("a view kept off the page is restored too, and a page put back from a cache shows no dead notice", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<div id="view"><p id="kept">$25.00</p></div><p>$35.00</p>`);
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-toast")).toBeVisible();
  await shop.evaluate(() => {
    window.view = document.querySelector("#view");
    window.view.remove();
    // Turbo keeps a copy of the body for the Back button.
    window.cached = document.body.cloneNode(true);
  });
  await expect.poll(() => badgeText(extensionWorker)).toBe("1");
  await restore(extensionWorker);
  await shop.evaluate(() => document.body.prepend(window.view));
  await expect(shop.locator("#kept")).toHaveText("$25.00");

  await shop.evaluate(() => document.body.replaceWith(window.cached));
  await expect(shop.locator("ccp-conversion")).toHaveCount(0);
  await expect(shop.locator(".ccp-toast")).toHaveCount(0);
  await expect(shop.locator("body")).toHaveText("$35.00");
});

test("the number on the toolbar button follows prices that leave the page", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p>$25.00</p><p>$35.00</p><p>$45.00</p>`);
  await convert(extensionWorker);
  await expect.poll(() => badgeText(extensionWorker)).toBe("3");
  await shop.evaluate(() => document.querySelector("p").remove());
  await expect.poll(() => badgeText(extensionWorker)).toBe("2");
  await shop.evaluate(() => document.querySelectorAll("p").forEach((p) => p.remove()));
  await expect.poll(() => badgeText(extensionWorker)).toBe("");
});

test("a price written straight into a web component is converted, also when it changes", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<price-tag id="tag"></price-tag>`);
  await shop.evaluate(() => {
    const root = document.querySelector("#tag").attachShadow({ mode: "open" });
    root.append("$25.00");
    window.node = root.firstChild;
  });
  const shown = () => readShown(shop.locator("#tag"));
  await convert(extensionWorker);
  expect(await shown()).toMatch(/^\$25\.00≈ 22,50.€$/);
  await shop.evaluate(() => { window.node.data = "$35.00"; });
  await expect.poll(shown).toMatch(/^\$35\.00≈ 31,50.€$/);
  await restore(extensionWorker);
  expect(await shown()).toBe("$35.00");
});

test("selecting a price with Shift in an editor leaves the typing there", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<div id="editor" contenteditable="true">Total $50</div><p id="text" tabindex="0">$50</p>`);
  await shop.locator("#editor").click();
  await shop.keyboard.press("End");
  await shop.keyboard.down("Shift");
  for (let i = 0; i < 3; i += 1) await shop.keyboard.press("ArrowLeft");
  await shop.keyboard.up("Shift");
  await shop.waitForTimeout(300);
  await shop.keyboard.type("99");
  await expect(shop.locator("#editor")).toHaveText("Total 99");
  // Outside an editor the offer still comes, ready for Enter.
  await shop.evaluate(() => {
    document.querySelector("#text").focus();
    getSelection().selectAllChildren(document.querySelector("#text"));
  });
  await shop.keyboard.press("Shift");
  await expect(shop.locator(".ccp-selection-popup")).toBeFocused();
});

test("a color slider moved by a held arrow key is saved without running into the browser's limit", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p>$25.00</p>`);
  const popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  await extensionWorker.evaluate(() => {
    globalThis.__writes = 0;
    chrome.storage.sync.onChanged.addListener(() => { globalThis.__writes += 1; });
  });
  // As the browser sends them for a held key, 170 steps in a few seconds.
  const color = await popup.evaluate(async () => {
    document.querySelector("#convertedTextColor").click();
    const slider = document.querySelector("#colorHue");
    for (let step = 1; step <= 170; step += 1) {
      slider.value = String(100 + step);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      slider.dispatchEvent(new Event("change", { bubbles: true }));
      if (step % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return document.querySelector("#convertedTextColor").value;
  });
  await expect.poll(() => extensionWorker.evaluate(async () => (
    (await chrome.storage.sync.get("convertedTextColor")).convertedTextColor
  )), { timeout: 15_000 }).toBe(color);
  await expect(popup.locator("#convertedTextColor")).toHaveValue(color);
  await expect(popup.locator("#status")).not.toHaveAttribute("data-kind", "error");
  expect(await extensionWorker.evaluate(() => globalThis.__writes)).toBeLessThan(100);
});

test("a color still waiting its turn is saved when the popup closes", async ({
  context,
  extensionWorker,
  extensionId
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p>$25.00</p>`);
  const popup = await openPopupForPage(context, extensionId, shop);
  await expect(popup.locator("#popupApp")).toHaveAttribute("aria-busy", "false");
  const color = await popup.evaluate(() => {
    document.querySelector("#convertedTextColor").click();
    const slider = document.querySelector("#colorHue");
    for (let step = 1; step <= 60; step += 1) {
      slider.value = String(100 + step);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
      slider.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const chosen = document.querySelector("#convertedTextColor").value;
    window.location.href = "about:blank";
    return chosen;
  });
  await expect.poll(() => extensionWorker.evaluate(async () => (
    (await chrome.storage.sync.get("convertedTextColor")).convertedTextColor
  ))).toBe(color);
});

test("Undo on a page left open while the extension was updated puts the prices back without an error", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p id="price">$25.00</p>`);
  await convert(extensionWorker);
  const undo = shop.locator(".ccp-toast").getByRole("button", { name: "Undo" });
  await expect(undo).toBeVisible();
  // The worker goes away with this, so its answer never comes.
  extensionWorker.evaluate(() => { setTimeout(() => chrome.runtime.reload(), 0); }).catch(() => {});
  await shop.waitForTimeout(1500);
  await undo.click();
  await expect(shop.locator("#price")).toHaveText("$25.00");
  await expect(shop.locator(".ccp-toast")).toHaveCount(0);
});

// The low findings of the hunt of 2026-12-23.
test("a form with a field named children does not stop the conversion", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p id="x">$20.00</p>
    <form><span aria-hidden="true">Room $30.00</span><input type="hidden" name="children" value="2"></form>`);
  expect((await convert(extensionWorker)).ok).toBe(true);
  await expect(shop.locator("#x .ccp-badge")).toHaveCount(1);
});

test("Restore leaves what the website hid or showed inside a price since then", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { displayMode: "replace" } });
  const shop = await openShop(context,
    '<p class="price" id="x"><b>$</b><span>30</span><i id="unit">.00</i><u id="note" style="display: none;"> each</u></p>');
  await convert(extensionWorker);
  await expect(shop.locator("#x .ccp-badge")).toHaveCount(1);
  await shop.evaluate(() => {
    document.getElementById("unit").style.display = "none";
    document.getElementById("note").style.display = "";
  });
  await shop.waitForTimeout(500);
  await restore(extensionWorker);
  await expect.poll(() => shop.locator("#x").evaluate((element) => element.innerText)).toBe("$30 each");
});

test("converted prices enter once, and hold no animation after that", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, '<p id="x">$20.00</p>');
  await shop.evaluate(() => { window.node = document.getElementById("x").firstChild; });
  await convert(extensionWorker);
  const running = () => shop.locator(".ccp-badge").evaluate((badge) => badge.getAnimations().length);
  await expect(shop.locator(".ccp-badge")).toHaveCount(1);
  await shop.waitForTimeout(700);
  expect(await running()).toBe(0);
  await shop.evaluate(() => { window.node.data = "$30.00"; });
  await expect(shop.locator("#x")).toHaveText(/27,00/);
  expect(await running()).toBe(0);
});

// Menus and tabs first get a class and are shown a moment later. Nothing else reports a
// price that was only invisible and is shown without a click.
test("a price shown in two quick steps converts at once", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, '<p>$20.00</p><div id="menu" style="visibility: hidden"><p id="late">$30.00</p></div>');
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(1);
  await shop.waitForTimeout(1200);
  const waited = await shop.evaluate(() => new Promise((done) => {
    const menu = document.getElementById("menu");
    menu.classList.add("opening");
    setTimeout(() => {
      const shown = performance.now();
      menu.style.visibility = "visible";
      const look = setInterval(() => {
        const time = performance.now() - shown;
        if (!document.querySelector("#late .ccp-badge") && time < 3000) return;
        clearInterval(look);
        done(time);
      }, 10);
    }, 100);
  }));
  expect(waited).toBeLessThan(600);
});

test("only converted prices in view have an entrance", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker);
  const shop = await openShop(context, `<p id="near">$20.00</p><p id="split">$49<sup>99</sup></p>
    <div style="height: 5000px"></div><p id="far">$30.00</p><p id="far-split">$59<sup>99</sup></p>`);
  await convert(extensionWorker);
  await expect(shop.locator(".ccp-badge")).toHaveCount(4);
  const animation = (id) => shop.locator(`#${id} .ccp-badge`).evaluate((badge) => getComputedStyle(badge).animationName);
  expect(await animation("near")).not.toBe("none");
  expect(await animation("split")).not.toBe("none");
  expect(await animation("far")).toBe("none");
  expect(await animation("far-split")).toBe("none");
});
