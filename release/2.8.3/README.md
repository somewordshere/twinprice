# Release version 2.8.3

Release prepared 2026-12-16.

### Fixed

- Prices on Chinese shopping sites now convert. On Pinduoduo, 1688, Suning, Dangdang, Huawei Vmall and NetEase Yanxuan, Twinprice could not tell whether "¥" meant Chinese yuan or Japanese yen, so it didn't offer to convert. It now recognizes these shops (and Taobao, Tmall, JD, Vipshop, Xianyu, Dewu and SMZDM, subdomains included), pages marked as Simplified Chinese (`zh-Hans`), and pages whose text is in Simplified Chinese. Pages in Traditional Chinese and in Japanese are not read as yuan.
- Prices written with 元, such as "9.9元", now convert on pages already read as yuan. Taiwanese shops also write 元, so it never decides a page's currency on its own. Prices written right next to other words, such as "现价¥4299", "¥99起" and "立减5元", convert too. "¥1.5万" is never read as ¥1.5.
- On pages that take a long time to load, the offer to convert now appears once the page has finished loading. Suning's homepage prices only became visible after the first check and were never looked at again.
- A cart counter (an element named for a quantity or cart count) is no longer converted as a price.

### Privacy

- The privacy policy's version line says 2.8.3. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- Fifteen Chinese shops (19 URLs) were added to `tests/live-sites.json` and tested on 2026-12-16 with headless Chromium. 11 URLs convert automatically with 2.8.3, against 4 with 2.8.2: Taobao, Tmall, Pinduoduo, 1688, Suning, Suning list, Dangdang, Huawei Vmall, NetEase Yanxuan, Gome and SMZDM. JD.com, Vipshop and Dewu showed no prices on their homepages, and the Taobao search page loaded no results. JD search, Dangdang search, Xianyu and Xiaomi Mall blocked the automated browser. Those were not tested further, and no logins or verification checks were attempted. The full table is in `CHANGELOG.md`.
- `scripts/run-live-sites.js` now waits for the on-page offer and presses it as soon as it appears. It used to look once after 4 seconds, which missed the offer on most Chinese shops. It also tries the popup's Convert with the expected currency, and it reports login, risk-check and HTTP 405 pages as blocked.
- `tests/detector.test.js`: six page-detection cases from the sweep, including a Japanese page and a Traditional-Chinese page that must not be read as yuan.
- `tests/e2e/bug-regressions.spec.js`: six new tests. The prompt converts yuan on trimmed copies of Suning, Huawei Vmall, NetEase Yanxuan and 1688. A Japanese page without `lang` gets no prompt. Prices that only appear once a slow stylesheet loads still bring up the prompt; that test fails without the fix.

### Validation

Project checks, all 178 unit tests, all 101 Chrome browser tests (95 in 2.8.2 plus 6 new), and all 6 Firefox runtime tests passed. Firefox package validation reported zero errors, warnings, and notices.

No user-facing text in the extension changed in this release.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.8.3-chrome.zip` to the Chrome Web Store and `twinprice-2.8.3-firefox.zip` to Firefox Add-ons. The store descriptions are unchanged.

### Downloads

- [Chrome ZIP](twinprice-2.8.3-chrome.zip)
- [Firefox ZIP](twinprice-2.8.3-firefox.zip). The package requires Mozilla signing for permanent installation.
