# Changelog

All notable changes to Twinprice are documented here, including tests, tooling and
repository changes. Dates reflect the release preparation date for each version.
The plain-language version for users is [WHATS-NEW.md](WHATS-NEW.md).

Release packages are preserved under `release/<version>/` and published on
[GitHub Releases](https://github.com/somewordshere/twinprice/releases).

Tags distinguish source releases from historical archives:

- **1.4.0, 1.4.1, 1.4.2 and 1.5.0** predate version-controlled source.
- **1.7.0, 1.7.1, 1.7.3, 1.9.0, 2.1.5 and 2.1.6** were packaged from working
  trees whose exact versioned source was not committed separately.

For these versions, the tag identifies the commit containing the preserved ZIPs,
not source declaring that version. Use the versioned ZIPs for the exact build;
GitHub's automatically generated source archives contain the tagged commit's source.
The tag annotations record this distinction. Other release tags identify source
whose `package.json` declares the release version.

## Unreleased

### Tests

- The Chrome test "a notice shown beside the offer stacks below it" waits until the notice has glided to its place. On slow computers, GitHub's among them, it measured too early and failed now and then. The extension is unchanged.

## 2.10.7 - 2026-12-28

### Speed

- Pages with many prices convert faster: 1,500 product cards take 266 ms, against 337 in 2.10.5 and 353 in 2.10.6; 800 prices with raised cents take 184 ms, against 220 and 227 (medians of seven runs of all versions together, 2026-12-28).
- Only converted prices in view play the entrance animation. All 1,500 used to play it at once, although nobody sees most of them (`converter.js`).
- A price in several parts is no longer compared with every other one on the page (`converter.js`).
- 2.10.6 had made the first conversion slightly slower than 2.10.5, because the browser laid the page out more often as the entrance animations ended.

### Converted prices on the page

- An element's first three quick style changes are read at once; one that goes on changing is still read once a second. In 2.10.6 every change after the first waited, so a price that was invisible (`visibility: hidden`) and shown in two quick steps without a click stayed unconverted for about a second (`mutation-root-scheduler.js`). Pages that move all the time stay as fast as in 2.10.6.

### Known limits

- Those of 2.10.6 stay, except that pages with many prices no longer take longer to convert than in 2.10.5.

### Tests

- Two new Chrome tests in `page-changes`, for a price shown in two quick steps and for the entrance of prices in view. Both fail on 2.10.6. The unit test for elements that are restyled again and again expects three reads at once instead of one.
- 235 unit tests, 231 Chrome tests and 8 Firefox tests pass; none were skipped. Project checks and the Firefox lint are clean.

## 2.10.6 - 2026-12-28

40 of the 42 low bugs from the hunt of 2026-12-23. The other two are under "Known limits".

### Prices in text

- "100 جنيه إسترليني" is in pounds sterling, not Egyptian pounds. Sudanese pounds are left alone.
- "$1,500 Mill Valley", "$15 MN residents" and "Mens tee $19.99 M Black" are no longer read in millions. "$5 M" and "$2.35 M Series A" still are.
- Dates, times, scores and "3 x" in an element with "price" in its class are not prices.
- Swedish "12:90 kr" is 12.90, not 90.
- The minus sign stays in "CHF-25.00" and in Arabic refunds.
- "$9.99²", "$1,299.99.", "$5.00,$6.00", "20 euro cents", "10,-€-20,-€", "kr. 99-kr. 149" and "$2.5-million" are read right.
- IKEA Sweden's sale prices with öre ("3 496,50") convert. Screen sizes in a filter (11.6") and the daily change of an exchange rate (+0.06420%) do not.

### Converted prices on the page

- A website that moves its whole page on every frame no longer keeps the processor busy after converting. With 1,500 prices the page was busy for about 3.4 of 4 seconds and is now busy for 0.7 to 1.0, close to the 0.5 to 0.7 without converting. On a fast, idle computer the frame rate hardly changes (128 to 138 a second before, 144 now). The end of the entrance animation kept every converted price on a layer of its own (`styles.css`). Style changes of one element are now read at most once a second (`mutation-root-scheduler.js`).
- A price that a website keeps rewriting plays its entrance once, not every time.
- **Restore original prices** and **Converted only** leave what the website has hidden or shown inside a price since.
- A form field named "children", as travel websites have, no longer stops the conversion.
- A price in a box with `font-size: 0` gets a converted price that can be seen.

### Notices and the selection button

- The keyboard focus stays on a notice's button after it is pressed, so Escape still closes the prompt. Enter works on websites that block it.
- The prompt names every currency it converted, and the ones without a rate.
- The rating question stays while it is pointed at or focused.
- The selection button stays when something else on the page scrolls, is in the right place on zoomed pages, and a second result is no longer closed by the first one's timer.
- Converting a long selection from the right-click menu shows the price, not the whole text.
- Notices read correctly on right-to-left pages, scroll in very short windows, are not printed, and keep long website names clear of the button. The ticked address box can be told from an empty one in high contrast mode.

### Popup and welcome page

- Escape in an open currency list closes the list, not the popup.
- Clicking a currency box again and typing replaces the old code. It was added to it.
- A target currency that has no rate today stays chosen when another setting changes.
- On a page that cannot be converted, the popup asks for a source currency instead of promising an amount box that is not there. The new sentence is in all fifteen languages; native speakers have not reviewed it.
- The chosen entry in a list and the currency symbols are readable in the dark theme.
- On the welcome page, changing the language no longer brings back the old currency while the new one is being saved.
- A webpage whose address ends in ".pdf" is no longer called a PDF once the page has said what it is.

### Rates and settings

- A saved currency outside the built-in 60 converts while the provider's currency list cannot be loaded.
- While a new currency is checked on a slow connection, other websites no longer wait for it. The website where it was changed still does, so that a popup opened again shows the new choice.
- Rates that lack a currency they had before are asked for again after an hour, not 18.
- The seven-day trend is no longer shown from a stored answer older than seven days.
- "Prices converted since" uses the local date.

### Firefox

- On Linux the shortcut is Alt+Shift+Y, because Ctrl+Shift+Y opens Firefox's Downloads there. The popup shows the key the browser really uses, in Chrome too, and none when it was removed.
- After a first report confirmed in Twinprice's window, the page knows that it was sent and does not send it again.

### Known limits

- A report from Firefox still carries `Origin: moz-extension://<id>`, with an id that is different in every installation. Firefox adds it by itself and the server requires it, so the extension alone cannot change it. The privacy policy still says that reports carry no identifier.
- On a server-made React page converted before React starts, React can draw the page again and drop text already typed. Waiting for the page to finish loading would delay prices on every visit, and would not help where React starts later.
- 1,500 product cards take about 3 to 5% longer to convert than in 2.10.5 (median 826 ms against 782 and 801 for two copies of 2.10.5 in the same run).
- The Linux shortcut was checked in the built manifest, not on Linux.

### Tests

- 24 new Chrome tests in `page-notices`, `page-changes`, `shop-markup` and `popup-regressions`, nine new unit tests, new cases in `detector.test.js`, and a longer Firefox report test. All 24 Chrome tests and the nine unit tests fail on 2.10.5. The detector test fails there too, at its first new case; the cases after it were not run one by one. The Firefox test was not run on 2.10.5.
- 235 unit tests, 229 Chrome tests and 8 Firefox tests pass; none were skipped. Project checks and the Firefox lint are clean.
- Two service worker and report tests expected details that changed on purpose (how often the currency list is read, and the tab number in the consent window's address) and were updated.

## 2.10.5 - 2026-12-24

The 17 high and 40 medium bugs from the hunt of 2026-12-23.

### Firefox for Android and the popup

- Twinprice works in Firefox for Android again. That browser has no right-click menus or keyboard shortcuts, and the background script stopped at the first of them (`main.js`, `page-actions.js`). Checked with those parts removed from desktop Firefox, not on a phone.
- A currency chosen with the mouse closes its list. The list opened again over **Convert**, and the next click saved another currency.
- Every choice under **App theme** and **Language** can be reached with the mouse.

### Prices shops build from several pieces

- Raised cents belong to the price: $49 with a small 99 is 49.99, both on the page and when selected. It was read as 49 or 4,999. Where the digits of a selection cannot be told apart, nothing is offered.
- The two ends of a price filter are no longer read as one enormous price.
- 174.7 and 万円 in elements of their own are 1,747,000 yen, not 10,000.
- The converted price is written where people see it, not into a shop's invisible copy for screen readers (AliExpress, Airbnb, Verkkokauppa, Mailchimp). Such copies are recognized by their shape as well as their name.
- A shop's own style for the elements inside its prices no longer changes its price. The original and converted price are now `<ccp-original>` and `<ccp-badge>` elements instead of `<span>`.

### Prices in text

- "29 euro", "29 EUROS", "29 Kr" and other currency words are converted in small and capital letters.
- "iPhone 15 - 999 €" converts only the price, and "20 - 30 €" still both.
- "iPhone 15 79 990 ₽" is 79,990. Numbers are grouped in twos with spaces only for rupees and taka.
- "35-40 k€" is 35,000 to 40,000, not 35,000,000.
- "$100-$200 USD" is in US dollars at both ends on pages of other dollar countries, and the same for other named dollars.
- Shops in Belarus, Moldova, Jamaica, Trinidad and Tobago, Namibia and Mauritius are no longer converted as Russian, Romanian, US or Indian money when their page language names that country.

### Pages that change

- When a website writes other words over a price, for example "Sold out", the old price leaves. Words before a price that change without a sign of a translator (Google's, Microsoft's or Firefox's) now count as the website's own.
- On a website set to convert automatically, "No prices found" waits three seconds for late prices, and leaves with the offer when prices convert after all.

### More prices read right

- Both ends of a range convert in "EUR 20-30", "$20-30 each" and "8.98万-12.98万元". The last one gave a negative price.
- "5'50 €" is 5.50, "1234.567" is 1,234.567 and "₹5 lakh crore" is five trillion rupees. "$49 500 reviews" is no longer read as 49,500.
- "$20.00 usd" on a Mexican page is in US dollars. "$20 dólares" and "$100 dls" are too.
- TRY, MAD, RUB and AMD chosen by hand convert "TRY 250" and "250 MAD".
- Small cents after the euro sign ("1 299€95") belong to the price.
- Star ratings and product counts ("243 produkter") are no longer converted.
- Shops on a national domain with `lang="en-US"`, for example in New Zealand, use that country's dollar and no longer ask. This changes a deliberate choice of 2.4.1, and its test.

### Converted prices on the page

- Sorting, a next page, another color or a new currency no longer ends the conversion.
- A converted price that would be cut off or lie over the next product moves below the price. Where that has no room either, it becomes a "≈" with the amount in its tooltip, or in the tooltip of the button or link it is on.
- Crossed-out prices stay crossed out, gradient-colored prices get a readable amount, and prices no longer vanish on websites that hide undefined elements.
- Website scripts that read their own price get only that price: the converted amount now sits in a shadow root. It is therefore no longer copied along with the page's text.
- Converted prices on buttons and links pass every click on to the website.
- Prices in popovers, tabs, menus and web components convert when they are shown, and long lists keep converting new products.
- What a website writes next to a converted price lands where it would have without Twinprice.
- When morphdom or Idiomorph removes a price and keeps the words before it, the price leaves. This was a rest of the "Sold out" bug above.
- After many visits to a cached tab, the number on the toolbar button and **Restore original prices** are still there.
- A script that keeps writing its own price back is left alone. The two wrote over each other about 144 times a second.
- **Converted only** no longer keeps removed products in memory.

### Notices

- A double click on **Convert prices** no longer converts and undoes at once.
- Notices and the selection button work while a website's dialog or popover is open, stay in the window on every page, and keep their own look.
- The rating question says that a report is public, and what it sends, before anything can be sent.

### Popup, welcome page and Firefox

- A typed currency code finds that currency first, in the popup and on the welcome page. RUB and Enter chose the Aruban florin.
- Saving one currency no longer wipes the text typed in the other box, and the welcome page's menus stay usable from the keyboard.
- A choice for a website is saved at once, also when its page is busy and the popup closes.
- The popup follows its tab to another website.
- A target currency synced from another computer no longer blocks pausing on websites priced in it.
- Firefox: a page shown again with **Back** follows the settings of now and has its number.
- Firefox: when its access to a website is off, the popup asks for it and says so, instead of "Automatic conversion is on". The new text is in all fifteen languages; native speakers have not reviewed it.

### Known limits

- "Redmi Note 14 119 990 ₽" is still read as 14,119,990: it is written exactly like that number. "3억5천-5억원" is read wrongly too, and "12'5 €" is not read.
- A text in a flex or grid row is still split into pieces by a conversion, which can move its words apart.
- Airbnb's crossed-out old price in a box of its own is not converted.
- Converted prices on buttons and links have no tooltip about the rate.
- Chrome's own "on click" website access is not noticed by the popup.
- Pages with many prices take longer to convert than in 2.10.4: 1,500 product cards about 300 ms instead of 255, 800 prices with raised cents about 170 instead of 150. Most of it is measuring whether an amount would be cut off. An article with 4,000 paragraphs takes the same 76 ms.

### Tests

- New `shop-markup.spec.js` (12 tests), `page-life.spec.js` (11), `page-notices.spec.js` (6) and `popup-regressions.spec.js` (6), one Firefox test, seven unit tests and new cases in `detector.test.js`.
- The new Chrome tests were run on 2.10.4, where all 35 fail. The memory use of **Converted only** was measured, and has no automated test.
- 226 unit tests, 205 Chrome tests and 8 Firefox tests pass; none were skipped. Project checks and the Firefox lint are clean.
- Three Chrome tests failed in two earlier runs on a busy computer: they selected text before the page's settings had loaded, or allowed too little time. They now wait longer; the extension was not changed for them.

## 2.10.4 - 2026-12-23

### Prices on pages that change

- A price a website changes in its own text is converted again. React, Vue, Angular and Svelte write into the text node they made; Twinprice had taken that node off the page, so the old price stayed, also after restoring. The node now stays where it is, and the converted price follows it (`conversion-registry.js`).
- A website that removes such a text no longer gets a `NotFoundError` in its own code.
- When a website replaces its whole `<body>` (Turbo, htmx, Astro), new prices keep converting, websites set to convert automatically do so on the next page, and the offer appears there even when prices load late.
- Copies a website makes of converted prices, for example in a carousel, follow a new target currency and are restored with the rest.
- Prices written directly into a web component's shadow root are converted.
- "15 000 F CFA" is read with the narrow or non-breaking spaces that French formatting puts before "CFA".

### Other fixes

- Selecting a price with Shift in a text editor no longer moves the cursor out of the editor.
- The number on the toolbar button goes down when prices leave the page.
- A page Chrome preloads in the background no longer changes the number on the visible tab or counts as a use.
- **Undo** on a page left open during an extension update no longer says that it failed.
- Holding an arrow key on a color slider no longer runs into the browser's limit for saved settings. After a burst, writes wait their turn, and the last choice is saved even when the popup closes (`settings-controller.js`).
- Rates and currency lists dated in the future, after the computer's clock was set back, are fetched again.
- A saved currency outside the built-in list is kept while the provider's list cannot be loaded; it was reset to EUR.
- Converting the tabs already open during setup works on ten tabs at once and gives each five seconds, so one that never answers does not hold up the others.

### Known limit

- When a website writes a price and copies its element in the same instant, the copy can show the old price beside the new one.

### Tests

- New `tests/e2e/page-changes.spec.js` (18 tests), and new cases in the conversion registry, mutation scheduler, settings controller, catalog, rates, rate history, onboarding, service worker and detector tests.
- Three browser tests no longer depend on how fast the popup draws in a background tab.

## 2.10.3 - 2026-12-23

### Prices read wrongly or left out

- A range kept only its first price when the page was converted again: "$80-120" became "$80" alone after **Convert again**, after restoring, when the target currency changed and when rates refreshed. Restoring left the text cut in pieces; the pieces of one text node are now joined again (`conversion-registry.js`).
- A range written tight is read as a range. "10€-20€" showed a negative second price, "$50K-$70K", "10 zł-20 zł", "Rp15.000-Rp20.000" and "3,000〜5,000円" lost one end, and "$5 M-$10 M" and "₹50 L-₹1 Cr" lost their size (`withReadableRanges` in `detector.js`). "$50 K/year" and "₹85 L/acre" keep their size too.
- Three digits after a lone zero are decimals: "0.125" was read as 125 in the popup and at one end of a range. Both ends of "1,789-1,899 €" are read the same way.
- On French pages "12 €50" is 12.50 euros, not 50.
- With US dollars chosen as the source, "$49.99 CAD" and "100 dollars canadiens" are no longer converted as US dollars. The same holds for every other chosen currency.
- A tab left open converts with the newest rates instead of the ones its notification fetched.
- When a website puts "million" or "trillion" in an element of its own, the converted price goes after that word, and "converted only" hides the word too. It read "4.500.000,00 € million".
- A browser in Turkish read some capitals wrongly ("NIS 2" as shekels, "RUPIAH 5000" not at all), and typing "inr" in the popup's currency list did not find INR. The list now also ignores accents.

### Other fixes

- The number on the toolbar button counts prices the page adds later, for example while scrolling.
- Highlighted code is left alone, like plain code.
- The right-click conversion works on text selected inside a frame or a text field.
- **Undo** after **Not on this site** no longer gives the website a source currency equal to the target; it then detects the currency automatically.
- The 5-second limit on requests now covers the whole answer, not only its headers (`http.js`).

### Tests

- New `tests/e2e/conversion-regressions.spec.js` (9 tests), and new cases in the detector, number parser, conversion registry, rates and service worker tests.

## 2.10.2 - 2026-12-23

### The switches under Page options work wherever they are clicked

- A click on the white circle of a switch that was on did nothing, so the popup seemed to lag or ignore the click. Only the colored part worked. The circle lay over the checkbox that takes the click. The checkbox now covers the whole switch and the drawn parts let clicks through (`src/popup/popup.css`). **Twinprice is on** has had this since 1.9.2 or earlier; **Show conversion notification** and **Convert all websites automatically** since they became switches in 2.10.0.
- `tests/e2e/extension.spec.js`: a new test clicks all three switches with a real mouse, on the circle and at both ends. It fails on the code from before this fix.

### Ten fixes for Undo, website reports and the website menu

- Firefox: the notice after **Never show this** keeps its **Undo** button. Firefox reports every setting that was written as changed, so the page reloaded all its settings and cleared the notice at once. `changesInclude` in `src/shared/settings.js` now compares the old and new values.
- On a website that converts automatically but had nothing to convert, a "could not find" or "already in your currency" message no longer replaces the notice after **Never show this**. The notice after **Not on this site** stays there too, and its **Undo** turns the website's automatic conversion back on with the source currency it had.
- **Report this website** is offered again when a conversion stops with an unexpected error.
- A second report from the same page is sent when it adds the page address. Before, the page said "Thanks!" and sent nothing.
- Reports sent after answering **Not really** to the rating question include the currency details.
- Changing a website from **Convert automatically** to another choice no longer makes its source currency the one for every website the next time a setting is saved.
- **Don't offer here** puts back prices that were converted automatically and stops converting new ones. Prices converted by hand stay.
- **Restore original prices** leaves the popup once the prices are restored that way.
- The popup no longer scrolls past its end into empty space.
- Chrome: the **On <website>** menu stays in place while its choice is saved.

### Nine fixes for automatic conversion and the popup

- Prices put back with **Restore original prices** stay that way when a setting such as the badge shape changes, on websites that convert automatically too. A conversion notification closed with × stays closed as well, and a "could not find" message is not repeated. The popup no longer asks the page to offer again after a change that only affects how prices look.
- Turning off **Convert all websites automatically** puts prices back even when another switch was changed just before, while the rates were still loading. This was new in 2.10.0.
- If the rates fail when a page opens and prices convert later, turning off automatic conversion or choosing **Don't offer here** now puts those prices back too and stops converting new ones.
- On a page that converted by itself, AUTO in the popup knows the page's currency and the amount converter is shown.
- **Restore original prices** appears and leaves while the popup is open, as the page converts or restores its prices. The popup listens to the page's `SET_BADGE` message, and asks for `GET_PAGE_STATE` when it opens.
- **Report this website** leaves the popup when another currency is chosen.
- The popup and the page together send one report per page, or a second one that adds the page address.
- While Twinprice is paused, the website menu says so instead of promising a notification or automatic conversion.
- Saving a setting on a page that cannot be converted, such as `chrome://version`, no longer shows an error.

### Tests

- Six new Chrome tests, one Firefox test and two unit tests, and longer versions of two Chrome tests. The new and longer Chrome tests fail on 2.10.1.
- Results on 2026-12-22: 195 unit tests, 130 Chrome tests and 7 Firefox tests passed, none failed or skipped. `web-ext lint` reported no errors, warnings or notices. The **Undo** that turns automatic conversion back on was added after that run. Only its own tests were run then: 6 unit tests and 5 Chrome tests passed.
- The nine later fixes add twelve Chrome tests, ten of them in the new `tests/e2e/automatic-conversion.spec.js`. All twelve fail on the code from before those fixes.
- Results with all nineteen fixes on 2026-12-22: 196 unit tests, 142 Chrome tests and 7 Firefox tests passed, none failed or skipped. `web-ext lint` reported no errors, warnings or notices. `npm run verify` passed once a leftover unpacked build was deleted from `release/2.10.0`.
- Results on the final 2.10.2 code on 2026-12-23, with the switch fix and its test: 196 unit tests, 143 Chrome tests and 7 Firefox tests passed, none failed or skipped. `web-ext lint` reported no errors, warnings or notices.

## 2.10.1 - 2026-12-22

### Settings in the popup no longer lag or flash

Turning **Show conversion notification** on and off a few times made the popup lag. Every saved setting worked the exchange rate out again and rebuilt both currency lists, although neither had changed.

- Changing a setting under **Page options** no longer makes the converted amount flash "Converting…" or the rate at the top fade out and in. The rate is worked out again only when the currencies change, or when the last try failed (`src/popup/popup.js`, `refreshQuickConversionForPair`).
- The two currency lists, about 160 entries each, are rebuilt only when their currencies, order or language change. One click used to rebuild them up to three times.
- The message above **Page options** no longer pushes the setting being used away from the pointer: the popup scrolls by the message's height.
- Recent currencies are written to storage only when they change.
- `src/content/content.js`: turning the notification on read the open page for prices twice, once for the saved setting and once for the popup's request. It now reads it once.
- `tests/e2e/extension.spec.js`: a new test covers the rate, the lists, the position of the switch and the single page check, and that a new currency still gets its own rate.
- Measured in the real Chrome popup with the processor slowed six times, one run of each build: one click settled in 319 ms in 2.10.0 and 71 ms now; ten clicks worked the rate out 20 times before and not at all now. Not measured in Firefox.
- Checks (2026-12-22): Chrome browser tests 124 passed and Firefox runtime tests 6 passed, on this code just before the version number changed; they were not repeated on the packages. With the final version number, project checks and 194 unit tests passed and `lint:firefox` reported 0 errors, 0 notices, 0 warnings. An earlier Chrome run beside four other test jobs had two timeouts; both tests passed when repeated and in the full run counted here.

### Welcome page cards are balanced, and markers sit level with their titles

- The content of each welcome page card has the same space on the left and right. The step number took a column of its own, which pushed everything to the right of it. Only the title stands beside the number now, on phones too, and the rest uses the card's whole width.
- The step numbers and radio buttons on the welcome page are centred on the capital letters beside them. 2.10.0 centred them on the text's line, which left the titles about a pixel too low with the Windows font (`src/onboarding/onboarding.css`).
- The radio buttons are 16 px and use the page's own colors. Unselected, Chrome drew a brown-grey dot in dark mode.
- `tests/e2e/setup-regressions.spec.js`: the alignment test now measures capital letters instead of line boxes, checks that the space left and right of each card's content is the same, and fails on the 2.10.0 layout. `tests/e2e/language.spec.js` follows the new markup. The nine Chrome tests for the welcome page and nearby screens passed after this change; the full Chrome and Firefox runs above were made before it and not repeated. In Firefox the layout was measured on the page opened as a file.

## 2.10.0 - 2026-12-22

### "Never show this" on the on-page prompt

Asked for in a Chrome Web Store review. The setting already existed (then called **Show the on-page Convert button**, in **Page options**), but nothing on the prompt led to it.

- The untouched on-page prompt has a second small button, **Never show this**, beside **Not on this site**. It turns off **Show conversion notification** for every website, closes the prompt in all open tabs, and shows a notice with **Undo** that says where to turn it back on. No new stored data.
- `src/content/content.js`: a change to `showPagePrompt` alone no longer reloads the page's settings in full, which would have cleared the notice and its **Undo**.
- The new text is translated into all fifteen languages. Native speakers have not reviewed the translations.
- `tests/e2e/remember-site.spec.js`: a new test covers the button, a second open tab, **Undo** and a later visit.

### Website reports say more, and can name the page

A report named only the website, which was too little to find what failed (issue #10).

- **Report this website** also sends whether the source currency was automatic or picked by hand, which currency was detected and how sure the detection was. None of it is personal.
- **Include this page's address**: a box beside the report button in the on-page prompt, the conversion notice, the popup and Firefox's consent window. It starts unticked every time and shows exactly what would be sent, such as `shop.example/cart`. Anything after `?` or `#` and any `;jsessionid=` part is removed (`src/shared/page-address.js`), and a path over 300 characters is not offered.
- The note beside the button now says that details of the failure are sent and that reports are public.
- `website/worker.js` checks the new fields against fixed formats and adds them to the GitHub issue. Reports from versions up to 2.9.1 still work. **Deploy the website before this version reaches the stores**, or the new details are ignored.
- `privacy-policy.md`, the Chrome privacy answers and the website's guide and about pages describe the new fields. The website's privacy page is rebuilt from the policy. All fifteen Chrome and Firefox store descriptions, which list what a report sends, now say so too.
- The new text is translated into all fifteen languages, and the website's into all twenty-two. Native speakers have not reviewed the translations.
- Tests cover the path cleaning, the fields the service refuses, an unticked box in the prompt, a ticked one in the notice and the popup, and the unticked box in Firefox's consent window. Pressing **Send report** in that window is not tested, because Firefox's own permission question follows it.

### Picked colors are saved, and the background can be turned off

- In Firefox on Windows, a color picked for converted prices was not saved: the browser's color window took focus from the popup, the popup closed, and the color was lost. Pressing a color button now opens a picker inside the popup, in Chrome too, with twelve ready-made colors and sliders for hue, saturation and lightness (`src/popup/color-picker.js`). The hex fields work as before.
- **Show a background behind converted prices** in **Converted price appearance**: when it is off, converted prices are plain colored text with no background, edge or padding. The background color and shape are kept and come back when it is turned on again. Stored with the other settings in sync storage (`showConvertedBackground`, default `true`).
- The new text is translated into all fifteen languages. Native speakers have not reviewed the translations.
- Tests: `tests/popup-color-picker.test.js` for the color conversion, a Chrome test for the picker and the background option, and a Firefox check that the browser's own picker stays closed and the color is saved.

### No report for a source currency picked by hand (issue #10)

A report for www.thomann.ro said "No prices were found", but its shop pages convert. With another source currency picked by hand, such as GBP, they convert nothing and the report gave the same reason. Whether that is what happened to the person who reported it is not known.

- `src/content/converter.js`: **Report this website** is no longer offered when the source currency was picked by hand and the page clearly uses another one. The message still names the currency that was not found. A page whose currency is unsure, or is the picked one, still offers the report.
- `tests/e2e/site-report.spec.js`: a page in pounds with US dollars picked offers no report in the notice or the popup.

### Clearer Page options

- Three switches for every website come first: **Twinprice is on** (was **Enable converter**; it reads "Twinprice is paused" when off), **Show conversion notification** (was **Show the on-page Convert button**) and **Convert all websites automatically**.
- One menu, **On <website>**, replaces the checkboxes **Convert this site automatically** and **Don't offer on this site**, which could not both be on. Its choices are **Same as all websites**, **Convert automatically** and **Don't offer here**, and a line under it says what happens on that website. Stored data did not change, so earlier choices are kept.
- Setting a website back to **Same as all websites** while every website converts automatically keeps its prices converted. Unticking the old checkbox cleared them.
- **Language** and **App theme** moved to the bottom, and the help texts are shorter.
- `src/popup/popup.js`: a menu opened again within 100 ms of losing focus no longer closes by itself.
- The new text is translated into all fifteen languages, and the README, the privacy policy and the website's guide, home and about pages (all twenty-two languages) use the new names. Native speakers have not reviewed the translations.
- `tests/e2e/remember-site.spec.js`: two new tests cover the menu's choices and what the page does after each. `tests/e2e/harness.js` waits until installation has finished tidying the saved websites, which could overwrite what a test had just saved.

### Welcome page and popup tidied

- The welcome page lines up: every card has the same space at the bottom (two had about 25 px extra, reserved for a message that was not there), and the step numbers and radio buttons sit level with their text. `tests/e2e/setup-regressions.spec.js` measures it.
- The popup no longer shows the "Choose a source currency before converting an amount" row. Its button only moved the cursor to the **From** box above it, and the header already says what to do. The amount converter appears once a source currency is picked or detected. Four unused texts are removed in all fifteen languages.

### Checks for all of the above

- 2026-12-22, on the packaged build: `npm run verify` 194 passed; `lint:firefox` 0 errors, 0 notices, 0 warnings; Chrome browser tests 123 passed; Firefox runtime tests 6 passed. None failed or were skipped.

## 2.9.1 - 2026-12-21

### Less work on pages that keep changing (speed audit 2026-12-21)

A converted page that keeps changing (a carousel, infinite scroll) cost about 45% less main-thread time, and converting a page with many prices got 11-13% faster. What gets converted did not change.

- `src/content/detector.js`: a confident page-currency reading is kept for 10 seconds while the page changes (`recheckPageCurrencyDetection`). Before, every change read the whole page again: its innerText, up to 500 KB of inline scripts and every JSON-LD block. An unsure reading is still redone on every change, so prices that settle the page's currency still convert (the "rechecks prices added later" test).
- `src/content/detector.js`: readings are cached per text until the page currency is read again. Patterns that were built on every match (`isAbbreviationAmount`, `isModelNumber`, `findBareMatches`) are built once, and the exchange-rate-page check runs once per title and path.
- `src/shared/i18n.js`: `formatNumber` builds each `Intl.NumberFormat` once instead of once per badge.
- `src/content/converter.js`: badge titles are worded once per currency, rate and language. Text nodes inside price elements are no longer read twice per scan, so on very large pages more of the page fits in the scan limit. Element depths are worked out once when split prices are sorted. `isOwnedElement` drops a `matches()` that `closest()` already covers.
- Measured in headless Chromium with the real extension (main-thread time, median of 9 runs; results and script in the ignored `local/perf-2026-12-21/`):
  - Page that keeps changing, 8 seconds: 1,989 ms before, 1,100 ms after (the page alone uses 165 ms).
  - 6,000 prices: 3,075 ms before, 2,732 ms after.
  - Saved amazon.com page: 386 ms before, 334 ms after.
  - Saved digitec.ch page: 487 ms before, 477 ms after.
  - Every badge text is identical before and after on all eight test pages.
- Tests: `npm run verify` 188 passed; `npm run test:browser` 117 passed; `npm run test:browser:firefox` 6 passed. None failed or were skipped.

### CFA franc, "RD $" and shared-word misreadings (review 2026-12-21)

A review of the currencies added in 2.9.0 ran about 150 price strings through the detector on Algerian, Iraqi, Dominican and CFA-franc pages. The Algerian and Iraqi dinars and the Dominican peso read correctly. These were wrong:

- `src/content/detector.js`: a bare "CFA" with an amount under 100 is not a price, and no CFA amount followed by "=" is (`isCfaNonPrice`). On Senegalese and Cameroonian pages "CFA 2" (a French football division), "Level 2 CFA" (the finance exam) and "1 CFA = 0,0015 €" converted as francs. "FCFA" and "F CFA" keep small amounts.
- `src/shared/currencies.js`: "RD $" with a space is the Dominican peso. "RD $ 125" was read as 125 of the page's own dollar (US dollars, Mexican pesos), about 60 times its value. `src/content/detector.js`: the start of a foreign dollar spelling counts only after a letter or nothing, not after a digit, so "3rd $5 off" stays in the page's dollar.
- `src/content/detector.js`: a word several countries' money shares names the country written after it (`withCountryWord`): دينار (dinar) with كويتي, أردني, بحريني, عراقي or جزائري; ريال (riyal) with سعودي, قطري or عماني; درهم and "dirhams" with the Emirates or Morocco; "pesos" with mexicanos, argentinos, chilenos, colombianos, dominicanos or filipinos; French "dollars" with américains, US, canadiens, australiens and others; and 元 with 人民幣, 港幣, 台幣 or 美金. "100 دينار كويتي" on an Algerian page was 100 Algerian dinars, about 1/440 of its value; "100 pesos argentinos" on a Chilean page, "100 dollars américains" on a Quebec page and "100元人民幣" on a Taiwanese page were read in the page's currency too. A country whose money the catalog lacks ("100 دينار تونسي", "100 pesos uruguayos", "100 ريال يمني") leaves no amount.
- Comparison with 2.9.0: none of the 219 readings in the 2026-12-17 audit sweeps changed; every reading that changed among about 400 review strings is one of this release's fixes.
- `tests/detector.test.js`: each case above, beside the prices that must still convert.
- `tests/e2e/bug-regressions.spec.js`: a Quebec page converts "100 dollars américains" as US dollars beside "100 dollars" in Canadian dollars.
- Checks (2026-12-21): project checks, all 188 unit tests, all 117 Chrome browser tests (115 in 2.9.0 plus 2 new) and all 6 Firefox runtime tests passed, none skipped.

## 2.9.0 - 2026-12-18

### Currency detection audit (2026-12-17): wrong conversions and Taiwan

An audit probed the detector with price formats from about 70 countries and ran it on about 110 live shop pages. The fixes below cover its wrong conversions and Taiwan. The other gaps it found, such as Indian "Rs.", Vietnamese "đ", Thai "บาท", Swedish ":-" and currencies the rate provider has but the catalog lacks (ISK, RUB, BYN, UZS and about 25 more), are addressed in the next section.

- `src/content/detector.js`: a word for the size of an amount is read with it. "$1.5 million" was converted as $1.50, "₹ 6.49 Lakh" as ₹6.49, "R$ 15 mil" as R$15, "Rp 2 juta" as Rp2 and "€ 1,5 Mio." as €1.50. `MAGNITUDE_WORDS` covers thousand, lakh, crore, million, billion and trillion in English, German, Spanish, Portuguese, Italian, Dutch, the Nordic languages, Polish, Czech, Turkish, Indonesian, Vietnamese, Russian, Ukrainian, Hindi, Bengali, Urdu and Arabic. The word may come after a leading symbol or code ("€ 1,5 Mio.") or between the amount and a trailing one ("1,5 Mio. €", "2 mio. kr."). In a range such as "₹ 6.49 - 9.64 Lakh" both ends take the word, and the far end, which has no symbol, is now converted too. "mil" is a thousand in Spanish and Portuguese but a million in Czech, so it counts only for CZK (a million) and for ARS, BRL, CLP, COP, MXN and PEN (a thousand). Anywhere else the amount is dropped, not guessed. "Cr" is a crore only for INR, PKR, LKR and BDT (on a bank statement it is a credit), and "bin" a thousand only for TRY. Words touching the number ("$2.3M") are still left unconverted.
- `src/content/detector.js`: a number followed by a measurement unit (W/kg, ml, mAh, mm, cm, GB, Hz and others) is not a price. GSMArena showed "SAR 1.26 W/kg (head) ≈ $0.63" on every phone page (SAR is the specific absorption rate there), and "SHOWER GEL 500 ml" read as 500 Georgian lari.
- `src/content/detector.js`: "PHP" joins CLP, COP and PEN as a code that is also a word. php.net was detected as a page priced in Philippine pesos from "PHP 8.4" alone. The page prompt appeared, and 45 badges were drawn, including one on the year in "19 Nov 2026". "PHP" now names the page's currency only when another signal already does, and "PHP 499" converts only on such a page. A grouped amount such as "PHP 1,299" still converts anywhere. Philippine shops' "Php 1,299" counts like "PHP". It is listed in a new `codeSpellings` field of the catalog, which the converter's quick look at each text node also reads: before, "Php 1,299" outside a price-classed element never reached the detector.
- `src/content/detector.js`: a page language names a currency by its language alone only when it gives no region, or its region is the language's own. `ro-MD` (Moldova) made "1 290 lei" Romanian lei, about four times their value, and `ms-BN` (Brunei) suggested ringgit. `hu-RO`, `az-IR` and `tr-CY` no longer name the forint, manat or lira either. Every language in the list still names its currency in its home region (`ja-JP`, `he-IL` and `uk-UA` through the region; `hr-HR` and `bg-BG` through the language).
- `src/shared/currencies.js`: Taiwanese shops' "$1,290" and "1,290元" now convert as NT dollars on a page read as Taiwanese: TWD shares "$" with the other dollars and 元 with the yuan. In the live audit, PChome (242 prices), momo (33), books.com.tw (101), Ruten and Tsannkuen converted none. A new `aliases` field holds spellings that name one currency but are never shown as its symbol. TWD's are "NTD", "NTD$", 新台幣, 新臺幣, 台幣 and 臺幣. The detector, the converter's quick pre-filter and the "$ inside NTD$" guard read them. tk3c.com (Tsannkuen, no `lang`, a .com) joins `SITE_CURRENCIES` as TWD.
- `src/content/detector.js`: each compiled price pattern is now built once per marker set and reused (`markerMatcher`). The patterns grew with the size words. Rebuilding them for every text node had made matching about 15% slower, and caching makes it about 30% faster than before this change (12.8 to 8.7 µs per text in a local benchmark).
- `tests/detector.test.js`: size words in every form above, ranges, the dropped "mil", "CR" and "bin" cases, measurement units, php.net, Philippine "PHP"/"Php", Moldova, Croatian `hr-HR`, and Taiwanese pages modelled on PChome, Ruten and Tsannkuen. A Hong Kong page keeps "$" as HKD. The Danish line "Omsætning 2 mio. kr. 3 ejere" now reads "2 mio. kr" as two million kroner, not as nothing.
- `tests/e2e/bug-regressions.spec.js`: a Taiwanese page converts "$1,290" and "395 元" through the page prompt, and a Philippine page converts "Php 1,299" outside a price element and "₱2,499" inside one. The Philippine test fails without the `codeSpellings` change in the converter.
- Checks: project checks, all 178 unit tests and all 106 Chrome browser tests passed. The five offline sweeps of the audit (about 400 price strings from about 70 countries) changed only in the cases fixed above. During development, `setup-regressions.spec.js` "conversion controls cannot trigger the shop's delegated navigation handlers" failed in two full runs before the pattern cache was added. It passed alone 3 times out of 3 then, and all 104 passed on unchanged code. After the cache it passed in every full run.
- Live re-check with the built extension in AUTO mode on 2026-12-17 (badges before → after): PChome 0 → 322, momo 0 → 171, books.com.tw 0 → 208, Ruten 0 → 68, Tsannkuen 0 → 136, php.net 45 → 0 (no prompt), GSMArena 21 badges, all real euro, pound and rupee prices, with no "SAR … W/kg" badge. Unchanged: Briscoes 182, Harvey Norman NZ 37, NetOnNet 34, Tiki 50, Kaspi 48. CarDekho still converts nothing, because Indian "Rs" is not read yet. Nike Hong Kong detected nothing before and after (no lang, no price elements in a headless browser).

### Currency detection audit (2026-12-17): the rest of the first report

The second batch of fixes from the first audit: currencies the rate provider quotes but the catalog lacked, local spellings of currencies it had, prices written with no symbol, and page signals it did not read.

- `src/shared/currencies.js`: 34 currencies join the catalog, which now has 88: Albanian lek (ALL), Bosnian mark (BAM), Bolivian boliviano (BOB), Brunei dollar (BND), Belarusian rouble (BYN), Costa Rican colón (CRC), Dominican peso (DOP), Algerian dinar (DZD), Ethiopian birr (ETB), Fijian dollar (FJD), Ghanaian cedi (GHS), Guatemalan quetzal (GTQ), Icelandic króna (ISK), Jamaican dollar (JMD), Cambodian riel (KHR), Moldovan leu (MDL), Macedonian denar (MKD), Mongolian tögrög (MNT), Macanese pataca (MOP), Mauritian rupee (MUR), Nicaraguan córdoba (NIO), Nepalese rupee (NPR), Paraguayan guaraní (PYG), Serbian dinar (RSD), Russian rouble (RUB), Tunisian dinar (TND), Trinidad and Tobago dollar (TTD), Tanzanian shilling (TZS), Ugandan shilling (UGX), Uruguayan peso (UYU), Uzbek sum (UZS), the West and Central African CFA francs (XOF, XAF) and the CFP franc (XPF). Each has its local symbols and its home locale, so a new install in, say, `ru-RU` starts with roubles as its home currency. Iran's rial is left out: shops price in toman (ten rials), and the official rate is far from the one people pay.
- `src/shared/currencies.js`: local spellings of currencies already in the catalog: Indian, Pakistani, Sri Lankan, Nepalese and Mauritian "Rs." and रु, "Dhs" and درهم (dirham), ريال (riyal) and Saudi Arabia's new riyal sign (U+20C1, read but never shown), Egyptian "LE", "L.E." and جنيه, Bangladeshi "Tk" and টাকা, Kazakh "тг" and тенге, Nigerian "N12,900", Israeli "NIS", ש"ח and שקל, Kenyan "Kshs", Vietnamese "đ", "VNĐ" and đồng, Thai บาท, "Euro" and "Euros" after an amount, and eBay's "US $", "C $", "AU $", "NZ $", "HK $" and "MX $", plus Argentina's "U$S".
- `src/content/detector.js`: spellings that are also words or abbreviations stay unread unless the page is in that currency: "Q3 2026", "N95", "5 km", "NIS 2", "TSH", "CFP", "din", "Br", "Bs", "DA" and "DT" among them. "KM", "DT", "DA", "Q", "N", "LE", "L.E." and "Br" count only in capitals. "N" and "Q" need an amount written as a price ("N12,900", "Q1,299.00"). "Euro" counts only after the amount ("Euro 2024" is a football championship). ALL, BAM, BOB, CRC, GHS, MNT, MOP, MUR, NIO, NPR and RUB join AMD, MAD and TRY as codes that are words and count only on a page in their currency.
- `src/content/detector.js`: "C$" is the Canadian dollar unless the page is Nicaraguan. A symbol that one currency owns and others only share now names its owner when nothing else on the page names a currency.
- `src/content/detector.js`: a code before a bare year-like number ("CAD 2024 course", "EUR 2024") is a price only on a page already in that currency, and after a code that is also a word ("BAM 2024 tour") not even there. "CAD 2,024" still converts.
- `src/content/detector.js`: prices with no symbol of their own on a page whose currency is known: Swedish "1 390:-", Nordic, Czech, Hungarian and euro "2 990,-", Thai "1,290.-", Swiss "29.-", British "85p" and American "99¢". French "2€99" converts as €2.99 on any page.
- `src/content/detector.js`: a range written with one symbol converts both ends: "¥99-199", "99-199元" and "99-149 kr". A far end followed by a letter or "%" ("$5 - 10 left", "$10 - 15%") or by another hyphen ("$5-555-1234") is not one.
- `src/content/detector.js`: size letters written straight after an amount with a symbol: "$50K", "$2.3M", "£5m", "€1.2bn", "₹5L", "₹2Cr", "Rp150rb" and "Rp1,5jt". "L" and "Cr" count only for South Asian rupees and taka. Other letters touching the number ("$5Mbps", "€5m²") still leave it unread.
- `src/content/detector.js`: Japanese, Chinese and Korean amounts in several units add up: "1万5千円" is ¥15,000, "1億2000万円" ¥120,000,000 and "3억 5천만원" ₩350,000,000. 千, 천, 百, 백, 萬 and 亿 join 万, 만, 億 and 억.
- `src/content/detector.js`: page signals. Shopify's `og:price:currency` meta tag and `Shopify.currency.active`, BigCommerce's `currency_code`, and unquoted script keys such as `{currency: 'NZD'}` (worth less than quoted ones, since they can be a library default). `og:locale` gives the region when `lang` has none. `lang` may be written with an underscore ("en_AU") or a three-letter code ("heb"). Euro regions (`de-DE`, `el-GR`) and the languages of euro countries name the euro. A country in a generic domain's address counts a little: `nz.iherb.com`, `nike.com/nz/`, `lego.com/zh-tw/`, unless the label is as often a language (`es.`, `/pt/`). A country domain outranks a page language that names another currency: a Russian page on .kz is in tenge. The new countries' domains, and Ecuador, El Salvador, Panama and Puerto Rico (US dollar), Liechtenstein (Swiss franc) and Andorra, Monaco, San Marino and the Vatican (euro) name their currencies. Montenegro and Kosovo name the euro through a page language such as `sr-ME`, but not through their domains: .me is sold worldwide as a word.
- `src/content/number-parser.js`: a marker spelled in Cyrillic, Greek, Armenian, Georgian, Hebrew, Arabic, Ethiopic, Devanagari, Bengali or Sinhala letters may not start or end inside a word, as Latin ones already could not: the dinar's "дин" is not read inside "один" (one). A space inside a marker ("US $", "F CFA") matches any space a page uses.
- `src/content/converter.js`: the quick look at each text node also lets through prices with no symbol (":-", ",-", ".-", "85p", "¢").
- `scripts/check-project.js`: the currency count in every store description must equal the catalog's. The 15 Chrome and 15 Firefox store descriptions now say 88.
- `tests/detector.test.js`: a page modelled on a shop in each new country, local spellings, the words that must stay words, page signals, ranges and East Asian amounts. The Moldova test now expects Moldovan lei. The Danish range "99-149 kr." now converts both ends. "$2.3M" now converts.
- `tests/e2e/bug-regressions.spec.js`: Swedish "1 390:-" and "99,-", Russian "999 ₽" and "1 299 руб.", Nigerian "N129,900" (with "N95 mask" left alone) and British "85p", all outside price elements. The Swedish and British tests fail without the converter change.
- `src/content/detector.js`: no amount starts with a zero followed by more digits ("Call £ 0800 123 456" is a phone number), and none, before a symbol, starts with its decimal separator. 21vek.by writes "3 499" and ",00 Ҕ" in two elements: the kopecks alone converted as 0, and kept the whole price from converting.
- `src/content/detector.js`: a code written straight onto a whole number ("BHD837/10", a Philips hair dryer on Neptun Albania) is a price only on a page in that currency. "PLN46.19" still converts anywhere.
- `src/content/detector.js`: og:locale yields to a country domain that names another currency. Plaza Lama (.do) keeps its theme's "es_CO", so the Colombian and Dominican pesos tied and no "$" price counted. CarDekho (India, a .com with lang="en" and "Rs" prices, which five rupees share) joins `SITE_CURRENCIES`.
- `src/content/detector.js`: an amount scaled by a size word or unit is rounded to 15 significant digits ("Rs 8.47 Lakh" was 847000.0000000001).
- `src/content/converter.js`: split-price candidates are planned innermost first. Neptun (North Macedonia, Albania) shows the regular price, the sale price and "48 x haPPy рата 565 ден." in one price block whose parts' text runs together ("ден.48"). Planned as one, the block read as 0.48 denars, and in Albanian "Lekë24" as 24 lekë. Each part now gets its own badge.
- `src/shared/currencies.js`: `currencyFractionDigits` keeps its answer per currency. The detector asks it for every amount it reads, and `resolvedOptions()` builds a new object each time: it took 28% of matching time in a profile. With 88 currencies and the new rules, matching had become about 50% slower than at b83983d (9.0 to 13.4 µs per text in the local benchmark). With the cache it takes 8.9 µs.
- `tests/e2e/bug-regressions.spec.js`: a Macedonian price block with a regular price, a sale price and an instalment line gets three badges and none on the block. It fails without the innermost-first order. A Belarusian price split before its kopecks ("3 499" and ",00 Ҕ") converts once, and "Philips BHD837/10" gets no badge.
- `tests/firefox/runtime.js`: the website-report consent test sent its message as soon as the page showed its heading, which can come before the declared page script listens. The extension itself asks the script whether it is ready before sending it anything (`ensureContentScripts`), and the test now does the same. Before this, with this section's changes, the test failed 2 of 4 runs ("Could not establish connection. Receiving end does not exist."); on b83983d it passed 4 of 4.
- Checks: project checks (with the new currency-count check), all 178 unit tests and all 112 Chrome browser tests passed, and `npm run lint:firefox` reported no errors, notices or warnings. The Firefox runtime tests passed 6 of 6 in each of three runs on the final code (and in six runs before the last detector changes). During development, the Chrome test "conversion controls cannot trigger the shop's delegated navigation handlers" failed once in a full run, while matching was 50% slower; it passed 10 runs of 10 alone and in the final full run.
- Offline sweeps: the first audit's five sweeps changed only in intended ways; the one match lost is Nicaraguan "C$ 1,290", now córdobas instead of Canadian dollars. On the second audit's sweeps (b83983d → now), wrong conversions fell from 43 to 30 (East Asia), 20 to 16 (South and South-East Asia), 54 to 41 (Americas and Oceania) and 43 to 35 (traps), with Africa and the Middle East (30) and Europe (7) unchanged; no case that was right on b83983d is wrong now.
- Live re-check with the built extension in AUTO mode on 2026-12-17 (badges, b83983d → this change; Neptun, 21vek, CarDekho and Plaza Lama counted with the final build, the rest with the build before its last four fixes): ELKO (Iceland) 0 → 84, 21vek.by 0 → 156, Galaxy (Mauritius) 0 → 133, Daraz Nepal 0 → 60, Daraz Sri Lanka 24 → 58, Daraz Pakistan 44 → 61, JIB (Thailand) 0 → 56, CarDekho 0 → 54, Doitcenter (Panama) 0 → 50, Plaza Lama (Dominican Republic) 0 → 48, Neptun Albania 1 → 46, CompuGhana 0 → 37, Neptun North Macedonia 0 → 26, Citilink (Russia) 0 → 25, Gigatron (Serbia) 0 → 20, Sirena (Dominican Republic) 0 → 18, Shoppy (Mongolia) 0 → 9, NetOnNet 34 → 58, Tiki 50 → 61. Unchanged: PChome, books.com.tw, GSMArena, Briscoes, Kaspi, Comandato; php.net still 0. Neptun's empty-cart totals ("0 ден.", "0 Lekë") convert to 0,00 €, which is right. Texnomart (Uzbekistan) still converts nothing ("No confidently identified prices found on this page"); not investigated further. Blocked with HTTP 403, not bypassed: Tienda Inglesa, Tupi, Max (Guatemala), every Jumia site, KSP, Frávega.

### Currency detection audit (2026-12-17): second report

The fixes for the second audit's report: currencies of the Caribbean, Central America, South Asia, the Pacific, Africa and the Middle East; local spellings, words and digits; amounts scaled by a size word set off by a space; codes and symbols that are also words, model names or market quotes; page signals; and prices whose cents sit in an element of their own.

- `src/shared/currencies.js`: 25 currencies join the catalog, which now has 113: Barbadian dollar (BBD), Bermudian dollar (BMD), Bahamian dollar (BSD), Bhutanese ngultrum (BTN), Botswana pula (BWP), Belize dollar (BZD), Guyanese dollar (GYD), Honduran lempira (HNL), Iraqi dinar (IQD), Cayman Islands dollar (KYD), Lao kip (LAK), Lebanese pound (LBP), Liberian dollar (LRD), Myanmar kyat (MMK), Maldivian rufiyaa (MVR), Namibian dollar (NAD), Panamanian balboa (PAB), Papua New Guinean kina (PGK), Rwandan franc (RWF), Solomon Islands dollar (SBD), Surinamese dollar (SRD), Tongan paʻanga (TOP), Samoan tālā (WST), East Caribbean dollar (XCD) and Zimbabwe Gold (ZWG, "ZiG"). Their domains and languages name them (.bb .bm .bs .bt .bw .gy .hn .iq .ky .mm .mv .na .pg .rw .sb .sr, and .ag .dm .gd .kn .lc for the East Caribbean dollar; Burmese, Lao, Dhivehi, Dzongkha, Kinyarwanda, Tongan and Samoan). Domains sold worldwide as words (.bz .la .to .ws .ai .ms .vc) and those of Lebanon and Liberia, which price mostly in US dollars (.lb .lr), name nothing. The Faroe Islands and Greenland (.fo .gl, Faroese and Greenlandic) name the Danish krone, and Zimbabwe (.zw) the US dollar, in which most of its prices are written.
- `src/shared/currencies.js`: local spellings: "ARS$", "AUD$", "CDN$", "Can$", "CAD$", "HKD$", "Mex$", "MXN$", "NZD$", "SGD$", "USD$" and the "$US", "$ CA" style; "Dlls", "US dollars" and 美金 for US dollars; 人民幣, 港幣, 澳幣, 加幣, 紐幣, 新幣, 日圓, 韓圓 and their simplified forms on Chinese-language pages; full-width "＄", "￦" and "￡" in every spelling that uses "$", "₩" or "£"; "PhP"; روپے; złotych, złote, złoty; դր. and դրամ; manat; reais; korun; دج; евро, eurot, euroa, ευρώ, d'euros and Lithuanian "Eur"; ლარი and ლ; cedis; forint; rupiah; រៀល; төг and төгрөг; ringgit; naira; Türk Lirası; гривень, гривні, гривня, гривен; "dirhams"; دينار for the dinars. The rupee sign "₨" and Tamil "ரூ" are shared by the rupees that use them. Symbols that only some currencies share, with no owner ("₨", "L$", "G$", "دينار"), need a page in one of them. "G$" is no longer the Guyanese dollar's own: in French "2 G$" is two billion dollars.
- `src/content/detector.js`: size words and letters set off by a space: "₹ 85 L", "₹ 2 Arab", "₹ 25 हज़ार", "฿ 3.5 ล้าน", "$5 M", "£30 K", "$5 bln", "$2.5 tn", "R$ 300 mi", "R$ 5 bi", "R$ 1,2 tri", "$1.5 mdp", "€5 εκατ.", "€5 mds", "500 e Ft", "15 tr ₫", "1,5 millió", "milioane", "mii", "mil milhões", "$5.000 MM" (capitals only: "5 mm" is a size), and "Rp 1,5 M", which in Indonesian is 1.5 billion. A single letter counts only when no clothing size or word follows ("$19.99 M L XL", "$5 M&Ms"). "MN" and "M.N." after a peso price are moneda nacional, not millions.
- `src/content/detector.js`: Jordan, Kuwait, Bahrain and Oman group thousands with a comma ("JD 12,500" is 12,500 dinars); Tunisia's "45,900 DT" is still 45.9. "KD 49.5" is a price, though one decimal after other symbols spelled in capitals is a version.
- `src/content/detector.js`: codes and symbols that are words. On a page not in that currency, RON, CNY, INR, AED, GEL, SAR, ILS, OMR and EGP need an amount written as a price, grouped or with all its decimals ("INR 2.5" is a blood test result, "INR 2.50" a price), and only corroborate the page's currency: Wikipedia's octane article was detected as a page in lei. Not amounts: RON before or after an octane number ("RON 95", "100 RON") on a page not in lei; a whole number followed by a word after those codes or a code that is a word ("ZOLL AED 3 Defibrillator") on a page not in that currency, and after AMD on any page ("AMD 760 chipset"); "CNY 2026" (Chinese New Year); "COP16" and "COP 30" (no peso price is that small); currency pairs and quote rows ("USD/JPY 155.23", "NOK 4.65 +0.02 (+0.43%)"); codes in mixed case ("Gel 2", "Chf 2"); and symbols spelled in capitals that name models: "Audi R8", "BMW R 1250 GS", "Nike KD17", "Polo S/3".
- `src/content/detector.js`: a dollar code beside "$" names its dollar on any page ("$49.99 USD" on a Canadian page, "AUD $49.99" on an American one), and "$" written straight after a letter ("Z$", "MM$") is a spelling the catalog does not know, not the page's dollar. On a page in Cambodian riel, "$" is the US dollar.
- `src/content/detector.js` and `src/content/number-parser.js`: digits of Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada, Malayalam, Thai, Lao, Myanmar and Khmer, as Arabic-Indic, Persian and full-width ones already were ("₹१,२९९", "৳১,২৯৯", "฿๑,๒๙๙"). A script's own digits no longer count as letters next to its symbols. "रु.", "ரூ." and "රු." may end in a dot; "1 299,-" in złoty and "CHF 15.--" convert.
- `src/content/detector.js`: zero-width spaces and joiners, soft hyphens, word joiners and direction marks inside a price are read as spaces (`1\u200b299,99 €` was 299.99, `29\u00ad,99 €` was 0.99); the badge keeps the text the page shows. Between two parts of a number they now join it (see the rerun section below).
- `src/content/detector.js`: page signals. `lang` written as a country code ("jp", "kr", "cn", "ua", "cz", "dk", "se", "vn", "gr") or an old code ("iw", "in"), and Bengali (`bn` with no region, taka). "se" is also Northern Sami, which such pages would now read as Swedish; the second audit found shops writing it for Swedish. Product data that names a currency in a shop's own words: RMB, NTD, NT$, TL, YTL, YEN, EURO, US$, RM, Rp. A currency switcher whose choices carry `data-currency` (three or more different ones) and a header that lists three or more codes in a row ("USD EUR GBP AUD NZD CAD") name nothing.
- `src/content/detector.js`: the codes and symbols a text mentions are found in one pass over it. One `includes()` per code and per spelling took 71% of matching time in a profile after this section's catalog additions, and matching had become about 70% slower than at b83983d (15.5 against 9.1 µs per text in the local benchmark). It now takes 7.0 µs (8.5 µs at b83983d on the same run); the sweeps below give byte-identical results either way.
- `src/content/converter.js`: cents raised in a `<sup>` and cents in an element named as a fraction right after the integer's own text join it: "89<sup>99</sup> Lei" was 8,999 lei, ozone.bg's "1389.<sup>00</sup> €" showed its own "≈ $0.00" badge on the cents, and trendyol's "131,<span class="decimal-part">83</span> zł" showed two badges. Text inside an SVG (a chart's "79,99 €") gets no badge: SVG elements keep lowercase names, so `SKIP_TAGS` never matched them.
- `src/content/detector.js`: "1<wbr>299,99 €" is one price. The line-break hint left "299,99 €" whole-looking in a text node of its own, which converted as 299.99; like Danish "<b>29</b> kr.", it is now left to the element that holds the whole price.
- `store/listings/` and `store/firefox/descriptions/`: the 15 Chrome and 15 Firefox store descriptions now say 113 currencies, as `scripts/check-project.js` requires.
- `tests/detector.test.js`: the second audit's cases: size words and their guards, dinars, codes that are words, model names, dollars named beside "$", digits of other scripts, invisible characters, local words, and page signals (language codes, domains, product-data names, a switcher, a header list and the octane page). The switcher, header-list and octane tests fail on 8e91c85. The Yanxuan case now converts "¥1.5万" (¥15,000), and "¥5千" now converts as ¥5,000.
- `tests/e2e/bug-regressions.spec.js`: a Romanian page with "89<sup>99</sup> Lei", "1389.<sup>00</sup> lei", "131,<span class="decimal-part">83</span> lei", "1<wbr>299,99 lei" and an SVG chart label: one badge per price, none on the cents and none in the chart. Without this section's converter change it fails at its first price ("89<sup>99</sup> Lei" showed ≈ 1.799,80 € at a rate of 0.2).
- Left as they are (most since fixed, see the rerun section below): a lone "SAR 23.45" or "HKD 25.30" with no other context reads as a price; "R21" and "R18" on a South African page are prices, as "R99" is; "Nike KD 16" on a Kuwaiti page, "ZOLL AED 3" on an Emirati one and "Polo S/36" on a Peruvian one convert; "k€ 45" reads as €45; Botswana's and the Philippines' "P", "K", "L", "SAT", "PT", Iran's toman and rial, "Z$", "NAf.", "UF", ZWL, "dollars" alone and "99 cents" are not read; analytics that name the US dollar on a Canadian page still win; a Spanish-language page on a plain .co is still Colombian.
- `tests/e2e/setup-regressions.spec.js`: "conversion controls cannot trigger the shop's delegated navigation handlers" waits for the page prompt to report success before pressing Enter on its button. The badge is drawn before the conversion call returns, and the button turns into "restore" only then; a key press does not wait for a disabled button, so under load the press could land on the busy one and the badge stayed. This is the test that failed now and then in full runs during the first audit's work (see the sections above). It failed once more in a full run on this section's code (112 of 113 passed) and passed 15 runs of 15 alone, before the change.
- Checks on the final code: project checks and all 178 unit tests passed; all 113 Chrome browser tests passed (5.3 minutes); the Firefox runtime tests passed 6 of 6 in each of three runs, with none skipped; `npm run lint:firefox` reported 0 errors, 0 notices and 0 warnings. Earlier full Chrome runs during this work: one stopped partway when two more changes came in, one with all 113 passing before the last change (dropping "ee" as Estonian: it is the code for Ewe), and the one with the failure above.
- Offline sweeps: the second audit's eight sweeps, 8e91c85 → now: wrong conversions fell from 30 to 0 (East Asia), 16 to 0 (South and South-East Asia), 41 to 1 (Americas and Oceania), 30 to 4 (Africa and the Middle East), 7 to 1 (Europe), 35 to 6 (traps), 3 to 3 (page signals) and 15 to 0 (live follow-ups); misses fell from 19 to 4, 38 to 7, 21 to 11, 26 to 11, 35 to 3, 3 to 2, 24 to 10 and 5 to 1. No case that was right at b83983d or 8e91c85 is wrong now. The first audit's five sweeps changed only in intended ways: a code beside "$" now names the dollar, "¥1.2万" converts, "Hair Gel 150" and the phone-radiation and shower-gel pages name no currency, and five pages whose only "$" sits inside "RD$", "J$", "TT$", "B$" or "MOP$" drop from high to medium confidence, because that "$" is no longer counted a second time as a bare dollar sign.
- Live re-check on 2026-12-17 with the built extension in AUTO mode, test rates of 0.5 (badges at 8e91c85 → now, on the second report's 23 pages and PChome): ozone.bg 712 → 388 (33 of the first 80 badges were bare cents such as "00 ≈ $0.00", now none, and "1149.<sup>00</sup>€" shows ≈ $574.50); kaup24.ee showed "238<sup>00</sup> €" as ≈ $11,900.00, that is 23,800 €, and now shows "82<sup>95</sup> €" as ≈ $41.48 (it answered HTTP 403 once and loaded on the second try); Wikipedia's octane article 182 → 6 (detected "RON, BDT, USD" → "BDT, USD"; the six left are fuel prices such as "BDT 86.00" and "US$1.04"); paultan.org 5 → 0 (its "RON 95", "RON 97", "RON 100"); sssports Kuwait 8 → 4 (the four "KD17" shoe-model badges); City Mall Myanmar 0 → 96 (kyat). Yonhap's economy page, run back to back on the same content, differs only in "원 200" (the end of 조합원, union member, before "200명"): 55 → 54. PChome and Panafoto serve different products on every load; the badges that differ between runs are other products' prices, read alike by both builds. Unchanged: G1 14, Daraz Sri Lanka 58, Daraz Nepal 60, eMAG 64, Jamaica Observer 2, SUUMO 35, Technopolis 32, CompuGhana 37, Singer Sri Lanka 21 and trendyol 39 (its "decimal-part" markup was not on the page served this time; the browser test covers it); x-kom 240 → 245, with no "0 zł" badge in either run. Nothing before or after: 11st (HTTP 520), Alkosto, Ayoub Computers (Lebanon, whose "$" prices have no page currency to rest on) and Wikipedia's prothrombin-time article (INR is a blood-test ratio there).

### Currency detection audit (2026-12-17): rerun of the second report

The second audit's rerun on 49e2cfd found one regression, three-decimal dinars written with a decimal comma, and four new problems: a forex table read as one price, a soft hyphen splitting a price in two, "L£" read as pounds sterling and "Euro" in a fuel name. It also listed what was still open. This section fixes those.

- `src/content/number-parser.js` and `src/content/detector.js`: a comma before three digits in a dinar amount (BHD, JOD, KWD, OMR) is a decimal comma after thousands grouped with spaces ("1 299,990 KWD", "1 234 567,500 BHD"), after four digits ("1299,990 OMR"), or on a page whose language writes decimals with a comma ("49,000 KWD" on a French page is 49 dinars). It stays a thousands comma in English and Arabic formats ("KD 1,250", "JD 12,500"). 48 Intl-formatted rows had gone from right to 1,000× too large.
- `src/content/converter.js`: a table, list, or table row with more than one cell is never read as one split price. The `<tbody>` of a forex table ("USD/JPY 155.23", "EUR/HUF 395.20", …) got one USD badge reading 395.20.
- `src/content/detector.js`: an invisible character (soft hyphen, zero-width space, word joiner) between two parts of a number joins them: "29&shy;,99 €" is 29.99 € with one badge, not "29" and ",99".
- `src/content/detector.js`: quotes and rates: a code that starts a pair ("395.20USD/INR") and a date after a code ("JPY16/12") are not prices. A page about one currency pair (a title such as "USD/JPY" or an address such as /usd-jpy) converts no bare numbers. "$ 2.0 beta" and other one-decimal numbers before a version word are not prices.
- `src/content/detector.js`: "Euro" before an emission class ("Euro 4M", "Euro 6") is not a currency; "₹ 299 L size" is 299 rupees, not 299 lakh; "L£1,300" is Lebanese pounds.
- `src/shared/currencies.js`: seven currencies the rate provider has join the catalog, which now has 120: Afghan afghani (AFN, "؋", "Af"), Haitian gourde (HTG, "gourdes", "Gdes"), Iranian rial (IRR, "﷼", "ریال", and tomans at ten rials: "تومان", "Toman"), Kyrgyz som (KGS, "сом", "⃀"), Mozambican metical (MZN, "MT", "MTn", "meticais"), Venezuelan bolívar (VES, "Bs", "Bs.S", "Bs.D", "bolívares") and Zambian kwacha (ZMW, "K"). Their country domains (.af, .ht, .ir, .kg, .mz, .ve, .zm) and languages (Persian, Kyrgyz, Pashto, Haitian Creole) name them.
- `src/shared/currencies.js` and `src/content/detector.js`: the recent currencies' own symbols, which need the page to be in that currency and, where they are one letter, an amount written as a price: Myanmar's "K" and "Kyats", Papua New Guinea's "K", Botswana's "P", the Philippines' "P" and "pesos", Honduras's "L" and "L.", Moldova's "L", "лей" and "леев", Rwanda's "RF", Nepal's "रू", "नेरू" and "ने.रू.", Bhutan's "Nu" without a dot, French Polynesia's "F", Samoa's "SAT". They must be written in that case, and the one-letter ones after or before an amount written as a price where letters are also units, so "4K TV" and "1.000 L" (litres) stay unread. "pesos" also names the Argentine, Chilean, Colombian, Dominican, Mexican and Uruguayan peso on their pages.
- `src/content/detector.js`: country domains .bz, .lr, .lb, .la, .ws and .to. Since .bz, .la, .ws and .to are also used as words, they count only when the page language gives no other region. On a Lebanese or Cambodian page, "$" is the US dollar, which those countries price in, as it is on any page whose currency is never written with "$" ("＄12.99" on a Japanese page, "$129.00" on a Peruvian one).
- `src/content/detector.js`: names and words, not prices: a road or an age rating ("Take the R21", "Age restriction: R18"; "only R8 per km" is still 8 rand), a maker before a model ("Nike KD 16", "Polo S/36", "ZOLL AED 3"), a code before a duration on a page in another currency ("CHF 3 months after MI"), a code before a fund's name in brackets ("USD 52.10 (ProShares Ultra Semiconductors)"; "(incl. VAT)" still reads), and an octane rating after a fuel word even on a page in lei ("Benzină 95 RON, 7,49 lei/litru" reads only the lei).
- `src/content/detector.js` and `src/shared/currencies.js`: signs that carry a size: "k€ 45" and "45 k€" are 45,000 euros, "MM$ 5.000" five thousand million Chilean or Colombian pesos, Quebec's "1,5 M$", "2 G$" and "45 k$" 1.5 million, 2 billion and 45,000 Canadian dollars ("G$" before the amount stays Guyanese). "₹ 50 L - 1 Cr" reads both ends.
- `src/content/detector.js` and `src/content/converter.js`: amounts in kanji numerals with a unit before 円 or 元: "五千円" is 5,000 yen and "一万円" 10,000 ("一元化" is not a price). "29.99 dollars" is in the page's dollar, or the US dollar on a page in another currency, and "99 cents" is 0.99.
- `src/content/detector.js`: "RM", "Rp", "TL", "KSh", "QR" and "NIS" name their currency on a page with no currency of its own when the amount is written as a price: paultan.org's "RM71,000" and "RM2.05" convert on a .org, while "rm -rf 5" and "RM89" do not.
- `src/content/detector.js`: a price that ends a sentence or a list item converts: "It costs $71,000." and "$1,299, $999" were not read at all, since the stop or comma after the amount looked like the start of more digits. A text that is only "PLN 79." still waits for its cents, and "kr. 3. december" is still a date.
- `src/content/detector.js`: page signals: product data that gives the currency as "$" names the dollar the address or language names, or the US dollar. Sites with no other signal: Alkosto (Colombian pesos on a .com), Ayoub Computers (a Lebanese shop pricing in US dollars on a .com), and the Jamaica Gleaner, Jamaica Observer and Trinidad Express, whose "$" is their own dollar even under `lang="en-US"` ("US$" stays the US dollar). A site's own currency now settles which dollar a shared "$" counts for.
- `store/listings/` and `store/firefox/descriptions/`: the 15 Chrome and 15 Firefox store descriptions now say 120 currencies, as `scripts/check-project.js` requires.
- `tests/number-parser.test.js`: a comma before three decimals, in each grouping style and with the decimal-comma option. `tests/detector.test.js`: every case above, the new country domains and sites, and product data with "$"; the soft-hyphen case now expects 29.99, and the Peruvian page's "$129.00" is US dollars.
- Left as they are: a lone "SAR 23.45", "HKD 25.30", "AUD 2" or "ILS 110.30" with nothing around it reads as a price. "Br" (Belarusian ruble and Ethiopian birr), "TSh" on a page in another currency, "L$", "G$" and "NAf." on an American page need the page to be in that currency. "UF" (CLF) and ZWL are not offered by the rate provider. Analytics that name the US dollar on a Canadian page, a Spanish-language page on a plain .co, and a currency switcher listing five currencies still decide or tie as before. Digikala prints tomans as an image beside bare Persian digits, which is not read. "TOP 50" on a page about Samoa and Tonga at once is no longer read, as a word-like code on a page in another currency.

### Currency detection audit (2026-12-17): third report

A third audit tested 49e2cfd with five offline sweeps (697 price strings), 25 synthetic pages in Chromium, Edge and Firefox, and about 60 live pages. This section fixes what it found wrong and most of what it found missing.

- `src/content/detector.js`: a price before a full stop converts when the sentence goes on: "Tickets are $25. Parking is $10." and "Es kostet €5. Danach €7,50." were not read. A stop after a day number is an ordinal only before a month or a word in lower case ("kr. 3. december"), so "Pris kr. 25. Levering" reads 25 kroner.
- `src/content/detector.js`: a plus sign after a price no longer hides it: "$69.99+", "Spend $50+", "From $49+/mo", "7,500+ zł" and xbox.com's run-together "$59.99$23.99+". "$5+3" is still not a price.
- `src/content/number-parser.js`: a number groups its thousands with one kind of mark throughout. "Cheeseburger $2.39 300 Cal" was 239,300 dollars, "€2,99 250 g" 299,250 euros and "$1,299 500 pcs" 1,299,500 dollars. "₹ 99 500 g" (one kind of mark, then a unit) is 99 rupees.
- `src/content/detector.js`: three digits after a single point or comma are decimals in a unit price ("$3.499/gal", "£1.459 per litre", "1,789 €/l", "0,289 €/kWh"), after a zero ("$0.125"), before a size word of a million or more written with the page's own decimal mark ("$3.430 trillion" on an English page), and for euros or reais under ten written with the symbol on a page in a language that writes decimal commas ("1,789 €" in a German petrol table, "€ 2,335" on a Dutch one). "$1,299" on a German page, "R 1,299" on a South African one and "HTG 1,500" keep their thousands.
- `src/content/number-parser.js` and `src/shared/currencies.js`: up to eight decimals: "$1.0842", "$0.9988", "SHIB $0.00001234" and "BTC $97,123.4567" were not read. Four or more decimals follow only the page's own decimal mark, unless the whole part is 0: on a Romanian page "1.29999 Lei" is eMAG's "1.299<sup>99</sup> Lei" run together, and on a German page "1.29999 €" is not 1.3 euros; "version 1.29999 $" is not a price. A converted amount below the target currency's smallest unit shows three significant digits ("0,000311 €") instead of "0,00 €".
- `src/content/detector.js`: ranges. "$110 to $170 million" is 110 million to 170 million (the near end was 110 dollars); "to", "bis", "à", "a", "al", "tot", "till" and "até" join ranges only before a far end with a symbol or a size word, so "$5 to 10 people" is still one price. A size letter on the far end sizes both ends: "$80–100k", "£35-40k", "45-55k €". "60–70 T€" is 60,000 to 70,000 euros. A far end before "/hr" or "a month" counts: "$45-60/hr", "₹ 25,000 - 35,000 a month".
- `src/content/detector.js` and `src/content/converter.js`: unit prices in pence and cents with a decimal of their own: "145.9p/litre", "24.50p/kWh", "16.5¢/kWh", Australian "191.9c/L" and German "28,9 ct/kWh". A bare "5c" is still not read.
- `src/content/detector.js`: British periods written onto the amount: "£1,200pcm", "£250pw", "£35kpa", "£99pp". A size letter may touch the amount before a symbol: "120k CHF".
- `src/content/converter.js`: Wikipedia writes "$31.856&nbsp;trillion" with the space in its own element, so "trillion" was in the next text node and "$31.856" converted as 31,856 dollars. An amount at the end of a text node is read again with the text that follows it in the same element.
- `src/content/detector.js`: Indian bank statements: "₹ 12,345.67 Cr" is a credit of 12,345.67 rupees, not 123 billion. Amounts of crores ("₹ 1.13 Cr", "₹ 1,200 Cr") keep the size. "₹12 LPA" (lakh per annum) is 1,200,000 rupees.
- `src/content/detector.js`: words that end like a foreign dollar's prefix: "Basic $9", "Big Mac $5.69", "Africa $25", "Plus $9.99" and "Bureau $10" were not read, because "c $", "us $", "ca $" and "au $" matched "C $", "US $", "CA $" and "AU $". The prefix must now start a word.
- `src/content/detector.js`: model names after symbols spelled in capitals: "Audi RS5", "RS232 Cable", "Yamaha SR400", "Lego SR-71", "Toyota Corolla LE 2024", "Infiniti Q50 2024" and "BMW R 1250 GS". "Rs5", "RS 499", "SR 400", "LE 2,500" and "Q 150" are still prices.
- `src/content/detector.js`: not prices: a code beside a clock time ("HKD 18:20", "10:45 MDL" on a departures board, which also stopped the page from being read as Hong Kong dollars), a score between two teams ("ARS 2 - 1 CHE"), points ("ARS 86 pts"), a signed market move with three decimals ("SAR +1.234"), the year prices are measured in ("in 2009 dollars", "in constant 2015 USD"; "It costs 2000 dollars" is still a price), video frame rates ("4K 60p", "8K 30p RAW", "1080/50p"; "Milk 60p" is still 60 pence), TeX between dollar signs ("Let $n = 3$", "$x^2 + 5$", "$3$ apples") and a Wikipedia footnote marker ("[6]" in `sup.reference`, whose id named "Prices").
- `src/content/converter.js`: IKEA draws every price in `aria-hidden="true"` spans and gives screen readers a visually hidden copy ("Price $ 299.99"). Only that copy was converted, so on IKEA's US store each badge sat inside a box one pixel wide where nobody saw it (23 on its dining-chairs page), and IKEA Saudi Arabia converted nothing. A price hidden only from screen readers, beside such a copy, is now converted where it is drawn, and the copy gets no badge of its own, so each price is counted once. A split price whose cents follow a separator in an element of its own (IKEA's `<span class="decimal"><span class="separator">.</span>99</span>`) is one price: "﷼21.95" got two badges, 21 and 95.
- `src/content/detector.js`: Facebook's locales without a country ("ar_AR", "es_LA") name no region: Arabic pages with `og:locale="ar_AR"` were read as Argentine pesos.
- `src/content/detector.js`: country domains of territories: Åland and France's overseas departments and collectivities (.ax, .re, .mq, .gp, .gf, .yt, .pm, .bl, .mf) name the euro; .tl, .mh, .gu, .mp, .vg, .tc, .bq and .vi the US dollar; .ck the New Zealand dollar; .ki and .nr the Australian dollar; .sj the Norwegian krone. .tv, .fm, .nu, .pw and .as, used worldwide as words, count only beside a page language of that country, and none of these codes names a country in a subdomain or path.
- `src/shared/currencies.js`: the rial sign ﷼ counts for the Saudi riyal, Omani rial and Qatari riyal as well as the Iranian rial, on a page in one of them: IKEA Saudi Arabia's "﷼3,539" was not read. On a page in none of them (Yemen's rial is not in the catalog) it is not read. "manat" counts only on a page in Azerbaijani manat (it is also the Turkmen manat), and "SS£" is not sterling. More local spellings: Nepal's "NRs.", Macau's 澳門幣, 澳門元, 澳门元 and "patacas", Palestine's شيكل and شيقل (shekels), Tonga's "pa'anga", the CFP franc's "F.CFP", and "$" on a page in Samoan tala or Tongan paʻanga.
- `tests/detector.test.js`: every case above on a page in its currency, the "ar_AR" page, and the rial sign on Saudi, Iranian and neutral pages. `tests/number-parser.test.js`: four to eight decimals, and one kind of thousands mark per number.
- `tests/e2e/bug-regressions.spec.js`: IKEA's price markup (the drawn copy converts once and the screen-reader copy not at all), Wikipedia's size word in its own element, two prices that end sentences, and a rial sign with its cents after a separator of their own.
- `src/content/detector.js`: matching is faster than at 49e2cfd although the catalog and the checks grew: each text runs only the codes and symbols it holds (in the catalog's order, so results are unchanged), and patterns that were rebuilt for every match are built once. On 12 common texts it takes about 9 µs a text, against 10 to 11 at 49e2cfd and 12 to 15 before this change. The three audits' 20 offline sweeps give byte-identical output before and after it.
- Checks on the final tree: `npm run verify` passes (project checks, 182 of 182 unit tests); `npm run test:browser` 115 of 115; `npm run test:browser:firefox` 6 of 6. The third audit's five offline sweeps (697 strings), rerun case by case at 49e2cfd and on the final tree, went from 70 wrong readings to 5 (misses 280 to 176, right readings 318 to 493): two are only the probe rounding 0.0003343 and 0.00001234 to six decimals, "Regular $3.499" and "$31.856" with no unit or size word stay read as thousands, and "HNL 2" stays. Its 25 synthetic pages give the same badges in Chromium and, for the 23 it runs, Firefox, apart from one price the page changes on a timer; Edge matched Chromium on all 25 with the build before the screen-reader, base-year and long-decimal changes. On 11 live pages in Chromium: IKEA Saudi Arabia 0 prices converted, now 25 (one each); IKEA Kuwait 1, now 2; xbox.com's run-together pairs are two prices each; Dutch fuel prices are per litre ("€ 2,335" is 2.34, not 2,335); Wikipedia's "$31.856 trillion", "US$0.406" and footnote "[6]" read right; CarWale's "RS5" is not a price. FC Barcelona's Mozambique store is read as meticais; that run seeded test rates only for 49e2cfd's 113 currencies, so it drew no badge there. The rate provider does quote the metical (68.191 per euro on 2026-12-17), as it does the other six new currencies.
- Live re-check (2026-12-17): 47 live pages in Chromium, loaded side by side with the exact 49e2cfd build and the final build, with test rates for all 120 currencies: shops, news sites and Wikipedia articles from the three reports, and Steam in ten regions. Three sites answered 502 or 520 to both builds. 18 pages drew the same badges; on two of them, Jamaica Observer and Trinidad Express, the "$" prices are now read as Jamaican and Trinidad and Tobago dollars (US dollars at 49e2cfd). Of the 29 that changed, these now read right and did not before: Paultan's 65 "RM" car prices (only 3 pound prices before, which also set the page to pounds); Alkosto's Colombian pesos (no currency found before, 50 prices now); Ayoub Computers' dollars in Lebanon (read as Lebanese pounds at low confidence and not converted, now 191 badges); FC Barcelona's Mozambique store (read as euros, now 11 metical prices); IKEA Saudi Arabia (0, now 25); IKEA's US dining chairs (the 23 badges in the one-pixel copy now sit beside the drawn prices); xbox.com (the badge beside "$23.99+" converted the struck "$59.99"); Wikipedia's "$367 billion", "$5.7 trillion", "£1.118 billion", "US$0.406" and footnote "[6]"; Globo's dollar rate "R$ 5,677" (5.677 reais, not 5,677); Dutch fuel prices; CarWale's "RS5" (8 wrong badges gone); Apple Mexico's "$1,055.50." before a footnote; and Investing.com's USD/JPY page, where a code before a time or date in its quote table ("JPY 15:54:06", "JPY 16/12") was 15 or 16 yen. The rest are pages that show other products on each load (eMAG, Kaup24, Panafoto, Technopolis, PChome, Steam): a third paired run of eMAG drew 57 badges with each build, with all 56 product prices converted in both, and a synthetic copy of its reference-price markup gives the same badges in both.
- Not fixed: airport codes still count as page signals on airport pages; prices in IKEA's hover tooltips on its pictures (inside `aria-hidden="true"`, so IKEA's US chairs page converts only three financing amounts); Steam's discount blocks, whose badge goes into the one-pixel sentence for screen readers ("40% off. P419.95 normally, discounted to P251.97" on Steam in the Philippines), as at 49e2cfd; Paultan's page label still says pounds; English Wikipedia pages that never name the dollar; prices only in attributes, CSS or form fields; currencies the catalog lacks (it still has 120); tenths written raised ("$3.49⁹"); "﹩50" (the small dollar sign).

### Popup, welcome and report pages: legibility (2026-12-18)

- `src/popup/popup.css`: no popup text is smaller than 11 px. Thirteen kinds of text were 10 px: the field labels ("From", "To", "Amount", "Result"), the "Recent" label and its pair buttons, the appearance editor's labels, contrast line and hex hint, the rate line, the status line under "Report this website", keyboard keys, and labels of four letters in the currency circle ("AUTO", "MOP$"). The two help paragraphs (choosing a source currency, and the appearance editor's introduction) are 12 px instead of 11. The `--fs-2xs` size is gone.
- `src/popup/popup.css`: on a tab where page options are unavailable, the "Page options" heading keeps its normal grey (contrast 5.08:1; it was faded to 55% opacity, 2.19:1). Only its arrow fades.
- `src/popup/popup.css`, `src/onboarding/onboarding.css`, `src/popup/report.css`: the font list starts with the system font. It named Inter first, which the extension does not ship, so the popup, welcome page and report page looked different on computers that happen to have Inter installed.
- Checks: in Chromium the popup has no text under 11 px (13 kinds before), "AUTO" takes 26.7 px of the currency circle's 28, and the popup is 3 px taller. The Impeccable design detector reported 12 problems on these three pages, now 1: the popup's spacing is mostly in 4 px steps, left as it is. `npm run verify` passes (project checks, 182 of 182 unit tests); `npm run test:browser` 115 of 115; `npm run test:browser:firefox` 6 of 6 in each of three runs; `npm run lint:firefox` 0 errors, 0 notices, 0 warnings.

### Currency detection: bugs found after the three audits (2026-12-18)

A review of the three audits' fixes found twelve kinds of wrong or missed reading. All twelve are fixed.

- `src/content/detector.js`: a number before a symbol that opens its own amount after a space no longer takes the symbol. "Set van 2 € 9,99" was 2 euros, "Pack of 2 ₹ 499" 2 rupees, "Größe 36-38 € 19,99" 36 and 38 euros, and "Zapatillas talle 42 $ 25.990" 42 pesos; only CLP, COP and PEN were protected. The symbol now goes to the amount after it when the number before it is whole and the next amount is written as a price (with decimals or grouped thousands), or when the page's language writes that currency's symbol first (CLDR, through `Intl.NumberFormat`). It stays when the next amount has a symbol or code of its own ("19,99 € 24,99 €", "100 USD 92.50 EUR"). And when a reading before a symbol is turned down (a clock time, a year, an article number with a leading zero), the symbol can still open the amount after it: "Vertrek 10:45 € 12,99", "Art. 0123 € 19,99" and "Melk 1 l € 1,29" converted nothing, and "Modell 2024 € 1.299" converted 2,024 euros.
- `src/content/detector.js`: a single size letter before such a symbol is a unit: "Kabel 5 m € 9,99" was 5 million euros and "Stoff 2,50 m € 12,99" 2.5 million.
- `src/content/detector.js`: words that start like a size word. "$50 bi-weekly" was 50 billion dollars, "$30 tri-fold wallet" 30 trillion, "$150 MD visit" 150 billion and "$500 TN sales tax" 500 trillion. "mi", "bi" and "tri" count for dollars only on a page in Portuguese, and never before a hyphen; "Md", "Mds" and "tn" not in capitals. "R$ 5 bi", "US$ 1,2 bi" on a Brazilian page, "2 Md€" and "$1.2 tn" are unchanged.
- `src/content/detector.js`: in a range whose near end is larger than the far one, the near end keeps its own size: "$500 to $10K" was 500,000 to 10,000 dollars, "$900 - $1.2M" 900 million to 1.2 million, and "500 - 10k €" 500,000 to 10,000 euros. "$110 to $170 million" and "$80–100k" still size both ends.
- `src/content/detector.js`: a dollar code between words no longer names the page's dollar. "Coronary artery disease (CAD)", "CAD software", "alcohol use disorder (AUD)", "SGD vs Adam" (stochastic gradient descent) and "TWD season 11" (The Walking Dead) made every "$" on the page Canadian, Australian, Singapore or Taiwan dollars, and "IRR" (internal rate of return) three times left an Australian page too unsure to read its "$". Away from a page already in its currency, such a code counts only beside an amount, on its own (a currency picker's "CAD ▾") or after "in" ("All prices in CAD").
- `src/content/detector.js`: a subdomain or path that is the page's own language is not a country, unless the language names the same currency. On sr.wikipedia.org and example.com/sr/ (Serbian) "$" was read as Suriname dollars, and on ky.wikipedia.org (Kyrgyz) as Cayman Islands dollars. "na" (North America) and "la" (Latin America) name no country: on na.example.com "$" was Namibian dollars. pl.example.com in Polish still counts as Poland.
- `src/content/detector.js`: a note in brackets after a code price is not a fund name: "CHF 49.90 (Inkl. MwSt.)", "USD 49.99 (Sale Price)", "EUR 29,99 (Prix TTC)" and "GBP 25 (Gift Card)" were not read. "USD 52.10 (ProShares Ultra Semiconductors)" is still a fund.
- `src/content/detector.js`: a code price followed by a count is not a row of a quote table: "EUR 19,99 2 Stück" and "1.299,00 EUR 2 Stück" were not read, and of "19,99 USD 24,99 USD" only the second price was. A signed change ("NOK 4.65 +0.02"), another rate with decimals ("JPY 161.25 165.30") or a row of whole numbers (a league table, "ARS 38 26 8 4 91 29 +62 86") still makes one.
- `src/content/detector.js`: vague Japanese and Chinese amounts are not exact ones. "十数万円" (a dozen-odd ten-thousands) and "何万円" (how many ten-thousands) were 10,000 yen, "数十万円" (several hundred thousand) 100,000 yen and "几千元" (a few thousand) 1,000 yuan.
- `src/content/detector.js` and `src/shared/currencies.js`: "SFr" and "Lps" are read only as spelled. "Forfait SFR 100 Go" (SFR is a French phone network) was 100 Swiss francs, and "LPS 50" 50 lempiras. In capitals, "SFR" and "LPS" still count on a page already in francs or lempiras. "sFr." is added as a Swiss spelling.
- `src/content/detector.js`: a code that starts words after a "$" price is not that price's dollar. "$499 NAD amplifier" was 499 Namibian dollars, and "$9.99 TOP SELLER" and "$20 TOP-UP" were read as Tongan paʻanga and then dropped as words. USD, CAD, AUD, NZD, SGD and HKD may still be followed by words ("$49.99 CAD Free shipping"), and any dollar code by "per", "each" and the like ("$1,200 NAD per night").
- `src/content/detector.js`: a bare number in an element whose class says "total" or "amount" is a count when a count word follows it ("128 Ergebnisse", "1.234 Produkte gefunden", "3 Artikel im Warenkorb", "12 results", and the same words in French, Spanish, Italian, Dutch, Polish and Russian) or a quantity label comes before it ("Menge: 2", "Qty 2"). Only Chinese measure words were known, so on a confident page such counts got money badges.
- `tests/detector.test.js`: every case above, beside the cases that must not change. 55 of its assertions fail on the code before these fixes.
- Checks: `npm run verify` passes (project checks, 182 of 182 unit tests); `npm run test:browser` 115 of 115; `npm run test:browser:firefox` 6 of 6; `npm run lint:firefox` 0 errors, 0 notices, 0 warnings. The three audits' 18 offline sweeps (about 2,000 price strings) give the same output before and after these fixes. A first version of the quote-table change read a league-table row ("ARS 38 26 8 4 91 29 +62 86") as 38 pesos; the rule for a row of whole numbers fixed it. A local script of 52 cases for the twelve bugs went from 38 wrong and 13 missed readings to none. In five of them the right result is no reading, as on the same page without the abbreviation or language label: a page with lang="en" or lang="sr" and nothing else names no dollar, so its "$" prices stay unconverted, as before.
- Trade-offs and what is left: "Statt 19 € 14,99" on a German page now reads 14.99 euros instead of 19 (the symbol goes to the amount written as a price). In capitals, "LPS" and "SFR" are read only on a page already in lempiras or francs. Airport codes still count as page signals.

