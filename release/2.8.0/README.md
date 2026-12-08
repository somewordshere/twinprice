# Release version 2.8.0

Release prepared 2026-12-08.

### Added

- After the on-page prompt converts a page, it offers "Always convert on this site". One press saves the site the same way as the popup's "Convert this site automatically", so later visits convert without asking. The offer is not shown on a site that is already saved or while "Convert all websites automatically" is on.
- "Not on this site": the untouched on-page prompt has a small button that stops Twinprice offering on that site, including in "Convert all websites automatically" mode. A toast confirms it with **Undo**. The popup's Page options has a matching "Don't offer on this site" box. Converting from the popup, the context menu or the keyboard shortcut still works there.
- The welcome page has a third step, "How should Twinprice work?", with "Ask me on each site" (the default) and "Convert every site automatically". The automatic choice asks for access to every website inside the click; if access is refused it stays on "Ask me" and says why.
- The rating ask on web pages now asks "Is Twinprice working well for you?" with "Yes, rate it" (opens the store) and "Not really". "Not really" ends the ask for good and offers "Report this website" and "Get help", which opens the questions and answers on twinprice.com in the page's language. The popup's rating line is unchanged and still shows to everyone.
- The popup footer shows how many prices Twinprice has converted and since when ("1,234 prices converted since Nov 2, 2026"), counted only on this device. Each page counts once, with the prices its first conversion found.
- Chilean peso (CLP), Colombian peso (COP) and Peruvian sol (PEN) prices are detected, from the shop's data, its country domain (.cl, .com.co, .pe) or its language region. New users in these three countries get their own currency as the default target. 54 currencies are now detected; before, 51 were.
- Website: the goodbye page that opens after uninstalling asks "What went wrong?" with one-press reasons instead of links that needed a GitHub account, including "I had to press Convert on every page". A press sends only the reason, the browser family and the page language to `POST /api/feedback`, which adds a comment to that reason's GitHub issue (label `uninstall-feedback`).

### Fixed

- Prices written with "kr." before the amount ("kr. 1.299,00", "kr.99") convert on pages in Danish kroner, Norwegian kroner or Swedish kronor. "kr.99" was read as 0.99.
- The second price of a range such as "$99 - $149" no longer converts as a negative amount.

### Privacy

- The privacy policy (version 2.8.0) lists two new locally stored items: the origins marked **Not on this site**, and the prices-converted total with the date counting began. Neither is ever transmitted.
- It describes the goodbye page's reason buttons: only the pressed reason, browser family and page language are sent, and the IP address is used only for the per-minute rate limit.
- The Chrome Web Store privacy answers in `store/chrome/listing.md` mention both stored items.

### Tests

- Unit tests: quiet-site storage, undo, concurrency and reconciliation in `tests/service-worker.test.js`; 8 goodbye-feedback worker tests; 5 usage-count tests; a help-page test for the rating ask; detector tests for Chilean, Colombian and Peruvian shops, "kr." prices and price ranges.
- Chrome tests: 5 for "Always convert on this site" and "Not on this site"; 2 for the welcome page's new step; 1 for "Not really" on the rating ask; 1 for the popup's prices-converted line; shop tests for the three new currencies and "kr." prices. Existing rating-ask and welcome-page tests (Chrome and Firefox) expect the new wording.

### Validation

Project checks, all 178 unit tests, all 102 Chrome browser tests, and all 6 Firefox runtime tests passed. Firefox package validation reported zero errors, warnings, and notices. The website syntax and localization checks passed (336 units translated, none missing, in every language).

All new user-facing text is in all twenty-two languages. The translations were written without review by native speakers.

### Release order

Deploy the website before uploading these packages, so the goodbye page's reason buttons, the release notes and the policy version are live. The `uninstall-feedback` label exists on GitHub. Upload `twinprice-2.8.0-chrome.zip` to the Chrome Web Store and `twinprice-2.8.0-firefox.zip` to Firefox Add-ons, and update the Chrome privacy answers from `store/chrome/listing.md`.

### Downloads

- [Chrome ZIP](twinprice-2.8.0-chrome.zip)
- [Firefox ZIP](twinprice-2.8.0-firefox.zip). The package requires Mozilla signing for permanent installation.
