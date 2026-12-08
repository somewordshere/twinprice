# Release version 2.8.1

Release prepared 2026-12-08.

### Changed

- The Chrome Web Store name now puts the search words first: "Currency Converter: See Prices in Your Currency - Twinprice", translated in all 22 languages. It replaces "Twinprice - Currency Converter for Every Price on a Page". Store impressions roughly halved after the September rename to a brand-first name, so this tests whether a keyword-first name brings them back.
- The Firefox Add-ons name, the store summary and everything inside the extension are unchanged from 2.8.0, so the name's effect can be read on its own. Browsers also show the new name in their list of installed extensions.

### Privacy

- The privacy policy's version line says 2.8.1. Its content is unchanged from 2.8.0.

### Tooling

- `npm run check` requires the Chrome name to end with " - Twinprice" and the Firefox name to include Twinprice.

### Validation

Project checks, all 178 unit tests, all 102 Chrome browser tests, and all 6 Firefox runtime tests passed. Firefox package validation reported zero errors, warnings, and notices. Every new name fits Chrome's 75-character limit; the longest, Uzbek, has 67.

The new names were translated without review by native speakers.

### Release order

2.8.0 was not uploaded to either store; upload 2.8.1 instead, which includes everything in 2.8.0. Deploy the website first. Upload `twinprice-2.8.1-chrome.zip` to the Chrome Web Store and `twinprice-2.8.1-firefox.zip` to Firefox Add-ons, and update the Chrome privacy answers from `store/chrome/listing.md` as described in the 2.8.0 notes.

Measure Chrome Web Store impressions per day for three weeks after the listing goes live, with no other listing change. The 30-day baseline was 12.6 a day. If they stay under 19 a day, revert the name.

### Downloads

- [Chrome ZIP](twinprice-2.8.1-chrome.zip)
- [Firefox ZIP](twinprice-2.8.1-firefox.zip). The package requires Mozilla signing for permanent installation.