### Speed: the audit builds made every page slower (2026-12-18)

- The audits' fixes made every page slower to load and to convert than in 2.8.4. Measured in headless Chromium
  on saved pages, median of three runs of main-thread time: loading the content
  scripts added 0.18 to 0.33 s to each page, and converting took 1,216 ms on Amazon US
  (2.8.4: 195 ms), 1,019 ms on Digitec (99), 729 ms on zol.com.cn (106), 625 ms on
  apple.com.cn (70) and 203 ms on Allegro (64). The cause: since 8e91c85 a
  currency marker may not start or end inside a word in eleven scripts, written with
  Unicode script classes that are slow to build and compile. The converter's quick
  check joined all 565 markers into one 146,652-character pattern, built on every
  page load and compiled on first use (about 0.8 s in Chrome), and the detector built
  421 patterns at load, one per currency.
  - The quick check (`QUICK_CURRENCY_MARKER_PATTERN`) is built with Latin-letter guards
    only (`buildLooseMarkerPattern`, 11,712 characters). It finds every marker the full
    guards find, so the detector still decides the same texts.
  - The detector builds a currency's counting pattern the first time the page shows
    one of its markers, builds the `hasCurrencyMarker` pattern once per currency, skips
    a code that the text never writes exactly (it was filtered out afterwards anyway:
    "all", "top" and "made" ran the ALL, TOP and MAD patterns), and runs no marker
    pattern on text without a digit.
  - Now page load costs what it did in 2.8.4, and converting takes 320, 359, 191,
    144 and 88 ms on the same pages: still 1.4 to 3.6 times 2.8.4's time, most of it
    Chrome compiling each currency's pattern the first time a page uses it. The
    prices found are unchanged: the same badges on all five pages, and the same
    readings as before the fix for every text node of 14 saved shop pages and 2,694 sample
    prices.
