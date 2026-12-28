# What's new in Twinprice

Changes you can see, newest first. The technical history for developers is in
[CHANGELOG.md](CHANGELOG.md). There was no 2.2.1. Before 2.1.0, Twinprice was
called Currency Converter Pro.

## 2.10.7 · December 28, 2026

- Pages with many prices convert faster. A page with 1,500 products takes about a fifth less time than in 2.10.5.
- Prices in menus and tabs that open in quick steps are converted at once. In 2.10.6 some of them took a second.

## 2.10.6 · December 28, 2026

- Websites that move their whole page all the time, for example with scroll effects, no longer keep your computer busy after prices are converted.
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

## 2.10.5 · December 24, 2026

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

## 2.10.4 · December 23, 2026

- Converted prices keep up when a website changes a price by itself, for example when you pick another size or color. Before, the old price could stay on the page, even after **Restore original prices**.
- Converting prices no longer causes errors on websites that later remove those prices themselves.
- On websites that open the next page without reloading, new prices are converted, websites set to **Convert automatically** do so on every page, and the offer to convert appears even when prices load late.
- Repeated prices, such as in image carousels, change with your currency and go back to the original with the rest.
- Selecting a price with Shift in a text editor no longer moves the cursor out, so what you type next stays in the text.
- "15 000 F CFA" is read with every kind of space French websites put in it.
- Prices inside some website building blocks that were skipped before are converted.
- The number on the Twinprice button goes down when prices leave the page, and pages Chrome loads ahead of time no longer change it.
- Holding an arrow key on a color slider no longer ends in an error and a lost color.
- If your computer's clock was set back, Twinprice gets new exchange rates instead of keeping old ones.
- Your currency is no longer changed to euros when the currency list cannot be loaded.
- When you turn Twinprice on for the tabs you already have open, one tab that does not answer no longer holds up the others.
- **Undo** on a page left open while Twinprice was updated no longer says that it failed.

## 2.10.3 · December 23, 2026

- A price range such as "$80-120" keeps both converted prices. Before, the second one went missing when the page was converted again, when you changed your currency or when the exchange rates were updated.
- Ranges written without spaces are read correctly. "10€-20€" no longer shows a negative price, and "$50K-$70K", "10 zł-20 zł" and "₹50 L-₹1 Cr" show both prices at their full size.
- Amounts below one with three decimals are right: 0.125 was converted as 125, in the Twinprice window and in some ranges on websites.
- "$5 million" and "$5 trillion" read correctly on websites that style the word separately. Before, **Converted only** could show "4.500.000 € million".
- "$49.99 CAD" is no longer converted as US dollars when you chose US dollars as the source currency, and "12 €50" on French websites is 12.50 euros.
- A tab you left open converts with the newest exchange rate, not the one from when you opened it.
- The number on the Twinprice button counts prices that load while you scroll.
- **Convert selected currency** in the right-click menu works in embedded frames and text fields.
- Code examples with colored text are no longer converted.
- **Undo** after **Not on this site** keeps working if you changed your currency in between.
- In a browser set to Turkish, prices written in capitals are read correctly, and searching the currency list finds currencies such as INR. The search also ignores accents.
- Twinprice no longer waits endlessly when the exchange rate service stops answering halfway.

## 2.10.2 · December 23, 2026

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

## 2.10.1 · December 22, 2026

- Changing a setting under **Page options** no longer makes the Twinprice window lag, most noticeably when you turned **Show conversion notification** on and off a few times. The converted amount and the rate at the top no longer flash each time.
- The switch or menu you are using stays in place when a message appears above it. Before, the message pushed it away from the pointer.
- Turning on **Show conversion notification** now checks the page you are on for prices once instead of twice.
- The welcome page is balanced: every card has the same space on the left and right. Before, the step numbers pushed everything to the right. The numbers and round buttons also sit level with their text, and the button that isn't selected no longer looks like a grey dot in dark mode.

## 2.10.0 · December 22, 2026

