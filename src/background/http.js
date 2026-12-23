(function initializeBackgroundHttp(global) {
  const DEFAULT_TIMEOUT_MS = 5000;

  // The limit covers the whole answer. fetch() settles once the headers are in, and a
  // body that then stalls would keep its reader waiting for good, so the timer runs on
  // until the body is read.
  async function fetchWithTimeout(url, timeoutMs = DEFAULT_TIMEOUT_MS, init = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(url, { ...init, signal: controller.signal });
    } catch (error) {
      clearTimeout(timer);
      throw error;
    }
    const readJson = response.json;
    if (typeof readJson !== "function") {
      clearTimeout(timer);
      return response;
    }
    // Every caller reads JSON or drops the answer, which the timer then closes.
    response.json = async () => {
      try {
        return await readJson.call(response);
      } finally {
        clearTimeout(timer);
      }
    };
    return response;
  }

  global.CurrencyHttp = Object.freeze({ DEFAULT_TIMEOUT_MS, fetchWithTimeout });
})(globalThis);