- `tests/marker-pattern-cost.test.js`: the quick check finds every marker the full
  guards find (each between eleven kinds of neighbour), stays under 20,000 characters
  and under a quarter of the full guards' 80,170, the detector builds fewer than 60
  patterns while loading (the audit builds built 421), and `hasCurrencyMarker` builds each
  currency's pattern once. All four fail before the fix.

### Currency lists: currencies only (2026-12-18)

- The currency lists offer currencies only. The rate provider's catalog now also
  lists 24 crypto coins with three-letter codes (BTC, ETH, SOL, UNI…) and four metals
  (XAU, XAG, XPD, XPT), marked `type: "crypto"` and `"metal"`; the popup and the
  welcome page offered all 189. `CurrencyCatalogService` keeps entries of type
  `"currency"` (161 on 2026-12-18) and entries with no type. A list saved before this
  carries no `currenciesOnly` mark, so it is fetched again at once, and still used if
  that fails, so a saved choice is not reset while offline. A saved crypto or metal
  choice falls back to the default, as any currency the provider drops does.
- `tests/catalog.test.js`: crypto coins and metals are left out and untyped entries
  kept; a list saved with crypto is fetched again, and used if that fails.
  `tests/e2e/setup-regressions.spec.js` checks provider names with currencies the
  browser cannot name (CMD, CNH, SLE, XDR) instead of metals.

