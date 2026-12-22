# Release version 2.10.0

Release prepared 2026-12-22.

### Added

- The offer to convert has a new button, **Never show this**, which turns it off on every website. You can undo it right away, or turn it back on under **Page options** with **Show conversion notification**.
- You can turn off the background behind converted prices, so they appear as plain colored text: **Show a background behind converted prices**, under **Converted price appearance**.

### Changed

- **Page options** is easier to read. Three switches for every website come first: **Twinprice is on** (it was called **Enable converter**), **Show conversion notification** (it was called **Show the on-page Convert button**) and **Convert all websites automatically**. Below them, one menu decides what happens on the website you are visiting: **Same as all websites**, **Convert automatically** or **Don't offer here**. Your earlier choices are kept.
- The popup no longer shows the "Choose a source currency" row. The amount converter appears once a currency is picked or found on the page.
- **Report this website** now also sends which currency Twinprice found on the page and whether you picked the source currency yourself, so problems are easier to fix. You can add the page's address by ticking **Include this page's address**. It is off unless you tick it, shows exactly what would be sent, and leaves out everything after "?" or "#". Reports are public.

### Fixed

- Colors you pick for converted prices are now saved. In Firefox on Windows, choosing a color closed the Twinprice window and the color was lost. The colors now open inside the window, with twelve ready-made ones and sliders for your own.
- If you picked a source currency yourself and the page clearly uses another one, Twinprice no longer suggests reporting the website, because the website is not the problem.
- The cards on the welcome page line up.

### Privacy

- The privacy policy changed: a website report now also contains the source-currency setting, the currency found on the page and how sure Twinprice was, and the page's path if the user ticks its box. Anything after "?" or "#" is never sent. No new permissions. One new display setting, the background option, is stored with the others.

### Tests

- New or extended tests cover the **Never show this** button and its **Undo**, the color picker and the background option, the cleaning of the page address, the fields twinprice.com accepts, the address box in the prompt, the notice and the popup, and Firefox's consent window.
- Two new tests cover the website menu in **Page options**, and one measures the welcome page's alignment.
- Pressing **Send report** in Firefox's consent window is not tested automatically, because Firefox's own permission question follows it.
- That Firefox's color window closes the popup was worked out from how Firefox behaves, not reproduced in an automated test. The new picker does not open that window.

### Validation

Project checks, all 194 unit tests (188 in 2.9.1), all 123 Chrome browser tests (117 in 2.9.1 plus 6 new), and all 6 Firefox runtime tests passed, none skipped (2026-12-22, on the build in this folder). Firefox package validation reported zero errors, warnings, and notices.

The new text was written in all fifteen languages without review by native speakers.

### Release order

Deploy the website first. The report service must know the new fields, or it ignores them, and the privacy, What's new, guide and about pages changed. Then upload `twinprice-2.10.0-chrome.zip` to the Chrome Web Store and `twinprice-2.10.0-firefox.zip` to Firefox Add-ons. Paste the store descriptions again in all fifteen languages, update Chrome's privacy answers from `store/chrome/listing.md`, and paste the privacy policy into the AMO listing, which keeps its own copy.

### Downloads

- [Chrome ZIP](twinprice-2.10.0-chrome.zip)
- [Firefox ZIP](twinprice-2.10.0-firefox.zip). The package requires Mozilla signing for permanent installation.
