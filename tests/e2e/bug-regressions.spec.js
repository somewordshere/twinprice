const { test, expect } = require("./fixtures");
const { seedExtension, runPageCommand, openPopupForPage, DEFAULT_SHOP_URL } = require("./harness");
const { PROVIDER_CURRENCIES, RATES_BY_BASE } = require("../helpers/extension-state");

for (const displayMode of ["beside", "replace"]) {
  test(`changing split prices and revealing existing prices update in ${displayMode} mode`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR", displayMode } });
    const page = await context.newPage();
    await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html", body: `
      ${displayMode === "beside" ? '<meta itemprop="priceCurrency" content="USD">' : ''}
      <style>.invisible { display: none; }</style>
      <p id="price" class="price"><b>$</b><span id="amount">100.00</span></p>
      <section id="hidden" hidden><p class="price">USD 50.00</p></section>
      <section id="classHidden" class="invisible"><p class="price">USD 60.00</p></section>
      <p id="foreign" class="price">CA$100.00</p>
      <p id="negative" class="price">-10.00 USD</p>
    ` }));
    await page.goto(DEFAULT_SHOP_URL);
    await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
    await expect(page.locator("#price ccp-conversion")).toHaveAttribute("data-ccp-appended", "true");
    await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 90,00 €");
    await expect(page.locator("#foreign ccp-conversion")).toHaveCount(0);
    await expect(page.locator("#negative .ccp-badge")).toHaveText("≈ -9,00 €");
    await page.evaluate(() => {
      document.querySelector("#amount").firstChild.nodeValue = "200.00";
      document.querySelector("#hidden").hidden = false;
      document.querySelector("#classHidden").classList.remove("invisible");
    });
    await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 180,00 €");
    await expect(page.locator("#hidden .ccp-badge")).toHaveText("≈ 45,00 €");
    await expect(page.locator("#classHidden .ccp-badge")).toHaveText("≈ 54,00 €");
    await page.locator("#amount").evaluate(node => { node.textContent = "300.00"; });
    await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 270,00 €");
    await expect(page.locator("#price ccp-conversion")).toHaveCount(1);
    if (displayMode === "replace") {
      await expect(page.locator("#amount")).toBeHidden();
      // Hidden where the shop put it, not moved into the badge.
      expect(await page.locator("#amount").evaluate(node => node.parentElement.id)).toBe("price");
    }
    const selection = await extensionWorker.evaluate(async url => {
      const tab = (await chrome.tabs.query({})).find(tab => tab.url === url);
      const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, world: "ISOLATED",
        func: () => CurrencyPageConverter.convertSelectionText("-10.00 USD", document.querySelector("#negative")) });
      return result;
    }, DEFAULT_SHOP_URL);
    expect(selection.converted).toBe("-9,00 €");
    await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
    await expect(page.locator("#price")).toHaveText("$300.00");
    // Undo leaves no inline style behind on the shop's own nodes.
    expect(await page.locator("#price").evaluate(node => node.outerHTML))
      .toBe('<p id="price" class="price"><b>$</b><span id="amount">300.00</span></p>');
    await expect(page.locator("#negative")).toHaveText("-10.00 USD");
    await expect(page.locator("ccp-conversion")).toHaveCount(0);
  });
}

// Converted-only mode used to move a split price's own nodes into the badge. A
// framework that later removed or replaced them under their original parent, as
// React does on a re-render, then threw "not a child of this node".
test("a shop can still remove its split-price nodes in converted-only mode", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR", displayMode: "replace" } });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html", body: `
    <p id="price" class="price">66 000<!-- --> USD</p>
    <p id="split" class="price"><b id="symbol">$</b><span id="amount">100.00</span></p>
  ` }));
  await page.goto(DEFAULT_SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await expect(page.locator("#split .ccp-badge")).toHaveText("≈ 90,00 €");
  await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 59.400,00 €");
  await expect(page.locator("#amount")).toBeHidden();
  // Loose text cannot take a style; its host is made invisible and zero-sized,
  // while the badge is visible at the host's size. A visitor reads only the badge.
  await expect(page.locator("#price")).not.toContainText("66 000", { useInnerText: true });
  await expect(page.locator("#price .ccp-badge")).toBeVisible();
  expect(await page.locator("#price .ccp-badge").evaluate(node => parseFloat(getComputedStyle(node).fontSize))).toBeGreaterThan(0);

  const removal = await page.evaluate(() => {
    try {
      const split = document.querySelector("#split");
      split.removeChild(document.querySelector("#symbol"));
      split.replaceChild(Object.assign(document.createElement("span"), { id: "amount", textContent: "$200.00" }),
        document.querySelector("#amount"));
      return "ok";
    } catch (error) {
      return error.message;
    }
  });
  expect(removal).toBe("ok");
  await expect(page.locator("#split .ccp-badge")).toHaveText("≈ 180,00 €");
  await expect(page.locator("#split ccp-conversion")).toHaveCount(1);

  await runPageCommand(extensionWorker, "CLEAR_SITE_CONVERSION");
  expect(await page.locator("#split").evaluate(node => node.innerHTML)).toBe('<span id="amount">$200.00</span>');
  expect(await page.locator("#price").evaluate(node => node.outerHTML))
    .toBe('<p id="price" class="price">66 000<!-- --> USD</p>');
});

// A page priced in two currencies, one of which has no rates: the other still
// converts, and the result says which prices were left as they were.
test("a currency whose rates fail is named when others convert", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "AUTO", toCurrency: "EUR" } });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html", body: `
    <p id="usd" class="price">USD 10.00</p>
    <p id="gbp" class="price">GBP 20.00</p>
  ` }));
  await page.goto(DEFAULT_SHOP_URL);
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(conversion.ok).toBe(true);
  expect(conversion.count).toBe(1);
  expect(conversion.rateFailure).toMatch(/^GBP: /);
  expect(conversion.rateWarning).toContain(conversion.rateFailure);
  await expect(page.locator("#usd .ccp-badge")).toHaveText("≈ 9,00 €");
  await expect(page.locator("#gbp ccp-conversion")).toHaveCount(0);
  await expect(page.locator(".ccp-toast")).toContainText("GBP:");
});

test("popup preserves three-decimal currency amounts and rejects malformed input", async ({ context, extensionWorker, extensionId }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR" } });
  await extensionWorker.evaluate(async () => {
    const stored = await chrome.storage.local.get(["providerCurrencyCatalog", "ratesCache"]);
    stored.providerCurrencyCatalog.currencies.push({ code: "KWD", name: "Kuwaiti Dinar", symbol: "KD", startDate: "1999-01-01", endDate: new Date().toISOString().slice(0, 10) });
    stored.providerCurrencyCatalog.currencies.sort((a, b) => a.code.localeCompare(b.code));
    const catalogSignature = stored.providerCurrencyCatalog.currencies.map(item => item.code).join(",");
    stored.ratesCache.bases.KWD = { fetchedAt: new Date().toISOString(), rateDate: "2026-07-10", catalogSignature, rates: { KWD: 1, EUR: 3 } };
    await chrome.storage.local.set(stored);
    await chrome.storage.sync.set({ fromCurrency: "KWD" });
  });
  const activePage = await context.newPage();
  const popup = await openPopupForPage(context, extensionId, activePage);
  await expect(popup.locator("#fromCurrency")).toHaveValue("KWD");
  for (const value of ["1.234", "1,234"]) {
    await popup.locator("#quickAmount").fill(value);
    await expect(popup.locator("#quickResult")).toHaveText("3,70 €");
  }
  for (const value of ["100oops", "1.2.3"]) {
    await popup.locator("#quickAmount").fill(value);
    await expect(popup.locator("#quickResult")).toHaveText("Invalid amount");
  }
  await popup.locator("#quickAmount").fill("-1.234");
  await expect(popup.locator("#quickResult")).toHaveText("-3,70 €");
});

test("visible display-contents prices convert and multi-price selections are rejected", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR" } });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({
    contentType: "text/html",
    body: '<p id="contents" class="price" style="display: contents">USD 70.00</p><p id="selection">$10 and $20</p>'
  }));
  await page.goto(DEFAULT_SHOP_URL);
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(conversion.ok).toBe(true);
  await expect(page.locator("#contents .ccp-badge")).toHaveText("≈ 63,00 €");

  const selection = await extensionWorker.evaluate(async url => {
    const tab = (await chrome.tabs.query({})).find(candidate => candidate.url === url);
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "ISOLATED",
      func: () => CurrencyPageConverter.convertSelectionText(
        "$10 and $20",
        document.querySelector("#selection")
      )
    });
    return result;
  }, DEFAULT_SHOP_URL);
  expect(selection).toEqual({ ok: false, error: "Select one price at a time." });
});

test("fresh background rates replace rates already loaded by a converted page", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR" } });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({
    contentType: "text/html",
    body: '<p id="price" class="price">USD 100.00</p>'
  }));
  await page.goto(DEFAULT_SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 90,00 €");

  await extensionWorker.evaluate(async () => {
    const { ratesCache } = await chrome.storage.local.get("ratesCache");
    ratesCache.bases.USD = {
      ...ratesCache.bases.USD,
      // Relative to now: a fixed date ages past the seven-day cache limit and
      // the refreshed rate would be rejected as too old.
      fetchedAt: new Date().toISOString(),
      rateDate: "2026-09-18",
      rates: { ...ratesCache.bases.USD.rates, EUR: 0.8 }
    };
    await chrome.storage.local.set({ ratesCache });
  });

  await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 80,00 €");
});

test("automatic detection rechecks prices added later on the same URL", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", toCurrency: "EUR", showPagePrompt: true }
  });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({
    contentType: "text/html",
    body: '<html lang="tr"><body><main id="catalog">Ürünler yükleniyor</main></body></html>'
  }));
  await page.goto(DEFAULT_SHOP_URL);
  await runPageCommand(extensionWorker, "SHOW_CONVERT_PROMPT");
  await expect(page.locator(".ccp-page-prompt")).toHaveCount(0);

  await page.locator("#catalog").evaluate(element => {
    element.innerHTML = '<p class="price">Kadın Elbise 1.250,00 TL</p>';
  });

  await expect(page.locator(".ccp-page-prompt")).toBeVisible();
  await expect(page.locator(".ccp-page-prompt-rate")).toHaveText(/^1 TRY = 0\.0200 EUR/);
});

// lfmall.co.kr writes "<span>1,064,700</span><span>원</span>". A hand-chosen
// currency must leave that won price alone, and must still convert a bare price
// the shop re-renders beside one it already converted: our own badge is not the
// shop's price.
test("a chosen source currency skips a bare won price and reconverts a re-rendered sibling", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR" } });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <div class="price-box"><span id="won" class="sale-price">1,064,700</span><span>원</span></div>
    <div class="product-price"><span id="regular">1,690.00</span> <span id="sale">1,064.70</span></div>
  ` }));
  await page.goto(DEFAULT_SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await expect(page.locator("#regular .ccp-badge")).toHaveText("≈ 1.521,00 €");
  await expect(page.locator("#sale .ccp-badge")).toHaveText("≈ 958,23 €");
  await expect(page.locator("#won ccp-conversion")).toHaveCount(0);

  await page.locator("#sale").evaluate(element => { element.textContent = "999.00"; });
  await expect(page.locator("#sale .ccp-badge")).toHaveText("≈ 899,10 €");
  await expect(page.locator("#won ccp-conversion")).toHaveCount(0);
});

