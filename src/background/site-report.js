// "Report this website" sends the name of a site that would not convert to
// twinprice.com, which files it as a GitHub issue. Nothing is sent until the user
// presses the button. The hostname goes with it, and the page's path only if the
// person ticked its box: never the query or anything from the page.
(function initializeSiteReport(global) {
  const ENDPOINT = "https://twinprice.com/api/report";
  const CONFIDENCES = Object.freeze(["high", "medium", "low"]);
  const CURRENCY_CODE = /^[A-Z]{3}$/;
  const REASONS = Object.freeze(["no-prices", "no-currency", "failed"]);
  const FETCH_TIMEOUT_MS = 8000;
  // Firefox asks for consent before an add-on sends the sites someone visits.
  // It is optional in the manifest, so it is asked the first time, not on install.
  const FIREFOX_CONSENT = Object.freeze({ data_collection: ["browsingActivity"] });
  const CONSENT_PAGE = "popup/report.html";
  const HOSTNAME = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  // Reports become public GitHub issues, so names that only exist inside a company
  // or home network are never sent. twinprice.com refuses the same endings
  // (website/worker.js) and also any name public DNS does not know.
  const PRIVATE_ENDINGS = new Set([
    "alt", "arpa", "corp", "example", "home", "internal", "intranet", "invalid", "lan",
    "local", "localdomain", "localhost", "onion", "private", "test"
  ]);

  function createSiteReportService({
    api,
    http = global.CurrencyHttp,
    pageAccess = global.CurrencyPageAccess,
    pageAddress = global.CurrencyPageAddress,
    userAgent = global.navigator?.userAgent || ""
  }) {
    function hostnameOf(pageUrl) {
      try {
        const url = new URL(pageUrl);
        if (url.protocol !== "http:" && url.protocol !== "https:") return null;
        const hostname = url.hostname.replace(/\.$/, "").toLowerCase();
        if (!HOSTNAME.test(hostname)) return null;
        return PRIVATE_ENDINGS.has(hostname.slice(hostname.lastIndexOf(".") + 1)) ? null : hostname;
      } catch (_error) {
        return null;
      }
    }

    function browserName() {
      if (pageAccess.isFirefoxBuild()) return "firefox";
      return /\bEdg\//.test(userAgent) ? "edge" : "chrome";
    }

    async function hasConsent() {
      if (!pageAccess.isFirefoxBuild()) return true;
      try {
        return Boolean(await api.permissions.contains(FIREFOX_CONSENT));
      } catch (_error) {
        return false;
      }
    }

    function isExtensionPage(sender) {
      const base = api.runtime.getURL("");
      return typeof sender?.url === "string" && sender.url.startsWith(base);
    }

    // A web page cannot show Firefox's consent prompt, so a press on the page
    // opens a small Twinprice window that can. After one yes, reports go straight out.
    // It gets the path either way, so the box can be offered there too.
    async function openConsentWindow(site, reason, details, path, includePath, tabId) {
      const query = new URLSearchParams({ site, reason });
      if (Number.isInteger(tabId)) query.set("tab", String(tabId));
      for (const [key, value] of Object.entries(details)) if (value) query.set(key, value);
      if (path) query.set("path", path);
      if (path && includePath) query.set("include", "1");
      const url = api.runtime.getURL(`${CONSENT_PAGE}?${query.toString()}`);
      if (api.windows?.create) {
        await api.windows.create({ url, type: "popup", width: 420, height: 400 });
      } else {
        await api.tabs.create({ url });
      }
    }

    function readDetails(value) {
      const code = (candidate) => (CURRENCY_CODE.test(candidate || "") ? candidate : null);
      return {
        from: value?.from === "AUTO" ? "AUTO" : code(value?.from),
        detected: code(value?.detected),
        confidence: CONFIDENCES.includes(value?.confidence) ? value.confidence : null
      };
    }

    // Cleaned again here, whatever the page or the popup passed.
    function readPath(site, value) {
      return typeof value === "string" && value.startsWith("/")
        ? pageAddress.pathOf(`https://${site}${value}`)
        : null;
    }

    async function report(message, sender) {
      const site = hostnameOf(message?.origin || sender?.url);
      if (!site) {
        return { ok: false, error: "This page cannot be reported.", errorKey: "error.reportPage" };
      }
      const reason = REASONS.includes(message?.reason) ? message.reason : "failed";
      const details = readDetails(message?.details);
      const path = readPath(site, message?.path);
      const includePath = message?.includePath === true;

      // The popup asks for the window too (openConsent): Firefox can close a popup
      // when its own consent prompt appears, which would drop the report.
      if (!(await hasConsent())) {
        if (isExtensionPage(sender) && !message?.openConsent) {
          return {
            ok: false,
            declined: true,
            error: "The report was not sent. Firefox needs your permission to send the website name.",
            errorKey: "error.reportDeclined"
          };
        }
        await openConsentWindow(site, reason, details, path, includePath, sender?.tab?.id ?? message?.tabId);
        return { ok: false, consentWindow: true };
      }

      const body = {
        site,
        reason,
        version: api.runtime.getManifest().version,
        browser: browserName(),
        to: typeof message?.to === "string" ? message.to : null,
        language: typeof message?.language === "string" ? message.language : null,
        ...details,
        ...(path && includePath ? { page: path } : {})
      };
      let response;
      try {
        response = await http.fetchWithTimeout(ENDPOINT, FETCH_TIMEOUT_MS, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          credentials: "omit",
          referrerPolicy: "no-referrer"
        });
      } catch (_error) {
        return failure();
      }
      if (response.ok) return { ok: true, site };
      if (response.status === 429) {
        return {
          ok: false,
          error: "Too many reports in a short time. Try again in a minute.",
          errorKey: "error.reportLimited"
        };
      }
      // twinprice.com found no public address for the name, so it is not reported.
      if (response.status === 400 && (await readError(response)) === "not-public") {
        return { ok: false, error: "This page cannot be reported.", errorKey: "error.reportPage" };
      }
      return failure();
    }

    async function readError(response) {
      try {
        return (await response.json())?.error;
      } catch (_error) {
        return null;
      }
    }

    function failure() {
      return {
        ok: false,
        error: "The report could not be sent. Check your connection and try again.",
        errorKey: "error.reportFailed"
      };
    }

    return Object.freeze({ report, hasConsent, hostnameOf });
  }

  global.CurrencySiteReport = Object.freeze({
    ...createSiteReportService({ api: global.ExtensionAPI }),
    create: createSiteReportService,
    ENDPOINT,
    FIREFOX_CONSENT
  });
})(globalThis);
