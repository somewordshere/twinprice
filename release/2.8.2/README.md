# Release version 2.8.2

Release prepared 2026-12-08.

### Changed

- Twinprice now comes in fifteen languages: English, Czech, German, Spanish, French, Italian, Malay, Dutch, Polish, Brazilian Portuguese, Turkish, Ukrainian, Japanese, Korean and Simplified Chinese. Indonesian, Latin American Spanish, Romanian, Thai, Uzbek, Vietnamese and Traditional Chinese were removed from the extension.
- Browsers in Indonesian, Romanian, Thai, Uzbek or Vietnamese now get Twinprice in English. Latin American Spanish gets the Spanish of Spain, and Traditional Chinese gets Simplified Chinese. A language choice saved in Page options that is no longer offered goes back to Automatic.
- twinprice.com stays in all twenty-two languages, and the extension's links (help, the goodbye page after uninstalling, the popup's website link) still open it in the reader's own language. Website pages in the seven removed languages now quote the button names their readers see in the extension, and every page says the extension has fifteen languages.
- The store descriptions say exactly what **Report this website** sends: the site's name, why it failed, your target currency, and your Twinprice version, browser and language. They count 54 detected currencies and mention switching Twinprice off for one site. Store descriptions for the seven removed languages were deleted, and the Firefox description lists the fifteen that remain.
- Everything from 2.8.1 is included: the Chrome Web Store name "Currency Converter: See Prices in Your Currency - Twinprice".

### Privacy

- The privacy policy's version line says 2.8.2. Its content is unchanged.

### Tests

- `tests/i18n.test.js` checks the fifteen interface languages, the fallbacks for the removed ones, the website language used for links, and the quoted button names on the website-only pages.
- The language Playwright spec and the Firefox runtime test count sixteen menu entries (Automatic plus fifteen) and switch to Malay instead of Uzbek. The seven per-language Playwright tests for removed languages were deleted.

### Validation

Project checks, all 178 unit tests, all 95 Chrome browser tests, and all 6 Firefox runtime tests passed. Firefox package validation reported zero errors, warnings, and notices. Both packages contain fifteen locales and version 2.8.2. 2.8.1 had 102 Chrome browser tests; the seven removed were the per-language tests for the dropped languages.

The translations were written without review by native speakers.

### Release order

2.8.0 and 2.8.1 were not uploaded to either store; upload 2.8.2 instead, which includes both. Deploy the website first. Upload `twinprice-2.8.2-chrome.zip` to the Chrome Web Store and `twinprice-2.8.2-firefox.zip` to Firefox Add-ons, update the Chrome privacy answers from `store/chrome/listing.md` as described in the 2.8.0 notes, and paste the descriptions from `store/listings/` and `store/firefox/descriptions/`.

Then delete the store translations for Indonesian, Latin American Spanish, Romanian, Thai, Uzbek, Vietnamese and Traditional Chinese in both dashboards. On Firefox Add-ons that includes Spanish (Mexico), Spanish (Argentina) and Spanish (Chile).

The 2.8.1 name test still applies: measure Chrome Web Store impressions per day for three weeks after 2.8.2 goes live, against the 30-day baseline of 12.6 a day, and revert the name if they stay under 19 a day. Fewer listing languages may lower impressions on their own, so read the result with that in mind.

### Downloads

- [Chrome ZIP](twinprice-2.8.2-chrome.zip)
- [Firefox ZIP](twinprice-2.8.2-firefox.zip). The package requires Mozilla signing for permanent installation.