// Server-rendered blocks often open with a long run of indentation. Once one price
// in such a block carries a badge, a won price the shop adds to it must still be
// read with its "원", not cut off inside the leading whitespace.
test("a chosen source currency skips a won price added to an indented block that already has a badge", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, { settings: { fromCurrency: "USD", toCurrency: "EUR" } });
  const page = await context.newPage();
  const indent = `\n${" ".repeat(220)}`;
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <div id="block" class="price-box">${indent}<span id="first" class="sale-price">5.00</span></div>
  ` }));
  await page.goto(DEFAULT_SHOP_URL);
  await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  await expect(page.locator("#first .ccp-badge")).toHaveText("≈ 4,50 €");

  await page.locator("#block").evaluate(element => {
    element.insertAdjacentHTML("beforeend", ' <span id="won" class="sale-price">1,064,700</span><span>원</span>');
  });
  await expect(page.locator("#won")).toHaveText("1,064,700");
  // Give the page's change time to be scanned before asserting nothing was added.
  await page.waitForTimeout(1500);
  await expect(page.locator("#won ccp-conversion")).toHaveCount(0);
});

// Automatic detection runs again whenever the page changes, and it reads the
// page's visible text. Our own badges are not the shop's prices: counted, they
// made the page look priced in the target currency, and in converted-only mode,
// where the originals are hidden, the shop's own "TL" disappeared from view too.
// Our notices counted as well: "Detected: TRY" and "1 TRY = 0.0200 EUR" name codes.
for (const displayMode of ["beside", "replace"]) {
  test(`a lira price added after converting still converts in ${displayMode} mode`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, { settings: { fromCurrency: "AUTO", toCurrency: "EUR", displayMode } });
    const page = await context.newPage();
    await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
      <html lang="tr"><body>
        <p id="first" class="price">1.250,00 TL</p>
        <p class="price">79,90 TL</p>
        <p class="price">149,90 TL</p>
        <p class="price">2.499,00 TL</p>
        <main id="later"></main>
      </body></html>
    ` }));
    await page.goto(DEFAULT_SHOP_URL);
    const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
    expect(conversion.detectedCurrency).toBe("TRY");
    await expect(page.locator("#first .ccp-badge")).toHaveText("≈ 25,00 €");
    // Its own notice says "Detected: TRY", which also counted; it closes after 8 seconds.
    await page.locator(".ccp-toast-dismiss").click();
    await expect(page.locator(".ccp-toast")).toHaveCount(0);

    await page.locator("#later").evaluate(element => {
      element.innerHTML = '<p id="second" class="price">899,90 TL</p>';
    });
    await expect(page.locator("#second .ccp-badge")).toHaveText("≈ 18,00 €");
  });
}

