// Converted prices on pages that go on living: scripts that read or guard their own prices,
// parts shown later, long lists, and narrow boxes. From the hunt of 2026-12-23.
const { test, expect } = require("./fixtures");
const { DEFAULT_SHOP_URL, readShown, runPageCommand, seedExtension } = require("./harness");

const settings = (values = {}) => ({ settings: { fromCurrency: "USD", showPagePrompt: false, language: "en", ...values } });
const convert = (worker) => runPageCommand(worker, "RUN_SITE_CONVERSION");
const restore = (worker) => runPageCommand(worker, "CLEAR_SITE_CONVERSION");
const badge = (page, selector) => page.locator(`${selector} .ccp-badge`);
const toolbarNumber = (worker) => worker.evaluate(async (url) => {
  const tab = (await chrome.tabs.query({})).find((candidate) => candidate.url?.startsWith(url));
  return chrome.action.getBadgeText({ tabId: tab.id });
}, new URL(DEFAULT_SHOP_URL).origin);

async function openShop(context, body, { head = "", size } = {}) {
  const page = await context.newPage();
  if (size) await page.setViewportSize(size);
  await page.route(DEFAULT_SHOP_URL, (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: `<!doctype html><html lang="en-US"><head><meta itemprop="priceCurrency" content="USD">${head}</head><body>${body}</body></html>`
  }));
  await page.goto(DEFAULT_SHOP_URL);
  return page;
}

test("a website's scripts read their own price, and its buttons can still be clicked", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<p id="unit">$20.00</p><button class="buy" id="b">Buy $20</button>
    <script>document.addEventListener("click", (event) => { if (event.target.matches(".buy")) window.bought = (window.bought || 0) + 1; });</script>`);
  await convert(extensionWorker);
  await expect(page.locator(".ccp-badge")).toHaveCount(2);
  expect(await page.evaluate(() => document.querySelector("#unit").textContent)).toBe("$20.00");
  expect(await page.evaluate(() => document.querySelector("#unit").innerText)).toBe("$20.00");
  expect(await readShown(page.locator("#unit"))).toMatch(/^\$20\.00≈ 18,00.€$/);
  for (const part of [".ccp-original", ".ccp-badge"]) {
    const box = await page.locator(`#b ${part}`).boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  expect(await page.evaluate(() => window.bought)).toBe(2);
});

test("a script that writes its price back is not fought", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  for (const how of ["textContent", "innerHTML", "nodeValue"]) {
    const page = await openShop(context, `<p id="x">$25.00</p>`);
    await page.evaluate((way) => {
      const x = document.querySelector("#x");
      const node = x.firstChild;
      window.writes = 0;
      new MutationObserver(() => {
        const now = way === "nodeValue" ? node.data : x[way];
        if (now === "$25.00") return;
        window.writes += 1;
        if (way === "nodeValue") node.data = "$25.00";
        else x[way] = "$25.00";
      }).observe(x, { childList: true, characterData: true, subtree: true });
    }, how);
    await convert(extensionWorker);
    await page.waitForTimeout(2000);
    expect(await page.evaluate(() => window.writes), how).toBeLessThan(20);
    await page.close();
  }
});

test("a tab kept by the website stays converted on every visit", async ({ context, extensionWorker }) => {
  test.setTimeout(60_000);
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<div id="tabs"><div id="view"><p id="p">$25.00</p></div></div>`);
  await convert(extensionWorker);
  await page.evaluate(() => { window.view = document.querySelector("#view"); });
  for (let visit = 1; visit <= 7; visit += 1) {
    await page.evaluate(() => window.view.remove());
    await page.waitForTimeout(1400);
    await page.evaluate(() => document.querySelector("#tabs").append(window.view));
    await page.waitForTimeout(1300);
  }
  await expect(badge(page, "#p")).toHaveText(/22,50/);
  await expect.poll(() => toolbarNumber(extensionWorker)).toBe("1");
  await restore(extensionWorker);
  await expect(page.locator("ccp-conversion")).toHaveCount(0);
  expect(await page.locator("#view").innerHTML()).toBe(`<p id="p">$25.00</p>`);
});

test("prices shown later convert when they are shown", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<p>$1.00</p><div popover id="pop">Cart $20.00</div><div id="panel" data-state="closed">Panel $21.00</div>
    <input type="radio" id="r"><div id="tab">Tab $22.00</div>
    <div class="menu" id="m">Menu<div id="drop">Drop $23.00</div></div><div class="narrow" id="n">Mobile $24.00</div>`, {
    head: `<style>[data-state=closed]{display:none} #r~#tab{display:none} #r:checked~#tab{display:block}
      .menu #drop{display:none} .menu:hover #drop{display:block} @media (min-width:601px){.narrow{display:none}}</style>`
  });
  expect((await convert(extensionWorker)).count).toBe(1);
  await page.evaluate(() => {
    document.querySelector("#pop").showPopover();
    document.querySelector("#panel").dataset.state = "open";
    document.querySelector("#r").checked = true;
  });
  for (const selector of ["#pop", "#panel", "#tab"]) await expect(badge(page, selector), selector).toHaveCount(1);
  await page.evaluate(() => document.querySelector("#pop").hidePopover());
  await page.hover("#m");
  await expect(badge(page, "#drop")).toHaveCount(1);
  await page.setViewportSize({ width: 500, height: 700 });
  await expect(badge(page, "#n")).toHaveCount(1);
});

