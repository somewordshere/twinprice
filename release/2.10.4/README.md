# Release version 2.10.4

Release prepared 2026-12-23.

### Fixed

- Converted prices keep up when a website changes a price by itself, for example when you pick another size or color. Before, the old price could stay on the page, even after **Restore original prices**.
- Converting prices no longer causes errors on websites that later remove those prices themselves.
- On websites that open the next page without reloading, new prices are converted, websites set to **Convert automatically** do so on every page, and the offer to convert appears even when prices load late.
- Repeated prices, such as in image carousels, change with your currency and go back to the original with the rest.
- Selecting a price with Shift in a text editor no longer moves the cursor out, so what you type next stays in the text.
- "15 000 F CFA" is read with every kind of space French websites put in it.
- Prices inside some website building blocks that were skipped before are converted.
- The number on the Twinprice button goes down when prices leave the page, and pages Chrome loads ahead of time no longer change it.
- Holding an arrow key on a color slider no longer ends in an error and a lost color.
- If your computer's clock was set back, Twinprice gets new exchange rates instead of keeping old ones.
- Your currency is no longer changed to euros when the currency list cannot be loaded.
- When you turn Twinprice on for the tabs you already have open, one tab that does not answer no longer holds up the others.
- **Undo** on a page left open while Twinprice was updated no longer says that it failed.

### Known limit

- When a website writes a price and copies it in the same instant, the copy can show the old price beside the new one.

### Privacy

- The privacy policy's version line changed. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- Eighteen new Chrome tests (`tests/e2e/page-changes.spec.js`), nineteen more unit tests, and new cases in the detector tests cover the fixes. Three existing Chrome tests no longer depend on how fast the popup draws in a background tab.

### Validation

Project checks, all 219 unit tests, all 170 Chrome browser tests and all 7 Firefox runtime tests passed on the 2.10.4 build, none skipped (2026-12-23). Firefox package validation reported zero errors, warnings, and notices. A randomized check, not part of the repository, made 360 series of random page changes on converted pages in Chrome before the version number was raised; every page went back to its original text. The fixes were not each tried in Firefox, which uses the same files. The fix for pages Chrome loads ahead of time was checked by hand and has no automatic test.

No text in the extension's interface or the store descriptions changed in this release.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.4-chrome.zip` to the Chrome Web Store and `twinprice-2.10.4-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.4 includes everything in 2.10.0 to 2.10.3. If none of them has been uploaded yet, upload 2.10.4 instead and follow 2.10.0's release order for the website, the store descriptions and Chrome's privacy answers.

### Downloads

- [Chrome ZIP](twinprice-2.10.4-chrome.zip)
- [Firefox ZIP](twinprice-2.10.4-firefox.zip). The package requires Mozilla signing for permanent installation.