// Danish shops write "kr. 1.299,00". The dot may also end the price before it, and
// then "kr. 3 stk" in the next text node is not a price of 3.
test("prices with kr. before the amount convert, and kr. after an amount does not take the next number", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", toCurrency: "EUR" },
    provider: {
      currencies: [...PROVIDER_CURRENCIES, { code: "DKK", name: "Danish Krone" }],
      ratesByBase: { ...RATES_BY_BASE, DKK: { DKK: 1, EUR: 0.1 } }
    }
  });
  const page = await context.newPage();
  await page.route(DEFAULT_SHOP_URL, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <html lang="da-DK"><body>
      <meta itemprop="priceCurrency" content="DKK">
      <p id="spaced">kr. 1.299,00</p>
      <p id="joined">kr.1.299,00</p>
      <p id="split"><span>kr.</span><span>99</span></p>
      <p id="suffix">1.299,00 kr.</p>
      <p id="sentence">Fragt <b>29</b> kr. 3 stk</p>
    </body></html>
  ` }));
  await page.goto(DEFAULT_SHOP_URL);
  const conversion = await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
  expect(conversion.detectedCurrency).toBe("DKK");
  await expect(page.locator("#spaced .ccp-badge")).toHaveText("≈ 129,90 €");
  await expect(page.locator("#joined .ccp-badge")).toHaveText("≈ 129,90 €");
  await expect(page.locator("#split .ccp-badge")).toHaveText("≈ 9,90 €");
  await expect(page.locator("#suffix .ccp-badge")).toHaveText("≈ 129,90 €");
  await expect(page.locator("#sentence .ccp-badge")).toHaveText("≈ 2,90 €");
});

// Chile, Colombia and Peru: the country names the currency, as the shop's own "$" cannot.
for (const { country, currency, url, lang, spaced, split, badge, splitBadge } of [
  {
    country: "Chilean", currency: "CLP", url: "https://www.example.cl/", lang: "es-CL",
    spaced: "$ 10.000", split: ["$", "5.990"], badge: "≈ 10,00 €", splitBadge: "≈ 5,99 €"
  },
  {
    country: "Colombian", currency: "COP", url: "https://www.example.com.co/", lang: "es-CO",
    spaced: "$ 100.000", split: ["$", "49.900"], badge: "≈ 100,00 €", splitBadge: "≈ 49,90 €"
  },
  {
    country: "Peruvian", currency: "PEN", url: "https://www.example.pe/", lang: "es-PE",
    spaced: "S/ 50.00", split: ["S/", "1,299.00"], badge: "≈ 12,50 €", splitBadge: "≈ 324,75 €"
  }
]) {
  for (const fromCurrency of ["AUTO", currency]) {
    test(`${country} shop prices convert with ${fromCurrency} as the source`, async ({ context, extensionWorker }) => {
      await seedExtension(extensionWorker, {
        settings: { fromCurrency, toCurrency: "EUR", language: "en", showPagePrompt: fromCurrency === "AUTO" },
        provider: {
          currencies: [...PROVIDER_CURRENCIES, { code: currency, name: currency }],
          ratesByBase: {
            ...RATES_BY_BASE,
            [currency]: { [currency]: 1, EUR: currency === "PEN" ? 0.25 : 0.001 }
          }
        }
      });
      // A chosen currency must not need the page's country.
      const pageUrl = fromCurrency === "AUTO" ? url : DEFAULT_SHOP_URL;
      const page = await context.newPage();
      await page.route(pageUrl, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
        <html lang="${fromCurrency === "AUTO" ? lang : "es"}"><body>
          <p id="spaced">${spaced}</p>
          <p id="split"><span>${split[0]}</span><span>${split[1]}</span></p>
          <p id="dollars">US$ 20</p>
        </body></html>
      ` }));
      await page.goto(pageUrl);
      if (fromCurrency === "AUTO") {
        await expect(page.locator(".ccp-page-prompt-rate")).toContainText(`1 ${currency} =`);
        await page.locator(".ccp-page-prompt-action").click();
      } else {
        await runPageCommand(extensionWorker, "RUN_SITE_CONVERSION");
      }
      await expect(page.locator("#spaced .ccp-badge")).toHaveText(badge);
      await expect(page.locator("#split .ccp-badge")).toHaveText(splitBadge);
      if (fromCurrency !== "AUTO") await expect(page.locator("#dollars .ccp-badge")).toHaveCount(0);
    });
  }
}