test("a web component that is defined after converting is converted, and follows its price", async ({
  context,
  extensionWorker
}) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<p>$1.00</p><price-tag id="tag"></price-tag>`);
  await convert(extensionWorker);
  await page.evaluate(() => customElements.define("price-tag", class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" }).innerHTML = "<span>$25.00</span>";
      window.node = this.shadowRoot.firstChild.firstChild;
    }
  }));
  const shown = () => readShown(page.locator("#tag"));
  await expect.poll(shown).toMatch(/^\$25\.00≈ 22,50.€$/);
  await page.evaluate(() => { window.node.data = "$35.00"; });
  await expect.poll(shown).toMatch(/^\$35\.00≈ 31,50.€$/);
});

test("a long list goes on converting the products it adds", async ({ context, extensionWorker }) => {
  test.setTimeout(60_000);
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<div id="list"></div><p>$1.00</p>`);
  await convert(extensionWorker);
  const add = (count) => page.evaluate((amount) => {
    document.querySelector("#list").insertAdjacentHTML("beforeend", Array.from({ length: amount }, (_, index) =>
      `<div><h3>Item ${index}</h3><p>Brand new</p><p>In stock</p><p>Ships today</p><p>From Germany</p><p>Blue</p><p>New</p><p>Large</p><span>$${index + 1}.00</span></div>`).join(""));
  }, count);
  let total = 1;
  for (const count of [900, 900, 900, 60]) {
    await add(count);
    total += count;
    await expect(page.locator(".ccp-badge")).toHaveCount(total, { timeout: 12_000 });
  }
});

test("what a website writes beside a converted price lands where it would have", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<p id="last"><i>*</i>$5.00</p><p id="before">$5.00<i>*</i></p><p id="after">$5.00</p>
    <p id="alone">$5.00<i>*</i></p><p id="words"> $7.00 <i></i></p>`);
  await page.evaluate(() => {
    window.after = document.querySelector("#after").firstChild;
    window.words = document.querySelector("#words").firstChild;
  });
  await convert(extensionWorker);
  await expect(page.locator(".ccp-badge")).toHaveCount(5);
  await page.evaluate(() => {
    document.querySelector("#last").lastChild.nodeValue = "$6.00";
    document.querySelector("#before i").previousSibling.nodeValue = "$6.00";
    const label = document.createElement("i");
    label.textContent = " new";
    window.after.after(label);
    for (const child of [...document.querySelector("#alone").children]) child.remove();
    window.words.data = " Sold out ";
  });
  const shown = (id) => readShown(page.locator(`#${id}`));
  await expect.poll(() => shown("last")).toMatch(/^\*\$6\.00≈ 5,40.€$/);
  await expect.poll(() => shown("before")).toMatch(/^\$6\.00≈ 5,40.€\*$/);
  await expect.poll(() => shown("after")).toMatch(/^\$5\.00≈ 4,50.€ new$/);
  await expect.poll(() => shown("alone")).toMatch(/^\$5\.00/);
  await expect.poll(() => shown("words")).toBe("Sold out");
  await restore(extensionWorker);
  const html = (id) => page.locator(`#${id}`).innerHTML();
  expect(await Promise.all(["last", "before", "after", "alone", "words"].map(html)))
    .toEqual(["<i>*</i>$6.00", "$6.00<i>*</i>", "$5.00<i> new</i>", "$5.00", " Sold out <i></i>"]);
});

