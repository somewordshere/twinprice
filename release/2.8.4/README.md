# Release version 2.8.4

Release prepared 2026-12-17.

### Fixed

- On sites that stop clicks before they reach the page's own elements, such as the used-car site Guazi, pressing **Convert prices** did nothing and showed no message. Twinprice's on-page buttons (the offer to convert, Undo, notices, the rating ask and the selection popup) now handle their clicks before the site can stop them, and the site no longer sees clicks on them.

### Privacy

- The privacy policy's version line says 2.8.4. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- Fifteen more Chinese sites were tested on 2026-12-17 with headless Chromium. 9 convert automatically, all from CNY: Fliggy, Tongcheng Travel, Secoo, Bilibili Mall, Midea, Zara China, Li-Ning, and Fang.com, which converts its per-square-metre prices. Guazi, Lianjia, Anjuke and Haier blocked the automated browser (Guazi only after the first visits, which found the bug above). Autohome's car prices carry no currency sign. PConline and Taoche did not load. The full table is in `CHANGELOG.md`.
- The 34 Chinese URLs from 2.8.3 were tested again with the fixed build: 19 convert automatically, 7 blocked the automated browser and 6 showed no prices, as in 2.8.3. Suning and Huawei Vmall first converted only through the toolbar command; on two reruns Suning converted automatically both times and Vmall once automatically and once only through the toolbar command. IKEA China timed out this time (it showed no prices before).
- `tests/e2e/bug-regressions.spec.js`: the offer to convert converts and undoes on a page that stops clicks at `document`, and the page sees none of those clicks. The test fails without the fix.
- `scripts/run-live-sites.js` reports redirects to forbidden, anti-bot and captcha pages as blocked.

### Validation

Project checks, all 178 unit tests, all 104 Chrome browser tests (103 in 2.8.3 plus 1 new), and all 6 Firefox runtime tests passed. Firefox package validation reported zero errors, warnings, and notices.

No user-facing text in the extension changed in this release.

### Release order

2.8.4 includes everything in 2.8.3; if 2.8.3 has not been uploaded to the stores yet, upload 2.8.4 instead. Deploy the website first. Then upload `twinprice-2.8.4-chrome.zip` to the Chrome Web Store and `twinprice-2.8.4-firefox.zip` to Firefox Add-ons. The store descriptions are unchanged.

### Downloads

- [Chrome ZIP](twinprice-2.8.4-chrome.zip)
- [Firefox ZIP](twinprice-2.8.4-firefox.zip). The package requires Mozilla signing for permanent installation.