- The offer to convert has a new button, **Never show this**, which turns it off on every website. You can undo it right away, or turn it back on under **Page options** with **Show conversion notification**.
- Colors you pick for converted prices are now saved. In Firefox on Windows, choosing a color closed the Twinprice window and the color was lost. The colors now open inside the window, with twelve ready-made ones and sliders for your own.
- You can turn off the background behind converted prices, so they appear as plain colored text: **Show a background behind converted prices**, under **Converted price appearance**.
- **Report this website** now also sends which currency Twinprice found on the page and whether you picked the source currency yourself, so problems are easier to fix. You can add the page's address by ticking **Include this page's address**. It is off unless you tick it, shows exactly what would be sent, and leaves out everything after "?" or "#". Reports are public.
- If you picked a source currency yourself and the page clearly uses another one, Twinprice no longer suggests reporting the website, because the website is not the problem.
- **Page options** is easier to read. Three switches for every website come first: **Twinprice is on** (it was called **Enable converter**), **Show conversion notification** (it was called **Show the on-page Convert button**) and **Convert all websites automatically**. Below them, one menu decides what happens on the website you are visiting: **Same as all websites**, **Convert automatically** or **Don't offer here**. Your earlier choices are kept.
- The popup no longer shows the "Choose a source currency" row. The amount converter appears once a currency is picked or found on the page.
- The cards on the welcome page line up.

## 2.9.1 · December 21, 2026

- Twinprice is faster and lighter on your browser. On pages that keep changing, such as shops with sliding banners or endless scrolling, it now uses about 45% less processing time: 1.1 seconds instead of 2.0 over 8 seconds of activity in our tests. A page with 6,000 prices converts 11% faster and a saved Amazon page 13% faster. Other shop pages we tested convert about as fast as before. Every price converts exactly as it did in 2.9.0.
- Under the hood, Twinprice now remembers a page's currency for a few seconds while the page changes, instead of reading the whole page again after every change. It also remembers text it has already read, prepares number formats and price tooltips once instead of for every price, and no longer reads the same text twice while scanning, so on very long pages more prices are reached in each pass.
- Money named together with its country now converts in that country's currency: "100 دينار كويتي" is Kuwaiti dinars on an Algerian page, "100 pesos argentinos" is Argentine pesos on a Chilean page, "100 dollars américains" is US dollars on a Quebec page, and "100元人民幣" is Chinese yuan on a Taiwanese page.
- "RD $ 125" with a space now converts as Dominican pesos. Before, it was read in the page's own dollar or peso, up to about 60 times its value.
- On West and Central African pages, "CFA 2" (a football division), "Level 2 CFA" (a finance exam) and exchange rates such as "1 CFA = 0,0015 €" are no longer converted as francs.

## 2.9.0 · December 18, 2026