// Chinese shops, from the 2026-12-16 sweep. Each page is the price markup the shop
// served, trimmed. Before 2.8.3 none of these offered to convert: "¥" is also the
// yen sign, and these pages named the yuan in no way the detector understood.
for (const shop of [
  {
    name: "Suning (lang zh-cn, split price, cart counter)",
    url: "https://www.suning.com/",
    html: `<html lang="zh-cn"><body>
      <p>苏宁易购 购物车 <b id="showTotalQty" class="total-num J_cart_total_num">0</b></p>
      <p class="price-box" id="split"><span class="price"><i>¥</i><em>4399.00</em></span></p>
    </body></html>`,
    badges: { "#split": "≈ 439,90 €" },
    noBadge: ["#showTotalQty"]
  },
  {
    name: "Huawei Vmall (lang zh-Hans)",
    url: "https://www.vmall.com/",
    html: `<html lang="zh-Hans"><body>
      <div aria-label="现价¥4299"><div id="price" data-testid="price_text">¥4299</div></div>
    </body></html>`,
    badges: { "#price": "≈ 429,90 €" }
  },
  {
    name: "NetEase Yanxuan (no lang, Simplified text only)",
    url: "https://shop.example.com/",
    html: `<html><body>
      <p>网易严选 新品首发 人气推荐 限时购 加入购物车 爆款直降 满99减10 这个价格们都选</p>
      <span class="retailPrice" id="split"><span>¥</span><span>29.9</span></span>
      <p id="yuan">9.9元包邮</p>
    </body></html>`,
    badges: { "#split": "≈ 2,99 €", "#yuan": "≈ 0,99 €" }
  },
  {
    name: "1688 (English page for foreign visitors)",
    url: "https://www.1688.com/",
    html: `<html><body>
      <p>Find Goods Hot selling women's bag</p>
      <span class="priceText" id="price"><span>¥ 103.00</span></span>
    </body></html>`,
    badges: { "#price": "≈ 10,30 €" }
  },
  {
    name: "Apple China (RMB before the amount)",
    url: "https://www.apple.com.cn/shop/buy-iphone",
    html: `<html lang="zh-CN"><body>
      <p>购买 iPhone</p>
      <span class="rc-prices-currentprice" id="price"><span class="nowrap">RMB 9999</span> 起</span>
    </body></html>`,
    badges: { "#price": "≈ 999,90 €" }
  },
  {
    name: "ZOL (a product count beside prices)",
    url: "https://detail.zol.com.cn/cell_phone_index/subcate57_list_1.html",
    html: `<html><body>
      <p>手机大全 手机报价 这个价格 们 选购</p>
      <span class="total" id="count">共 <b>4775</b> 款</span>
      <span class="price" id="price">¥3999</span>
      <span class="price" id="yuan">1999元</span>
      <p>¥2499 ¥4599 ¥7599 4599元 7599元</p>
    </body></html>`,
    badges: { "#price": "≈ 399,90 €", "#yuan": "≈ 199,90 €" },
    noBadge: ["#count"]
  }
]) {
  test(`${shop.name} offers to convert its yuan prices`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, {
      settings: { fromCurrency: "AUTO", toCurrency: "EUR", language: "en", showPagePrompt: true },
      provider: {
        currencies: [...PROVIDER_CURRENCIES, { code: "CNY", name: "Chinese Yuan" }],
        ratesByBase: { ...RATES_BY_BASE, CNY: { CNY: 1, EUR: 0.1 } }
      }
    });
    const page = await context.newPage();
    await page.route(shop.url, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: shop.html }));
    await page.goto(shop.url);
    await expect(page.locator(".ccp-page-prompt-rate")).toContainText("1 CNY =");
    await page.locator(".ccp-page-prompt-action").click();
    for (const [selector, badge] of Object.entries(shop.badges)) {
      await expect(page.locator(`${selector} .ccp-badge`)).toHaveText(badge);
    }
    for (const selector of shop.noBadge || []) {
      await expect(page.locator(`${selector} .ccp-badge`)).toHaveCount(0);
    }
  });
}

