# Release version 2.10.1

Release prepared 2026-12-22.

### Fixed

- Changing a setting under **Page options** no longer makes the Twinprice window lag, most noticeably when you turned **Show conversion notification** on and off a few times. The converted amount and the rate at the top no longer flash each time.
- The switch or menu you are using stays in place when a message appears above it. Before, the message pushed it away from the pointer.
- Turning on **Show conversion notification** now checks the page you are on for prices once instead of twice.
- The welcome page is balanced: every card has the same space on the left and right. Before, the step numbers pushed everything to the right. The numbers and round buttons also sit level with their text, and the button that isn't selected no longer looks like a grey dot in dark mode.

### Privacy

- The privacy policy's version line says 2.10.1. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- One new Chrome test covers the rate, the currency lists, the position of the switch and the single page check. It fails on the 2.10.0 package, at the position check.
- The welcome page's alignment test now measures the letters instead of the lines they stand on, and checks that the space on the left and right of each card's content is the same. It fails on the 2.10.0 layout.
- Speed test (2026-12-22): the real Chrome popup with the processor slowed six times, one run of each build, 2.10.0 against this code. One click on **Show conversion notification** settled in 319 ms before and 71 ms after. Ten clicks worked the rate out 20 times before and not at all after.
- How the popup looks while it is used was not measured in Firefox. The popup code is the same there.

### Validation

All 124 Chrome browser tests (123 in 2.10.0 plus 1 new) and all 6 Firefox runtime tests passed, none skipped (2026-12-22). They ran before the version number changed from 2.10.0 and before the welcome page changes, and were not repeated on the packages in this folder. After the welcome page changes, the nine Chrome tests for that page and nearby screens passed. In Firefox its layout was measured on the page opened as a file, not in the installed extension. In an earlier Chrome run, with five test jobs at once, two tests timed out; both passed when repeated and in the full run counted here. Project checks and all 194 unit tests (194 in 2.10.0) passed on the final code. Firefox package validation reported zero errors, warnings, and notices.

No text in the extension's interface or the store descriptions changed in this release.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.1-chrome.zip` to the Chrome Web Store and `twinprice-2.10.1-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.1 includes everything in 2.10.0. If 2.10.0 has not been uploaded yet, upload 2.10.1 instead and follow 2.10.0's release order for the website, the store descriptions and Chrome's privacy answers.

### Downloads

- [Chrome ZIP](twinprice-2.10.1-chrome.zip)
- [Firefox ZIP](twinprice-2.10.1-firefox.zip). The package requires Mozilla signing for permanent installation.