### Currency detection cut to 60 currencies (2026-12-18)

The owner asked to keep the 60 most used currencies instead of the audits' 120.

- Prices are recognised on pages in 60 currencies, down from the audits' 120: the 54 of
  2.8.4 and the six largest economies among the audits' additions, the Russian rouble,
  the West and Central African CFA francs (XOF, XAF), the Algerian and Iraqi dinars
  and the Dominican peso. The other 60 (AFN, ALL, BAM, BBD, BMD, BND, BOB, BSD, BTN,
  BWP, BYN, BZD, CRC, ETB, FJD, GHS, GTQ, GYD, HNL, HTG, IRR, ISK, JMD, KGS, KHR, KYD,
  LAK, LBP, LRD, MDL, MKD, MMK, MNT, MOP, MUR, MVR, MZN, NAD, NIO, NPR, PAB, PGK, PYG,
  RSD, RWF, SBD, SRD, TND, TOP, TTD, TZS, UGX, UYU, UZS, VES, WST, XCD, XPF, ZMW, ZWG)
  are gone from `CURRENCY_META` with their markers (361 markers and codes remain, from
  565), country domains, page languages and news sites, and so are the rules only
  they needed: tomans, three decimals after a comma (`COMMA_THREE_DECIMAL_CURRENCIES`),
  "$" as the US dollar on riel and Lebanese pound pages (`US_DOLLAR_ECONOMIES`), the
  guards for "K", "L", "L.", "F", "Q", "MT", "RF" and "SAT", the dot endings of "Gs",
  "Bs", "Rf", "Lps", "Nu" and "रू", Iceland's ",-", `WORD_COUNTRY_DOMAINS` and the
  Ethiopic letters in `spacedLetter`. The 60 kept entries are unchanged. They can
  still be chosen in the popup and on the welcome page, whose lists are the
  provider's 161, and a new install in their countries starts with the default
  target currency, as in 2.8.4.
- A page on the country domain of a currency Twinprice does not read takes no
  currency from its language alone (`UNREAD_COUNTRY_DOMAINS`): a Belarusian shop
  under `lang="ru"` is not read in Russian roubles, nor a Moldovan one under
  `lang="ro"` in Romanian lei. Shops in Jamaica, Uruguay, Iceland, Serbia, Ghana,
  Nepal, Mauritius, Brunei, Macau and the other checked countries convert nothing,
  as in 2.8.4. Nicaragua's "C$" is still read as Canadian dollars, as in 2.8.4.
- Cutting the list hardly changes speed. Converting takes 282, 407, 82, 185 and
  141 ms on Amazon US, Digitec, Allegro, zol.com.cn and apple.com.cn (120 currencies
  with the speed fix above: 292, 419, 89, 191 and 145 in the same run; 2.8.4: 197, 111, 67,
  103 and 69). Readings are the same as with 120 for every text node of 14 saved shop
  pages and the 2,694 sample prices, and each of the five pages gets the same badges.