test("a Japanese shop with no lang does not read its ¥ prices as yuan", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", toCurrency: "EUR", language: "en", showPagePrompt: true },
    provider: {
      currencies: [...PROVIDER_CURRENCIES, { code: "CNY", name: "Chinese Yuan" }],
      ratesByBase: { ...RATES_BY_BASE, CNY: { CNY: 1, EUR: 0.1 } }
    }
  });
  const url = "https://shop.example.com/";
  const page = await context.newPage();
  await page.route(url, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <html><body>
      <p>会員登録 国内送料無料 カートに入れる ポイント10倍 お気に入り 新着アイテム 万能バッグ</p>
      <p id="price">¥1,280</p>
    </body></html>
  ` }));
  await page.goto(url);
  await page.waitForTimeout(1_500);
  await expect(page.locator(".ccp-page-prompt-rate")).toHaveCount(0);
  await expect(page.locator("#price .ccp-badge")).toHaveCount(0);
});

// Found by the detection audit of 2026-12-17: PChome, momo and books.com.tw print NT
// dollars as "$" and 元 and converted nothing, and a Philippine shop's "Php 1,299"
// outside a price element never got past the converter's quick look at the text.
for (const shop of [
  {
    name: "A Taiwanese shop's $ and 元 prices",
    currency: "TWD",
    url: "https://24h.pchome.com.tw/",
    html: `<html lang="zh-TW"><body>
      <p>限時瘋搶 熱銷排行 24h購物</p>
      <p id="dollar" class="price">$1,290</p>
      <p id="yuan">優惠價: 79 折, 395 元</p>
    </body></html>`,
    badges: { "#dollar": "≈ 129,00 €", "#yuan": "≈ 39,50 €" }
  },
  {
    name: "A Philippine shop's Php and ₱ prices",
    currency: "PHP",
    url: "https://www.example.com.ph/",
    html: `<html lang="en-PH"><body>
      <p>Free delivery nationwide</p>
      <p id="code">Php 1,299</p>
      <p id="sign" class="price">₱2,499</p>
    </body></html>`,
    badges: { "#code": "≈ 129,90 €", "#sign": "≈ 249,90 €" }
  },
  // Audit 2026-12-17: prices with no symbol of their own, and spellings that
  // are a single letter or not Latin, outside any price element.
  {
    name: "A Swedish shop's 1 390:- prices",
    currency: "SEK",
    url: "https://www.example.se/",
    html: `<html lang="sv-SE"><body>
      <p>Fri frakt över 499 kr</p>
      <p class="price">499 kr</p>
      <p id="colon">Hörlurar 1 390:-</p>
      <p id="comma">Kabel 99,-</p>
    </body></html>`,
    badges: { "#colon": "≈ 139,00 €", "#comma": "≈ 9,90 €" }
  },
  {
    name: "A Russian shop's ₽ and руб. prices",
    currency: "RUB",
    url: "https://www.example.ru/",
    html: `<html lang="ru-RU"><body>
      <p>Бесплатная доставка</p>
      <p id="sign" class="price">999 ₽</p>
      <p id="word">Чехол 1 299 руб.</p>
    </body></html>`,
    badges: { "#sign": "≈ 99,90 €", "#word": "≈ 129,90 €" }
  },
  {
    name: "A Nigerian shop's N prices",
    currency: "NGN",
    rate: 0.001,
    url: "https://www.example.com.ng/",
    html: `<html lang="en-NG"><body>
      <p>Pay on delivery</p>
      <p class="price">₦ 49,900</p>
      <p id="letter">Earbuds N129,900</p>
      <p id="mask">N95 mask, pack of 5</p>
    </body></html>`,
    badges: { "#letter": "≈ 129,90 €" },
    none: ["#mask"]
  },
  {
    name: "A British shop's prices in pence",
    currency: "GBP",
    rate: 1,
    url: "https://www.example.co.uk/",
    html: `<html lang="en-GB"><body>
      <p class="price">£1.45</p>
      <p class="price">£2.10</p>
      <p id="pence">Bananas 85p each</p>
    </body></html>`,
    badges: { "#pence": "≈ 0,85 €" }
  },
  // A price block that holds several prices in blocks whose text runs together
  // ("руб.48"), as Neptun's did with denars. Planned as one, it read as 0.48.
  {
    name: "A Russian shop's price block with an instalment line",
    currency: "RUB",
    rate: 0.01,
    url: "https://www.example.ru/",
    html: `<html lang="ru-RU"><body>
      <p>Бесплатная доставка</p>
      <div class="priceSpacer" id="block"><div><div><span>Обычная цена</span></div><div id="regular"><span>29.999</span> <span><span>руб.</span></span></div></div><div><div><span>Цена по акции</span></div><div id="happy"><span>21.999</span> <span><span>руб.</span></span></div></div><div id="instalment"><span>48</span> <span>x</span> <span>платёж</span> <span>565</span> <span>руб.</span></div></div>
    </body></html>`,
    badges: { "#regular": "≈ 299,99 €", "#happy": "≈ 219,99 €", "#instalment": "≈ 5,65 €" },
    none: ["#block > ccp-conversion"]
  },
  // A shop that writes the roubles and the kopecks in two elements, as 21vek.by
  // does: the kopecks alone (",00 ₽") read as 0. A code on a model number is not a
  // price either.
  {
    name: "A Russian shop's prices split before the kopecks",
    currency: "RUB",
    rate: 0.01,
    url: "https://www.example.ru/",
    html: `<html lang="ru-RU"><body>
      <h2 id="model">Фен Philips BHD837/10</h2>
      <span class="price" itemprop="price" id="split"><span>3 499</span><span>,00 ₽</span></span>
      <p class="price">129,90 р.</p>
    </body></html>`,
    badges: { "#split": "≈ 34,99 €" },
    none: ["#model"]
  },
  // From the second audit: cents in <sup> got a badge of their own ("1389.<sup>00</sup>"
  // showed "≈ $0.00" on ozone.bg), a price with its decimals in a span got two
  // (trendyol), a price drawn in an SVG chart got one, and "1<wbr>299,99" read as 299.99.
  {
    name: "A Romanian shop's prices with their cents raised or in a span",
    currency: "RON",
    rate: 0.2,
    url: "https://www.example.ro/",
    html: `<html lang="ro-RO"><body>
      <p class="price" id="sup">89<sup>99</sup> Lei</p>
      <p class="price" id="dot">1389.<sup>00</sup> lei</p>
      <div class="prc-box" id="span">131,<span class="decimal-part">83</span> lei</div>
      <p id="wbr">1<wbr>299,99 lei</p>
      <svg width="200" height="40"><text id="chart" x="0" y="20">79,99 lei</text></svg>
    </body></html>`,
    badges: { "#sup": "≈ 18,00 €", "#dot": "≈ 277,80 €", "#span": "≈ 26,37 €", "#wbr": "≈ 260,00 €" },
    none: ["#sup sup", "#dot sup", "#span .decimal-part", "#chart"],
    count: { "#span .ccp-badge": 1, "#dot .ccp-badge": 1, "#wbr .ccp-badge": 1 }
  },
  // From the third audit: IKEA draws its prices in aria-hidden spans beside a copy
  // for screen readers, with the decimal point in a span of its own, and no IKEA
  // product price was converted. Wikipedia puts the space before "trillion" in a
  // span, so "$31.856" read as 31,856 dollars. A price before a full stop was missed.
  {
    name: "IKEA prices, a size word in the next element and prices that end a sentence",
    currency: "USD",
    rate: 1,
    url: "https://www.example.com/",
    html: `<html lang="en-US"><body>
      <p>Free delivery on large items</p>
      <span class="pipcom-price" id="ikea"><span aria-hidden="true" class="notranslate" id="shown"><span class="pipcom-price__nowrap"><span class="pipcom-price__currency">$</span><span class="pipcom-price__integer">299</span></span><span class="pipcom-price__decimal"><span class="pipcom-price__separator">.</span>99</span></span><span class="pipcom-price__sr-text" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">Price $ 299.99</span></span>
      <p id="gdp">GDP $31.856<span class="nowrap">&nbsp;</span>trillion (2025)</p>
      <p id="sentence">Tickets are $25. Parking is $10.</p>
    </body></html>`,
    badges: { "#shown": "≈ 299,99 €", "#gdp": "≈ 31.856.000.000.000,00 €" },
    none: [".pipcom-price__decimal", ".pipcom-price__sr-text"],
    count: { "#ikea .ccp-badge": 1, "#sentence .ccp-badge": 2 }
  },
  {
    name: "A Saudi shop's rial sign with its cents after a separator of their own",
    currency: "SAR",
    rate: 1,
    url: "https://www.example.sa/",
    html: `<html lang="ar-SA"><body>
      <p>توصيل مجاني</p>
      <span class="price" id="rial"><span class="cur">﷼</span><span class="int">21</span><span class="dec"><span class="sep">.</span>95</span></span>
      <p class="price">99 ر.س</p>
    </body></html>`,
    badges: { "#rial": "≈ 21,95 €" },
    none: ["#rial .int", "#rial .dec"],
    count: { "#rial .ccp-badge": 1 }
  },
  // Review 2026-12-21: kopecks after whole roubles belong to the price, but a
  // room count after a rent does not.
  {
    name: "A Russian listing's kopecks and a flat's room count",
    currency: "RUB",
    url: "https://www.example.ru/",
    html: `<html lang="ru-RU"><body>
      <p>Бесплатная доставка</p>
      <p class="price">999 ₽</p>
      <p id="kopecks">Чехол 99 руб. 90 коп.</p>
      <p id="flat">Аренда 25 000 руб. 2 к. кв.</p>
    </body></html>`,
    badges: { "#kopecks": "≈ 9,99 €", "#flat": "≈ 2.500,00 €" },
    count: { "#kopecks .ccp-badge": 1, "#flat .ccp-badge": 1 }
  },
  // A word several countries' money shares names the country written after it:
  // "dollars américains" on a Quebec page are US dollars.
  {
    name: "A Quebec page's US dollars written out",
    currency: "CAD",
    rate: 0.7,
    url: "https://www.example.ca/",
    html: `<html lang="fr-CA"><body>
      <p>Livraison gratuite</p>
      <p class="price">29,99 $</p>
      <p id="us">Abonnement 100 dollars américains</p>
      <p id="own">Frais 100 dollars</p>
    </body></html>`,
    badges: { "#us": "≈ 90,00 €", "#own": "≈ 70,00 €" }
  }
]) {
  test(`${shop.name} convert`, async ({ context, extensionWorker }) => {
    await seedExtension(extensionWorker, {
      settings: { fromCurrency: "AUTO", toCurrency: "EUR", language: "en", showPagePrompt: true },
      provider: {
        currencies: PROVIDER_CURRENCIES.some((currency) => currency.code === shop.currency)
          ? PROVIDER_CURRENCIES
          : [...PROVIDER_CURRENCIES, { code: shop.currency, name: shop.currency }],
        ratesByBase: { ...RATES_BY_BASE, [shop.currency]: { [shop.currency]: 1, EUR: shop.rate ?? 0.1 } }
      }
    });
    const page = await context.newPage();
    await page.route(shop.url, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: shop.html }));
    await page.goto(shop.url);
    await expect(page.locator(".ccp-page-prompt-rate")).toContainText(`1 ${shop.currency} =`);
    await page.locator(".ccp-page-prompt-action").click();
    for (const [selector, badge] of Object.entries(shop.badges)) {
      await expect(page.locator(`${selector} .ccp-badge`)).toHaveText(badge);
    }
    for (const selector of shop.none || []) {
      await expect(page.locator(`${selector} .ccp-badge`)).toHaveCount(0);
    }
    for (const [selector, expected] of Object.entries(shop.count || {})) {
      await expect(page.locator(selector)).toHaveCount(expected);
    }
  });
}

// Suning's homepage prices are in the HTML from the start but have no size until a
// stylesheet arrives. That changes no node, so before 2.8.3 the page was never
// looked at again and the prompt never appeared.
test("prices shown only once a slow stylesheet loads still bring up the prompt", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", toCurrency: "EUR", language: "en", showPagePrompt: true },
    provider: {
      currencies: [...PROVIDER_CURRENCIES, { code: "CNY", name: "Chinese Yuan" }],
      ratesByBase: { ...RATES_BY_BASE, CNY: { CNY: 1, EUR: 0.1 } }
    }
  });
  const url = "https://www.suning.com/";
  const page = await context.newPage();
  // A slow image keeps the page loading, so the converter first looks while the
  // page is still "interactive"; the stylesheet that shows the prices comes between.
  await page.route("https://www.suning.com/slow.png", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    await route.fulfill({ status: 404, body: "" });
  });
  await page.route("https://www.suning.com/late.css", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    await route.fulfill({ contentType: "text/css", body: ".floor { display: block !important; }" });
  });
  await page.route(url, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <html lang="zh-cn"><head><style>.floor { display: none; }</style></head><body>
      <p>苏宁易购 购物车</p>
      <div class="floor"><p class="price-box" id="split"><span class="price"><i>¥</i><em>4399.00</em></span></p></div>
      <img src="/slow.png" alt="">
      <script>
        setTimeout(() => {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = "/late.css";
          document.head.append(link);
        }, 0);
      </script>
    </body></html>
  ` }));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await expect(page.locator(".ccp-page-prompt-rate")).toContainText("1 CNY =", { timeout: 8_000 });
  await page.locator(".ccp-page-prompt-action").click();
  await expect(page.locator("#split .ccp-badge")).toHaveText("≈ 439,90 €");
});

