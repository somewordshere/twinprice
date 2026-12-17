(function initializeCurrencyCatalog(global) {
  // sharedSymbols are written by a currency's own shops but also by other
  // countries: a New Zealand store prices "$497.00", never "NZ$497.00". They only
  // resolve once the page has been identified as using that currency, and they
  // are never shown as the currency's symbol. aliases name only this currency,
  // like symbols, but are other spellings of it that are never shown either.
  // codeSpellings are other ways of writing the ISO code itself, read as the code.
  const CURRENCY_META = {
    // "Dhs" and the word درهم (dirham) are written in the Emirates and in Morocco.
    AED: { symbols: ["د.إ", "DH"], sharedSymbols: ["Dhs", "درهم"], locale: "ar-AE" },
    // Albanian shops write "1 200 Lekë", and "Lek" or "Leke" without the ë.
    ALL: { symbols: ["Lekë"], aliases: ["Lek", "Leke"], locale: "sq-AL" },
    AMD: { symbols: ["֏"], locale: "hy-AM" },
    ARS: { symbols: ["AR$"], sharedSymbols: ["$"], locale: "es-AR" },
    // eBay prints "AU $29.99", with a space, for listings in other currencies.
    AUD: { symbols: ["AU$", "A$"], aliases: ["AU $"], sharedSymbols: ["$"], locale: "en-AU" },
    AZN: { symbols: ["₼"], locale: "az-AZ" },
    // Bosnian convertible marks: "99,00 KM", in Cyrillic "КМ". Only in capitals,
    // since "km" is a kilometre.
    BAM: { symbols: ["KM"], aliases: ["КМ"], locale: "bs-BA" },
    // Bangladeshi shops also write "Tk 999" and the word টাকা (taka).
    BDT: { symbols: ["৳"], aliases: ["Tk", "টাকা"], locale: "bn-BD" },
    BHD: { symbols: ["د.ب", "BD"], locale: "ar-BH" },
    BND: { symbols: ["B$"], sharedSymbols: ["$"], locale: "ms-BN" },
    // Bolivian shops write "Bs. 1.299" or "Bs 1.299".
    BOB: { symbols: ["Bs"], locale: "es-BO" },
    BRL: { symbols: ["R$"], locale: "pt-BR" },
    // Belarus writes roubles as Russia does ("р.", "руб."), and also "Br". 21vek.by
    // draws its rouble sign with its own font, over the letter Ҕ.
    BYN: { symbols: ["Br"], aliases: ["Ҕ"], sharedSymbols: ["руб", "р.", "рублей", "рубля", "рубль"], locale: "be-BY" },
    // eBay prints "C $29.99" for Canadian listings. "C$" is also Nicaragua's córdoba,
    // which only counts on a Nicaraguan page.
    CAD: { symbols: ["CA$", "C$"], aliases: ["C $", "CA $"], sharedSymbols: ["$"], locale: "en-CA" },
    CHF: { symbols: ["CHF", "SFr.", "SFr", "Fr.", "Fr"], locale: "de-CH" },
    CLP: { symbols: ["CL$", "CLP$"], sharedSymbols: ["$"], locale: "es-CL" },
    // Chinese shops write "9.9元" as often as "¥9.9". Taiwanese ones write 元 for
    // NT dollars too, so it only counts on a page already read as yuan (or as NT
    // dollars, below).
    // Apple's Chinese store writes "RMB 15,999" (renminbi, the yuan's other name).
    CNY: { symbols: ["CN¥", "¥", "￥", "RMB"], sharedSymbols: ["元"], locale: "zh-CN" },
    COP: { symbols: ["COL$", "COP$"], sharedSymbols: ["$"], locale: "es-CO" },
    CRC: { symbols: ["₡"], locale: "es-CR" },
    CZK: { symbols: ["Kč"], locale: "cs-CZ" },
    DKK: { symbols: ["kr"], locale: "da-DK" },
    DOP: { symbols: ["RD$"], sharedSymbols: ["$"], locale: "es-DO" },
    // Algerian dinars: "1 299 DA", in capitals only.
    DZD: { symbols: ["DA", "د.ج"], locale: "ar-DZ" },
    // Egyptians write "LE 1,299" or "1,299 L.E." (livre égyptienne) and the word
    // جنيه (pound), which also names the British pound in Arabic.
    EGP: { symbols: ["E£", "ج.م"], aliases: ["LE", "L.E.", "جنيه"], locale: "ar-EG" },
    // Ethiopian birr. Belarus writes "Br" too.
    ETB: { symbols: ["Br", "ብር"], locale: "am-ET" },
    // German shops write "29,99 Euro", French ones "29,99 euros". Only after the
    // amount: "Euro 2024" is a football championship.
    EUR: { symbols: ["€"], aliases: ["Euro", "Euros"], locale: "de-DE" },
    FJD: { symbols: ["FJ$"], sharedSymbols: ["$"], locale: "en-FJ" },
    GBP: { symbols: ["£"], locale: "en-GB" },
    GEL: { symbols: ["₾"], locale: "ka-GE" },
    GHS: { symbols: ["GH₵", "₵"], aliases: ["GH¢"], locale: "en-GH" },
    // Guatemalan quetzales: "Q1,299.00". Only before a price-like amount, since
    // "Q3 2026" is a quarter.
    GTQ: { symbols: ["Q"], locale: "es-GT" },
    HKD: { symbols: ["HK$"], aliases: ["HK $"], sharedSymbols: ["$"], locale: "zh-HK" },
    HUF: { symbols: ["Ft"], locale: "hu-HU" },
    IDR: { symbols: ["Rp"], locale: "id-ID" },
    // Israeli shops in English write "NIS 1,290", in Hebrew ש"ח or שקל (shekel).
    ILS: { symbols: ["₪"], aliases: ["NIS", "ש\"ח", "ש״ח", "שקל", "שקלים"], locale: "he-IL" },
    // Indian shops write "Rs. 1,299" and, in Hindi, रु, as Pakistan, Sri Lanka, Nepal
    // and Mauritius do.
    INR: { symbols: ["₹"], sharedSymbols: ["Rs", "रु"], locale: "en-IN" },
    // Icelandic krónur: "29.995 kr.", like the Nordic kroner.
    ISK: { symbols: ["kr"], locale: "is-IS" },
    JMD: { symbols: ["J$", "JA$"], sharedSymbols: ["$"], locale: "en-JM" },
    JOD: { symbols: ["د.ا", "JD"], locale: "ar-JO" },
    JPY: { symbols: ["JP¥", "¥", "￥", "円"], locale: "ja-JP" },
    KES: { symbols: ["KSh"], aliases: ["Kshs", "KShs"], locale: "en-KE" },
    KHR: { symbols: ["៛"], locale: "km-KH" },
    KRW: { symbols: ["₩", "원"], locale: "ko-KR" },
    KWD: { symbols: ["د.ك", "KD"], locale: "ar-KW" },
    // Kazakh shops also write "тг" and тенге.
    KZT: { symbols: ["₸"], aliases: ["тг", "тенге"], locale: "kk-KZ" },
    LKR: { symbols: ["LKR", "රු", "Rs"], locale: "si-LK" },
    MAD: { symbols: ["د.م.", "DH"], sharedSymbols: ["Dhs", "درهم"], locale: "ar-MA" },
    // Moldovan lei are written like Romanian ones.
    MDL: { symbols: ["lei"], locale: "ro-MD" },
    // Macedonian denars: "1.299 ден" or "den".
    MKD: { symbols: ["ден"], aliases: ["den"], locale: "mk-MK" },
    MNT: { symbols: ["₮"], locale: "mn-MN" },
    MOP: { symbols: ["MOP$"], sharedSymbols: ["$"], locale: "zh-MO" },
    MUR: { symbols: ["Rs"], locale: "en-MU" },
    MXN: { symbols: ["MX$", "$"], aliases: ["MX $"], locale: "es-MX" },
    MYR: { symbols: ["RM"], locale: "ms-MY" },
    // Nigerian shops often write "N12,900" for want of the ₦ key.
    NGN: { symbols: ["₦"], aliases: ["N"], locale: "en-NG" },
    // The córdoba is written "C$", which elsewhere means Canadian dollars.
    NIO: { symbols: [], sharedSymbols: ["C$"], locale: "es-NI" },
    NOK: { symbols: ["kr"], locale: "nb-NO" },
    NPR: { symbols: ["Rs"], sharedSymbols: ["रु"], locale: "ne-NP" },
    NZD: { symbols: ["NZ$"], aliases: ["NZ $"], sharedSymbols: ["$"], locale: "en-NZ" },
    OMR: { symbols: ["ر.ع.", "RO"], sharedSymbols: ["ريال"], locale: "ar-OM" },
    PEN: { symbols: ["S/", "S/."], locale: "es-PE" },
    // Philippine shops write "Php 1,299" as well as "PHP 1,299" and "₱1,299".
    PHP: { symbols: ["₱"], codeSpellings: ["Php"], locale: "en-PH" },
    PKR: { symbols: ["PKR", "Rs"], locale: "en-PK" },
    PLN: { symbols: ["zł"], locale: "pl-PL" },
    // Paraguayan guaraníes: "₲ 150.000" or "Gs. 150.000".
    PYG: { symbols: ["₲"], aliases: ["Gs"], locale: "es-PY" },
    QAR: { symbols: ["ر.ق", "QR"], sharedSymbols: ["ريال"], locale: "ar-QA" },
    RON: { symbols: ["lei"], locale: "ro-RO" },
    // Serbian dinars: "1.299 дин." or "din.".
    RSD: { symbols: ["дин"], aliases: ["din"], locale: "sr-RS" },
    RUB: { symbols: ["₽"], sharedSymbols: ["руб", "р.", "рублей", "рубля", "рубль"], locale: "ru-RU" },
    // The word ريال (riyal) is written in Saudi Arabia, Qatar and Oman. Saudi Arabia's
    // own riyal sign (U+20C1, 2025) is read but never shown, since few fonts have it.
    SAR: { symbols: ["ر.س", "SR"], aliases: ["\u20c1"], sharedSymbols: ["ريال"], locale: "ar-SA" },
    SEK: { symbols: ["kr"], locale: "sv-SE" },
    SGD: { symbols: ["S$"], sharedSymbols: ["$"], locale: "en-SG" },
    // Thai shops write the word บาท (baht) as often as ฿.
    THB: { symbols: ["฿"], aliases: ["บาท"], locale: "th-TH" },
    // Tunisian dinars: "1 299 DT", in capitals only.
    TND: { symbols: ["DT", "د.ت"], locale: "ar-TN" },
    TRY: { symbols: ["₺", "TL"], locale: "tr-TR" },
    TTD: { symbols: ["TT$"], sharedSymbols: ["$"], locale: "en-TT" },
    // Taiwanese shops print "$1,290" and "1,290元" far more often than "NT$1,290":
    // PChome, momo, books.com.tw and Ruten converted nothing before these were
    // shared. In English they write "NTD 1,290"; in Chinese 新台幣 or 台幣.
    TWD: {
      symbols: ["NT$"],
      sharedSymbols: ["$", "元"],
      aliases: ["NTD$", "NTD", "新台幣", "新臺幣", "台幣", "臺幣"],
      locale: "zh-TW"
    },
    TZS: { symbols: ["TSh"], aliases: ["TShs"], locale: "sw-TZ" },
    UAH: { symbols: ["₴", "грн"], locale: "uk-UA" },
    UGX: { symbols: ["USh"], aliases: ["UShs"], locale: "en-UG" },
    // eBay prints "US $29.99" and "USD $29.99"; Argentinians write "U$S 100".
    USD: { symbols: ["US$", "$"], aliases: ["US $", "USD $", "U$S", "U$D"], locale: "en-US" },
    UYU: { symbols: ["$U", "UY$"], sharedSymbols: ["$"], locale: "es-UY" },
    // Uzbek sums: "219 000 сум" or "so'm".
    UZS: { symbols: ["сум"], aliases: ["so'm", "so‘m", "soʻm", "сўм"], locale: "uz-UZ" },
    // Vietnamese shops write "199.000đ", "VNĐ" and đồng as often as ₫.
    VND: { symbols: ["₫"], aliases: ["VNĐ", "đồng", "đ"], locale: "vi-VN" },
    // The West and Central African CFA francs are both written "FCFA" or "F CFA", so
    // the country decides which.
    XAF: { symbols: ["FCFA", "F CFA", "CFA"], locale: "fr-CM" },
    XOF: { symbols: ["F CFA", "FCFA", "CFA"], locale: "fr-SN" },
    XPF: { symbols: ["CFP"], aliases: ["F CFP", "FCFP"], locale: "fr-PF" },
    ZAR: { symbols: ["R"], locale: "en-ZA" }
  };

  const CURRENCY_CODES = Object.keys(CURRENCY_META).sort();
  // Markers that read as ordinary words elsewhere: "TL" is a German teaspoon in
  // recipes, "kr" is three Nordic currencies, "R" is a letter, "S/36" is a clothing
  // size. They only count once the page itself has been identified as using that
  // currency.
  const CONTEXT_REQUIRED_SYMBOLS = new Set([
    "r", "fr", "fr.", "kr", "dh", "sr", "lei", "ft", "rp", "rm", "rs",
    "ksh", "qr", "kd", "bd", "ro", "jd", "tl", "s/", "s/.", "元",
    // Words and abbreviations of other things too: "NIS 2" is an EU directive,
    // "TSH" a hormone, "km" a distance, "CFP" a call for papers, "din" and "den"
    // English and Danish words, "lek" Polish for a medicine, "Tk", "LE", "DT", "DA",
    // "Br", "Bs" and "Gs" abbreviations of anything.
    "nis", "kshs", "tk", "le", "l.e.", "جنيه", "тг", "n", "đ", "q", "bs", "gs",
    "din", "дин", "den", "ден", "km", "км", "lek", "leke", "dt", "da", "tsh", "tshs",
    "ush", "ushs", "br", "cfp", "ҕ"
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
    return getCurrencyFormatter(currency).format(amount);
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
