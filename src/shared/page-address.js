// The part of a page's address a website report may carry, and only when the person
// ticks its box: the path. The query and fragment are where search terms, tokens and
// account details live, so they are always dropped, and so are ";jsessionid=..." parts
// of the path. The page shows exactly this text beside the box.
(function initializePageAddress(global) {
  const MAX_PATH_LENGTH = 300;

  // Null for an address that is not a normal webpage, or too long to report.
  function pathOf(urlValue) {
    let url;
    try {
      url = new URL(urlValue);
    } catch (_error) {
      return null;
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const path = url.pathname
      .replace(/;[^/]*/g, "")
      .replace(/[^A-Za-z0-9\-._~!$&'()*+,=:@%/]/g, encodeURIComponent);
    return path.length <= MAX_PATH_LENGTH ? path : null;
  }

  global.CurrencyPageAddress = Object.freeze({ pathOf });
})(globalThis);
