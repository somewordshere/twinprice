# Release version 2.9.1

Release prepared 2026-12-21.

### Changed

- Twinprice is faster and lighter on your browser. On pages that keep changing, such as shops with sliding banners or endless scrolling, it now uses about 45% less processing time: 1.1 seconds instead of 2.0 over 8 seconds of activity in our tests. A page with 6,000 prices converts 11% faster and a saved Amazon page 13% faster. Other shop pages we tested convert about as fast as before. Every price converts exactly as it did in 2.9.0.
- Under the hood, Twinprice now remembers a page's currency for a few seconds while the page changes, instead of reading the whole page again after every change. It also remembers text it has already read, prepares number formats and price tooltips once instead of for every price, and no longer reads the same text twice while scanning, so on very long pages more prices are reached in each pass.

### Fixed

- Money named together with its country now converts in that country's currency: "100 دينار كويتي" is Kuwaiti dinars on an Algerian page, "100 pesos argentinos" is Argentine pesos on a Chilean page, "100 dollars américains" is US dollars on a Quebec page, and "100元人民幣" is Chinese yuan on a Taiwanese page.
- "RD $ 125" with a space now converts as Dominican pesos. Before, it was read in the page's own dollar or peso, up to about 60 times its value.
- On West and Central African pages, "CFA 2" (a football division), "Level 2 CFA" (a finance exam) and exchange rates such as "1 CFA = 0,0015 €" are no longer converted as francs.

### Privacy

- The privacy policy's version line says 2.9.1. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- A review of the currencies added in 2.9.0 (2026-12-21) ran about 150 price strings through the detector on Algerian, Iraqi, Dominican and CFA-franc pages. None of the 219 readings in the 2026-12-17 audit sweeps changed. Every reading that changed among about 400 review strings is one of this release's fixes. Details are in `CHANGELOG.md`.
- `tests/detector.test.js`: each fix above, beside the prices that must still convert.
- `tests/e2e/bug-regressions.spec.js`: a Quebec page converts "100 dollars américains" as US dollars beside "100 dollars" in Canadian dollars.
- Speed test (2026-12-21), the real extension in headless Chromium, main-thread time, median of 9 runs, 2.9.0 against this build:
  - Converted page that keeps changing, 8 seconds: 1,989 ms before, 1,100 ms after (the page alone uses 165 ms).
  - 6,000 prices: 3,075 ms before, 2,732 ms after.
  - Saved amazon.com page: 386 ms before, 334 ms after.
  - Saved digitec.ch page: 487 ms before, 477 ms after.
  - Every badge text was identical before and after on all eight test pages.

### Validation

Project checks, all 188 unit tests (188 in 2.9.0), all 117 Chrome browser tests (115 in 2.9.0 plus 2 new), and all 6 Firefox runtime tests passed, none skipped (2026-12-21, on the build in this folder). Firefox package validation reported zero errors, warnings, and notices.

No text in the extension's interface or the store descriptions changed in this release.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.9.1-chrome.zip` to the Chrome Web Store and `twinprice-2.9.1-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.9.1 includes everything in 2.9.0. If 2.9.0 has not been uploaded yet, upload 2.9.1 instead, and paste the store descriptions from 2.9.0's release order.

### Downloads

- [Chrome ZIP](twinprice-2.9.1-chrome.zip)
- [Firefox ZIP](twinprice-2.9.1-firefox.zip). The package requires Mozilla signing for permanent installation.