- `tests/detector.test.js`: the 29 country rows and the symbol, domain, language and
  site cases of the dropped currencies are removed. The rules they showed are checked
  with kept currencies instead: split kopecks and a model number on a rouble page, a
  word-like code before a year ("RUB 2024 tour"), Shopify's active currency (KES),
  "RUB 1,500" as a code price, रु in Devanagari digits (INR), and words after a "$"
  price ("$15 COP costume", "$1,200 MXN per night"). New: Moldovan pages under
  `ro-MD` and `ro`, and a Belarusian page under `ru`, convert nothing; a Russian page
  on a .com is still in roubles.
- `tests/e2e/bug-regressions.spec.js`: the Macedonian price block that ran into
  "ден.48" and the Belarusian price split before the kopecks are now Russian shops.
- Checks for the three changes above: `npm run release` passes (project checks, 188 of
  188 unit tests, `lint:firefox` 0 errors, 0 notices, 0 warnings, both zips rebuilt);
  `npm run test:browser` 115 of 115; `npm run test:browser:firefox` 6 of 6. None
  skipped.

## 2.8.4 - 2026-12-17

### On-page buttons on sites that block clicks

- `src/content/page-ui.js`: Guazi (guazi.com) stops every click at `document` in the capture phase, so the click listeners on Twinprice's own buttons never ran. "Convert prices" did nothing and showed no message; Undo, the toasts, the rating ask and the selection popup would have failed the same way. `isolateControls` now registers one capture listener per event type on `window`, which hears every event before `document` does, whenever it was added. Events inside our controls stop there, so the page never sees them, and their handlers are called from the target up to our root, as bubbling would. Click, keydown and mousedown handlers on our controls are registered with `onControl` instead of `addEventListener`. Hover and focus listeners are unchanged.

### Third sweep of Chinese shops

Fifteen more sites on 2026-12-17. A first list replaced seven sites that sell no prices on the web or did not load: Meituan, Muji China and Sephora China (prices only in their apps), Mogu (now a company site), Jumei (promotion pages only), Yoho Buy (connection timed out) and DJI (redirected the test browser to its Polish store). The fifteen tested, with the fixed build:

| Site | Result |
| --- | --- |
| Fliggy, Tongcheng Travel, Secoo, Bilibili Mall, Midea, Zara China (men), Li-Ning (running shoes), Fang.com (Beijing homes) | pass_auto, all from CNY |
| Guazi (used cars) | site_blocked: captcha page. On the first visits the page control appeared but did nothing, which is the bug above. |
| Lianjia (Beijing homes) | site_blocked: redirected to /forbidden |
| Anjuke (Beijing homes) | site_blocked: captcha page |
| Haier | site_blocked: HTTP 403 |
| Autohome | no_prices_on_landing: car prices are written "12.98万" with no currency sign |
| PConline | navigation_failed: HTTP/2 protocol error |
| Taoche | navigation_failed: the name did not resolve |

That makes 9 of 15 passing. Fang.com converts its per-square-metre prices ("53205元/平米"). Its totals ("2290万") and Guazi's and Autohome's car prices ("1.15万") carry no currency sign and stay unconverted, so nothing is shown that is off by a factor of ten thousand.

### Tooling

- `scripts/run-live-sites.js` reports redirects to `/forbidden`, `antibot`, `verifycode` and `captcha` pages as `site_blocked`.
- `tests/live-sites.json`: 49 Chinese URLs.
- Rerun of the 34 earlier Chinese URLs with the fixed build: 19 pass_auto, 2 pass_manual_no_prompt (Suning, Huawei Vmall), 7 site_blocked, 6 no_prices_on_landing (IKEA China by timeout). On two reruns Suning was pass_auto both times; Vmall was pass_manual once and pass_auto once.

### Tests

- `tests/e2e/bug-regressions.spec.js`: the page control converts and undoes on a page that stops pointerdown, mousedown and click at `document` in the capture phase, and the page sees none of those clicks. It fails without the fix.

## 2.8.3 - 2026-12-16

### Chinese shops

On 2026-12-16 the extension was tested on fifteen Chinese shops that price in yuan: Taobao, Tmall, JD.com, Pinduoduo, 1688, Suning, Vipshop, Dangdang, Xianyu, Xiaomi Mall, Huawei Vmall, NetEase Yanxuan, Dewu, Gome and SMZDM. With 2.8.2 only four offered to convert (Taobao, Tmall, Gome, SMZDM). The others print "¥", which is also the yen sign, and named the yuan in no way the detector understood.

- `src/content/detector.js`: `lang="zh-Hans"` now counts as a yuan language signal (Huawei Vmall, Pinduoduo). A bare `zh` does not, because it says nothing about the script.
- New "Simplified Chinese text" signal (15 points for CNY): the page's text uses at least five characters written only in Simplified Chinese, at least three times as many as their Traditional forms, and almost no Japanese kana. NetEase Yanxuan, Dangdang and 1688 set no `lang` at all. Traditional-Chinese pages (Taiwan, Hong Kong) and Japanese pages get no signal.
- `SITE_CURRENCIES` lists 1688, Dangdang, Dewu, Goofish (Xianyu), JD, Pinduoduo/Yangkeduo, SMZDM, Suning, Taobao, Tmall, Vipshop, Vmall and you.163.com (NetEase Yanxuan) as yuan sites, subdomains included (`item.jd.com`, `s.taobao.com`). 1688 serves foreign visitors an English page, so neither language nor text names the yuan there. eBay and Alquiler Argentina still match their exact host only.
- `src/shared/currencies.js`: 元 is a shared, context-required yuan marker, like "TL" for the lira: "9.9元" converts on a page already read as yuan. Taiwanese shops write 元 for NT dollars, so it never identifies a page on its own. `src/content/converter.js` now includes shared symbols in its quick marker pre-filter, which had skipped "9.9元包邮" before the matcher saw it.
- Amounts may touch Chinese, Japanese or Korean letters: "现价¥4299", "¥99起" and "立减5元" convert. Latin letters still make a number part of a word ("iPhone15元" does not convert), and "¥1.5万" is never read as ¥1.5.
- `src/shared/currencies.js`: "RMB" is a yuan marker. Apple's Chinese store writes "RMB 15,999", and none of its 24 prices converted.
- A bare number followed by a Chinese measure word (款 models, 件 pieces, 个 items, 人 people, 台 units and similar) is not a price. ZOL's `<span class="total">共 <b>4775</b> 款</span>` ("4775 models in all") converted because of its `total` class.
- An element whose id or class names a quantity or cart counter (`qty`, `cart…num`, `cart…count`) is not a bare price. Suning's `<b id="showTotalQty" class="total-num J_cart_total_num">0</b>` converted to "≈ 0,00 €" once the page was read with high confidence.
- `src/content/converter.js`: if the first look finds no prices while the page is still loading, the whole page is looked at once more on `load`. Suning's homepage prices are in the HTML but have no size until a stylesheet loads, which changes no node, so the mutation observer never showed them again and the prompt never appeared.

### Live-site runner

- `scripts/run-live-sites.js` waits up to `CCP_LIVE_PROMPT_WAIT_MS` (15 s) for the page control and presses it as soon as it appears. It used to sleep 4 s and look once. The control hides itself 6 s after it appears, and Chinese shops render prices late, so the fixed sleep reported a missing control on 15 of 19 Chinese URLs. `CCP_LIVE_SETTLE_MS` is gone.
- When the control is missing or converts the wrong currency, the runner now sets the expected source for the page's final origin (shops redirect: jd.com goes to global.jd.com) and runs the popup's Convert command. A new class, `pass_manual_no_prompt`, records sites where that works but the control never appeared. `prompt_missing` now means neither worked.
- Blocked pages are reported as `site_blocked`: HTTP 405, an "AccessDeny" page (Uniqlo China), a redirect to a login or `risk_handler` page (JD search), "request has been blocked" (Dangdang search), 非法访问 (Xianyu) and 欢迎登录 login pages.
- `tests/live-sites.json`: 34 Chinese URLs. The second fifteen are listed under the second sweep below. Pinduoduo now points to mobile.yangkeduo.com (pinduoduo.com is the company site); added 1688, Vipshop, Dangdang, Xianyu, Xiaomi Mall, Huawei Vmall, NetEase Yanxuan, Dewu, Gome, SMZDM, and search or list pages for Taobao, JD, Suning and Dangdang.

Live sweep (`node scripts/run-live-sites.js --currency=CNY`, headless Chromium, 2026-12-16), 2.8.2 against 2.8.3, both with the new runner:

| Site | 2.8.2 | 2.8.3 |
| --- | --- | --- |
| Taobao | pass_auto | pass_auto (28 prices) |
| Tmall | pass_auto | pass_auto (31) |
| Pinduoduo (mobile.yangkeduo.com) | prompt_missing | pass_auto (2) |
| 1688 | conversion_failed: converted as PLN; the page showed złoty to the test browser in that run | pass_auto (12, from CNY) |
| Suning | pass_manual_no_prompt | pass_auto (9) |
| Suning list | prompt_missing | pass_auto (10) |
| Dangdang | prompt_missing | pass_auto (1) |
| Huawei Vmall | prompt_missing | pass_auto (7) |
| NetEase Yanxuan | prompt_missing | pass_auto (47) |
| Gome | pass_auto | pass_auto (15) |
| SMZDM | pass_auto | pass_auto (26) |
| JD.com (redirects to global.jd.com) | no_prices_on_landing | no_prices_on_landing |
| Vipshop | no_prices_on_landing | no_prices_on_landing |
| Dewu (app download page) | no_prices_on_landing | no_prices_on_landing |
| Taobao search (no results loaded for the automated browser) | no_prices_on_landing | no_prices_on_landing |
| JD.com search | no_prices_on_landing (a login page) | site_blocked: redirected to a login or risk check |
| Dangdang search | no_prices_on_landing (an HTTP 405 page) | site_blocked: HTTP 405 |
| Xianyu | no_prices_on_landing (a "use a normal browser" page) | site_blocked: automated-browser block |
| Xiaomi Mall | site_blocked: HTTP 403 | site_blocked: HTTP 403 |

So 11 of 19 URLs pass with 2.8.3, against 4 with 2.8.2. JD.com, Vipshop, Dewu, Xianyu and Xiaomi Mall are untested: their pages showed no prices or blocked the automated browser, and no logins or verification checks were attempted. Search results and product pages that need a login (Taobao, JD) were not checked.

A second sweep the same day covered fifteen more shops with 2.8.3: Ctrip, Qunar, ZOL, Jiuxian, Womai, Kongfz, Lenovo China, OPPO Store, vivo Store, Honor Store, Apple China, IKEA China, Uniqlo China, Decathlon China and Nike China. Before the RMB and measure-word fixes, 9 converted automatically. Apple China found no prices, and ZOL converted its product count as a price. After them, 10 of 15 convert automatically, all from CNY: Ctrip, ZOL, Kongfz, Lenovo China, OPPO Store, vivo Store, Honor Store, Apple China, Decathlon China and Nike China. Qunar's and IKEA China's homepages show no prices. Jiuxian and Womai answered HTTP 403, and Uniqlo China showed an access-denied page. Rerun with these fixes, the first nineteen URLs gave the same results as above, except that Huawei Vmall once converted only with CNY chosen; it converted automatically (63 prices) on both reruns.

### Tests

- `tests/detector.test.js`: seven page-detection cases from the sweep: a Simplified page with no `lang` (yuan, "9.9元", "1.5万元", "¥99起", "到手价¥199"; "¥1.5万" and "iPhone15元" stay inert), `zh-Hans` ("立减5元"), a Japanese page with kanji such as 会 and 国 (not yuan), a Traditional-Chinese page (元 stays inert), 1688's English page (yuan, high confidence) and a host that only contains jd.com (not yuan), and Apple China's "RMB 15,999".
- `tests/e2e/bug-regressions.spec.js`: the prompt converts yuan on trimmed copies of Suning (split price, cart counter left alone), Huawei Vmall, NetEase Yanxuan, 1688, Apple China (RMB) and ZOL (the product count is left alone; this test fails without the measure-word rule); a Japanese page without `lang` gets no prompt; and prices that appear only once a slow stylesheet loads still bring up the prompt. That last test fails without the `load` recheck.

## 2.8.2 - 2026-12-08

### Interface languages

- The extension now ships fifteen interface languages: English, Czech, German, Spanish, French, Italian, Malay, Dutch, Polish, Brazilian Portuguese, Turkish, Ukrainian, Japanese, Korean and Simplified Chinese. Indonesian, Latin American Spanish, Romanian, Thai, Uzbek, Vietnamese and Traditional Chinese were removed from `src/_locales` and `translations-*.js`. Latin American Spanish browsers now get Spanish (Spain), Traditional Chinese browsers get Simplified Chinese, and the others get English. A saved choice of a removed language falls back to Automatic.
- twinprice.com keeps all twenty-two languages. `CurrencyI18n.websiteLanguage()` and `WEBSITE_LANGUAGES` keep the goodbye page, the help link and the popup link in the reader's own website language. The seven website-only languages now quote the English, Spanish or Simplified Chinese button names those readers see, and every page counts fifteen languages; the website-only ones also say which language the extension shows instead.
- Store texts: the Chrome listings and AMO descriptions for the seven languages were deleted, and the AMO interface-language line lists the fifteen that remain.
- Tests: `tests/i18n.test.js` checks the fifteen languages, the fallbacks, the website language for links, and the quoted button names on website-only pages; the language Playwright spec and the Firefox runtime test count sixteen menu entries and use Malay instead of Uzbek. Unit 178/178, Chrome 95/95 (seven per-language tests removed with their languages), Firefox 6/6, web-ext lint 0 errors, 0 warnings, 0 notices.

### Store listings and website

- Store descriptions (Chrome and Firefox, every language) now say exactly what **Report this website** sends: the site name, why it failed, the target currency, and the Twinprice version, browser and language. They count 54 detected currencies instead of 50, and mention switching Twinprice off for one site.
- twinprice.com: slogan-style lines on the home page were rewritten in plain language in every language; the home page, About and Guide now list everything a site report sends; the goodbye page points to the one-press reasons instead of a written note.
- `tests/i18n.test.js`: the button-name quotes map follows the new hashes of the three report sentences.

## 2.8.1 - 2026-12-08

### Changed

- The Chrome Web Store name puts the search words first: "Currency Converter:
  See Prices in Your Currency - Twinprice", translated in all 22 languages
  (`extName` in `src/_locales`). It replaces "Twinprice - Currency Converter for
  Every Price on a Page". Store impressions roughly halved after the September
  rename to a brand-first name, so this tests whether a keyword-first name brings
  them back. The Firefox name and the store summary are unchanged, so the effect
  can be read on its own. The new names have not been reviewed by native
  speakers.

### Tooling

- `npm run check` now requires the Chrome name to end with " - Twinprice"
  instead of starting with "Twinprice", and the Firefox name to include it.

## 2.8.0 - 2026-12-08

### Added

- After the on-page prompt converts a page, it offers "Always convert on this
  site". One press saves the site the same way as the popup's "Convert this site
  automatically", so later visits convert without asking. The offer is not shown
  on a site that is already saved or while "Convert all websites automatically"
  is on. New strings in all 22 languages (`page.remember.*`, not reviewed by
  native speakers). Chrome tests: `tests/e2e/remember-site.spec.js` (2 tests).
- "Not on this site": the untouched on-page prompt has a small button that stops
  the offer on that one site, without turning the prompt off everywhere. A notice
  confirms it with Undo. The site is also skipped by "Convert all websites
  automatically"; the popup and the keyboard shortcut still convert there. The
  popup's Page options gain "Don't offer on this site" to undo it later, and the
  footer says "not offered". Choosing it forgets "Convert this site
  automatically" for that site, and remembering the site ends it. Stored locally
  as `quietSites` (origins only); the privacy policy and the Chrome privacy
  answers say so. New message `SET_SITE_QUIET`; strings `page.quiet.*`,
  `popup.quiet*`, `popup.siteQuiet` and `error.quietFailed` in all 22 languages.
  Unit tests: 5 new in `tests/service-worker.test.js`, plus the reconciliation and
  site-status tests extended. Chrome tests: 3 new in
  `tests/e2e/remember-site.spec.js`.
- Website: the goodbye page that opens after uninstalling asks "What went wrong?"
  with one-press reasons instead of links that needed a GitHub account, and adds
  "I had to press Convert on every page". A press sends only the reason, the
  browser family and the page language to the new `POST /api/feedback`, which
  adds a comment to that reason's issue (label `uninstall-feedback`), so comments
  are the tally. Only twinprice.com itself may post; it shares the report rate
  limit and token. A GitHub link stays for anyone who wants to write more. Privacy
  policy (Uninstalling, Data sharing) and `website/README.md` updated; all 21
  website translations updated (the permissions reason reuses its existing
  translation, split in two). Tests: `tests/goodbye-feedback-worker.test.js`
  (8 tests); the website-quote test now checks the split unit `05d7d0`.
- The welcome page has a third step, "How should Twinprice work?", with "Ask me on
  each site" (the default) and "Convert every site automatically". The automatic
  choice asks for access to every website inside the click, as the popup's switch
  does; if access is refused it stays on "Ask me" and says why. The heading now
  says three steps in every language. Strings `onboarding.mode*` in all 22
  languages. Chrome tests: 2 new in `tests/e2e/setup-regressions.spec.js`; the
  welcome-page heading and phone-layout checks (Chrome and Firefox) now expect
  three steps.
- The rating ask on web pages now asks "Is Twinprice working well for you?" with
  "Yes, rate it" (opens the store, as "Rate it" did) and "Not really". "Not
  really" ends the ask for good and offers "Report this website" and "Get help",
  which opens the questions and answers on twinprice.com in the page's language.
  The popup's own rating line is unchanged and still shows to everyone. New
  message `OPEN_HELP_PAGE`; strings `page.review.question/yes/no/sorry/help`
  replace `page.review.message` and `page.review.rate` in all 22 languages.
  Unit test: 1 new in `tests/review-prompt.test.js`. Chrome tests: 1 new, and the
  existing rating-ask tests (Chrome and Firefox) expect the new wording.
- The popup footer shows how many prices Twinprice has converted and since when
  ("1,234 prices converted since Nov 2, 2026"), counted only on this device: each
  page counts once, with the prices its first conversion found. The line is
  hidden until the first conversion. New background service `usage-stats.js`
  (storage key `usageStats`, message `GET_USAGE_STATS`; `RECORD_SUCCESS` now
  carries the count); plural strings `popup.usage_*` in all 22 languages. Privacy
  policy and the Chrome privacy answers list the local total. Unit tests: 5 in
  the new `tests/usage-stats.test.js`. Chrome tests: 1 new.
- Chilean peso (CLP), Colombian peso (COP) and Peruvian sol (PEN) prices are
  detected. "$ 10.000" and "S/ 50.00" ("S/. 50.00") convert when one of them is
  the chosen source currency, and in AUTO mode when the shop's data, its country
  domain (.cl, .com.co, .pe) or its language region (es-CL, es-CO, es-PE) names
  the currency. A "$" on a page that gives no clue still converts nothing.
  CL$, CLP$, COL$ and COP$ are read on any page. New users in these three
  countries get their own currency as the default target. 54 currencies are
  now detected; before, 51 were.
- A plain .co domain names Colombia only on a page in Spanish that names no other
  country, because shops anywhere use .co as a short .com.
- The codes CLP, COP and PEN are also product words ("Samsung CLP-320", "CLP
  1272/2008", "Cop 2", "gel pen"). In AUTO mode they count in capitals, on a page
  that names the currency; CLP and COP also count beside an amount with grouped
  thousands ("COP 100.000").
- With CLP, COP or PEN, a number in front of the symbol is not taken for the
  price: "Galaxy S23 2 $ 3.999.000" is 3,999,000.

### Fixed

- Prices written with "kr." before the amount ("kr. 1.299,00", "kr.1.299,00",
  "kr. 99") convert on pages in Danish kroner, Norwegian kroner or Swedish
  kronor, and when one of these is the chosen source currency. "kr.99" was read
  as 0.99. Such prices also count when the page's currency is worked out. A
  "kr." that ends an amount, or a phrase such as "2 mio. kr.", does not take
  the number after it, also when the amount sits in the element before it.
- The second price of a range such as "$99 - $149" no longer converts as a
  negative amount. A dash or plus sign followed by a space, behind other text,
  separates ("Shirt - $25" is 25, "Discount - $10" is 10). "-$10", "$99 -$10"
  and a price that starts with "- $10" stay negative.

### Tests

- Detector unit tests cover Chilean, Colombian and Peruvian shop pages and chosen
  currencies, .co pages from other countries, Mexican shops, and product words
  that look like the three codes. Chrome tests cover all three shops in AUTO mode
  and with the currency chosen.
- Detector unit tests cover price ranges with each kind of dash, separators and
  real negative amounts.
- Detector unit tests cover "kr." before the amount, sentence-ending "kr." and
  a Danish shop page in DKK, NOK and SEK, both detected and chosen. A Chrome
  test covers "kr." prices on a page.

### Store

- Firefox Add-ons descriptions for every interface language, not only English:
  `store/firefox/descriptions/<locale>.md` now covers the twenty-one Chrome
  listing locales plus Uzbek, which Chrome does not support. Each follows the
  English AMO text, reuses its Chrome listing's wording and links that
  language's privacy policy and guide on twinprice.com. Native speakers have
  not reviewed them. `store/firefox/listing.md` says which AMO Spanish
  variants take `es.md` and `es_419.md`.

### Tooling

- `npm run check` fails when a Chrome listing locale has no AMO description,
  when an AMO description does not link its own language's privacy policy and
  guide, or when it uses a heading AMO cannot render.
- `npm run check` no longer needs a `.gitignore` file, so it also passes in a
  fresh clone and in CI.

## 2.7.3 - 2026-11-25

### Fixed

- eBay's US search results (`ebay.com`) convert in AUTO mode. They print bare
  "$" prices under `lang="en"` with no product data, so no signal named a
  currency and page detection reported "The source currency could not be
  detected" (site report: GitHub issue #8). `ebay.com` now counts as a US dollar
  site, like Alquiler Argentina for pesos; both live in one `SITE_CURRENCIES`
  table in the detector. eBay's country sites already resolve from their
  domains, and a listing written with its own code ("GBP 120.00") still
  converts as that currency.

### Tests

- Detector unit tests cover eBay US search results, a pound-priced listing on
  `ebay.com`, the same search page on another `.com` staying unresolved, and
  `ebay.co.uk` keeping pounds.

## 2.7.2 - 2026-11-24

### Fixed

- "Converted only" no longer moves a split price's own nodes (such as
  `<b>$</b><span>100.00</span>`) into the Twinprice badge. They stay where the
  shop put them: element parts are hidden with an inline style, and loose text
  by making its container invisible and zero-sized while the badge stays
  visible at the container's size, so neither the page text nor screen readers
  include the hidden original. Shops built with React or Vue could throw "not a child of this node"
  when they later re-rendered those prices. Undo restores each inline style
  exactly, including removing a `style` attribute Twinprice added.
- When a page has prices in two currencies and one currency's rates fail, the
  others still convert and the notice and popup now name the currency that was
  left unconverted, instead of reporting a plain success.
- Shops on `.hr` and `.bg` domains, and pages in Croatian or Bulgarian, count
  as euro evidence. Croatia has used the euro since 2023 and Bulgaria since
  2026-01-01.
- The words "AMD", "TRY" and "MAD" no longer name a page's currency on their
  own. Like the "TL" and "kr" symbols, they only confirm a currency that the
  page's metadata, domain or language already suggests. A capitalised "Try it
  free" button or "AMD Ryzen" could make a dollar page read as Turkish lira or
  Armenian dram.
- Right after installation, rates fetched minutes earlier are no longer
  reported as stale cached rates once the provider's currency list arrives.
  They are fetched again, and the cached copy is used only if that fails.
- The popup no longer stays on "Converting…" when the background cannot
  answer the rate request; it says the rate service could not be reached.
- The popup no longer draws the previous currency pair's rate chart under a
  pair whose rate failed to load.

### Tests

- Unit tests cover young rates saved under another catalog, both refetched and
  as a fallback; Croatian and Bulgarian euro pages; capitalised TRY and AMD
  words, including right after a price; TRY codes on a Turkish-language page;
  and the registry no longer moving nodes.
