(function initializeCurrencyCatalog(global) {
  // sharedSymbols are written by a currency's own shops but also by other
  // countries: a New Zealand store prices "$497.00", never "NZ$497.00". They only
  // resolve once the page has been identified as using that currency, and they
  // are never shown as the currency's symbol. aliases name only this currency,
  // like symbols, but are other spellings of it that are never shown either.
  // codeSpellings are other ways of writing the ISO code itself, read as the code.
  const CURRENCY_META = {
    AED: { symbols: ["د.إ", "DH"], locale: "ar-AE" },
    AMD: { symbols: ["֏"], locale: "hy-AM" },
    ARS: { symbols: ["AR$"], sharedSymbols: ["$"], locale: "es-AR" },
    AUD: { symbols: ["AU$", "A$"], sharedSymbols: ["$"], locale: "en-AU" },
    AZN: { symbols: ["₼"], locale: "az-AZ" },
    BDT: { symbols: ["৳"], locale: "bn-BD" },
    BHD: { symbols: ["د.ب", "BD"], locale: "ar-BH" },
    BRL: { symbols: ["R$"], locale: "pt-BR" },
    CAD: { symbols: ["CA$", "C$"], sharedSymbols: ["$"], locale: "en-CA" },
    CHF: { symbols: ["CHF", "SFr.", "SFr", "Fr.", "Fr"], locale: "de-CH" },
    CLP: { symbols: ["CL$", "CLP$"], sharedSymbols: ["$"], locale: "es-CL" },
    // Chinese shops write "9.9元" as often as "¥9.9". Taiwanese ones write 元 for
    // NT dollars too, so it only counts on a page already read as yuan (or as NT
    // dollars, below).
    // Apple's Chinese store writes "RMB 15,999" (renminbi, the yuan's other name).
    CNY: { symbols: ["CN¥", "¥", "￥", "RMB"], sharedSymbols: ["元"], locale: "zh-CN" },
    COP: { symbols: ["COL$", "COP$"], sharedSymbols: ["$"], locale: "es-CO" },
    CZK: { symbols: ["Kč"], locale: "cs-CZ" },
    DKK: { symbols: ["kr"], locale: "da-DK" },
    EGP: { symbols: ["E£", "ج.م"], locale: "ar-EG" },
    EUR: { symbols: ["€"], locale: "de-DE" },
    GBP: { symbols: ["£"], locale: "en-GB" },
    GEL: { symbols: ["₾"], locale: "ka-GE" },
    HKD: { symbols: ["HK$"], sharedSymbols: ["$"], locale: "zh-HK" },
    HUF: { symbols: ["Ft"], locale: "hu-HU" },
    IDR: { symbols: ["Rp"], locale: "id-ID" },
    ILS: { symbols: ["₪"], locale: "he-IL" },
    INR: { symbols: ["₹"], locale: "en-IN" },
    JOD: { symbols: ["د.ا", "JD"], locale: "ar-JO" },
    JPY: { symbols: ["JP¥", "¥", "￥", "円"], locale: "ja-JP" },
    KES: { symbols: ["KSh"], locale: "en-KE" },
    KRW: { symbols: ["₩", "원"], locale: "ko-KR" },
    KWD: { symbols: ["د.ك", "KD"], locale: "ar-KW" },
    KZT: { symbols: ["₸"], locale: "kk-KZ" },
    LKR: { symbols: ["LKR", "රු", "Rs"], locale: "si-LK" },
    MAD: { symbols: ["د.م.", "DH"], locale: "ar-MA" },
    MXN: { symbols: ["MX$", "$"], locale: "es-MX" },
    MYR: { symbols: ["RM"], locale: "ms-MY" },
    NGN: { symbols: ["₦"], locale: "en-NG" },
    NOK: { symbols: ["kr"], locale: "nb-NO" },
    NZD: { symbols: ["NZ$"], sharedSymbols: ["$"], locale: "en-NZ" },
    OMR: { symbols: ["ر.ع.", "RO"], locale: "ar-OM" },
    PEN: { symbols: ["S/", "S/."], locale: "es-PE" },
    // Philippine shops write "Php 1,299" as well as "PHP 1,299" and "₱1,299".
    PHP: { symbols: ["₱"], codeSpellings: ["Php"], locale: "en-PH" },
    PKR: { symbols: ["PKR", "Rs"], locale: "en-PK" },
    PLN: { symbols: ["zł"], locale: "pl-PL" },
    QAR: { symbols: ["ر.ق", "QR"], locale: "ar-QA" },
    RON: { symbols: ["lei"], locale: "ro-RO" },
    SAR: { symbols: ["ر.س", "SR"], locale: "ar-SA" },
    SEK: { symbols: ["kr"], locale: "sv-SE" },
    SGD: { symbols: ["S$"], sharedSymbols: ["$"], locale: "en-SG" },
    THB: { symbols: ["฿"], locale: "th-TH" },
    TRY: { symbols: ["₺", "TL"], locale: "tr-TR" },
    // Taiwanese shops print "$1,290" and "1,290元" far more often than "NT$1,290":
    // PChome, momo, books.com.tw and Ruten converted nothing before these were
    // shared. In English they write "NTD 1,290"; in Chinese 新台幣 or 台幣.
    TWD: {
      symbols: ["NT$"],
      sharedSymbols: ["$", "元"],
      aliases: ["NTD$", "NTD", "新台幣", "新臺幣", "台幣", "臺幣"],
      locale: "zh-TW"
    },
    UAH: { symbols: ["₴", "грн"], locale: "uk-UA" },
    USD: { symbols: ["US$", "$"], locale: "en-US" },
    VND: { symbols: ["₫"], locale: "vi-VN" },
    ZAR: { symbols: ["R"], locale: "en-ZA" }
  };

  const CURRENCY_CODES = Object.keys(CURRENCY_META).sort();
  // Markers that read as ordinary words elsewhere: "TL" is a German teaspoon in
  // recipes, "kr" is three Nordic currencies, "R" is a letter, "S/36" is a clothing
  // size. They only count once the page itself has been identified as using that
  // currency.
  const CONTEXT_REQUIRED_SYMBOLS = new Set([
    "r", "fr", "fr.", "kr", "dh", "sr", "lei", "ft", "rp", "rm", "rs",
    "ksh", "qr", "kd", "bd", "ro", "jd", "tl", "s/", "s/.", "元"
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

  function currencyFractionDigits(currency) {
    return getCurrencyFormatter(currency).resolvedOptions().maximumFractionDigits;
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