// Guazi stops every click at document in the capture phase. Before 2.8.4 our
// buttons never heard them: "Convert prices" did nothing and said nothing.
test("the page prompt still works on a page that stops clicks at document", async ({ context, extensionWorker }) => {
  await seedExtension(extensionWorker, {
    settings: { fromCurrency: "AUTO", toCurrency: "EUR", language: "en", showPagePrompt: true },
    provider: {
      currencies: [...PROVIDER_CURRENCIES, { code: "CNY", name: "Chinese Yuan" }],
      ratesByBase: { ...RATES_BY_BASE, CNY: { CNY: 1, EUR: 0.1 } }
    }
  });
  const url = "https://www.guazi.com/";
  const page = await context.newPage();
  await page.route(url, route => route.fulfill({ contentType: "text/html; charset=utf-8", body: `
    <html lang="zh-CN"><body>
      <script>
        window.shopSaw = [];
        for (const type of ["pointerdown", "mousedown", "click"]) {
          document.addEventListener(type, (event) => {
            window.shopSaw.push(type);
            event.stopPropagation();
          }, true);
        }
      </script>
      <p>瓜子二手车 个人卖个人 这个价格们都选</p>
      <span class="car-price" id="price">省6500元</span>
    </body></html>
  ` }));
  await page.goto(url);
  await expect(page.locator(".ccp-page-prompt-rate")).toContainText("1 CNY =");
  await page.locator(".ccp-page-prompt-action").click();
  await expect(page.locator("#price .ccp-badge")).toHaveText("≈ 650,00 €");
  await expect(page.locator(".ccp-page-prompt")).toHaveAttribute("data-state", "success");
  // The shop never sees clicks on our own controls.
  expect(await page.evaluate(() => window.shopSaw)).toEqual([]);
  await page.locator(".ccp-page-prompt-action").click();
  await expect(page.locator("#price .ccp-badge")).toHaveCount(0);
});