- Chromium tests cover split-price nodes staying in place in converted-only
  mode, a shop removing and replacing them without errors, exact Undo of the
  inline styles, and a page whose second currency has no rates.
- The popup's rate-request failure and chart race have no automated test.

## 2.7.1 - 2026-11-24

### Fixed

- Twinprice works again in Chrome and Microsoft Edge. The Chrome Web Store had
  received `twinprice-2.7.0-firefox.zip` as version 2.7.0. Its manifest declares
  Firefox's `background.scripts`, which Chromium ignores in Manifest V3, and
  has no `chrome-worker.js`. The extension therefore ran without a background
  worker: the popup showed "The rate service could not be reached" and page
  conversion could not load rates. 2.7.1 ships the same source as 2.7.0, built
  again, for upload as the correct Chrome package.

### Changed

- The store upload checklist says how to tell the two packages apart before
  uploading.
- The README is shorter: the installation section is gone, the privacy,
  usage and whole-page conversion sections are condensed, the release table
  lists the ten latest releases, and the Page options screenshot is refreshed.

## 2.7.0 - 2026-11-23

### Added

- Latin American Spanish in the popup, welcome page, conversion prompts and
  reporting controls. Automatic language selection recognizes Latin American
  region tags and the saved Spain Spanish option continues to use `es`.
- Nine Latin American Spanish website pages at `/es-419/`, including the help
  guides, an example in Mexican pesos, and links back to the Spain Spanish pages.
- Latin American Spanish browser messages and Chrome Web Store listing copy.
  Site reports can record the `es-419` interface locale.

## 2.6.0 - 2026-11-11

### Added

- Uzbek in Latin script is the twenty-first interface language. Choose
  **O‘zbekcha** in Page options for the popup, welcome page, conversion prompts,
  selection controls and website reports.
- The Uzbek website at `/uz/` includes the interactive demo, help guides, and
  translated navigation. Links from the extension open the matching Uzbek page.
- Firefox includes native Uzbek messages for the add-on name, keyboard shortcut
  and context menu. Chromium builds use Twinprice’s shared Uzbek interface and
  the browser’s supported locale for native messages.

### Tests

- Cover Uzbek locale matching, the uninstall page URL, translated guide labels,
  and the popup and conversion prompt in Chromium.

## 2.5.5 - 2026-11-11

### Fixed

- Twinprice now recognizes Argentine peso prices on Alquiler Argentina. For
  example, it reads $90.000 as 90,000 ARS per night and still reads explicit
  US$ prices as US dollars.
- The detector recognizes ARS and AR$ as explicit markers and uses .ar
  domains and the es-AR page language as currency signals. The exact Alquiler
  Argentina hostname supplies context for listings with generic Spanish.

### Tests

- Added detector cases for the reported prices, Argentine locale and domain
  signals, and ambiguous dollar prices on an unrelated hostname.
- Added a Chromium regression that offers and converts the nightly price in
  the Mar del Plata listing markup.

## 2.5.4 - 2026-11-07

### Added

- Romanian (`ro`), the twentieth interface language: the popup, the welcome page,
  the on-page prompt, selection button and messages, the store name and summary,
  the keyboard shortcut and right-click entry (`src/_locales/ro`), a Chrome
  listing (`store/listings/ro.md`) and twinprice.com/ro/. Romanian counts in
  three plural forms, one, few (2 to 19, and 101 to 119) and other (20 and up,
  with "de": 20 de prețuri), so every counted string has `_one`, `_few` and
  `_other`, and the seven-day chart's "last N trading days" does too. Automatic
  language follows `ro-RO`, `ro-MD` and the retired tag `mo`. The translations
  were written without review by a native speaker.
- The website demo lamp is priced in lei on the Romanian page (89 € at an example
  rate of 5.10 RON per EUR is 453,90 lei), and RON joins the demo's currency list
  on the other pages.

### Changed

- The on-page offer to convert prices leaves on its own after six seconds when
  nobody uses it, as the conversion notice already did. The countdown waits
  while the pointer is over the offer or keyboard focus is inside it, and starts
  again when they leave. Once **Convert prices** is pressed the prompt no longer
  times out: it shows progress, then the result with Undo or an error with
  Report this website, and stays until closed. As with ×, the offer does not
  come back on that page until something re-offers it (a settings change or an
  in-page route change); the popup and Ctrl+Shift+Y still convert the page. The
  timer is `PAGE_PROMPT_DURATION_MS` in `src/content/page-ui.js`.
- On-page countdowns run only while their tab is on screen: the offer's six
  seconds, the rating ask's fifteen and the self-closing notices' six to ten.
  Shoppers open products in background tabs; with plain timers the offer timed
  out there before the tab was ever looked at, and since discovery stops once
  the offer is shown it never came back. `visibleCountdown()` in
  `src/content/page-ui.js` pauses on `visibilitychange` and resumes with the
  time left. The rating ask also waits until its tab is visible before it
  appears (`whenVisible()`), so a milestone earned by a page converting on its
  own in a background tab is not spent unseen.
- The conversion result with Undo now leaves after eight seconds on screen.
  It was given an 8-second duration but, having an action, never used it, and
  in the top-right corner it covered the shop's header (cart, account, search)
  until closed. Restore original prices in the popup still undoes the page.
  Every self-closing notice now waits while the pointer is over it or focus is
  inside it, and starts its time over afterwards, so Undo or Report this
  website never disappears from under the cursor.
- After a successful conversion the offer's green edge is 2px instead of 1px.
  The padding shrinks by the same pixel, so the card keeps its size.
- The conversion notice (the result with Undo, report offers and short messages)
  and the rating ask moved from the bottom-right to the top-right corner. Every
  on-page notice now stacks down from there 8px apart: the convert offer, then
  the notice, then the rating ask, which therefore sits below the result instead
  of above it. `placeNotices()` sets each one's top and a `ResizeObserver` keeps
  the stack in step as messages change; when one leaves, the ones below glide up
  over 280ms.
- The rating ask fades in over 520ms with 6px of downward drift and fades out
  over 320ms (on Rate it, ×, or after its 15 seconds) instead of appearing and
  vanishing at once. With reduced motion it only fades, and nothing glides.
- The rating ask on the page comes at the 5th, 40th and 100th page where a
  conversion worked, once each, instead of only at the 5th. Ignoring an ask
  leaves the next one in place; × ("Don't ask me to rate Twinprice again") or
  Rate it still ends them all, and the popup line still shows from the 5th page
  until then. Someone already past a milestone they were not asked at is asked
  on their next converted page. `reviewPrompt.askedOnPage` (a flag) became
  `reviewPrompt.askedAt` (the last milestone asked, 0, 5, 40 or 100); a stored
  `askedOnPage: true` reads as 5 and is replaced on the next write. The
  milestones are `ASK_ON_PAGE_AT` in `src/background/review-prompt.js`.
- Edge, like every other Chromium browser, now gets the rating ask on the page
  and the "Rate it" line in the popup, both linking to the Chrome Web Store
  reviews. The Chrome package is published only there, so anyone running it,
  Edge users included, installed it from the Chrome Web Store. Until now
  `reviewUrl()` returned nothing for an `Edg/` user agent, which hid both for
  good while the count kept growing. The user-agent check is gone, and so are
  the branches for a missing review link.
- "Nineteen languages" became "twenty" in the README, the Firefox description,
  the store README and three twinprice.com sentences, updated in all twenty
  languages (units `f0aa5d`, `b3ecfc` and `8efd50` replace `74c103`, `5966f8`
  and `620ac0`).

### Tests

- `tests/i18n.test.js` expects twenty languages, checks Romanian's one, few and
  other forms for every counted string, the "de" from 20 on (1, 3, 19, 20, 105
  and 120 prices; 2, 5, 20 and 47 hours), and that `ro`, `ro-MD`, `ro_RO` and
  `mo` resolve to Romanian. The language menu tests expect 21 entries (Automatic
  plus twenty) in Chrome and Firefox, a Playwright case checks the Romanian popup
  and page prompt, and the goodbye-page test covers `ro-RO`.
- Two Playwright tests in `tests/e2e/extension.spec.js` check the offer's
  timeout in real time: an untouched offer is still there at four seconds and
  gone by eight; a hovered offer outlasts seven seconds and leaves after the
  pointer moves away; a pressed offer still shows its result and Undo seven
  seconds later, with a 2px success edge and an unchanged width.
- `tests/review-prompt.test.js` no longer expects Edge to stay silent: the Chrome
  package links the Chrome Web Store whatever the browser, and Rate it in the
  Firefox package opens Firefox Add-ons. New cases check that 150 converted
  pages ask on exactly the 5th, 40th and 100th, that counts of 17, 44 and 250
  never asked are asked once on the next page, and that an old `askedOnPage`
  flag counts as the ask at five. The Chrome and Firefox rating tests read
  `askedAt: 5`.
- A Chrome test checks that the result with Undo is still there at five seconds
  and gone by ten, leaving the converted prices in place, and that a hovered one
  outlasts nine seconds with Undo still working.
- Two Chrome tests make the tab look hidden to the content scripts (a script in
  the extension's isolated world overrides `document.visibilityState` and fires
  `visibilitychange`, since headless Chrome reports every tab as visible): an
  offer outlasts eight hidden seconds and leaves within six once shown, and a
  rating ask earned while hidden appears only when the tab is shown. Both fail
  with the visibility check removed. The Firefox rating test now closes the
  welcome tab that opens on install, which had left the test page in a
  background tab.
- The rating test now expects the result in the top-right corner and the ask
  8px below it, and a new test checks that a notice shown beside the offer sits
  below it and glides up to the corner when the offer is closed.
- Release validation on 2026-11-07: `npm run release` passed (project checks, 154
  unit tests, Firefox lint with 0 errors, 0 warnings and 0 notices, and both
  packages built); `npm run test:browser` 81 passed; `npm run test:browser:firefox`
  6 passed. One unit test still logs "Twinprice initialization failed" from its
  stand-in browser without `runtime.getURL`, as in 2.5.3; it passes.

### Website

- The home page is shorter. The four-part "Why Twinprice?" tour (Compare,
  Remember, Make it yours, Just one price) is gone; its colours-and-shape point
  became an item in the "Small addition. Everyday difference." list. The
  numbered section labels (01 / … 04 /), the real shopping-page screenshot and
  the Firefox Add-ons rating line under the hero buttons were removed.
- The install buttons name Brave and Vivaldi for visitors using them, Chrome on
  Android keeps the Chrome button, and the browser lists on the home and About
  pages say the Chrome Web Store version also works in Edge, Opera, Brave and
  Vivaldi.
- The README and privacy policy call the popup section by its label, "Convert a
  custom amount".

### Privacy

- The privacy policy (now effective November 7, 2026, version 2.5.4) says the
  rating-reminder data records which of the reminders, after 5, 40 and 100
  converted webpages, was last shown, instead of whether the one reminder was
  shown. The Chrome privacy-practices answer in `store/chrome/listing.md` says
  the same. Nothing new is stored or sent: it is still a count and a few
  answers, kept locally and used only to time the reminder.

## 2.5.3 - 2026-11-03

### Fixed

- Prices drawn as a bare integer element followed by a fraction element with the
  currency, with no separator between them, are converted whole. doz.pl's homepage
  tiles write 44,99 zł as `<span class="…price-major">44</span>` and
  `<span class="…price-minor">99 zł</span>`: the second span read as a complete
  "99 zł", so every tile was converted as 99 zł, while the product page, where the
  price is one text node, was right. Both parts must carry a price-part class
  (major/minor, int/dec, whole/fraction, cents), so a quantity beside a total is
  not joined to it.
- New Chrome test: an integer/fraction split tile, an int/dec split price and a
  quantity beside a total each get one badge with the right amount. It fails
  against 2.5.2 (the tile converts as 99 zł).
- The privacy policy records version 2.5.3; its text and effective date are unchanged.
- Validation: project checks, 153 of 153 unit tests, 74 of 74 Chrome tests and 6 of 6
  Firefox runtime tests pass; Firefox package validation reports no errors, warnings
  or notices. The first Firefox run failed one test, not captured; three reruns
  passed all 6.

## 2.5.2 - 2026-11-03

### Changed

- The rating request now also appears on the web page. The page whose conversion
  brings the count of helped pages to five shows "Enjoying Twinprice? Rate it ×"
  once, stacked above the conversion result so the result and its Undo stay put.
  Until now it was only a line in the popup footer, which people who convert from
  the page never saw. Rate it opens the browser's store from the background
  (`OPEN_REVIEW_PAGE`) and counts as rated; × ends the request, in the popup too;
  left alone it closes after 15 seconds and the popup line remains. People who
  already passed five pages are asked on their next converted page. Edge is still
  never asked. The three strings reuse the popup's wording in all nineteen
  languages (`page.review.*` in `translations-page.js`); these translations have
  not been reviewed by native speakers.

### Fixed

- Prices a shop loads after the first conversion pass, which the page watcher
  converts, now count as a helped page (`CurrencyPageConverter.onWatchedConversion`).
  Pages whose prices arrived late never counted toward the rating request.

### Tests

- Unit tests for the on-page request: asked once on the fifth page, asked on the
  next page for people already past five, only one ask when two tabs reach five
  together, never after an answer or in Edge, and Rate it opening the right store.
- Chrome tests: the request stacks above the result and Rate it opens the Chrome
  Web Store review page; × on the page hides the popup line too; prices added after
  the first pass are counted.
- Firefox runtime test: the fifth converted page shows the request, × removes it,
  and the stored state is dismissed and asked-on-page with the popup line hidden.
- `npm run release` passed: project checks, 153 unit tests, `web-ext lint` with
  0 errors, 0 warnings, 0 notices. `npm run test:browser` 73 passed;
  `npm run test:browser:firefox` 6 passed. One unit test still logs "Twinprice
  initialization failed" because its stand-in browser has no `runtime.getURL`, as
  in 2.5.1; the test passes.
- The privacy policy (version 2.5.2, effective November 3, 2026) and both store
  listing notes list the new locally stored asked-on-page flag; twinprice.com's
  privacy and What's new pages were regenerated.

## 2.5.1 - 2026-11-02

### Fixed

- The right-click entry for converting a highlighted price is now shown in the
  browser's language in all nineteen languages instead of always in English
  (`contextMenuConvertSelection` in `src/_locales`). The website's FAQ and guide
  quote the translated entry, and `tests/i18n.test.js` checks that they match.
- Traditional Chinese now names the AUTO source option as the popup shows it,
  Dutch labels recent pairs "Recent gebruikt", and the Italian website demo
  switch reads "Attivo"/"Disattivo" instead of English "On"/"Off".
  These translations have not been reviewed by native speakers.

## 2.5.0 - 2026-11-02

### Added

- Six interface languages: Czech, Indonesian, Malay, Thai, Vietnamese and Traditional Chinese, so the **Language** menu now offers nineteen. They translate the popup, the welcome page and everything Twinprice shows on web pages (`src/shared/translations-app.js`, `translations-page.js`). Czech has all four plural forms. The extensions' store name, summary and shortcut name (`src/_locales/{cs,id,ms,th,vi,zh_TW}/messages.json`) and the Chrome store descriptions (`store/listings/{cs,id,ms,th,vi,zh_TW}.md`) are translated too; the Firefox description stays in English, as for every other language. twinprice.com gains the same six languages (`website/i18n/*.json`, `build-i18n.mjs`, first published 2026-11-02).
- twinprice.com's demo lamp is priced in the currency of the page's language: 382,70 zł on the Polish page, ¥712.00 on the Simplified Chinese one, 2 225,00 Kč on the Czech one, and so on; English and the euro-area languages keep €89.00. It is the same €89 lamp at the demo's fixed example rates, so every conversion still agrees. Its own currency is left out of the **Show prices in** menu and the animation, which gains EUR, CZK, IDR, MYR, VND, CNY and TWD; a lamp not priced in euros starts out converted into euros. The rate note reads "1 PLN = 4,88 MXN", turned around when that keeps the number at 1 or more, and the screen-reader sentences name the lamp's own price instead of "89 euros" (`website/dist/demo.js`, `index.html`; the three affected sentences were moved to new keys in all nineteen `website/i18n` files, with their wording otherwise unchanged). Without JavaScript the page still shows the euro price. The selection demo and the "Compare at a glance" sample still show €89.00.
- Browsers set to Traditional Chinese now get it: `zh-Hant`, Taiwan, Hong Kong and Macau tags resolve to `zh-TW`, which used to fall back to Simplified Chinese. `zh-Hans` and every other Chinese tag still resolve to `zh-CN`. The goodbye page and the welcome page's help link follow.

### Fixed

- Four Indonesian and Malay website labels wrote "&amp;" where every other language writes "&" (browsers showed "&" either way), and the Firefox language names in the Indonesian and Traditional Chinese listing headers now match AMO ("Bahasa Indonesia", "正體中文 (繁體)").

### Release

- `privacy-policy.md` now says `(version 2.5.0)`, which the project check requires; its text and effective date (October 26, 2026) are unchanged, and the website's policy and What's new pages were regenerated. Nothing about stored data, permissions or network requests changed, so the store privacy answers are unchanged. 2.5.0 is a minor version because it adds interface languages, as 2.3.0 did.

### Tests

- `tests/i18n.test.js`: the add-on promises nineteen languages, Czech joins Polish and Ukrainian in needing every plural form, and Chinese tags resolve by script and region. The existing checks that every language translates every key with the same placeholders, and that the website guide quotes the extension's own button names, now cover the six new languages. `tests/onboarding.test.js`: Taiwan and Czech browsers get their own goodbye pages.
- `tests/e2e/language.spec.js`: the language menu has twenty entries (Automatic plus nineteen), and the popup and on-page prompt are checked in each new language. `tests/firefox/runtime.js`: the Firefox menu has twenty entries too.
- `npm run release`: project checks, 148 unit tests, Firefox lint (0 errors, 0 warnings, 0 notices), build and the final check passed, after an `npm run build` so the new release folder held both ZIPs. `npm run test:browser`: 70 passed. `npm run test:browser:firefox`: 5 passed. One unit test still logs "Twinprice initialization failed" (its stand-in browser has no `runtime.getURL`), as on 2.4.2; it passes. Store screenshots stay English-only; no localized sets were made.

## 2.4.2 - 2026-10-29

### Fixed

- A source currency chosen by hand no longer claims a bare number whose price block shows another currency right beside it. lfmall.co.kr writes `<span>1,064,700</span><span>원</span>`. With NZD chosen, the number alone matched as a bare NZD amount, so a Korean price of 1,064,700 won showed as ≈ 2 380 243,32 zł (the NZD rate) instead of ≈ 3 158 zł. The bare amount is now refused when its container holds a price marked in any currency, which automatic detection already required. Automatic mode was not affected: the page detects as KRW (domain, `lang="ko"` and 원 prices, 65 points, medium) and converts the split price from won.
- That container check now ignores Twinprice's own badges. It read the container's whole text, so a converted sibling's "≈ 2 560 000,00 zł" counted as a price marked in another currency. A bare price the shop re-rendered in the same block afterwards (a new size, a sale price update) was then refused. In automatic mode this affected bare prices on pages detected with high confidence. The first version of the fix above, commit 25ac9fb, extended it to every hand-chosen currency; that version was never released. The next version, abf5ca9, also unreleased, stopped reading a block after 200 raw characters. A block that already held a badge and opened with a long run of indentation was cut off before its "원", and the won price converted as the chosen currency again. Reading now stops once the trimmed text passes the 100 characters the check accepts.
- A discount split by React into "37" and "%" text nodes is no longer converted as a price of 37. The percent check only looked inside the number's own text node.
- Automatic detection no longer reads Twinprice's own output as the shop's. It runs again whenever the page changes, over the page's visible text, which by then held our badges ("≈ 25,00 €") and notices ("Detected: TRY", "1 TRY = 0.0200 EUR"). In converted-only mode the shop's own prices were also hidden from that text. A Turkish page known only by its language and four "TL" prices read as lira, medium confidence, 45 points, before converting. After converting in converted-only mode, once the notice closed, it read as euro at low confidence (30 points, all from our badges), and a lira price the page loaded next stayed unconverted. Detection now leaves out our badges and notices and counts the originals converted-only mode hides; the same page reads lira, medium, 45, before and after, in both display modes. This was in 2.4.1 and earlier.
- With a source currency chosen by hand, the on-page notice now names that currency. It named the page's detected currency, so lfmall said "converted from KRW" while every badge said NZD.

### Release

- `privacy-policy.md` now says `(version 2.4.2)`, which the project check requires; its text and effective date (October 26, 2026) are unchanged, and the website's policy and What's new pages were regenerated. Nothing about stored data, permissions or network requests changed, so the store privacy answers are unchanged.

### Tests

- `tests/detector.test.js`: a hand-chosen NZD must not take `1,064,700` beside a separate `원` but still takes it with no marker beside it, a split "37" + "%" is not a price, and a page-detection case for the lfmall product page (KRW, medium). The `원` and "%" cases fail on 2.4.1; the other two pass on it.
- `tests/e2e/bug-regressions.spec.js`: with USD chosen, a bare `1,064,700` beside a separate `원` stays unconverted, and a bare price re-rendered beside an already converted one converts again. It fails on 2.4.1 (the won price converts) and on 25ac9fb (the re-rendered price does not). A second test adds a won price to a block that opens with 220 spaces of indentation and already holds a badge; it must stay unconverted. It fails on abf5ca9. Two more tests, one per display mode, convert a Turkish page with four "TL" prices, close the notice and add a fifth price, which must convert. The converted-only one fails without the detection fix; the side-by-side one passes either way, because the original prices stay visible there.
- `tests/live-sites.json`: added the lfmall.co.kr product page, priceme.co.nz and computerdirect.co.nz. The headless KRW and NZD sweep on 2026-10-28 checked little: LF Mall passed in automatic mode (10 conversions from KRW). Coupang, Gmarket, SSG and six of the seven NZ shops (priceme.co.nz and computerdirect.co.nz among them) answered HTTP 403. Trade Me failed to load. On Naver Shopping and 11st the page control never appeared.
- The built extension on the live lfmall page, rates seeded at 1 KRW = 0.0029665 PLN and 1 NZD = 2.2355 PLN: in automatic mode the main price shows ≈ 3158,43 zł from KRW. With NZD chosen, the main price block is left alone, the "37%" badges no longer convert (183 conversions before, 120 after) and the notice says NZD. A sale price the page re-rendered beside a converted original price converted again; on 25ac9fb it did not.
- `npm run release`: project checks, 148 unit tests, Firefox lint (0 errors, 0 warnings, 0 notices), build and the final check passed. It had to follow an `npm run build`: the project check rejects a release folder that holds its notes but not yet both ZIPs, and runs before the build. `npm run test:browser`: 64 passed. `npm run test:browser:firefox`: 5 passed. One unit test still logs "Twinprice initialization failed" (its stand-in browser has no `runtime.getURL`), as on 2.4.1; it passes.

## 2.4.1 - 2026-10-28

### Fixed

- Shops in New Zealand, Australia, Canada, Singapore and Hong Kong that write prices with a plain `$` now convert. Twinprice detected the right currency from the domain and page language (for example priceme.co.nz: `.nz` plus `lang="en-NZ"`, 35 points, medium confidence), but `$` belonged only to USD and MXN, so not one price matched and the page reported "No confidently identified prices found". AUD, CAD, HKD, NZD and SGD now list `$` as a shared symbol (`sharedSymbols` in `src/shared/currencies.js`). It resolves only when the page names exactly one of them, and a page full of `$` prices corroborates that currency the way amazon.com's corroborates USD (priceme.co.nz now scores 65, and 40 of its 40 prices convert). With nothing else to go on, or with two dollars named, `$` still converts nothing. The popup still shows these currencies as NZ$, A$ and so on. Choosing NZD by hand now also reads `$` prices, but never the `$` inside US$ or A$.

### Release

- `privacy-policy.md` now says `(version 2.4.1)`, which the project check requires; its text and effective date (October 26, 2026) are unchanged, and the website's policy and What's new pages were regenerated. The store privacy answers still describe 2.4.0, since nothing they cover changed.

### Tests