- Twinprice now recognizes prices in 60 currencies on web pages, up from 54. The new ones are the Russian ruble, the West and Central African CFA francs, the Algerian and Iraqi dinars and the Dominican peso. If your browser is set to Russia, Senegal, Cameroon, Algeria, Iraq or the Dominican Republic, a new install starts with that country's currency.
- Many more ways of writing prices now convert, such as Indian and Pakistani "Rs.", Vietnamese "đ", Thai "บาท", Egyptian "LE", Kenyan "Kshs", Israeli "NIS", Saudi Arabia's new riyal sign, eBay's "US $" and "C $", and prices written with Hindi, Bengali, Thai and other scripts' own digits.
- Taiwanese shops such as PChome, momo and books.com.tw now convert their "$" and "元" prices as New Taiwan dollars. Before, they converted nothing.
- Amounts with a size word convert at their full size: "$1.5 million", "₹ 6.49 Lakh", "R$ 15 mil", "€ 1,5 Mio.", "$50K", "Rp150rb", "1万5千円" and "3억 5천만원". Before, "$1.5 million" converted as $1.50.
- Price ranges convert at both ends: "¥99-199", "99-149 kr", "₹ 6.49 - 9.64 Lakh", "$110 to $170 million" and "$45-60/hr".
- On a shop whose currency Twinprice knows, prices written without a currency sign convert too: Swedish "1 390:-", "2 990,-", Thai "1,290.-", Swiss "29.-", British "85p" and American "99¢". French "2€99" converts on any page.
- Also newly converted: prices at the end of a sentence ("It costs $71,000."), prices with a plus ("$69.99+"), unit prices ("$3.499/gal", "145.9p/litre", "28,9 ct/kWh"), very small amounts ("$0.00001234"), and prices whose cents are written small and raised.
- The currency lists in the Twinprice window and on the welcome page show currencies only. The rate provider recently added crypto coins and precious metals, which appeared in the lists. If you had chosen one of them, Twinprice switches back to its default currency.
- IKEA prices now convert where you see them. On IKEA's US store the converted prices were hidden, and IKEA Saudi Arabia converted none.
- Fewer things that aren't prices get converted: model names ("Audi RS5", "PHP 8.4"), measurements ("1.26 W/kg", "500 ml"), octane ratings ("RON 95"), times and dates on flight boards and market pages, sports scores and league tables, video frame rates ("4K 60p"), formulas written between dollar signs, footnote markers such as "[6]", phone numbers, and counts such as "128 results" or "3 items in your cart".
- Fewer amounts that were far off: "1 290 lei" on Moldovan shops is no longer converted as Romanian lei, about four times its value, "Cheeseburger $2.39 300 Cal" is no longer 239,300 dollars, "Set of 2 € 9,99" is 9.99 euros instead of 2, "$50 bi-weekly" is no longer 50 billion dollars, and Dutch fuel prices such as "€ 2,335" are per litre instead of 2,335 euros.
- Twinprice is better at telling which currency a page uses. Arabic pages are no longer taken for Argentine ones, and an article that mentions "CAD" (computer-aided design) or "SGD" no longer turns every "$" on the page into Canadian or Singapore dollars.
- The Twinprice window is easier to read: none of its text is smaller than 11 pixels, the **Page options** heading stays readable on pages where the options can't be used, and the window, welcome page and report page use your system's font.

## 2.8.4 · December 17, 2026

- On some sites, such as the used-car site Guazi, pressing **Convert prices** did nothing. Twinprice's buttons now work there, and the site no longer sees your clicks on them.

## 2.8.3 · December 16, 2026

- Prices on Chinese shopping sites now convert. On Pinduoduo, 1688, Suning, Dangdang, Huawei Vmall and NetEase Yanxuan, Twinprice could not tell whether "¥" meant Chinese yuan or Japanese yen, so it didn't offer to convert. It now recognizes these shops and other pages written in Simplified Chinese. Taobao, Tmall, Gome and SMZDM keep working as before.
- Prices written with 元, such as "9.9元", now convert on Chinese pages. So do prices written right next to other words, such as "现价¥4299" or "¥99起".
- On pages that take a long time to load, the offer to convert now appears once the page has finished loading. Before, it didn't appear if the prices weren't visible yet when Twinprice first looked.
- Prices written as "RMB 15,999", as on Apple's Chinese store, now convert.
- Counts such as "共 4775 款" (4775 models) are no longer converted as if they were prices.
- Japanese shops are unaffected: on a page in Japanese, "¥" is still read as yen.

## 2.8.2 · December 8, 2026

- Twinprice now comes in fifteen languages: English, Czech, German, Spanish, French, Italian, Malay, Dutch, Polish, Brazilian Portuguese, Turkish, Ukrainian, Japanese, Korean and Simplified Chinese.
- If your browser uses Indonesian, Romanian, Thai, Uzbek or Vietnamese, Twinprice now appears in English. Latin American Spanish now gets the Spanish of Spain, and Traditional Chinese gets Simplified Chinese. If you had chosen one of these languages under **Language** in Page options, Twinprice goes back to following your browser. twinprice.com is still available in all of these languages.

## 2.8.1 · December 8, 2026

- In the Chrome Web Store, Twinprice is now listed as "Currency Converter: See Prices in Your Currency - Twinprice", in your language. Nothing else changes.

## 2.8.0 · December 8, 2026

