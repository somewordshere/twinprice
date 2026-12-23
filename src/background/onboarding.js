(function initializeOnboarding(global) {
  const ONBOARDING_PAGE = "onboarding/onboarding.html";
  const TAB_ANSWER_TIMEOUT_MS = 5000;
  const TABS_AT_ONCE = 10;

  function createOnboardingService({
    api,
    contentScriptResources = global.CurrencyContentScriptResources,
    i18n = global.CurrencyI18n,
    messages = global.CurrencyMessages,
    pageAccess = global.CurrencyPageAccess,
    tabTimeoutMs = TAB_ANSWER_TIMEOUT_MS
  }) {
    const ensureContentScripts = contentScriptResources.createInjector({ api, messages });

    // Only a genuine first install earns a tab. An update or a browser restart
    // reuses the same onInstalled hook and must stay silent.
    async function openOnInstall(details) {
      if (details?.reason !== "install") return { ok: true, opened: false };
      await api.tabs.create({ url: api.runtime.getURL(ONBOARDING_PAGE) });
      return { ok: true, opened: true };
    }

    // Uninstalling opens a plain thank-you page with ways to say what went wrong,
    // in the language the popup uses. English sits at the website's root and every
    // other language in its own folder. The language is all the address carries:
    // nothing else about the user or their browsing.
    function uninstallPage(languagePreference) {
      return i18n.websiteUrl(i18n.websiteLanguage(languagePreference), "goodbye/");
    }

    async function setUninstallPage(languagePreference) {
      await api.runtime.setUninstallURL(uninstallPage(languagePreference));
      return { ok: true };
    }

    // Declared content scripts only reach documents loaded after the install, so
    // every tab already open is inert until it reloads. That is why a new user
    // watches the extension do nothing on the very page they installed it for.
    async function activateOpenTabs() {
      let tabs;
      try {
        if (!await api.permissions.contains({ origins: ["http://*/*", "https://*/*"] })) {
          return {
            ok: false,
            error: "Allow site access using Activate my open tabs, then try again.",
            errorKey: "onboarding.tabsNeedAccess"
          };
        }
        tabs = await api.tabs.query({});
      } catch (error) {
        return { ok: false, error: errorMessage(error) };
      }

      let activated = 0;
      let skipped = 0;
      const waiting = [];
      for (const tab of tabs) {
        if (tab.url?.startsWith(api.runtime.getURL(""))) continue;
        if (!tab?.id || pageAccess.unsupportedPageMessage(tab.url)) skipped += 1;
        // Put to sleep to save memory: it loads again, with the converter, when opened.
        else if (tab.discarded) activated += 1;
        else waiting.push(tab.id);
      }
      // Several at once, each for a few seconds at most: a tab that is stuck, or still
      // loading, never answers, and one of those kept all tabs after it waiting.
      const activateNext = async () => {
        while (waiting.length) {
          try {
            await withinTime(ensureContentScripts(waiting.shift()));
            activated += 1;
          } catch (_error) {
            // A tab that refuses injection is not worth failing the whole sweep for.
            skipped += 1;
          }
        }
      };
      await Promise.all(Array.from({ length: TABS_AT_ONCE }, activateNext));
      return { ok: true, activated, skipped };
    }

    function withinTime(task) {
      let timer;
      const limit = new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error("The tab did not answer.")), tabTimeoutMs);
      });
      return Promise.race([task, limit]).finally(() => clearTimeout(timer));
    }

    return Object.freeze({
      ONBOARDING_PAGE,
      uninstallPage,
      openOnInstall,
      setUninstallPage,
      activateOpenTabs
    });
  }

  function errorMessage(error) {
    return error instanceof Error && error.message
      ? error.message
      : String(error || "Unknown browser error");
  }

  global.CurrencyOnboardingService = Object.freeze({
    ...createOnboardingService({ api: global.ExtensionAPI }),
    create: createOnboardingService
  });
})(globalThis);