- `tests/detector.test.js`: page-detection cases for a New Zealand price-comparison page and an Australian shop pricing in plain `$`, a US shop that must stay USD, a `$` page with no other signal and a `.co.nz` page with a US language that must convert nothing, and a hand-chosen NZD that reads `$` but not US$ or A$. The new cases fail on the previous source.
- `npm run release`: project checks, 148 unit tests, Firefox lint (0 errors, 0 warnings, 0 notices), build and the final check passed. `npm run test:browser`: 60 passed. `npm run test:browser:firefox`: 5 passed. One unit test still logs "Twinprice initialization failed" (its stand-in browser has no `runtime.getURL`), as on 2.4.0; it passes. The live priceme.co.nz page (text captured on 2026-10-28) was replayed through the old and new detector: 0 of 40 prices converted before, 40 of 40 after. computerdirect.co.nz was not checked because it showed a Cloudflare bot check.

## 2.4.0 - 2026-10-26

### Added

- **Report this website.** When a conversion fails for a reason that may be the website's (no prices found, the source currency not detected, or nothing converted), the on-page prompt, the conversion notice and the popup offer a one-press report. It sends the hostname, never the path, query, title or contents, plus the failure reason, extension version, browser, target currency and interface language to `https://twinprice.com/api/report`. A rate outage or a page already in the target currency offers no report. One report per page; pressing again just thanks you again.
- `website/worker.js`: the twinprice.com Worker now runs first for `/api/*` only. `POST /api/report` accepts extension origins only, checks every field against a closed format, applies a five-a-minute rate limit per visitor, and opens one GitHub issue per website (`Site report: <hostname>`, label `site-report`), adding later reports as comments. It needs a `GITHUB_TOKEN` secret; see `website/README.md`. If the `GITHUB_REPO` variable is missing from the live version, which happened once after secrets were edited in the Cloudflare dashboard, it falls back to `somewordshere/twinprice` instead of refusing every report.
- Firefox asks for the optional `browsingActivity` data-collection permission the first time someone reports. A press on a web page cannot show that prompt, so it opens a small Twinprice window (`popup/report.html`) whose button can. The popup opens the same window instead of asking itself, because Firefox can close a popup when its own prompt appears and the report would be lost. Chrome needs no permission and the manifest's host access is unchanged.

- Reports never publish internal hostnames. The extension refuses names with private endings (`.local`, `.corp`, `.internal`, `.lan`, `.home.arpa`, `.localhost`, `.test`, `.example` and others) before sending anything, and the Worker refuses the same endings plus any name that public DNS (Cloudflare's DNS-over-HTTPS resolver) does not know or that points only at private, loopback or link-local addresses. A DNS outage refuses the report rather than publishing an unchecked name. The extension shows "This page cannot be reported." for these.
- The Worker opens at most 20 new issues an hour across all visitors, counted with GitHub's own issue search, so a script that fakes the extension's origin from many addresses cannot flood the repository. Reports for a website that already has an open issue are still added to it; past the cap the extension says there were too many reports.

### Privacy

- New "Website reports" section in the privacy policy, and the README, the Chrome listing's privacy answers and every store listing now name the one exception to "the sites you visit never leave your browser". The policy, its Limited Use section and the Chrome listing's Limited Use answer now say that the hostname in a report the user sends is the one piece of user data people read and publish, with the press as the user's agreement, and describe the public-name check. Policy version 2.4.0, effective October 26, 2026; website policy pages regenerated.

### Fixed

- Middle-clicking **Rate it** in the popup's rating reminder now counts as rating, like a normal click. A middle click opens the store in a new tab but fires `auxclick` instead of `click`, so the reminder stayed and kept coming back.
- amazon.com in US dollars converts again. Its pages now name the currency only through `lang="en-us"`, and every price uses the shared `$` symbol, so detection stayed at low confidence and every dollar price was skipped. A store-suggestion pop-up with "100 zł" then made the Convert prompt quote złoty. A shared symbol such as `$` now corroborates a currency when exactly one other signal names it (here the page language), using the same marker rules as conversion, so "CA$" does not count for the dollar. The symbol still never picks between candidates on its own. 2.2.6 and 2.3.0 fail on the live page the same way, so this follows a change in Amazon's pages, not in the extension.
- amazon.com prices convert again when Amazon shows them with a currency code instead of a symbol, as it does for a delivery address outside the US ("PLN 34.98" for Poland). Amazon writes each price twice in one element, a screen-reader copy and a visible copy split across spans. Read together they ran into each other ("PLN 34.98PLN34.98") and matched nothing, so the search results' prices were skipped and a page could go without the Convert prompt. The converter now reads the screen-reader copy. A symbol such as $ happened to survive, which is why the same pages worked with US prices.
- Amazon's per-unit and struck-through list prices ("(PLN17.51/count)", "List: PLN 38.96") now convert too. Their visible copy sits whole inside an aria-hidden element, which the text pass never converts, and it also stopped the element from converting as a whole. These were skipped with $ prices as well.

### Tests

- New unit tests for the report Worker (`tests/site-report-worker.test.js`: issue then comment, closed format, extension-only CORS, rate limit, GitHub failure) and the background report service (`tests/site-report.test.js`: hostname only, no report for local or extension pages, Firefox consent window and decline, translated errors).
- The Worker tests also cover private endings, names public DNS does not know, intranet names published with private addresses, IPv4 and IPv6 address ranges, a DNS outage and the hourly cap. The background tests cover private endings and the popup opening Firefox's consent window. The Chrome and Firefox tests now use public-looking hostnames (`*.twinprice-fixture.com`, which Firefox maps to this machine with `network.dns.localDomains`), because `.test` and `.localhost` are refused.
- New Chrome tests (`tests/e2e/site-report.spec.js`) for the report from the on-page prompt, the conversion notice and the popup, including a refused (429) report and a second press that sends nothing. The browser-test harness now answers `twinprice.com/api/` inside the worker, so no test reaches the live endpoint.
- New Firefox runtime test: on a page that converts nothing, the notice's **Report this website** opens the consent window for that site and reason, and nothing is sent without consent. The test checks that consent is not already granted before it presses, so it can never file a real report. Firefox's own consent prompt cannot be driven from WebDriver, so the press on **Send report** after a yes is not covered there.
- New Chrome tests for **Rate it** with a left and a middle click: the link opens in a new tab, the reminder hides, "rated" is stored and the reminder stays gone. Until now only ✕ was tested. The middle-click test fails without the fix. A separate check in Chrome's real toolbar popup confirmed that "rated" is saved even when the popup closes straight after the click, and a check in Firefox confirmed the reminder appears after five pages, links to addons.mozilla.org and stays gone after ✕.
- New Chrome test with an amazon.com search result in US dollars, the shared `$` symbol and the złoty pop-up (`tests/fixtures/amazon-dollar.html`). It fails without the detector change, with the prompt quoting PLN. On live amazon.com in dollars the fix converted 74 prices with none skipped, against 1 before.
- New Chrome test with an amazon.com search result in PLN (`tests/fixtures/amazon-currency-code.html`), from Amazon's live markup. On live amazon.com with a Polish delivery address, the 2.2.6, 2.3.0 and 2.3.3 builds skipped every main search-result price; with the fix all 83 price elements converted.

## 2.3.3 - 2026-10-22

### Changed

- **Page options** now lists **Convert this site automatically**, **Convert all websites automatically** and **Show the on-page Convert button** right below **Enable converter**, ahead of the language, theme and price-display menus. **Converted price appearance** comes last, so the options that decide when prices convert no longer sit below the appearance editor.

### Privacy

- Policy version bumped to 2.3.3; the wording is unchanged. Website policy pages regenerated.

### Tests

- No test changes. A Chrome screenshot of the popup confirmed the new order.

## 2.3.2 - 2026-10-22

### Changed

- The on-page Convert prompt and the bottom notice ("Converted N prices") are 10% smaller: width, spacing, corners, text, buttons and close buttons all scale down together. The prompt is now 270 pixels wide instead of 300, and the notice at most 324 instead of 360. The selection button and converted prices are unchanged.

### Privacy

- Policy version bumped to 2.3.2; the wording is unchanged. Website policy pages regenerated.

### Tests

- No test changes. Before and after screenshots in Chrome confirmed both panels at 90% of their previous width and height.

## 2.3.1 - 2026-10-22

### Fixed

- Korean prices written with 원 after the amount now convert. Before, only ₩ and KRW were recognized, so a Korean shop such as ceragemmall.co.kr showed no prompt and converted nothing. Amounts in ten-thousands (290만원 is 2,900,000 won) and hundred-millions (3억원) convert at their full value, and the same applies to Japanese 万円 and 億円.
- A price whose currency is followed directly by a Korean or Japanese particle now converts: 6,000원부터 ("from 6,000 won") and 1,000円から ("from 1,000 yen"). Words that begin with 원 after a number, such as 3원칙 ("three principles"), are not taken for prices.

### Tests

- Detector unit tests for 원, 만, 억, 万, trailing particles, and the 원칙/원리 and Latin-word near misses.
- New Chrome test against the Ceragem event page's price block (`tests/fixtures/ceragem-won.html`), with the won added to the stubbed rate provider. The reported page was also checked live: all 8 of its won prices converted.

### Privacy

- Policy version bumped to 2.3.1; the wording is unchanged. Website policy pages regenerated.

## 2.3.0 - 2026-10-21

### Added

- Added **Convert all websites automatically** under **Page options** in the popup. When it is on, every website converts its prices as soon as they are detected, without the on-page prompt and without the "Converted N prices" notice. Prices that a page adds later, and pages reached by in-page navigation, convert the same way. It is off by default. Turning it on asks for access to all websites when the browser has not granted it, and stays off if that is declined. Turning it off restores the original prices on pages it converted and brings back the prompt there; websites chosen with **Convert this site automatically** keep converting. If an automatic conversion fails, the prompt appears instead (when it is turned on), so the page can still be converted by hand. The setting is stored with the other settings in sync storage (`autoConvertAllSites`, default `false`). The label, help text and status messages are translated into all thirteen languages.

### Privacy

- Policy version 2.3.0 describes the new setting: it is stored with the other preferences, it converts prices on every ordinary website without the prompt, and turning it on can request the same optional site access as **Activate my open tabs**. Nothing new leaves the device. Website policy pages regenerated, and the Chrome store privacy answers updated to match.

### Tests

- Unit tests for sanitizing and validating the new setting.
- New Chrome tests: with the setting on, a shop converts on load and a price added later converts, with no prompt and no notice; the popup switch stays off when site access is declined, then turns on, converts the open page silently, and when turned off restores the page and shows the prompt again.
- New Firefox runtime test: with the setting on, a real page converts on load with no prompt and no notice.
- The rate service passes the cache age it already measured to `buildSuccess`, so `cacheAgeMs` and the warning's `ageMs` come from one clock reading. `tests/rates.test.js` failed once when the two were read 1 millisecond apart.

## 2.2.6 - 2026-10-21

### Fixed

- How old a cached exchange rate is ("3 hours old") now appears in the chosen language. Before, it stayed in English in all twelve other languages, in the popup's rate line, the on-page prompt, notices and the tooltip on converted prices. The warnings about cached rates are translated too.
- Messages the extension's background sends to the popup and the welcome page now appear in the chosen language: why a page cannot use automatic conversion (for example a browser page, a local file or the rate provider's own site), conflicts between a target currency and a saved source currency, settings that could not be saved, and the welcome page's request to allow site access. Each still carries its English text as a fallback.
- On phones, the welcome page no longer scrolls sideways in Spanish, French and Brazilian Portuguese: the language menu, as wide as its longest option, can now shrink. The step numbers stay round instead of stretching into wide ovals on narrow screens.
- Korean text in the popup, the welcome page and the on-page prompt now wraps between words instead of breaking inside them. The on-page prompt, selection button and notices now declare the interface language, so screen readers and line breaking follow it rather than the shop's language.
- The popup's twinprice.com links and the welcome page's help link now open the website in the chosen language instead of always in English.
- Exchange rates and other numbers in the popup and on the page use the chosen language's decimal mark (1 USD = 0,9000 EUR in German). The rate in the quick converter and in the converted-price tooltip now shows four decimals like the rest of the popup.
- The keyboard shortcut's name on the browser's shortcuts page is translated.
- The website guide no longer tells you to open "Convert custom amount", which is not a visible control; it now points to the popup's Amount field, in all thirteen languages.

### Privacy

- Policy version bumped to 2.2.6; the wording is unchanged. Website policy pages regenerated.

### Tests

- Unit tests for the age wording in every language (including Polish and Ukrainian plural forms), for translating background replies with an English fallback, for locale-aware rate formatting, for the website links per language, and for the translated shortcut name. A scan fails if the background sends a key that has no English text, or a rate message the on-page prompt cannot translate. Another test checks that the guide on twinprice.com quotes the extension's own button and field names in every language.
- New Chrome tests: a 30-hour-old cached rate in German shows its age and warning in German with a German decimal mark; the popup's links, its site message and the on-page prompt follow Korean and switch back to English; the welcome page fits a 360-pixel screen with round step numbers and a help link in the page's language, for eight languages. Rate checks in existing tests now expect the four-decimal, locale-aware format.

## 2.2.5 - 2026-10-21

### Added

- Added Japanese, Korean and Simplified Chinese to the **Language** menu, so the interface now comes in thirteen languages. They translate the popup, the welcome page and everything the extension shows on a web page. With the language left on **Automatic**, a Japanese or Korean browser gets its own language, and a browser set to any kind of Chinese, including Traditional Chinese (zh-TW, zh-HK), gets Simplified Chinese, the only Chinese translation.
- Added the store name, summary and description in Japanese, Korean and Simplified Chinese (`src/_locales/{ja,ko,zh_CN}/messages.json`, `store/listings/{ja,ko,zh_CN}.md`). The Firefox description now lists all thirteen interface languages.
- twinprice.com is now published in Japanese (`/ja/`), Korean (`/ko/`) and Simplified Chinese (`/zh-CN/`), with the language menu, `hreflang` links and sitemap updated. Uninstalling with one of these languages opens the goodbye page in that language.

### Changed

- Korean text on twinprice.com now wraps between words instead of inside them.
- The website sitemap dates the new language pages from 2026-10-21, the day they first appear, instead of from the date of the first translations.

### Privacy

- Policy version bumped to 2.2.5; the wording is unchanged. Website policy pages regenerated.

### Tests

- Unit tests cover the new languages: matching ja-JP, ko-KR and every Chinese tag (zh, zh-Hans, zh-SG, zh-TW, zh-HK, zh-Hant-TW), the single plural form, the native names in the menu, and the goodbye page addresses `/ja/`, `/ko/` and `/zh-CN/`. The fallback-to-English cases now use Swedish and Norwegian, which have no translation.
- The Chrome and Firefox language-menu tests now expect fourteen entries (Automatic plus thirteen languages). A new Chrome test opens the on-page prompt and the popup in each of the three new languages.

### Repository

- Each `release/<version>/` folder now holds only its release notes and the Chrome and Firefox ZIPs. Notes were added for the nine versions that had none, and `release/README.md` documents the layout and a notes template.
- `npm run check` fails when a release folder lacks notes or a ZIP, contains an unpacked build, or when the README build badges point to an older release.
- Added `npm run release` (checks, Firefox lint, build and a final check) and `npm run build:video`. CI now uploads only the current version's ZIPs.
- Committed `store/`: listing text in every interface language, Chrome and Firefox dashboard answers, an AMO-formatted Firefox description, screenshots and the promo tile. Raw captures, the demo video file and the growth checklist stay local.
- Added `WHATS-NEW.md`, a plain-language changelog for users linked from the README, and a What's new page on twinprice.com linked from every footer. `website/sync-whats-new.mjs` rebuilds the page, and `npm run check` fails if it is missing the current version.

## 2.2.4 - 2026-10-14

### Changed

- Language, App theme and Price display under Page options now open the same dropdown as the currency fields, in place of the browser's plain menu. The list matches the popup in light and dark themes, marks the current choice, and works with the arrow keys, Home, End, Enter, Escape and typing the first letters of a choice.
- Uninstalling now opens the goodbye page in the extension's language instead of always in English. With the language left on Automatic it follows the browser's language, and it changes as soon as you pick another language in the popup. A language the website has no page for falls back to English.

### Privacy

- The Uninstalling section now says the goodbye page opens in the extension's interface language, so its address shows that language (for example `/de/goodbye/`). It still carries no identifiers, no other settings and no browsing information, and nothing is sent when the page opens.

### Tests

- Chrome browser tests now open the three dropdowns and pick from them with the mouse and the keyboard. Added unit tests for the goodbye page address in each language, for following the browser's language, and for updating when the language setting changes. A new test fails if the add-on offers a language the website has no goodbye page for.

## 2.2.3 - 2026-10-04

### Fixed

- Selecting a price that is already in your target currency no longer does nothing. A short notice now reads "This price is already in PLN", and the right-click action says the same and tells you to change the target currency. Before, the button stayed hidden and the right-click action reported that it could not identify the currency. The notice is translated into all ten interface languages.

### Tests

- Added Firefox tests that select a price with a real mouse drag and cover the Convert selection button, the right-click action, and the same-currency notice, including a price written with the currency code first (PLN 49.90). Added the matching Chrome test.

## 2.2.2 - 2026-10-02

### Added

- Added a **Language** menu to Page options and to the welcome page, with ten interface languages: English, German, Spanish, French, Italian, Dutch, Polish, Brazilian Portuguese, Turkish, and Ukrainian. It translates the popup, the welcome page, and everything the extension shows on a web page. **Automatic**, the default, follows the browser's language.
- Added the store name and summary in Italian, Dutch, Turkish, and Ukrainian, so every interface language also has a store listing.
- Currency names now appear in the chosen language.

### Changed

- The language is a new synchronized setting, saved with the other preferences. Messages that originate from the exchange-rate provider, such as a rate being unavailable, are still shown in English.

### Privacy

- The privacy policy now lists the interface language among the stored preferences. It is kept in browser storage like the other preferences and is never sent anywhere.

## 2.2.0 - 2026-09-28

### Added

- Added the store name and summary in Polish, German, Spanish, Brazilian Portuguese, and French, so each store can list Twinprice in the shopper's language. The extension's own screens remain in English.
- Added a one-line rating reminder to the popup footer. It appears only after conversions have worked on five different pages, never on webpages, and disappears for good once it is used or dismissed.
- Uninstalling now opens a goodbye page on twinprice.com with optional links for reporting what went wrong. The address carries no identifiers.

### Changed

- Reordered and enlarged the store screenshots so the first one shows a fully converted page, with prices readable in the store's small preview, and renamed the promo tile from its old name.

### Privacy

- Documented the local rating-reminder count and the uninstall page. Neither sends any data.

## 2.1.7 - 2026-09-23

### Changed

- Prepared Chrome and Firefox release packages as version 2.1.7 using the same runtime as 2.1.6.
- Updated the README version and download links.
- Restored the two screenshots removed during the 2.0 redesign into `screenshots/old/`, with their Git history recorded.

## 2.1.6 - 2026-09-15

### Added

- Added an App theme setting with system, light, and dark options.
- Synchronized the selected theme with the extension's existing settings and restored it whenever the popup reopens.

### Fixed

- Parse Indian digit grouping, Arabic-Indic digits, Arabic separators, and leading-decimal prices without converting numeric fragments from malformed values.
- Re-evaluate automatic currency detection when dynamic pages add prices without changing the URL.
- Refresh prices already on the page when a newer exchange-rate cache arrives.
- Convert visible prices rendered through `display: contents`.
- Reject selections containing multiple prices instead of silently converting only the first.

### Testing

- Added schema validation and real-browser coverage for system theme behavior, immediate theme changes, persistence across popup sessions, dynamic currency detection, live rate refreshes, visibility edge cases, and selection safety.

## 2.1.5 - 2026-09-15

- Show provider-supplied currency names during setup when the browser only knows the currency code.
- Request optional site access before activating existing tabs, show permission feedback, and allow retries.
- Contain conversion-control events so clicks and keyboard actions do not reach a shop's delegated controls.
- Refresh converted split prices when the site changes their original amount, preserving the latest price on undo in both display modes.
- Convert existing prices when a site reveals them through visibility attributes or styles.
- Preserve negative amounts and currency-specific three-decimal amounts, and reject malformed calculator input.
- Keep explicit foreign currency markers out of manual-source conversions and selections.
- Check popup content width and scrolling without assuming Chromium's surrounding viewport has the same width.

## 2.1.4 - 2026-09-10

- Made the popup title a clickable website link with keyboard focus styling.
- Separated footer text and the website link, and kept the keyboard shortcut together without overlap.

## 2.1.3 - 2026-09-10

- Moved the public website, popup link, welcome-page help, and extension homepage to https://twinprice.com/.
- Changed the popup heading and title to twinprice.com.
- Published the website on its custom domain and disabled the previous workers.dev address.

## 2.1.2 - 2026-09-10

- Added the Twinprice website to the toolbar popup and extension homepage metadata.
- Routed onboarding help through the website instead of linking directly to GitHub.
- Kept the website link beside the current-page label so the default popup fits without an extra scrollbar.
- The website remains a private preview requiring sign-in.

## 2.1.1 - 2026-09-05

Everything here is a promise the project was making and not keeping.

### Fixed

- The privacy policy told users to reach the developer "using the support contact shown on the store listing", and no such contact existed anywhere: a search for an email address across every tracked file returned nothing. It now points at the repository's issue tracker, which is open and answers, and warns that issues are public.
- The policy was still stamped version 1.9.2, five releases behind. `check-project.js` now asserts it records the shipping version, because it was the one versioned document nothing validated and it had silently drifted.
- The Firefox manifest declared `Twinprice - Currency Converter` while the live AMO listing reads `Twinprice - Currency Converter for Every Page`. The manifest now matches what users actually see, at exactly the 45 characters AMO allows.

### Added

- A support link on the onboarding page. The extension previously contained no outbound link of any kind, so a user who hit a mispriced page had nowhere to report it and the author had no signal that anything was wrong.
- A CI status badge in the README. Every push runs the unit suite, a Chromium Playwright suite, a real Firefox runtime test and `web-ext lint`, and none of that was visible to anyone reading the repository.

## 2.1.0 - 2026-09-04

Renamed from Currency Converter Pro to Twinprice. No runtime behaviour changed.

### Changed

- The extension is now called Twinprice. The old name was shared with two other Chrome Web Store listings, one of them an established extension with roughly 40,000 users and a 4.7-star rating, so searching the store for the exact name returned that listing first and this one second. The store title carries the descriptive tail `Currency Converter for Every Price on a Page` so the listing still matches what shoppers search for, while `short_name` keeps the browser's own extension list reading simply `Twinprice`.
- Release archives are now named `twinprice-<version>-<browser>.zip`. Archives published before this release keep the names they shipped under.
- The Firefox add-on ID is deliberately unchanged. It is the identity Mozilla keys the listing on, so changing it would orphan the existing add-on rather than rename it. The Chrome item ID is fixed by the store and is likewise unaffected, so installed copies update to the new name in place.

## 2.0.3 - 2026-08-28

Two detection fixes, both found by writing the regression tests that 2.0.2
should have shipped with.

### Fixed

- Turkish product pages could not resolve a price written as `TL`. A page scores 15 for naming its language and, in 2.0.2, 10 for a visible price marker — 25, just under the 30 needed for medium confidence. Only a listing grid with several prices cleared the bar, so a product page showing one price fell back to "select the source currency manually". What makes an ambiguous marker safe is the corroboration gate, which already requires an independent signal to have named the currency, not the halved weight that was applied on top of it. A corroborated marker now scores per occurrence like an unambiguous one, and a single price resolves.
- A price whose symbol sits one level deeper than its amount was converted twice, rendering as `$99.00 ≈ 89,10 € ≈ 89,10 €`. Markup such as `<p class="price"><span><b>$</b>99.00</span></p>` was planned once as the paragraph a price selector matched and once as the span a split text node nominated. The guard against overlapping plans skipped an element that wrapped an already-planned one but never an element wrapped by one; it is now symmetric, so a nested chain yields a single badge.

### Testing