- After you convert a page, the on-page offer suggests **Always convert on this site**. One press and that shop converts on every visit, without asking.
- Don't want Twinprice on a site? Press **Not on this site** under the offer and it stays away from that site. **Undo** brings it back right away, and **Don't offer on this site** in the popup's Page options switches it back later.
- The welcome page now asks how Twinprice should work: ask on each site, or convert every site automatically.
- When Twinprice asks for a rating, it first asks whether it's working well for you. If it isn't, it offers to report the website or opens the help page instead.
- The Twinprice window shows how many prices it has converted for you and since when. The count stays on your device.
- Prices in Chilean pesos, Colombian pesos and Peruvian soles now convert on shops in Chile, Colombia and Peru. New users in those countries get their own currency as the default.
- Prices written as "kr. 1.299,00" now convert on Danish, Norwegian and Swedish pages. A price range such as "$99 - $149" no longer shows the second price as a negative amount.
- The new text was translated without review by native speakers; corrections are welcome.

## 2.7.3 · November 25, 2026

- Prices in eBay US search results now convert automatically. Twinprice used to say it could not tell which currency the page used, because those results show only "$" without saying which dollar.

## 2.7.2 · November 24, 2026

- With **Price display** set to show converted prices only, prices that a shop draws in several pieces (such as a currency sign and an amount) no longer get in the way of the shop. Some shops could stop updating those prices, or show an error, after you changed a product option. **Undo** still puts the page back exactly as it was.
- If a page shows prices in two currencies and the rates for one of them can't be loaded, Twinprice still converts the others and now says which currency it could not convert, instead of only reporting success.
- Shops in Croatia and Bulgaria, which use the euro, are now recognized as euro shops from their web address and language, so more of their prices convert.
- Words such as "Try" on a button or "AMD" in a processor name no longer make Twinprice think a page is priced in Turkish lira or Armenian dram.
- Just after you install Twinprice, the exchange rate is no longer marked as old when it was loaded minutes earlier.
- The Twinprice window no longer keeps saying it is converting when the rate service can't be reached; it says so instead. It also no longer shows the previous currency pair's rate chart.

## 2.7.1 · November 24, 2026

- Twinprice works again in Chrome and Microsoft Edge. With version 2.7.0 from the Chrome Web Store, Twinprice could not load exchange rates: its window said "The rate service could not be reached" and prices on pages did not convert. The Chrome Web Store had received the Firefox version by mistake. Nothing changes in Firefox.

## 2.7.0 · November 23, 2026

