(function initializeCurrencyCatalog(global) {
  // sharedSymbols are written by a currency's own shops but also by other
  // countries: a New Zealand store prices "$497.00", never "NZ$497.00". They only
  // resolve once the page has been identified as using that currency, and they
  // are never shown as the currency's symbol. aliases name only this currency,
  // like symbols, but are other spellings of it that are never shown either.
  // codeSpellings are other ways of writing the ISO code itself, read as the code.
  const CURRENCY_META = {
    // "Dhs" and the word درهم (dirham) are written in the Emirates and in Morocco.
    AED: { symbols: ["د.إ", "DH"], sharedSymbols: ["Dhs", "درهم", "dirhams"], locale: "ar-AE" },
    // Armenian shops write "129 900 դր." or դրամ (dram).
    AMD: { symbols: ["֏"], aliases: ["դր.", "դրամ"], locale: "hy-AM" },
    // French writes the country after the dollar sign: "29,99 $ AR", "$US", "$ CA".
    // "pesos" names the peso of the page it is on: Argentina's, Mexico's, the
    // Philippines'.
    ARS: { symbols: ["AR$"], aliases: ["ARS$", "$AR", "$ AR"], sharedSymbols: ["$", "pesos"], locale: "es-AR" },
    // eBay prints "AU $29.99", with a space, for listings in other currencies.
    AUD: { symbols: ["AU$", "A$"], aliases: ["AU $", "AUD$", "$AU", "$ AU", "澳幣", "澳币", "澳元"], sharedSymbols: ["$"], locale: "en-AU" },
    // "manat" is also the Turkmen manat, which the catalog lacks: the word counts
    // only on a page in Azerbaijani manat.
    AZN: { symbols: ["₼"], aliases: ["man."], sharedSymbols: ["manat"], locale: "az-AZ" },
    // Bangladeshi shops also write "Tk 999" and the word টাকা (taka).
    BDT: { symbols: ["৳"], aliases: ["Tk", "টাকা"], locale: "bn-BD" },
    BHD: { symbols: ["د.ب", "BD"], sharedSymbols: ["دينار"], locale: "ar-BH" },
    BRL: { symbols: ["R$"], aliases: ["reais"], locale: "pt-BR" },
    // eBay prints "C $29.99" for Canadian listings.
    // Amazon.ca writes "CDN$ 16.99".
    CAD: {
      symbols: ["CA$", "C$"],
      aliases: ["C $", "CA $", "CDN$", "Can$", "CAD$", "$CA", "$ CA", "加幣", "加币", "加元"],
      // Quebec writes millions, billions and thousands of dollars "1,5 M$", "2 G$",
      // "45 k$".
      sharedSymbols: ["$", "M$", "G$", "k$"],
      locale: "en-CA"
    },
    CHF: { symbols: ["CHF", "SFr.", "SFr", "sFr.", "sFr", "Fr.", "Fr"], locale: "de-CH" },
    // "MM$ 5.000" is five thousand million pesos.
    CLP: { symbols: ["CL$", "CLP$"], sharedSymbols: ["$", "pesos", "MM$"], locale: "es-CL" },
    // Chinese shops write "9.9元" as often as "¥9.9". Taiwanese ones write 元 for
    // NT dollars too, so it only counts on a page already read as yuan (or as NT
    // dollars, below).
    // Apple's Chinese store writes "RMB 15,999" (renminbi, the yuan's other name).
    // A Taiwanese page names the yuan 人民幣 ("renminbi").
    CNY: { symbols: ["CN¥", "¥", "￥", "RMB"], aliases: ["人民幣", "人民币"], sharedSymbols: ["元"], locale: "zh-CN" },
    COP: { symbols: ["COL$", "COP$"], sharedSymbols: ["$", "pesos", "MM$"], locale: "es-CO" },
    CZK: { symbols: ["Kč"], aliases: ["korun"], locale: "cs-CZ" },
    DKK: { symbols: ["kr"], locale: "da-DK" },
    // Dominican shops also write "RD $1,250", with a space.
    DOP: { symbols: ["RD$"], aliases: ["RD $"], sharedSymbols: ["$", "pesos"], locale: "es-DO" },
    // Algerian dinars: "1 299 DA", in capitals only.
    DZD: { symbols: ["DA", "د.ج"], aliases: ["دج"], sharedSymbols: ["دينار"], locale: "ar-DZ" },
    // Egyptians write "LE 1,299" or "1,299 L.E." (livre égyptienne) and the word
    // جنيه (pound), which also names the British pound in Arabic.
    EGP: { symbols: ["E£", "ج.م"], aliases: ["LE", "L.E.", "جنيه"], locale: "ar-EG" },
    // German shops write "29,99 Euro", French ones "29,99 euros". Only after the
    // amount: "Euro 2024" is a football championship.
    // Bulgarian, Estonian, Finnish and Greek write евро, eurot, euroa and ευρώ.
    // Lithuanian and Latvian shops write the code "Eur".
    // French writes thousands of euros "45 k€" and "k€ 45".
    EUR: { symbols: ["€"], aliases: ["Euro", "Euros", "евро", "eurot", "euroa", "ευρώ", "d'euros", "d’euros", "k€", "T€"], codeSpellings: ["Eur"], locale: "de-DE" },
    GBP: { symbols: ["£"], locale: "en-GB" },
    GEL: { symbols: ["₾"], aliases: ["ლარი", "ლ"], locale: "ka-GE" },
    HKD: { symbols: ["HK$"], aliases: ["HK $", "HKD$", "$HK", "$ HK", "港幣", "港币", "港元"], sharedSymbols: ["$"], locale: "zh-HK" },
    HUF: { symbols: ["Ft"], aliases: ["forint"], locale: "hu-HU" },
    IDR: { symbols: ["Rp"], aliases: ["rupiah"], locale: "id-ID" },
    // Israeli shops in English write "NIS 1,290", in Hebrew ש"ח or שקל (shekel).
    ILS: { symbols: ["₪"], aliases: ["NIS", "ש\"ח", "ש״ח", "שקל", "שקלים", "شيكل", "شيقل"], locale: "he-IL" },
    // Indian shops write "Rs. 1,299" and, in Hindi, रु, as Pakistan, Sri Lanka, Nepal
    // and Mauritius do.
    // Sri Lanka and Tamil Nadu both write ரூ.
    INR: { symbols: ["₹"], sharedSymbols: ["Rs", "रु", "₨", "ரூ"], locale: "en-IN" },
    // Iraqi dinars: "129,000 د.ع".
    IQD: { symbols: ["د.ع"], aliases: ["ع.د"], sharedSymbols: ["دينار"], locale: "ar-IQ" },
    JOD: { symbols: ["د.ا", "JD"], sharedSymbols: ["دينار"], locale: "ar-JO" },
    // Not 日元: 元旦 is New Year's Day, written "1月1日元旦".
    JPY: { symbols: ["JP¥", "¥", "￥", "円"], aliases: ["日圓", "日幣", "日币"], locale: "ja-JP" },
    KES: { symbols: ["KSh"], aliases: ["Kshs", "KShs"], locale: "en-KE" },
    KRW: { symbols: ["₩", "원"], aliases: ["韓圓", "韩元"], locale: "ko-KR" },
    KWD: { symbols: ["د.ك", "KD"], sharedSymbols: ["دينار"], locale: "ar-KW" },
    // Kazakh shops also write "тг" and тенге.
    KZT: { symbols: ["₸"], aliases: ["тг", "тенге"], locale: "kk-KZ" },
    LKR: { symbols: ["LKR", "රු", "Rs"], sharedSymbols: ["₨", "ரூ"], locale: "si-LK" },
    MAD: { symbols: ["د.م.", "DH"], sharedSymbols: ["Dhs", "درهم", "dirhams"], locale: "ar-MA" },
    MXN: { symbols: ["MX$", "$"], aliases: ["MX $", "Mex$", "MXN$", "$MX", "$ MX"], sharedSymbols: ["pesos"], locale: "es-MX" },
    MYR: { symbols: ["RM"], aliases: ["ringgit"], locale: "ms-MY" },
    // Nigerian shops often write "N12,900" for want of the ₦ key.
    NGN: { symbols: ["₦"], aliases: ["N", "naira"], locale: "en-NG" },
    NOK: { symbols: ["kr"], locale: "nb-NO" },
    NZD: { symbols: ["NZ$"], aliases: ["NZ $", "NZD$", "$NZ", "$ NZ", "紐幣", "纽币"], sharedSymbols: ["$"], locale: "en-NZ" },
    OMR: { symbols: ["ر.ع.", "RO"], sharedSymbols: ["ريال", "﷼"], locale: "ar-OM" },
    PEN: { symbols: ["S/", "S/."], locale: "es-PE" },
    // Philippine shops write "Php 1,299" as well as "PHP 1,299" and "₱1,299".
    // Lazada and Steam write "P1,299.00" too, and the word "pesos".
    PHP: { symbols: ["₱"], codeSpellings: ["Php", "PhP"], sharedSymbols: ["P", "pesos"], locale: "en-PH" },
    // Urdu writes روپے (rupees).
    PKR: { symbols: ["PKR", "Rs"], aliases: ["روپے"], sharedSymbols: ["₨"], locale: "en-PK" },
    PLN: { symbols: ["zł"], aliases: ["złotych", "złote", "złoty"], locale: "pl-PL" },
    QAR: { symbols: ["ر.ق", "QR"], sharedSymbols: ["ريال", "﷼"], locale: "ar-QA" },
    RON: { symbols: ["lei"], locale: "ro-RO" },
    // Belarus writes its own roubles the same way ("руб.", "р."), so the words
    // count only on a page in Russian roubles.
    RUB: { symbols: ["₽"], sharedSymbols: ["руб", "р.", "рублей", "рубля", "рубль"], locale: "ru-RU" },
    // The word ريال (riyal) is written in Saudi Arabia, Qatar and Oman, and the rial
    // sign ﷼ there and in Iran. Saudi Arabia's own riyal sign (U+20C1, 2025) is read
    // but never shown, since few fonts have it.
    SAR: { symbols: ["ر.س", "SR"], aliases: ["\u20c1"], sharedSymbols: ["ريال", "﷼"], locale: "ar-SA" },
    SEK: { symbols: ["kr"], locale: "sv-SE" },
    SGD: { symbols: ["S$"], aliases: ["SGD$", "$SG", "$ SG", "新幣", "新币"], sharedSymbols: ["$"], locale: "en-SG" },
    // Thai shops write the word บาท (baht) as often as ฿.
    THB: { symbols: ["฿"], aliases: ["บาท"], locale: "th-TH" },
    TRY: { symbols: ["₺", "TL"], aliases: ["Türk Lirası"], locale: "tr-TR" },
    // Taiwanese shops print "$1,290" and "1,290元" far more often than "NT$1,290":
    // PChome, momo, books.com.tw and Ruten converted nothing before these were
    // shared. In English they write "NTD 1,290"; in Chinese 新台幣 or 台幣.
    TWD: {
      symbols: ["NT$"],
      sharedSymbols: ["$", "元"],
      aliases: ["NTD$", "NTD", "新台幣", "新臺幣", "台幣", "臺幣"],
      locale: "zh-TW"
    },
    UAH: { symbols: ["₴", "грн"], aliases: ["гривень", "гривні", "гривня", "гривен"], locale: "uk-UA" },
    // eBay prints "US $29.99" and "USD $29.99"; Argentinians write "U$S 100".
    // Mexican shops write "Dlls" for dollars beside their pesos. Taiwanese pages
    // write 美金 or 美元 ("American gold", "American yuan").
    USD: {
      symbols: ["US$", "$"],
      aliases: ["US $", "USD $", "USD$", "U$S", "U$D", "$US", "$ US", "Dlls", "美金", "美金$", "美元", "US dollars", "US dollar", "U.S. dollars"],
      locale: "en-US"
    },
    // Vietnamese shops write "199.000đ", "VNĐ" and đồng as often as ₫.
    VND: { symbols: ["₫"], aliases: ["VNĐ", "đồng", "đ"], locale: "vi-VN" },
    // The West and Central African CFA francs are both written "FCFA" or "F CFA", so
    // the country decides which.
    XAF: { symbols: ["FCFA", "F CFA", "CFA"], locale: "fr-CM" },
    XOF: { symbols: ["F CFA", "FCFA", "CFA"], locale: "fr-SN" },
    ZAR: { symbols: ["R"], locale: "en-ZA" }
  };

  // "29.99 dollars" is in the page's dollar, wherever the dollar is called that.
  for (const code of [
    "AUD", "CAD", "HKD", "NZD", "SGD", "TWD", "USD"
  ]) {
    CURRENCY_META[code].sharedSymbols = [...(CURRENCY_META[code].sharedSymbols || []), "dollars", "dollar"];
  }

  // Chinese, Japanese and Korean text often uses the full-width forms of the
  // dollar, won and pound signs: "＄1,290", "￦29,900". Each counts as the sign it
  // stands for, never shown.
  const FULL_WIDTH_SIGNS = { "$": "＄", "₩": "￦", "£": "￡" };
  for (const meta of Object.values(CURRENCY_META)) {
    for (const field of ["symbols", "aliases", "sharedSymbols"]) {
      const wide = (meta[field] || [])
        .filter((symbol) => /[$₩£]/.test(symbol))
        .map((symbol) => symbol.replace(/[$₩£]/g, (sign) => FULL_WIDTH_SIGNS[sign]));
      if (!wide.length) continue;
      const target = field === "sharedSymbols" ? "sharedSymbols" : "aliases";
      meta[target] = [...(meta[target] || []), ...wide.filter((symbol) => !(meta[target] || []).includes(symbol))];
    }
  }

  const CURRENCY_CODES = Object.keys(CURRENCY_META).sort();
  // Markers that read as ordinary words elsewhere: "TL" is a German teaspoon in
  // recipes, "kr" is three Nordic currencies, "R" is a letter, "S/36" is a clothing
  // size. They only count once the page itself has been identified as using that
  // currency.
  const CONTEXT_REQUIRED_SYMBOLS = new Set([
    "r", "fr", "fr.", "kr", "dh", "sr", "lei", "ft", "rp", "rm", "rs",
    "ksh", "qr", "kd", "bd", "ro", "jd", "tl", "s/", "s/.", "元",
    // Words and abbreviations of other things too: "NIS 2" is an EU directive,
    // "man." a man, "G$" Quebec's billions or the Guyanese dollar, and "Tk", "LE"
    // and "DA" abbreviations of anything.
    "nis", "kshs", "tk", "le", "l.e.", "جنيه", "тг", "n", "đ", "da",
    "g$", "man.", "₨", "ரூ", "dirhams", "دينار"
  ]);
  // Regions that use the euro but are not the locale recorded against EUR above.
  const EURO_REGIONS = [
    "AD", "AT", "BE", "BG", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE",
    "IT", "LT", "LU", "LV", "MC", "ME", "MT", "NL", "PT", "SI", "SK", "SM", "VA", "XK"
  ];

  // "Which currency does someone in this region think in?" Built from the locale
  // already recorded against each currency, so the two cannot drift apart.
  const REGION_CURRENCY = new Map();
  for (const [code, meta] of Object.entries(CURRENCY_META)) {
    const region = regionOf(meta.locale);
    if (region && !REGION_CURRENCY.has(region)) REGION_CURRENCY.set(region, code);
  }
  for (const region of EURO_REGIONS) REGION_CURRENCY.set(region, "EUR");

  function regionOf(locale) {
    if (typeof locale !== "string") return null;
    const match = /^[A-Za-z]{2,3}[-_]([A-Za-z]{2})(?:[-_]|$)/.exec(locale.trim());
    return match ? match[1].toUpperCase() : null;
  }

  // Best guess at a new user's home currency, so a fresh install does not
  // silently convert every price into a currency they do not think in.
  // Returns null when the locale says nothing useful; the caller keeps its default.
  function currencyForLocale(locale) {
    return REGION_CURRENCY.get(regionOf(locale)) || null;
  }

  const currencyFormatters = new Map();

  function formatCurrencyAmount(amount, currency) {
    // A coin priced at $0.0003343 would show as $0.00: below the smallest amount the
    // currency's own decimals can show, keep three significant digits.
    if (amount !== 0 && Math.abs(amount) < 0.5 && Math.abs(amount) < 0.5 * 10 ** -currencyFractionDigits(currency)) {
      return getSmallAmountFormatter(currency).format(amount);
    }
    return getCurrencyFormatter(currency).format(amount);
  }

  function getSmallAmountFormatter(currency) {
    const locale = CURRENCY_META[currency]?.locale || "en-US";
    const key = `${locale}:${currency}:small`;
    let formatter = currencyFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat(locale, { style: "currency", currency, maximumSignificantDigits: 3 });
      currencyFormatters.set(key, formatter);
    }
    return formatter;
  }

  // The detector asks this for every amount it reads, and resolvedOptions() builds
  // a fresh object each time, so the answer is kept.
  const fractionDigits = new Map();

  function currencyFractionDigits(currency) {
    let digits = fractionDigits.get(currency);
    if (digits === undefined) {
      digits = getCurrencyFormatter(currency).resolvedOptions().maximumFractionDigits;
      fractionDigits.set(currency, digits);
    }
    return digits;
  }

  function getCurrencyFormatter(currency) {
    const meta = CURRENCY_META[currency];
    const locale = meta?.locale || "en-US";
    const key = `${locale}:${currency}`;
    let formatter = currencyFormatters.get(key);
    if (!formatter) {
      formatter = new Intl.NumberFormat(locale, {
        style: "currency",
        currency
      });
      currencyFormatters.set(key, formatter);
    }
    return formatter;
  }

  global.CurrencyCatalog = Object.freeze({
    CURRENCY_META,
    CURRENCY_CODES,
    CONTEXT_REQUIRED_SYMBOLS,
    currencyForLocale,
    currencyFractionDigits,
    formatCurrencyAmount
  });
})(globalThis);