test("choosing another option on a page with one price keeps it converted", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings({ fromCurrency: "AUTO", showPagePrompt: true }));
  const page = await openShop(context, `<div id="box"><span class="price">$22.00</span></div>`);
  await convert(extensionWorker);
  await expect(badge(page, "#box")).toHaveText(/19,80/);
  await page.evaluate(() => {
    history.replaceState({}, "", "?variant=2");
    document.querySelector("#box").innerHTML = "";
    setTimeout(() => { document.querySelector("#box").innerHTML = `<span class="price">$24.00</span>`; }, 500);
  });
  await expect(badge(page, "#box")).toHaveText(/21,60/);
  await expect(page.locator(".ccp-page-prompt")).toHaveCount(0);
});

test("a converted price is seen whole in a narrow box and at the edge of the page", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `
    <button id="gift">$500</button>
    <div id="row"><span>$1,699.00</span></div>
    <div id="cards"><div class="card"><span class="price">$995.00</span></div><div class="card"><span class="price">$845.00</span></div></div>`, {
    size: { width: 900, height: 600 },
    head: `<style>body{margin:0;overflow-x:hidden;font:14px Arial} #gift{width:58px;height:60px;padding:0;overflow:hidden}
      #row{display:flex;justify-content:flex-end} #row span{white-space:nowrap;font-size:26px;width:125px}
      #cards{display:flex;width:300px} .card{flex:1 1 0;min-width:0} .price{white-space:nowrap;font-size:26px}</style>`
  });
  await convert(extensionWorker);
  await expect(page.locator(".ccp-badge")).toHaveCount(4);
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => [...document.querySelectorAll(".ccp-badge")].map((element) => {
    const box = element.getBoundingClientRect();
    const around = element.closest("#gift, .card")?.getBoundingClientRect() || { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
    return {
      whole: box.left >= around.left - 1 && box.right <= around.right + 1 && box.top >= around.top - 1 && box.bottom <= around.bottom + 1,
      // Where there is room only for a mark, the amount is in its tooltip.
      readable: element.shadowRoot.textContent !== "≈" || /\d/.test(element.title)
    };
  }));
  expect(seen).toEqual(Array(4).fill({ whole: true, readable: true }));
});

test("where a button has room only for a mark, its tooltip tells the amount", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const buttons = `<button id="plain">$5,000</button><button id="named" title="Gift card">$6,000</button>`;
  const page = await openShop(context, buttons, {
    head: "<style>button{width:64px;height:40px;padding:0;overflow:hidden;font:18px Arial}</style>"
  });
  await convert(extensionWorker);
  const title = (selector) => page.locator(selector).getAttribute("title");
  await expect.poll(() => title("#plain")).toMatch(/^≈ 4\.500,00.€$/);
  await expect.poll(() => title("#named")).toMatch(/^Gift card\n≈ 5\.400,00.€$/);
  await extensionWorker.evaluate(() => chrome.storage.sync.set({ toCurrency: "CHF" }));
  await expect.poll(() => title("#plain")).toMatch(/^≈ CHF.4.000\.00$/);
  // A new price takes the old amount along.
  await page.evaluate(() => { document.querySelector("#plain").textContent = "Sold out"; });
  await expect.poll(() => title("#plain")).toBe(null);
  await restore(extensionWorker);
  expect(await page.locator("body").innerHTML()).toBe(buttons.replace("$5,000", "Sold out"));
});

test("a crossed-out price stays crossed out, and a gradient price can be read", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, settings());
  const page = await openShop(context, `<p><s id="old">$80.00</s> <b id="now">$60.00</b></p><p id="gradient">$50.00</p>`, {
    head: `<style>#gradient{background:linear-gradient(90deg,#f0f,#00f);background-clip:text;-webkit-text-fill-color:transparent}
      :not(:defined){visibility:hidden}</style>`
  });
  await convert(extensionWorker);
  const read = (selector, property) => badge(page, selector).evaluate((element, name) =>
    getComputedStyle(element).getPropertyValue(name), property);
  expect(await read("#old", "text-decoration-line")).toBe("line-through");
  expect(await read("#now", "text-decoration-line")).toBe("none");
  expect(await read("#gradient", "-webkit-text-fill-color")).toBe(await read("#gradient", "color"));
  expect(await page.locator("#now .ccp-original").evaluate((element) => getComputedStyle(element).visibility)).toBe("visible");
});