- The four faults reported on 2026-08-27 are pinned against the markup of the sites that exposed them, with AZN and TRY seeded so the tests convert real manat and lira rather than a dollar stand-in.
- Replaced three one-off tests with matrices, because every one of those faults sat in a cell no test visited: a price-shape corpus holding one row per way a storefront has been seen to draw a price, plus noise that must stay untouched; a display-mode test asserting both modes against both rendering paths; and a page-detection table asserting the currency and confidence floor a page context must produce, with negative rows for a German recipe's teaspoons and an English "TL;DR". The corpus found the double conversion above on its first run.
- Undo is now held to restoring the page's markup byte for byte in both display modes, which matters more since "converted only" began moving the site's own nodes to hide them.
- Added tap.az, Turbo.az, Trendyol, Hepsiburada, and n11 to the live-site matrix, which covered twenty large Western and Asian markets and no market that writes prices with a word-like marker.

## 2.0.2 - 2026-08-28

A bug-fix release for three faults reported together: the on-page offer went
silent on single-page shops, two whole markets were undetectable, and the
"converted only" display option did nothing on a large class of sites.

### Fixed

- The on-page offer never returned after an in-page navigation. `applySitePreference` ran once, at `document_idle`, and nothing watched for routing afterwards unless the page had already been converted. On a single-page shop the first offer was therefore the only one a visitor ever got: dismiss it, or arrive through a client-side route change, and the extension stayed silent for the life of the tab. A route watcher now re-offers on `popstate`, `hashchange`, the Navigation API, and a one-second poll that backstops `history.pushState`, which fires no event of its own. A bare `#section` anchor is deliberately not treated as a navigation, so anchor clicks do not bring a dismissed offer back.
- Prices a site splits across bare text nodes were never converted. Server-rendered React writes an interpolated amount as `66 000<!-- --> ₼`: no child elements, and two text nodes that carry no price apart. Both split-price paths skipped any element with `childElementCount === 0`, and neither text node matched on its own. Because discovery reads `textContent`, such pages still offered to convert and then reported "No confidently identified prices found" — tap.az converted 0 of 28 visible prices. The guard now also accepts an element whose text is spread over more than one text node.
- Turkish prices were undetectable. `TRY` knew only the `₺` sign, while Turkish storefronts write `249,90 TL`. `TL` is now a recognised lira marker, but a context-required one, so a German recipe's "2 TL Zucker" is not read as two lira.
- "Converted only" left the original price on screen wherever it was split across elements. The appended-badge path never hid what the site had drawn, and the presentation update explicitly skipped the hide branch for those badges, so both display modes rendered identically. The badge now parks the site's own price nodes in a hidden element and hands them back when the setting changes or the conversion is undone. The default side-by-side mode still only appends, and does not touch the site's DOM.

### Changed

- Page-currency detection also weighs the price markers it can see. Storefronts that price in a symbol and never print an ISO code gave detection almost nothing to work with, which is what kept a context-required marker such as `TL` from ever resolving. Unambiguous markers now score on their own; ambiguous ones only corroborate a currency another signal has already named. A substring test precedes each pattern so currencies absent from the page cost no regex pass. This also lifts tap.az from medium to high confidence.

### Testing

- Added regression coverage for all four fixes: end-to-end tests for the re-offer after an in-page route change, for a price split across bare text nodes, and for "converted only" hiding and then restoring an element-split price; detector scenarios for a Turkish storefront, a German recipe that must not read as one, and a manat marketplace; and a registry test that an appended badge returns the price nodes it parked.

## 2.0.1 - 2026-08-18

A maintenance release. It carries the refactor that followed the 2.0.0 design
work, together with one fix for a conversion the popup would not perform.

### Fixed

- Swapping the currency pair failed with "The target ... matches your default source currency" on any site without a saved source override. The guard against a target that duplicates the default source compared the new target against the *previous* source, and the new target of a swap is always the old source, so it rejected every swap. It now compares against the source the same update saves, and still rejects the case where a remembered site's edit genuinely leaves the global source in place.

### Changed

- Price detection is about 1.7x faster. The symbol-group scan lowercased every marker and re-tested the context-required symbol set on each text node, then discarded both; they are now precomputed once per symbol group. Over a 5,000-text-node page mixing price and non-price content, the scan falls from roughly 48 ms to 27 ms, with byte-identical detection output. This is the local page scan only. Rate fetching is network-bound and cached, and is unchanged.
- Deduplicated three parts of the runtime into shared helpers: `background/http.js` for the timeout-and-abort fetch, `background/catalog-snapshot.js` for cached catalog reads, and `shared/content-script-resources.js` for manifest-derived script injection, which the popup and the background page-action service had each derived on their own.
- Reworked the README: added a table of contents, a development quick-start, and the declared Firefox minimums; shortened the release table; and removed the softmax confidence model, which its own text described as uncalibrated.

### Removed

- The `build-release.sh` and `build-release.ps1` wrappers. Both only ran `npm run build`, which is already cross-platform.
- Fourteen unreachable entries from module export objects. Every function and constant they named is still used inside its own module, so only the export line went.

### Packaging

- Added `npm run build:promo`, which renders the 440x280 Chrome Web Store small promo tile through Chromium from the extension's own gradient, glyph, and badge colours.

### Testing

- Added regression coverage for the swap fix: one test asserting that a global pair swap persists, and one pinning the remembered-site conflict that must still be refused.
- Store-asset capture runs against a realistic storefront fixture, the selection screenshot shows the converted amount, and the test catalog ordering is corrected.

## 2.0.0 - 2026-08-17

A design release. The popup is rebuilt around the live exchange rate, and the
on-page surfaces now share its visual language.

### Added

- The current exchange rate is shown in the popup header the moment it opens, in tabular monospace, with a freshness indicator that distinguishes a live rate from a cached or unavailable one.
- A seven-day rate sparkline, backed by a new rate-history service with its own cache, background refresh, and stale fallback. History failures are contained and never affect the live rate.
- Recent currency pairs are remembered and offered as one-tap chips.
- The on-page convert prompt now states the rate it would apply before the conversion is accepted.
- Source and target currencies carry a symbol disc. Currency symbols are used rather than flag emoji, which Windows does not ship and which do not map cleanly to currencies.

### Changed

- The custom-amount converter is always visible instead of collapsed behind a disclosure, and its result updates as you type.
- Page options is now the single disclosure in the popup; the converter, its amount row, and the primary action are permanently visible.
- Rebuilt the popup's colour and type systems on explicit tokens, replacing the ad-hoc scale and weights that had drifted.
- The page prompt, selection bubble, and toast moved onto the popup's palette so every surface reads as one product. Converted-price colours are unchanged, including any the user has customised.
- New extension icon: a single currency glyph on the brand blue, chosen to stay legible at the 16px toolbar size.

### Fixed

- The sparkline was invisible because `hidden` is reflected by `HTMLElement` but not `SVGElement`, so assigning it left the attribute in place.
- The target-currency list is now narrowed to currencies the rate provider can actually quote from first paint, rather than only after the converter was expanded.

### Testing

- Added rate-history unit coverage and end-to-end coverage for the rate hero and the prompt's rate line.
- Made the end-to-end suite hermetic by stubbing the rate provider inside the extension service worker. The suite previously called the live provider and asserted a fixed rate, so it failed whenever the real rate moved.
- Split screenshot capture into its own Playwright project so the test suite no longer writes image files, and added reproducible icon and store-asset tooling.

## 1.9.2 - 2026-08-11

### Changed

- Refactored the background runtime into small settings, site-preference, and page-action services while preserving the always-on detector, remembered-site behavior, fallback injection, and stale-registration cleanup.
- Centralized persisted-setting defaults and validation in one shared schema, and extracted popup save reconciliation and manifest-resource selection into focused controllers.
- Extracted conversion tracking and bounded mutation-root scheduling from the page converter so dynamic discovery and conversion use the same tested lifecycle rules.

### Fixed

- Kept SPA price discovery and conversion working across URL changes and scheduler restarts, including inside late-added open shadow roots, and promoted oversized mutation queues to a bounded full-page scan.
- Queued explicit full-page conversion behind an in-flight mutation scan instead of dropping it, while ensuring Restore invalidates both active and queued work.
- Applied display mode, color, and shape changes to existing conversion wrappers in place without restarting rate work or replacing converted elements.

### Testing

- Added focused schema, popup-controller, manifest-resource, conversion-registry, and mutation-scheduler unit coverage; verified the real Chrome worker import graph against Firefox's classic-script order.
- Expanded real-browser coverage for SPA-style dynamic content, late shadow roots, queued conversion races, Restore cancellation, and in-place presentation updates.

## 1.9.1 - 2026-08-05

### Fixed

- Fixed the toolbar popup collapsing to a narrow layout in Chrome and Firefox by restoring deterministic popup sizing.
- Kept expanded Page options usable within browser popup height limits by scrolling the popup content internally.
- Normalized color swatches and disclosure markers for Firefox rendering.

### Testing

- Added real Chrome action-popup coverage for popup width, horizontal overflow, and expanded-options scrolling.

## 1.9.0 - 2026-08-02

### Added

- Added converted-price text and background color controls, square/rounded/pill shapes, and a live before-and-after popup preview.
- Added real-time WCAG contrast guidance, keyboard-accessible controls, and a one-click appearance reset.

## 1.8.0 - 2026-07-27

### Added

- Added always-on local price detection for ordinary HTTP and HTTPS webpages.
- Added price-gated on-page prompts that appear only after a supported price is found.
- Added lightweight dynamic-page discovery so a prompt appears when a shopping page inserts a price later.
- Added background rate prefetching as soon as a source currency is detected.

### Changed

- Enabled the converter by default for new installations while preserving an existing user's explicit on/off setting.
- Returned to declarative webpage loading because automatic detection on every ordinary website is a core product requirement.
- Changed remembered websites from permission grants into automatic-conversion preferences; page detection remains available on other websites.
- Removed the obsolete 1.7.3 site-access reset notice and its popup UI.
- Made settings and popup startup use the cached or built-in currency catalog immediately while the provider catalog refreshes in the background.
- Made recent cached rates available immediately while fresh rates load in the background, retaining the seven-day hard limit.

### Privacy and permissions

- Disclosed required ordinary HTTP and HTTPS webpage access for the always-on local detector.
- Kept webpage contents, price values, URLs, and browsing history on the user's device; only ISO currency codes are sent for rate lookup.
- Updated the privacy policy, permission justifications, Store listing, and Limited Use statement for the always-on model.

### Testing

- Added browser coverage for automatic prompting on initially rendered and dynamically inserted prices.
- Retained conversion, undo, race-condition, accessibility, bounded-scan, and cross-browser regression coverage.

## 1.7.3 - 2026-07-27

### Added

- Added per-site source-currency retention for websites explicitly approved for automatic conversion.
- Added regression coverage for approved-site source retention, complete site-access removal, and the 1.7.2 broad-access migration.
- Added a one-time **Site access reset for privacy** notice for upgrades from versions 1.7.0 through 1.7.2, backed by transient boolean pending and notice flags that contain no website details.

### Changed

- Restored one-time page conversion through `activeTab` and `scripting`, with no required access to ordinary websites and no declarative all-sites content script.
- Changed automatic conversion to request optional access only for the exact website origin selected in **Page options**.
- Simplified the popup around the current site, currency pair, and one primary page-conversion action, and moved the global **Enable converter** switch into **Page options**.
- Made **Turn on and convert page** enable the converter and convert the current page in one action before reverting to **Convert page prices** for later runs.
- Changed **Convert custom amount** into a closed disclosure and now require an explicit source selection when `AUTO` has not identified a page currency.
- Made **Restore original prices** appear only when conversions exist and limited **Remove site access** to recovery from an unmatched permission or incomplete cleanup state.
- Clarified remembered websites as **automatic conversion paused** when the global converter is off without revoking their saved exact-origin access.
- Limited the on-page conversion prompt to pages where the user has already invoked or approved the extension.
- Preserved active conversions when prompt-only settings change and deliberately reconvert them when the currency pair or display mode changes.
- Made the page prompt, selection control, and conversion result keyboard-dismissible with focus restoration, persistent Undo, and reliable live-status announcements.
- Serialized popup setting saves and per-origin site-state mutations so concurrent actions cannot overwrite newer settings or strand another site's registration.
- Invalidated in-flight conversion work when settings change, the converter is disabled, or original prices are restored.

### Privacy

- Upgrades from versions 1.7.0 through 1.7.2 remove the legacy broad HTTP and HTTPS website grant before remembered-site registrations are reconciled.
- Those upgrades explicitly clear legacy automatic-site choices and their saved source currencies, then show the one-time reset notice; dismissing it deletes `siteAccessResetNotice` without storing website details.
- A transient `siteAccessResetPending` boolean retries an interrupted legacy cleanup at browser startup and is removed before the verified-reset notice is shown.
- Removing site access now unregisters automatic conversion, revokes the exact-origin permission, and deletes the remembered origin and its source-currency override.
- Returning an approved site to `AUTO` now persists automatic detection for that site instead of falling back to an unrelated global manual source.

## 1.7.2 - 2026-07-24

Reconstructed from `release/1.7.2/`. This version shipped but was never written
up; the notes below are read from the archive rather than recalled.

### Changed

- Moved the on-page conversion prompt from the bottom of the viewport to the top, and the selection control from the top to the bottom, so the two no longer competed for the same corner.
- Gave the converted value an entrance animation and the prompt a success pulse when a conversion lands.
- Extended the `prefers-reduced-motion` block to cover both new animations as well as the prompt, so a reduced-motion setting still disables everything that moves.

`content/styles.css` is the only file that differs from 1.7.1 apart from the version string.

## 1.7.1 - 2026-07-24

Reconstructed from `release/1.7.1/`. Released between 1.7.0 and 1.7.2; the exact
date was not recorded, so the date above is the day its archive was committed.

### Removed

- Removed the **Show the one-click control on webpages** checkbox from the popup. The on-page prompt now follows the global enabled state alone, rather than a second switch that could silently suppress it. A per-prompt setting returned later as `showPagePrompt`.

## 1.7.0 - 2026-07-24

Reconstructed from `release/1.7.0/`. Released after 1.6.2 on 2026-07-21 and
before 1.7.2; the exact date was not recorded, so the date above is the day its
archive was committed.

This is the first version to load the converter declaratively on every ordinary
webpage, and the beginning of the permission round trip that 1.7.3 reversed and
1.8.0 reinstated.

### Changed

- Replaced the optional `http://*/*` and `https://*/*` grants with required host permissions and a declarative `content_scripts` block, so the converter loaded on ordinary webpages without the user approving each site first.
- Changed remembered websites from "grants access only to this site, you can revoke it anytime" into "automatically converts this website when you revisit it", following that permission change.
- Reworded the popup's prompt toggle to **Show the one-click control on webpages**, and reworded the extension description around one-click control rather than per-site controls.

## 1.6.2 - 2026-07-21

### Added

- Added Chromium regression coverage for Allegro-style prices that split the whole amount and fractional digits across nested elements.
- Added detector coverage for incomplete decimal fragments and ambiguous currency-marker text near a valid price.

### Changed

- Kept locally saved website captures out of source control while retaining small purpose-built regression fixtures.
- Made linked product titles conservative during full-page conversion while preserving explicit selection conversion.

### Fixed

- Fixed Allegro prices such as `PLN 79.` plus a separate `00` node so the complete `PLN 79.00` price is converted as one value.
- Prevented model names such as `R134` from causing a second converted amount to be appended to an entire product row.
- Prevented currency values contained in linked product titles from being mistaken for sale prices.

### Packaging

- Built separate 1.6.2 Chrome and Firefox upload archives containing runtime files only.

## 1.6.1 - 2026-07-21

### Added

- Added a real Firefox browser test that installs the generated add-on, grants temporary page access from the toolbar, converts a live fixture page, and verifies exact undo behavior.
- Added regression coverage for Swiss prices whose currency label and amount are split across neutral, obfuscated elements.

### Changed

- Improved page-access diagnostics so protected Mozilla pages, browser-internal pages, PDF viewers, and genuine injection failures receive distinct explanations.
- Disabled remembered-site controls where Firefox cannot register the required origin pattern, while preserving one-click manual conversion.
- Added Firefox runtime coverage to the continuous-integration verification workflow.

### Fixed

- Fixed Chrome conversion on Digitec and similarly structured shops by recognizing marked prices even when the website splits `CHF` and the numeric amount into separate text nodes without semantic price attributes.
- Fixed one-off Firefox content-script injection by using extension-root paths while retaining relative paths for persistent content-script registration.
- Prevented a failed stylesheet injection from being hidden by the later script-injection attempt.

### Packaging

- Built separate 1.6.1 Chrome and Firefox upload archives containing runtime files only.

## 1.6.0 - 2026-07-14

### Added

- Added a Firefox Manifest V3 build generated from the same runtime source as Chrome.
- Added a shared browser API adapter so promise-based extension calls work consistently in Chrome and Firefox.
- Added separate Chrome and Firefox manifest overrides, including Mozilla Add-ons identity, minimum-version, and data-collection declarations.
- Added `build:chrome`, `build:firefox`, `lint:firefox`, and `run:firefox` development commands.

### Changed

- Moved shared runtime code into `src/` and now generate browser-specific unpacked builds in `dist/`.
- Split the background implementation into shared logic, a Chrome service-worker entry point, and a Firefox background-script declaration.
- Changed the Playwright suite to test the generated Chrome artifact instead of the repository root.
- Organized Store documentation by browser and historical archives by release version.
- Updated the privacy policy and permission documentation for both browsers, including Firefox's minimal website-content transmission declaration for detected ISO currency codes.

### Testing

- Added project checks for both manifest variants and enforced the shared extension API boundary.
- Validated the Firefox build with Mozilla `web-ext` with zero errors, warnings, or notices.
- Re-ran all unit, regression, and Chromium extension tests against the cross-browser source and generated package.

### Packaging

- Built separate 1.6.0 Chrome and Firefox upload archives containing runtime files only.

## 1.5.1 - 2026-07-14

### Added

- Replaced the long source and target currency dropdowns with searchable, keyboard-accessible currency comboboxes.

### Changed

- Refined popup dropdowns with custom chevrons, improved spacing, subtle depth, and clearer hover and focus feedback in both light and dark themes.
- Added restrained interaction animations for currency swapping, quick-conversion result updates, successful actions, and the **Page options** reveal.
- Added `prefers-reduced-motion` support so users who request reduced motion receive effectively instant transitions.
- Updated the Chrome Web Store summary and full description to match the current searchable selectors, quick converter, per-site permissions, cached-rate behavior, and privacy disclosures.

### Fixed

- Prevented the **Page options** animation from shaking or changing the popup width by avoiding frame-by-frame extension-window resizing.

### Packaging

- Built clean 1.5.1 Chrome Web Store archives from runtime files only and verified the Store ZIP manifest, root layout, and file list.

## 1.5.0 - 2026-07-10

### Added

- Added genuine remembered-site conversion using explicit, revocable per-origin permissions.
- Added persistent content-script registration for approved websites while retaining temporary `activeTab` access elsewhere.
- Added automatic handling for dynamic pages, same-tab navigation, lazy-loaded prices, and accessible open shadow roots.
- Added a standalone live amount converter to the popup with debounced input, international number parsing, currency-native precision, and detailed rate information.
- Added a Frankfurter currency catalog service that refreshes every 24 hours and remains available from cache when offline.
- Expanded manual conversion to the provider's active catalog while keeping automatic detection on a curated 50-currency set.
- Added recent-currency ordering, currency swapping, display modes, prompt preferences, keyboard shortcut support, toolbar conversion counts, and accessible status messaging.
- Added cached-rate provider metadata, cache age, stale-rate warnings after 48 hours, and a hard seven-day cache limit.
- Added timeouts and retry handling for exchange-rate requests.
- Added scan budgets, idle-time rescanning, and batched DOM processing for large or frequently changing pages.
- Added exact restoration of original page content when conversions are undone.
- Added Playwright coverage for the real unpacked extension, including popup initialization, settings persistence, production script injection, dynamic conversion, rate metadata, and exact undo.
- Added tests for currency formatting, the provider catalog, rate caching and timeouts, service-worker behavior, large-page scanning, and additional detector cases.
- Added CI browser testing, failure traces, reproducible package scripts, project verification, `.gitignore`, and an MIT license.

### Changed

- Centralized currency formatting and now use ISO 4217 precision, including zero-decimal JPY and three-decimal KWD.
- Prioritized visible price-like elements instead of broadly scanning every `span`, `strong`, and `b` element.
- Limited scans to bounded numbers of inspected nodes, candidate nodes, and split-price candidates to reduce page stalls.
- Filtered hidden, inert, editable, and extension-owned content from conversion.
- Added validation so unavailable manual currency pairs are rejected before settings are saved.
- Filtered target currencies to rates actually returned for the selected source.
- Replaced the source-currency datalist with a native selector so `AUTO` can reliably be changed and the selection survives list refreshes.
- Shortened `AUTO - Detect automatically` to `AUTO`.
- Increased the popup width from 380 px to 420 px and tightened spacing to avoid scrolling at a 600 px popup height.
- Streamlined the popup around the primary workflows:
  - Added a visible **Page conversion** toggle label.
  - Renamed the main action to **Convert page prices**.
  - Moved advanced settings into a collapsed **Page options** section.
  - Showed **Undo conversion** only when conversions exist.
  - Showed **Forget site** only for remembered websites.
  - Shortened visible rate metadata while retaining full details in tooltips.
  - Added distinct amber styling for stale-rate warnings.
- Refined the quick-conversion section to look less templated:
  - Removed the blue gradient card.
  - Replaced the bright result treatment with a neutral surface.
  - Renamed **Quick conversion** to **Convert an amount**.
  - Renamed **Converted amount** to **Result**.
  - Replaced the AUTO error state with a quiet dash and helper text.
  - Reduced radii, weight, and visual emphasis and made the swap control more neutral.
- Removed the favorite-currency feature and star button, expanded the target selector, and cleaned up previously stored favorites.
- Updated the README, project structure reference, store listing, privacy policy, and Chrome Web Store privacy disclosures to match current behavior.

### Fixed

- Fixed timing-related browser-test flakiness.
- Prevented stale asynchronous scans from modifying text that changed before conversion completed.
- Improved large-page behavior by collapsing excessive mutation roots into a bounded page scan and warning when the scan limit is reached.
- Preserved selected currencies during rate and catalog refreshes.

### Removed

- Removed the obsolete Edge/CDP preview harness after real-extension Playwright coverage replaced it.
- Removed development-only clutter from the workspace: `node_modules`, downloaded website captures, generated Playwright reports, `.DS_Store`, and unused icon concepts and variants.
- Kept source code, tests, documentation, store screenshots, runtime icons, historical release ZIPs, and the current unpacked release.
- Reduced the working project size from approximately 52.6 MB to 6.6 MB. The packaged extension remained approximately 43 KB compressed and 115 KB unpacked at the time of measurement.

### Packaging

- Rebuilt the Chrome Web Store archive with runtime files only and excluded tests and development artifacts.

## 1.4.2 - 2026-06-22

### Changed

- Increased the extension version from 1.4.1 to 1.4.2.

### Packaging

- Rebuilt a clean Chrome Web Store ZIP containing runtime files only.
- Confirmed validation and regression tests passed.

## 1.4.1 - 2026-06-22

### Security

- Removed broad access to all HTTP and HTTPS websites.
- Added `activeTab` and `scripting` so normal page access begins only after an explicit toolbar, context-menu, or keyboard action.
- Kept permanent host access only for the Frankfurter exchange-rate API.

### Changed

- Updated popup, content-script, service-worker, and message flow to inject page-conversion code only when required.
- Documented Chrome Web Store justifications for `activeTab`, `scripting`, and the extension's single purpose.

### Packaging

- Rebuilt the Chrome Web Store package without tests or development files.

## 1.4.0 - 2026-06-22

### Fixed

- Prevented `AMD` in product names from being interpreted as a currency.
- Excluded stock quantities, delivery dates, ratings, and availability counts from price conversion.
- Fixed split prices such as `3 999 UAH` so the converted value appears after the complete original amount.
- Added number boundaries to avoid interpreting product model numbers as prices.

### Added

- Added detector regression tests for the false-positive and split-price cases.
- Added a Material-inspired dollar/euro exchange icon with required 16, 32, 48, and 128 px runtime sizes.
- Added icon-processing and release-packaging scripts.

### Packaging

- Created the first runtime-only Chrome Web Store ZIP for version 1.4.0.
- Excluded tests and unnecessary development files from the upload archive.
