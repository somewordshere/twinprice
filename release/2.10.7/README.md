# Release version 2.10.7

Release prepared 2026-12-28.

### Changed

- Pages with many prices convert faster. A page with 1,500 products took about a fifth less time than in 2.10.5 when measured on 2026-12-28.

### Fixed

- Prices in menus and tabs that open in quick steps are converted at once. In 2.10.6 some of them took a second.

### Known limits

- A website report from Firefox still carries the address Firefox gives every installed extension, which is different in every installation. Firefox adds it by itself.
- On some websites, text you typed before the page had finished starting can be lost when prices are converted at the same moment.
- The Linux shortcut that is new since 2.10.6 was checked in the package, not on a Linux computer.

### Privacy

- The privacy policy's version line changed. Its content is unchanged: no new permissions, stored data or network destinations.

### Tests

- Two new Chrome tests in `page-changes`, which fail on 2.10.6, and one changed unit test.

### Validation

Project checks, all 235 unit tests, all 231 Chrome browser tests and all 8 Firefox runtime tests passed on the 2.10.7 build, none skipped (2026-12-28). Firefox package validation reported zero errors, warnings, and notices.

The store descriptions did not change.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.7-chrome.zip` to the Chrome Web Store and `twinprice-2.10.7-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.7 includes everything in 2.10.0 to 2.10.6. Firefox Add-ons already offers 2.10.5 (checked on 2026-12-28).

### Downloads

- [Chrome ZIP](twinprice-2.10.7-chrome.zip)
- [Firefox ZIP](twinprice-2.10.7-firefox.zip). The package requires Mozilla signing for permanent installation.
