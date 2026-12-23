# Release version 2.10.3

Release prepared 2026-12-23.

### Fixed

- A price range such as "$80-120" keeps both converted prices. Before, the second one went missing when the page was converted again, when you changed your currency or when the exchange rates were updated.
- Ranges written without spaces are read correctly. "10€-20€" no longer shows a negative price, and "$50K-$70K", "10 zł-20 zł" and "₹50 L-₹1 Cr" show both prices at their full size.
- Amounts below one with three decimals are right: 0.125 was converted as 125, in the Twinprice window and in some ranges on websites.
- "$5 million" and "$5 trillion" read correctly on websites that style the word separately. Before, **Converted only** could show "4.500.000 € million".
- "$49.99 CAD" is no longer converted as US dollars when you chose US dollars as the source currency, and "12 €50" on French websites is 12.50 euros.
- A tab you left open converts with the newest exchange rate, not the one from when you opened it.
- The number on the Twinprice button counts prices that load while you scroll.
- **Convert selected currency** in the right-click menu works in embedded frames and text fields.
- Code examples with colored text are no longer converted.
- **Undo** after **Not on this site** keeps working if you changed your currency in between.
- In a browser set to Turkish, prices written in capitals are read correctly, and searching the currency list finds currencies such as INR. The search also ignores accents.
- Twinprice no longer waits endlessly when the exchange rate service stops answering halfway.

### Privacy

- The privacy policy's version line changed. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- Nine new Chrome tests (`tests/e2e/conversion-regressions.spec.js`), four new unit tests, and new cases in the detector and service worker tests cover the fixes.

### Validation

The full test suites were not run for this release; only the parts related to the fixes were (2026-12-23). Project checks, 79 unit tests (detector, number parser, conversion registry, rates, service worker and translations), 90 Chrome browser tests (the four conversion and selection files, the bug regressions, and the 16 general tests on rates, lists, selection and restoring) and all 7 Firefox runtime tests passed, none skipped. The Chrome tests ran before the version number was raised; the extension's code has not changed since. Firefox package validation reported zero errors, warnings, and notices. The fixes were not each tried in Firefox, which uses the same files.

No text in the extension's interface or the store descriptions changed in this release.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.3-chrome.zip` to the Chrome Web Store and `twinprice-2.10.3-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.3 includes everything in 2.10.0, 2.10.1 and 2.10.2. If none of them has been uploaded yet, upload 2.10.3 instead and follow 2.10.0's release order for the website, the store descriptions and Chrome's privacy answers.

### Downloads

- [Chrome ZIP](twinprice-2.10.3-chrome.zip)
- [Firefox ZIP](twinprice-2.10.3-firefox.zip). The package requires Mozilla signing for permanent installation.
