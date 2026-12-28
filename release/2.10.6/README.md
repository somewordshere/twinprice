# Release version 2.10.6

Release prepared 2026-12-28.

### Fixed

- Websites that move their whole page all the time, for example with scroll effects, no longer keep your computer busy after prices are converted.
- Pages with many prices convert faster: a page with 1,500 products took about 20% less time than in 2.10.5 when measured on 2026-12-28.
- More prices are read right: "$2.5-million", "20 euro cents", "10,-€-20,-€", "kr. 99-kr. 149", "$9.99²", Swedish "12:90 kr", and IKEA Sweden's sale prices such as "3 496,50".
- "$1,500 Mill Valley", "$15 MN residents" and "$19.99 M Black" are no longer read as millions.
- "100 جنيه إسترليني" is converted from pounds sterling, not Egyptian pounds. The minus sign stays in prices such as "CHF-25.00".
- Dates, times, scores, screen sizes and the daily change of an exchange rate are no longer converted as prices.
- Prices are converted on travel and other websites where a form stopped the conversion before, and in places where the converted price could not be seen.
- A price that a website keeps updating no longer plays its animation every time.
- **Restore original prices** and **Converted only** leave alone what the website itself has hidden or shown since.
- The notice after converting names every currency it converted, and those without an exchange rate.
- Notices read correctly on right-to-left pages, fit into very short windows and are no longer printed. They work better with the keyboard, and the question about how Twinprice works stays while you point at it.
- The convert button for a selected price stays when another part of the page scrolls, and is in the right place on zoomed pages. Converting a long selection from the right-click menu shows the price, not the whole text.
- Escape in an open currency list closes only the list. Typing in a currency box you clicked again replaces the old currency.
- On a page that cannot be converted, the Twinprice window tells you to choose a source currency for its amount converter.
- The chosen entry in a list and the currency symbols are easy to read in the dark theme.
- Your currency stays chosen when it has no exchange rate today, when you change the language on the welcome page, and when the currency list cannot be loaded.
- While a new currency is checked on a slow connection, other websites no longer wait for it.
- Missing exchange rates are asked for again after an hour, not 18. The seven-day chart is no longer drawn from old rates.
- Webpages whose address ends in ".pdf" are no longer mistaken for PDF files.
- In Firefox on Linux the shortcut is now Alt+Shift+Y, because Ctrl+Shift+Y opens Firefox's downloads. The Twinprice window shows the shortcut your browser really uses.
- In Firefox, a website report you have confirmed is not sent a second time from the same page.

### Known limits

- A website report from Firefox still carries the address Firefox gives every installed extension, which is different in every installation. Firefox adds it by itself.
- On some websites, text you typed before the page had finished starting can be lost when prices are converted at the same moment.
- The new Linux shortcut was checked in the package, not on a Linux computer.

### Privacy

- The privacy policy's version line and date changed. Its content is unchanged: no new permissions, stored data or network destinations. Exchange rates that lacked a currency are asked for again after an hour instead of 18.

### Tests

- 26 new Chrome tests in `page-notices`, `page-changes`, `shop-markup` and `popup-regressions`, nine new unit tests, new cases in the detector tests, and a longer Firefox report test. 24 of the Chrome tests and the unit tests fail on 2.10.5; the other two were not run there.

### Validation

Project checks, all 235 unit tests and all 8 Firefox runtime tests passed on the 2.10.6 build, none skipped (2026-12-28). Firefox package validation reported zero errors, warnings, and notices. Of the 231 Chrome browser tests, 230 passed in a run split into five parts at once (2026-12-28). The one that failed measures a notice while it may still be moving; on a busy computer it also fails now and then without the last changes.

One new message in the Twinprice window was written in all fifteen languages without review by native speakers. The store descriptions did not change.

### Release order

Deploy the website first (the What's new page and the privacy page's version line changed). Then upload `twinprice-2.10.6-chrome.zip` to the Chrome Web Store and `twinprice-2.10.6-firefox.zip` to Firefox Add-ons, and paste the privacy policy into the AMO listing, which keeps its own copy. 2.10.6 includes everything in 2.10.0 to 2.10.5. Firefox Add-ons already offers 2.10.5 (checked on 2026-12-28).

### Downloads

- [Chrome ZIP](twinprice-2.10.6-chrome.zip)
- [Firefox ZIP](twinprice-2.10.6-firefox.zip). The package requires Mozilla signing for permanent installation.
