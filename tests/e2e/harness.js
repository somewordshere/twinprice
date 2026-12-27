const { expect } = require("@playwright/test");
const {
  createSeededExtensionState,
  PROVIDER_CURRENCIES,
  RATES_BY_BASE,
  RATE_DATE
} = require("../helpers/extension-state");

const DEFAULT_SHOP_URL = "https://api.frankfurter.dev/test-shop";

// Playwright cannot route requests made from an extension service worker, so the
// provider is stubbed inside the worker itself. Without this the suite races the
// live Frankfurter API: any code path that asks for rates overwrites the seeded
// cache with real market rates and the expected conversions drift.
async function stubRateProvider(extensionWorker, {
  currencies = PROVIDER_CURRENCIES,
  ratesByBase = RATES_BY_BASE,
  rateDate = RATE_DATE
} = {}) {
  await extensionWorker.evaluate(({ currencies, ratesByBase, rateDate }) => {
    if (globalThis.__ccpProviderStubbed) return;
    globalThis.__ccpProviderStubbed = true;
    const realFetch = globalThis.fetch.bind(globalThis);
    const json = (body) => new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" }
    });

    globalThis.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input?.url || "";
      if (url.includes("api.frankfurter.dev/v2/currencies")) {
        return json(currencies.map((currency) => ({
          iso_code: currency.code,
          name: currency.name,
          symbol: currency.symbol,
          start_date: currency.startDate,
          end_date: currency.endDate
        })));
      }
      if (url.includes("api.frankfurter.dev/v2/rates")) {
        const params = new URL(url).searchParams;
        const base = params.get("base");
        const rates = ratesByBase[base];
        if (!rates) {
          return new Response(JSON.stringify({ message: `No rates for ${base}.` }), { status: 404 });
        }
        // A from/to pair makes this the time-series request, which answers with a
        // flat array of points rather than a single rates object.
        if (params.has("from") && params.has("to")) {
          const quote = (params.get("quotes") || "").split(",")[0];
          const rate = rates[quote];
          if (!Number.isFinite(rate)) return json([]);
          // Five consecutive days ending on the rate date.
          const dayMs = 24 * 60 * 60 * 1000;
          const days = [4, 3, 2, 1, 0].map((back) => (
            new Date(Date.parse(rateDate) - (back * dayMs)).toISOString().slice(0, 10)
          ));
          return json(days
            .map((date, index) => ({
              date,
              base,
              quote,
              rate: Number((rate * (1 + ((index - 2) * 0.004))).toFixed(6))
            })));
        }
        const quoted = Object.fromEntries(
          Object.entries(rates).filter(([code]) => code !== base)
        );
        return json({ base, date: rateDate, rates: quoted });
      }
      // "Report this website" must never reach the live endpoint from a test. Each
      // report is kept for the test to read; __ccpReportStatus fakes a failure.
      if (url.startsWith("https://twinprice.com/api/")) {
        globalThis.__ccpReports = globalThis.__ccpReports || [];
        globalThis.__ccpReports.push(JSON.parse(init?.body || "null"));
        const status = globalThis.__ccpReportStatus || 200;
        return new Response(JSON.stringify({ ok: status === 200 }), {
          status,
          headers: { "content-type": "application/json" }
        });
      }
      return realFetch(input, init);
    };
  }, {
    currencies: currencies.map((currency) => ({ ...currency })),
    ratesByBase: JSON.parse(JSON.stringify(ratesByBase)),
    rateDate
  });
}

async function seedExtension(extensionWorker, options = {}) {
  // Installation loads the currency catalog. Stub its provider before waiting
  // for initialization so a live network retry cannot delay the test fixture.
  await stubRateProvider(extensionWorker, options.provider);
  await expect.poll(async () => extensionWorker.evaluate(async () => (
    // Installation ends by tidying the saved websites, the quiet ones last. Seeding
    // before that would have the tidying overwrite what a test saved.
    typeof (await chrome.storage.sync.get("enabled")).enabled === "boolean" &&
    Boolean((await chrome.storage.local.get("quietSites")).quietSites)
  )), {
    message: "extension installation to initialize sync storage",
    timeout: 15_000
  }).toBe(true);

  const state = createSeededExtensionState({
    ...options,
    ...(options.provider || {}),
    settings: {
      showPagePrompt: false,
      ...(options.settings || {})
    }
  });
  await extensionWorker.evaluate(async ({ sync, local }) => {
    await chrome.storage.sync.set(sync);
    await chrome.storage.local.set(local);
  }, state);
}

// The text of an element as a visitor reads it, converted amounts included. They are in
// shadow roots, so the website's own textContent and innerText do not have them.
async function readShown(locator) {
  return locator.evaluate((element) => {
    const read = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.data;
      if (node.nodeType !== Node.ELEMENT_NODE || !node.checkVisibility()) return "";
      return [...(node.shadowRoot || node).childNodes].map(read).join("");
    };
    return read(element).replace(/\s+/g, " ").trim();
  });
}

async function runPageCommand(extensionWorker, type, url = DEFAULT_SHOP_URL) {
  return extensionWorker.evaluate(async ({ url, type }) => {
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find((candidate) => candidate.url === url);
    if (!tab?.id) throw new Error(`Could not find test page tab: ${url}`);
    await CurrencyPageActions.ensureContentScripts(tab.id);
    return chrome.tabs.sendMessage(tab.id, { type });
  }, { url, type });
}

