# Release version 2.10.2

Release prepared 2026-12-23.

### Fixed

- The switches under **Page options** work wherever you click them. Before, a click on the white circle of a switch that was on did nothing, so it seemed to lag or ignore you.
- Prices you put back with **Restore original prices** stay that way when you change a setting such as the badge shape. A conversion notification you closed stays closed too.
- Turning off **Convert all websites automatically** always puts the prices back, even right after another change or when the exchange rates were slow to load.
- **Don't offer here** now also puts back prices that were converted automatically and stops converting new ones. Prices you converted yourself stay.
- **Undo** after **Not on this site** turns the website's automatic conversion back on if it was on before. In Firefox, the notice after **Never show this** keeps its **Undo** button.
- Changing a website from **Convert automatically** to another choice no longer changes the source currency for every other website.
- The Twinprice window keeps up with the page: **Restore original prices** appears and leaves as prices are converted or restored, and the amount converter works on pages that converted by themselves.
- While Twinprice is paused, the website menu says so. Changing a setting on a page that cannot be converted no longer shows an error.
- **Report this website** is offered again after an unexpected error, leaves when you choose another currency, and can be sent a second time to add the page's address.
- The Twinprice window no longer scrolls past its end into empty space, and in Chrome the website menu stays in place while your choice is saved.

### Privacy

- The privacy policy's version line and date changed. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- One new Chrome test clicks the three switches with a real mouse, on the circle and at both ends. It fails on the code from before the fix.
- The other fixes add eighteen Chrome tests, one Firefox test and two unit tests, and make two Chrome tests longer.

### Validation

Project checks, all 196 unit tests (194 in 2.10.1), all 143 Chrome browser tests (124 in 2.10.1) and all 7 Firefox runtime tests (6 in 2.10.1) passed on the final 2.10.2 code, none skipped (2026-12-23). The Chrome tests ran in six parts at the same time. Firefox package validation reported zero errors, warnings, and notices. The new switch test runs in Chrome only; the switch was not clicked with a real mouse in Firefox, where the popup uses the same file.

No text in the extension's interface or the store descriptions changed in this release.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.2-chrome.zip` to the Chrome Web Store and `twinprice-2.10.2-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.2 includes everything in 2.10.0 and 2.10.1. If neither has been uploaded yet, upload 2.10.2 instead and follow 2.10.0's release order for the website, the store descriptions and Chrome's privacy answers.

### Downloads

- [Chrome ZIP](twinprice-2.10.2-chrome.zip)
- [Firefox ZIP](twinprice-2.10.2-firefox.zip). The package requires Mozilla signing for permanent installation.
