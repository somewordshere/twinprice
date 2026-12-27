(function initializeUsageStats(global) {
  const STORAGE_KEY = "usageStats";
  // A page counts once, with the prices its first conversion found, however often
  // it is converted again. The cap keeps a damaged or runaway count readable.
  const MAX_PRICES = 1000000;
  const MAX_PRICES_PER_PAGE = 5000;

  function createUsageStatsService({ api, now = () => new Date() }) {
    // Two tabs can report at the same moment; chaining the writes keeps one from
    // overwriting the other's count.
    let pendingWrite = Promise.resolve();

    // The day where the person is, as the popup shows it.
    function today() {
      const date = now();
      return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
        .map((part) => String(part).padStart(2, "0")).join("-");
    }

    async function read() {
      const stored = (await api.storage.local.get(STORAGE_KEY))?.[STORAGE_KEY];
      const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
      return {
        prices: Math.min(count(stored?.prices), MAX_PRICES),
        pages: count(stored?.pages),
        since: typeof stored?.since === "string" && /^\d{4}-\d{2}-\d{2}$/.test(stored.since)
          ? stored.since
          : null
      };
    }

    // Kept on this device only; it is never sent anywhere.
    function record(priceCount) {
      const added = Number.isInteger(priceCount) && priceCount > 0
        ? Math.min(priceCount, MAX_PRICES_PER_PAGE)
        : 1;
      const next = pendingWrite.then(async () => {
        const state = await read();
        const updated = {
          prices: Math.min(state.prices + added, MAX_PRICES),
          pages: state.pages + 1,
          since: state.since || today()
        };
        await api.storage.local.set({ [STORAGE_KEY]: updated });
        return { ok: true };
      });
      pendingWrite = next.catch(() => {});
      return next;
    }

    async function getStats() {
      return { ok: true, ...(await read()) };
    }

    return Object.freeze({ record, getStats });
  }

  global.CurrencyUsageStats = Object.freeze({
    ...createUsageStatsService({ api: global.ExtensionAPI }),
    create: createUsageStatsService,
    STORAGE_KEY
  });
})(globalThis);