- Choose **Español (Latinoamérica)** under **Language** in Page options. The popup, welcome page, and on-page controls use Latin American Spanish terminology and number formatting. Automatic language selection also recognizes regional settings such as Spanish for Mexico and Argentina.
- The website and help guides are available in Latin American Spanish at [twinprice.com/es-419/](https://twinprice.com/es-419/).

## 2.6.0 · November 11, 2026

- Twinprice now speaks Uzbek in Latin script. Choose **O‘zbekcha** under **Language** in Page options to use it in the popup, welcome page, and on-page controls. The website and help guides are available in Uzbek at [twinprice.com/uz/](https://twinprice.com/uz/).

## 2.5.5 · November 11, 2026

- Twinprice now recognizes Argentine peso prices on Alquiler Argentina. A nightly price like $90.000 converts from 90,000 pesos.

## 2.5.4 · November 7, 2026

- Twinprice now speaks Romanian, so you can choose from twenty languages under **Language** in Page options. If your browser is set to Romanian, Twinprice uses it on its own. twinprice.com is available in Romanian too, with the demo lamp priced in lei. The translation was written without review by a native speaker; corrections are welcome.
- The offer to convert a page's prices now goes away by itself after six seconds if you don't use it. It waits while your mouse is over it or you are using it with the keyboard, and once you press **Convert prices** it stays to show the result and **Undo**. You can still convert the page from the Twinprice window or with Ctrl+Shift+Y. The six seconds only count while you are looking at the tab, so a shop you open in a background tab still shows the offer when you switch to it.
- After a successful conversion, the offer's green edge is a little thicker, so it is easier to see that it worked.
- Twinprice's messages on the page, such as the conversion result with **Undo**, now appear in the top-right corner, below the offer, instead of at the bottom right. The result with **Undo** now goes away after eight seconds instead of staying until you close it, and no message disappears while your mouse is over it. You can still undo a conversion later with **Restore original prices** in the Twinprice window. The question asking you to rate Twinprice appears below the result and fades in and out gently instead of popping up.
- The question asking you to rate Twinprice now comes after 5, 40 and 100 pages where it converted prices, instead of only after 5. If you answer it, with **Rate it** or ×, you won't be asked again.
- If you use Twinprice in Microsoft Edge, you now get the same question about rating it, and the **Rate it** link in the Twinprice window, as in other browsers. Both open the Chrome Web Store, where Twinprice for Edge comes from.

## 2.5.3 · November 3, 2026

- Prices that a shop shows with the cents in a separate, smaller part, such as 44 and 99 zł for 44,99 zł, now convert at the full amount. On the doz.pl homepage, every product was converted as if it cost only the cents part, 99 zł, while product pages were right.

## 2.5.2 · November 3, 2026

- After Twinprice has converted prices on five pages, it now asks once, right on the page, whether you'd like to rate it: "Enjoying Twinprice? **Rate it**". The question appears above the conversion message, so **Undo** stays where it was. **Rate it** opens the store's review page, × means you won't be asked again, and if you ignore it, it goes away by itself. Until now the question only appeared at the bottom of the Twinprice window, where many people never saw it. The translations were written without review by native speakers; corrections are welcome.
- Prices that a shop loads a moment after the page appears now count toward those five pages too.

## 2.5.1 · November 2, 2026

- The right-click menu entry for converting a highlighted price now appears in your browser's language. Before, it was always in English.
- A few words that were still in English, or didn't match what Twinprice shows, are now translated: the recent currency pairs in Dutch, a hint about AUTO in Traditional Chinese, and the demo switch on the Italian twinprice.com page. The translations were written without review by native speakers; corrections are welcome.

## 2.5.0 · November 2, 2026

- Twinprice now speaks Czech, Indonesian, Malay, Thai, Vietnamese and Traditional Chinese, so you can choose from nineteen languages under **Language** in Page options. The translations were written without review by native speakers; corrections are welcome.
- If your browser is set to Chinese for Taiwan, Hong Kong or Macau, Twinprice now uses Traditional Chinese on its own. Before, it always showed Simplified Chinese.
- twinprice.com is available in the same six new languages, and the demo lamp on its front page is priced in the currency of the page's language, such as złoty on the Polish page.

## 2.4.2 · October 29, 2026

- If you choose the source currency yourself, prices a page clearly shows in another currency are no longer converted as if they were in yours. On a Korean shop such as lfmall.co.kr, with the New Zealand dollar chosen, a price of 1,064,700 won was converted as 1,064,700 New Zealand dollars.
- Discount badges such as "37%" are no longer converted as a price of 37.
- With the source currency chosen yourself, the message after converting now names that currency instead of the one the page seemed to use.
- On some pages whose prices show no currency sign, a price the shop changes after Twinprice converted the prices around it, for example when you pick another size, now converts too.
- In the mode that shows only converted prices, a page whose currency Twinprice recognized now keeps it. Before, its own converted prices could make it lose track of the shop's currency, and prices the page loaded later, such as while scrolling, stayed unconverted.

## 2.4.1 · October 28, 2026

- Shops in New Zealand, Australia, Canada, Singapore and Hong Kong that show prices with just a $ sign, such as priceme.co.nz, now convert. Twinprice found the right currency on these pages but converted none of the prices.
- If you choose the New Zealand, Australian, Canadian, Singapore or Hong Kong dollar as the source currency yourself, prices with just a $ sign now convert too.

## 2.4.0 · October 26, 2026

- New: when Twinprice can't convert a page, the message now offers **Report this website**. One press sends only the website's name, such as shop.example, to twinprice.com so the problem can be fixed. Nothing else from the page is sent, and nothing is sent unless you press it. The popup offers the same button when it finds no prices. Websites that only exist inside a company or home network are never reported.
- In Firefox, your first report asks for your permission once.
- amazon.com prices in US dollars convert again. So do Amazon prices shown with a currency code, such as PLN 34.98, including prices per unit and crossed-out list prices.
- Middle-clicking **Rate it** in the rating reminder now counts, so the reminder no longer comes back.

## 2.3.3 · October 22, 2026

- In **Page options**, the switches for converting automatically and for the on-page Convert button now come right after **Enable converter**, so you no longer have to scroll past the color settings to find them.

## 2.3.2 · October 22, 2026

- The Convert button that appears on a page, and the message after converting, are now about 10% smaller, so they cover less of the page.

## 2.3.1 · October 22, 2026

- Korean prices written with 원, such as 58,000원, now convert. So do amounts in ten-thousands, such as 290만원 (2,900,000 won), and prices followed by a word, such as 6,000원부터 ("from 6,000 won").
- Japanese prices such as 1万円 (10,000 yen) and 1,000円から ("from 1,000 yen") now convert too.

## 2.3.0 · October 21, 2026

- New: **Convert all websites automatically** under **Page options**. Turn it on and prices convert on every website as soon as they appear, without the Convert button or a message. It is off unless you turn it on.
- Turning it off puts the original prices back on pages it converted. Sites you chose with **Convert this site automatically** keep converting.

## 2.2.6 · October 21, 2026

- How old a saved exchange rate is ("3 hours old") now appears in your language instead of in English, and so do the warnings about saved rates.
- More messages appear in your language, such as why automatic conversion is not available on a page.
- Exchange rates use your language's decimal mark, for example 0,9000 in German.
- Links to twinprice.com open the website in your language.
- On phones, the welcome page no longer scrolls sideways in Spanish, French and Brazilian Portuguese, and its step numbers stay round.
- Korean text no longer breaks in the middle of words.
- The keyboard shortcut's name is translated on your browser's shortcuts page.

## 2.2.5 · October 21, 2026

- Twinprice now speaks Japanese, Korean and Simplified Chinese. Choose one under **Language**, or leave it on **Automatic** to follow your browser. A browser set to Traditional Chinese gets Simplified Chinese.
- The store listings and twinprice.com are now available in these three languages too.

## 2.2.4 · October 14, 2026

- **Language**, **App theme** and **Price display** now open the same dropdown as the currency fields, in light and dark themes. You can choose with the mouse or the keyboard.
- The goodbye page shown after uninstalling now opens in the extension's language instead of always in English.

## 2.2.3 · October 4, 2026

- Selecting a price that is already in your target currency now shows a short notice ("This price is already in PLN") instead of doing nothing. The right-click action says the same.

## 2.2.2 · October 2, 2026

- New **Language** menu with ten languages: English, German, Spanish, French, Italian, Dutch, Polish, Brazilian Portuguese, Turkish and Ukrainian. **Automatic** follows your browser.
- Currency names appear in the language you choose.
- The language setting is stored in your browser and never sent anywhere.

## 2.2.0 · September 28, 2026

- The store listing is now available in Polish, German, Spanish, Brazilian Portuguese and French.
- A small rating reminder appears in the popup only after Twinprice has worked on five different pages. It goes away for good once you use it or dismiss it.
- Uninstalling opens a goodbye page where you can say what went wrong if you want to. Nothing that identifies you is sent.

## 2.1.7 · September 23, 2026

- A maintenance release, with no visible changes.

## 2.1.6 · September 15, 2026

- New **App theme** setting: system, light or dark.
- More price formats are recognized, including Indian digit grouping, Arabic-Indic digits and prices written like .99.
- Pages that add prices later are checked again for their currency.
- Prices already converted on the page update when a newer exchange rate arrives.
- Selecting text that contains several prices no longer quietly converts only the first one.

## 2.1.5 · September 15, 2026

- Setup shows full currency names even when your browser only knows the currency code.
- Activating already-open tabs now asks for access first, says what happened, and lets you try again.
- Clicking Twinprice's own buttons no longer triggers buttons on the shop's page.
- Converted prices update when the shop changes the price, and Undo restores the latest price.
- Prices that a shop reveals later now convert.
- Negative amounts and currencies with three decimals are shown correctly.

## 2.1.4 · September 10, 2026

- The popup title links to the website, and the footer no longer overlaps.

## 2.1.3 · September 10, 2026

- The website moved to https://twinprice.com/, and the popup and welcome page link to it.

## 2.1.2 · September 10, 2026

- The popup links to the Twinprice website, and setup help now opens there.

## 2.1.1 · September 5, 2026

- The welcome page has a support link for reporting problems.
- The privacy policy names a support contact you can actually reach: the public issue tracker.

## 2.1.0 · September 4, 2026

- Currency Converter Pro is now called **Twinprice**. Nothing else changed, and installed copies update by themselves.

## 2.0.3 · August 28, 2026

- Turkish product pages showing a single price in TL now convert.
- Fixed a price sometimes being converted twice.

## 2.0.2 · August 28, 2026

- The offer to convert prices comes back when you move to another page inside the same shop.
- More shops' prices convert, including tap.az.
- Turkish prices written as TL are recognized, without misreading recipes that use TL for teaspoons.
- **Converted only** now really hides the original price everywhere, and Undo brings it back.

## 2.0.1 · August 18, 2026

- Fixed swapping the two currencies, which could be refused with an error.
- Finding prices on a page is about 1.7 times faster.

## 2.0.0 · August 17, 2026

- A new popup built around the live exchange rate. It shows how fresh the rate is and a chart of the last seven days.
- Recent currency pairs are one tap away, and the amount converter updates as you type.
- The offer on the page shows the rate before you accept.
- New icon, and one look across the popup and everything shown on pages.

## 1.9.2 · August 11, 2026

- More reliable conversion on shops that change their content without reloading.
- Display, color and shape changes apply instantly to prices already converted.

## 1.9.1 · August 5, 2026

- Fixed the popup becoming too narrow in Chrome and Firefox.
- **Page options** scroll inside the popup when expanded.

## 1.9.0 · August 2, 2026

- Choose the text color, background and shape of converted prices, with a live preview, readability guidance and a reset button.

## 1.8.0 · July 27, 2026

- Twinprice now notices prices by itself as pages open, and offers to convert only when it finds one, including prices that appear later.
- Exchange rates load in the background as soon as a currency is detected, so conversion feels instant.
- Page contents, prices and the sites you visit stay on your device. Only currency codes are sent to look up rates.

## 1.7.3 · July 27, 2026

- Automatic conversion asks for access to one site at a time.
- Each remembered site keeps its own source currency.
- A simpler popup built around the current site, your currency pair and one main button.
- The offer and selection controls can be closed with the keyboard, and Undo stays available.

## 1.7.2 · July 24, 2026

- The offer to convert moved to the top of the page and the selection button to the bottom.
- Converted prices fade in. Animations stop if your system asks for reduced motion.

## 1.7.1 · July 24, 2026

- Removed a separate switch that could silently hide the on-page offer. The offer now follows the main on/off switch.

## 1.7.0 · July 24, 2026

- The converter works on ordinary websites without approving each site first.
- Remembered sites now convert automatically when you return.

## 1.6.2 · July 21, 2026

- Allegro prices split across the page now convert as one price.
- Model names such as R134 and prices inside product titles are no longer converted by mistake.

## 1.6.1 · July 21, 2026

- Swiss shops such as Digitec now convert.
- Fixed one-off conversion in Firefox.
- Clearer messages on pages Twinprice can't work on, such as browser pages and PDF viewers.

## 1.6.0 · July 14, 2026

- Now available for **Firefox**.

## 1.5.1 · July 14, 2026

- Searchable currency pickers that work with the keyboard.
- A cleaner look in light and dark themes, with gentle animations that respect reduced-motion settings.

## 1.5.0 · July 10, 2026

- Remember sites to convert them automatically, with permission you can take back at any time.
- Works on pages that load prices later, change without reloading, or use embedded components.
- Convert any amount right in the popup.
- Convert into every currency the rate provider offers; 50 currencies are detected automatically.
- Recent currencies, a swap button, display options, a keyboard shortcut and a count on the toolbar icon.
- Rates keep working offline for up to seven days, with a warning when they are more than two days old.
- Correct decimals for every currency, such as none for yen and three for dinar.
- Undo puts the page back exactly as it was.
- Faster on large pages.

## 1.4.2 · June 22, 2026

- A maintenance release, with no visible changes.

## 1.4.1 · June 22, 2026

- No longer asks for access to every website. A page is read only after you click the toolbar button, use the right-click menu or press the shortcut.

## 1.4.0 · June 22, 2026

- Fewer false conversions: product names, stock counts, delivery dates, ratings and model numbers are no longer mistaken for prices.
- Split prices such as 3 999 UAH convert as one price.
- New icon.
