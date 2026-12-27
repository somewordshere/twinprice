# Release version 2.10.5

Release prepared 2026-12-24.

### Fixed

- Twinprice starts in Firefox for Android again.
- Prices written with small raised cents are read in full: $49 with a small 99 is 49.99, not 49 or 4,999.
- Price ranges such as "EUR 20-30", "$20-30 each", "35-40 k€" and "$100-$200 USD" convert at both ends, in the right size and currency.
- A product name before a price is no longer read as part of it: "iPhone 15 - 999 €" converts 999 €, and "iPhone 15 79 990 ₽" converts 79 990 ₽.
- More spellings are read: "29 euro" and "29 EUROS", "5'50 €", "$20.00 usd", "₹5 lakh crore", and "174.7万円" on Japanese shops.
- Star ratings, product counts and the two ends of a price filter are no longer converted as prices.
- Shops in Belarus, Moldova, Jamaica, Trinidad and Tobago, Namibia and Mauritius are no longer converted as if they used another country's money. Shops in countries such as New Zealand convert in their own dollar without asking.
- On AliExpress, Airbnb, Mailchimp and similar websites, the converted price appears where you can see it.
- Converted prices are no longer cut off and no longer cover the next product. Where there is no room, the amount moves below the price or becomes a small "≈" that shows it when you point at it.
- Crossed-out prices stay crossed out, colorful prices stay readable, and a shop's own price no longer changes its look or disappears.
- Prices stay converted when you sort a list, go to the next page or pick another color. Long lists keep converting, and so do prices in menus and tabs you open later.
- When a product sells out and the shop removes the price, the old price goes away.
- Buttons with a converted price can be clicked anywhere, and shopping carts no longer add up wrong amounts because of the converted price.
- The converted amount is no longer copied when you copy text from a page. You get the shop's own price.
- Notices and the convert button for a selected price work while a website shows its own window, stay on the screen and keep their own look. A double click on **Convert prices** no longer undoes itself.
- On websites that convert automatically, "No prices found" no longer appears while prices are still loading.
- When Twinprice asks whether it works well, it says that a problem report is public before you send one.
- Typing a currency code finds that currency first. Before, typing RUB and pressing Enter chose the Aruban florin. The amount 1234.567 is read correctly.
- Currency lists close when you choose with the mouse, every theme and language can be clicked, and choosing one currency no longer clears what you typed in the other box.
- A choice for a website is saved even when you close the Twinprice window at once, and the window follows when its tab opens another website.
- In Firefox, going **Back** to a page uses your current settings, and Twinprice tells you when it still needs access to a website to convert it automatically.
- Restoring original prices and the number on the Twinprice button keep working on pages with tabs you visit again and again.

### Known limits

- Pages with many prices take longer to convert than in 2.10.4: a page with 1,500 products about 300 ms instead of 255. Long articles take the same time.
- "Redmi Note 14 119 990 ₽" is read as 14,119,990, because it is written exactly like that number.
- On some pages, words around a converted price can still move apart. Airbnb's crossed-out old price is not converted.
- Converted prices on buttons and links do not show the exchange rate when you point at them.

### Privacy

- The privacy policy's version line and date changed. Its content is unchanged: no new permissions, stored data or network use. In Firefox, Twinprice can now ask again for access to a website you chose to convert automatically.

### Tests

- 35 new Chrome tests (`shop-markup`, `page-life`, `page-notices` and `popup-regressions`), all of which fail on 2.10.4, one new Firefox test, seven new unit tests and new cases in the detector tests.

### Validation

Project checks, all 226 unit tests, all 205 Chrome browser tests and all 8 Firefox runtime tests passed on the 2.10.5 build, none skipped (2026-12-24). Firefox package validation reported zero errors, warnings, and notices. Two earlier Chrome runs on a busy computer had one and two failures. All three were tests that acted before the page's settings had loaded or allowed too little time; they now wait longer, and the extension was not changed for them.

Firefox for Android was simulated by removing the parts it lacks from desktop Firefox, not tried on a phone. The lower memory use of **Converted only** was measured and has no automatic test. One new message in the Twinprice window was written in all fifteen languages without review by native speakers. The store descriptions did not change.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.5-chrome.zip` to the Chrome Web Store and `twinprice-2.10.5-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.5 includes everything in 2.10.0 to 2.10.4. If none of them has been uploaded yet, upload 2.10.5 instead and follow 2.10.0's release order for the website, the store descriptions and Chrome's privacy answers.

### Downloads

- [Chrome ZIP](twinprice-2.10.5-chrome.zip)
- [Firefox ZIP](twinprice-2.10.5-firefox.zip). The package requires Mozilla signing for permanent installation.