async function openPopupForPage(context, extensionId, activePage) {
  // chrome.action.openPopup() creates a real POPUP runtime context in headless Chromium,
  // but Playwright does not expose that context as a Page. Loading the same extension
  // document in a background tab while the shop stays active exercises the popup code
  // against the real target tab and keeps its DOM inspectable.
  const popup = await context.newPage();
  await activePage.bringToFront();
  await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
  await expect(popup.getByRole("heading", { name: "twinprice.com" })).toBeVisible();
  return popup;
}

// The browser draws a background tab about once a second, so an opening animation the
// popup shows for a fifth of a second is still moving things long after.
async function waitForAnimations(page) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
}

async function evaluateRealActionPopup(context, extensionWorker, activePage, expression) {
  await activePage.bringToFront();
  await extensionWorker.evaluate(() => chrome.action.openPopup());

  const popupUrl = new URL("/popup/popup.html", extensionWorker.url()).href;
  const cdp = await context.newCDPSession(activePage);
  let popupTarget;

  try {
    await expect.poll(async () => {
      const { targetInfos } = await cdp.send("Target.getTargets");
      popupTarget = targetInfos.find((target) => target.url === popupUrl);
      return Boolean(popupTarget);
    }).toBe(true);

    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId: popupTarget.targetId,
      flatten: false
    });
    const commandId = 1;
    const response = new Promise((resolve, reject) => {
      const receive = ({ sessionId: source, message }) => {
        if (source !== sessionId) return;
        const payload = JSON.parse(message);
        if (payload.id !== commandId) return;
        cdp.off("Target.receivedMessageFromTarget", receive);
        if (payload.error) reject(new Error(payload.error.message));
        else resolve(payload);
      };
      cdp.on("Target.receivedMessageFromTarget", receive);
    });

    await cdp.send("Target.sendMessageToTarget", {
      sessionId,
      message: JSON.stringify({
        id: commandId,
        method: "Runtime.evaluate",
        params: { expression, awaitPromise: true, returnByValue: true }
      })
    });

    const payload = await response;
    await cdp.send("Target.detachFromTarget", { sessionId });
    return payload.result.result.value;
  } finally {
    await cdp.detach();
  }
}

async function runContentUiScenario(extensionWorker, scenario, url = DEFAULT_SHOP_URL) {
  const { sync: settings } = createSeededExtensionState({
    settings: { fromCurrency: "USD", showPagePrompt: false }
  });

  return extensionWorker.evaluate(async ({ scenario, url, settings }) => {
    const tabs = await chrome.tabs.query({});
    const tab = tabs.find((candidate) => candidate.url === url);
    if (!tab?.id) throw new Error(`Could not find test page tab: ${url}`);
    const [execution] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: "ISOLATED",
      args: [scenario, settings],
      func: async (scenarioName, scenarioSettings) => {
        const ui = globalThis.CurrencyPageUi;
        if (!ui) return { ok: false, error: "CurrencyPageUi is not loaded." };

        if (scenarioName === "complete-selection-success") {
          if (typeof globalThis.__ccpCompleteSelectionConversion !== "function") {
            return { ok: false, error: "No selection conversion is waiting to complete." };
          }
          globalThis.__ccpCompleteSelectionConversion();
        } else if (scenarioName === "selection-success") {
          ui.configure({
            settings: scenarioSettings,
            runConversion: async () => ({ ok: true }),
            clearConversion: async () => ({ ok: true }),
            convertSelection: () => new Promise((resolve) => {
              globalThis.__ccpCompleteSelectionConversion = () => {
                delete globalThis.__ccpCompleteSelectionConversion;
                resolve({ ok: true, sourceCurrency: "USD", converted: "EUR 90.00" });
              };
            })
          });
        } else if (scenarioName === "rejected-actions") {
          ui.configure({
            settings: scenarioSettings,
            runConversion: async () => {
              throw new Error("Conversion callback rejected");
            },
            clearConversion: async () => {
              throw new Error("Restore callback rejected");
            },
            convertSelection: async () => {
              throw new Error("Selection callback rejected");
            }
          });
          ui.showPageConvertPrompt();
        } else if (scenarioName === "undo-rejection") {
          ui.configure({
            settings: scenarioSettings,
            runConversion: async () => ({
              ok: true,
              count: 1,
              detectedCurrency: "USD"
            }),
            clearConversion: async () => {
              throw new Error("Restore callback rejected");
            },
            convertSelection: async () => {
              throw new Error("Selection callback rejected");
            }
          });
        } else if (scenarioName === "toast-rejection") {
          ui.showToast("Converted 1 price.", {
            actionLabel: "Undo",
            onAction: async () => {
              throw new Error("Toast callback rejected");
            }
          });
        } else {
          return { ok: false, error: `Unknown scenario: ${scenarioName}` };
        }
        return { ok: true };
      }
    });
    return execution?.result;
  }, { scenario, url, settings });
}

// Language, theme and price display are custom dropdowns: open the one with this
// label and click the choice, the way a person would.
async function chooseSetting(popup, label, value) {
  const menu = popup.getByRole("combobox", { name: label, exact: true });
  await menu.click();
  await popup.locator(`[role='listbox']:visible [role='option'][data-value='${value}']`).click();
}

module.exports = {
  DEFAULT_SHOP_URL,
  chooseSetting,
  evaluateRealActionPopup,
  openPopupForPage,
  readShown,
  runContentUiScenario,
  runPageCommand,
  seedExtension,
  stubRateProvider,
  waitForAnimations
};
