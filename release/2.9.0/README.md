# Release version 2.9.0

Release prepared 2026-12-18.

### Added

- Twinprice now recognizes prices in 60 currencies on web pages, up from 54. The new ones are the Russian ruble, the West and Central African CFA francs, the Algerian and Iraqi dinars and the Dominican peso. If your browser is set to Russia, Senegal, Cameroon, Algeria, Iraq or the Dominican Republic, a new install starts with that country's currency.
- Many more ways of writing prices now convert, such as Indian and Pakistani "Rs.", Vietnamese "đ", Thai "บาท", Egyptian "LE", Kenyan "Kshs", Israeli "NIS", Saudi Arabia's new riyal sign, eBay's "US $" and "C $", and prices written with Hindi, Bengali, Thai and other scripts' own digits.
- Amounts with a size word convert at their full size: "$1.5 million", "₹ 6.49 Lakh", "R$ 15 mil", "€ 1,5 Mio.", "$50K", "Rp150rb", "1万5千円" and "3억 5천만원". Before, "$1.5 million" converted as $1.50.
- Price ranges convert at both ends: "¥99-199", "99-149 kr", "₹ 6.49 - 9.64 Lakh", "$110 to $170 million" and "$45-60/hr".
- On a shop whose currency Twinprice knows, prices written without a currency sign convert too: Swedish "1 390:-", "2 990,-", Thai "1,290.-", Swiss "29.-", British "85p" and American "99¢". French "2€99" converts on any page.
- Also newly converted: prices at the end of a sentence ("It costs $71,000."), prices with a plus ("$69.99+"), unit prices ("$3.499/gal", "145.9p/litre", "28,9 ct/kWh"), very small amounts ("$0.00001234"), and prices whose cents are written small and raised.

### Fixed

- Taiwanese shops such as PChome, momo and books.com.tw now convert their "$" and "元" prices as New Taiwan dollars. Before, they converted nothing.
- The currency lists in the Twinprice window and on the welcome page show currencies only. The rate provider recently added crypto coins and precious metals, which appeared in the lists. If you had chosen one of them, Twinprice switches back to its default currency.
- IKEA prices now convert where you see them. On IKEA's US store the converted prices were hidden, and IKEA Saudi Arabia converted none.
- Fewer things that aren't prices get converted: model names ("Audi RS5", "PHP 8.4"), measurements ("1.26 W/kg", "500 ml"), octane ratings ("RON 95"), times and dates on flight boards and market pages, sports scores and league tables, video frame rates ("4K 60p"), formulas written between dollar signs, footnote markers such as "[6]", phone numbers, and counts such as "128 results" or "3 items in your cart".
- Fewer amounts that were far off: "1 290 lei" on Moldovan shops is no longer converted as Romanian lei, about four times its value, "Cheeseburger $2.39 300 Cal" is no longer 239,300 dollars, "Set of 2 € 9,99" is 9.99 euros instead of 2, "$50 bi-weekly" is no longer 50 billion dollars, and Dutch fuel prices such as "€ 2,335" are per litre instead of 2,335 euros.
- Twinprice is better at telling which currency a page uses. Arabic pages are no longer taken for Argentine ones, and an article that mentions "CAD" (computer-aided design) or "SGD" no longer turns every "$" on the page into Canadian or Singapore dollars.

### Changed

- The Twinprice window is easier to read: none of its text is smaller than 11 pixels, the **Page options** heading stays readable on pages where the options can't be used, and the window, welcome page and report page use your system's font.

### Privacy

- The privacy policy's version line says 2.9.0. Its content is unchanged: no new permissions, stored data or network use.

### Tests

- Three audits of currency detection on 2026-12-17 (offline sweeps of about 2,000 price strings from about 70 countries, synthetic pages in Chromium, Edge and Firefox, and live shop, news and Wikipedia pages) and a review of their fixes on 2026-12-18. The fixes, with before-and-after numbers for each audit and what is left, are in `CHANGELOG.md`.
- `tests/detector.test.js` and `tests/number-parser.test.js`: every case the audits and the review fixed, beside the cases that must not change.
- `tests/e2e/bug-regressions.spec.js`: Taiwanese and Philippine pages; Swedish, Russian, Nigerian and British prices outside price elements; Romanian raised cents and an SVG chart label; IKEA's price markup; Wikipedia's size word in its own element; prices that end sentences; and a rial sign with its cents after a separator of their own.
- `tests/e2e/setup-regressions.spec.js`: "conversion controls cannot trigger the shop's delegated navigation handlers", which failed now and then under load, waits for the conversion to finish before pressing its button.
- After the audits, the review on 2026-12-18 found that the audit builds made every page slower to load and to convert (converting Amazon US took 1,216 ms against 195 ms in 2.8.4). The fix brings page load back to 2.8.4's cost and converting to 282 ms there; `tests/marker-pattern-cost.test.js` checks the patterns behind it. Detection was then cut from the audits' 120 currencies to 60, with the same readings for the kept currencies on 14 saved shop pages and 2,694 sample prices, and shops in the dropped countries convert nothing rather than a neighbour's currency. Details and measurements are in `CHANGELOG.md`.
- `tests/catalog.test.js`: the provider's crypto coins and metals are left out of the currency lists, and a list saved with them is fetched again.

### Validation

Project checks, all 188 unit tests (178 in 2.8.4), all 115 Chrome browser tests (104 in 2.8.4 plus 11 new), and all 6 Firefox runtime tests passed, none skipped (2026-12-18, on the build in this folder). Firefox package validation reported zero errors, warnings, and notices.

No text in the extension's interface changed in this release. The store descriptions changed only in the number of currencies detected from the page (60, in all fifteen languages).

### Release order

2.9.0 includes everything in 2.8.4; if 2.8.4 has not been uploaded to the stores yet, upload 2.9.0 instead. Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.9.0-chrome.zip` to the Chrome Web Store and `twinprice-2.9.0-firefox.zip` to Firefox Add-ons. Paste the store descriptions into both dashboards (they now say 60 currencies), and paste the privacy policy into the AMO listing, which keeps its own copy.

### Downloads

- [Chrome ZIP](twinprice-2.9.0-chrome.zip)
- [Firefox ZIP](twinprice-2.9.0-firefox.zip). The package requires Mozilla signing for permanent installation.
