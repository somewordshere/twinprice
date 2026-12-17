(function initializeCurrencyDetector(global) {
  const {
    CURRENCY_META,
    CURRENCY_CODES,
    CONTEXT_REQUIRED_SYMBOLS
  } = global.CurrencyCatalog;
  const {
    NUMBER_CAPTURE,
    DIGIT,
    parseLocaleNumber,
    buildMarkerPattern
  } = global.CurrencyNumberParser;
  // Markers that are only a currency in capitals: "KM" is a Bosnian mark but "km" a
  // kilometre, "DT" a Tunisian dinar but "dt" anything. N and Q are the naira and the
  // quetzal only before an amount that looks like a price (see MARKER_WORD_GUARDS).
  const EXACT_CASE_MARKERS = new Set(["KM", "КМ", "DT", "DA", "Q", "N", "LE", "L.E.", "Br", "Ks", "Rf", "Nu.", "L.L.", "ZiG"]);
  const SYMBOL_GROUPS = createSymbolGroups();
  const PRICE_MARKER_PATTERNS = new Map();
  const MARKER_MATCHERS = new Map();
  const SINGLE_CURRENCY_MARKER_PATTERNS = createSingleCurrencyMarkerPatterns();
  const SHARED_MARKER_GROUPS = SYMBOL_GROUPS.filter((group) => group.currencies.length > 1);
  const MARKER_INDEX = createMarkerIndex();
  const CURRENCY_CODE_SET = new Set(CURRENCY_CODES);
  const SHARED_MARKER_PATTERNS = new Map();
  const MAX_COUNTED_PRICE_MARKERS = 4;
  const OWN_BADGE_SELECTOR = "ccp-conversion[data-ccp-owned='true'] .ccp-badge";
  // The notices page-ui.js draws; converter.js keeps the same list as UI_SELECTOR.
  const OWN_UI_SELECTOR = ".ccp-toast, .ccp-selection-popup, .ccp-page-prompt";
  const HIDDEN_ORIGINAL_SELECTOR = "ccp-conversion[data-ccp-owned='true'] > .ccp-original";
  const HIDDEN_SPLIT_BADGE_SELECTOR =
    "ccp-conversion[data-ccp-owned='true'][data-ccp-appended='true'][data-display-mode='replace']";
  const CURRENCY_CODE_PATTERN = new RegExp(
    `(?<![A-Za-z])(${CURRENCY_CODES.join("|")})(?![A-Za-z])`,
    "g"
  );
  // Also "SHOP ALL 24", a floor MOP, "BAM!", "BOB" the name, CRC checksums, "MNT"
  // for mount, NIO cars, a dry RUB, GHS hazard labels, NPR the radio and "MUR"
  // (French for wall): these codes count only on a page already in their currency.
  const WORD_LIKE_CURRENCY_CODES = new Set([
    "AMD", "MAD", "TRY", "ALL", "MOP", "BAM", "BOB", "CRC", "MNT", "NIO", "RUB", "GHS", "NPR", "MUR", "TOP"
  ]);
  // Codes that are also product words: gel pens, "Beverly Hills Cop 2", Samsung
  // CLP-320 printers, the EU's "CLP 1272/2008" chemical labelling rules, and the
  // PHP programming language, whose "PHP 8.4" made php.net a page priced in
  // Philippine pesos (the year in "19 Nov 2026" converted too).
  const PRODUCT_WORD_CURRENCY_CODES = new Set(["CLP", "COP", "PEN", "PHP"]);
  // Dinars with three decimals: Jordan, Kuwait, Bahrain and Oman write them after a
  // dot ("KD 17.500") and group thousands with a comma ("JD 12,500" is 12,500
  // dinars). Tunisia writes them after a comma, the French way ("45,900 DT").
  const COMMA_THREE_DECIMAL_CURRENCIES = new Set(["TND"]);
  const US_DOLLAR_ECONOMIES = new Set(["KHR"]);
  // Codes that are also abbreviations seen with numbers: fuel octane ("RON 95"),
  // Chinese New Year ("CNY 2026"), a blood test ("INR 2.5"), a defibrillator ("AED 3"),
  // hair gel, search and rescue, an instrument landing system, optical mark reading
  // and a network protocol. Away from a page in their currency they count only before
  // an amount written as a price: grouped, or with its full decimals.
  const ABBREVIATION_CURRENCY_CODES = new Set(["RON", "CNY", "INR", "AED", "GEL", "SAR", "ILS", "OMR", "EGP"]);
  // Fuel octane: "RON 95", "95 RON", "103 RON". Never a price in lei when whole.
  const OCTANE_PATTERN = /^[\s\u00a0\u202f]*(?:RON[\s\u00a0\u202f]*(?:[89][0-9]|1[01][0-9])|(?:[89][0-9]|1[01][0-9])[\s\u00a0\u202f]*RON)$/;
  // Symbols spelled in capital letters that also name models and codes: "Audi R8",
  // "BMW R 1250 GS", "Nike KD 17", "RO 75 GPD membrane", "QR 2 Code", "Polo S/36".
  const MODEL_PRONE_MARKERS = new Set(["R", "KD", "RO", "QR", "BD", "JD", "S/"]);
  // Currencies written with "$", which a code beside a "$" price can name.
  const DOLLAR_SIGN_CURRENCIES = new Set(Object.entries(CURRENCY_META)
    .filter(([, meta]) => [...(meta.symbols || []), ...(meta.sharedSymbols || [])].includes("$"))
    .map(([code]) => code));
  const DOLLAR_CODE_AFTER = /^[\s\u00a0\u202f]*(?:([A-Z]{3})|(Dlls\.?|DLLS|dlls))(?![A-Za-z])/;
  const DOLLAR_CODE_BEFORE = /(?<![A-Za-z])([A-Z]{3})[\s\u00a0\u202f]*$/;
  const GROUPED_AMOUNT_PATTERN = /[0-9]{1,3}(?:[.,][0-9]{3})+/;
  // Second-level domains of .co that belong to Colombia. Plain .co is also sold as a
  // short ".com" to shops anywhere.
  const COLOMBIAN_SECOND_LEVEL_DOMAINS = new Set(["com", "net", "org", "edu", "gov", "nom", "mil"]);
  // Chinese shops sit on .com, often set no lang, and print "¥", which is also the
  // yen sign. Visitors from abroad may get an English page (1688 serves one), so
  // neither the language nor the text names the yuan. Their subdomains (item.jd.com,
  // s.taobao.com) count too. Tsannkuen (tk3c.com), a Taiwanese electronics chain,
  // likewise sets no lang and prints "$" on a .com. CarDekho, India's largest car
  // site, sets lang="en" on a .com and prints "Rs", which five rupees share.
  const SITE_CURRENCIES = Object.freeze({
    "alquilerargentina.com": "ARS",
    "cardekho.com": "INR",
    "ebay.com": "USD",
    "1688.com": "CNY",
    "dangdang.com": "CNY",
    "dewu.com": "CNY",
    "goofish.com": "CNY",
    "jd.com": "CNY",
    "pinduoduo.com": "CNY",
    "smzdm.com": "CNY",
    "suning.com": "CNY",
    "taobao.com": "CNY",
    "tk3c.com": "TWD",
    "tmall.com": "CNY",
    "vip.com": "CNY",
    "vmall.com": "CNY",
    "yangkeduo.com": "CNY",
    "you.163.com": "CNY"
  });
  const SUBDOMAIN_SITE_CURRENCIES = new Set(Object.entries(SITE_CURRENCIES)
    .filter(([, currency]) => currency === "CNY")
    .map(([site]) => site));

  function siteCurrencyFor(host) {
    const name = (host || "").toLowerCase().replace(/^www\./, "");
    if (SITE_CURRENCIES[name]) return SITE_CURRENCIES[name];
    const site = [...SUBDOMAIN_SITE_CURRENCIES].find((candidate) => name.endsWith(`.${candidate}`));
    return site ? SITE_CURRENCIES[site] : null;
  }
  // Korean, Japanese and Chinese count large amounts in ten-thousands and
  // hundred-millions: 290만원 is 2,900,000 won and 1.5万円 is 15,000 yen.
  // They also write thousands and hundreds, and combine them: 5千円 is 5,000 yen,
  // 1万5千円 15,000 yen and 3억 5천만원 350,000,000 won.
  const EAST_ASIAN_NUMBER_UNITS = Object.freeze({
    "만": 1e4, "万": 1e4, "萬": 1e4, "억": 1e8, "億": 1e8, "亿": 1e8,
    "천": 1e3, "千": 1e3, "백": 1e2, "百": 1e2
  });
  const EAST_ASIAN_UNITS = Object.keys(EAST_ASIAN_NUMBER_UNITS).join("");
  // The parts between units may be grouped: 1億2,000万円, 3억 5,000만원.
  const EAST_ASIAN_PART = "(?:[0-9０-９]{1,3}(?:,[0-9０-９]{3})+|[0-9０-９]+(?:\\.[0-9]+)?)";
  const EAST_ASIAN_UNIT_CAPTURE =
    `([${EAST_ASIAN_UNITS}](?:[\\s\\u00a0\\u202f]*${EAST_ASIAN_PART}?[\\s\\u00a0\\u202f]*[${EAST_ASIAN_UNITS}])*` +
    `(?:[\\s\\u00a0\\u202f]*(?:[0-9０-９]{1,3}(?:,[0-9０-９]{3})+|[0-9０-９]+)(?![0-9０-９.,]))?)`;
  const EAST_ASIAN_TOKEN = new RegExp(`${EAST_ASIAN_PART}|[${EAST_ASIAN_UNITS}]`, "gu");
  const SOUTH_ASIAN_CURRENCIES = ["INR", "PKR", "LKR", "BDT", "NPR"];
  // Other languages write the size of an amount as a word after it: "$1.5 million",
  // "₹ 6.49 lakh", "R$ 15 mil", "€ 1,5 Mio.", "2 Mrd. €". Read without that word,
  // the price was a millionth of itself. "mil" is a thousand in Spanish and
  // Portuguese but a million in Czech (and in English slang), so it only counts in
  // a currency that settles which, and elsewhere the amount is dropped rather than
  // guessed. "Cr" is a crore in South Asia but a credit on a bank statement, and
  // "bin" a thousand in Turkish but a bin in English, so outside those currencies
  // they are ordinary words. "mil millones" comes before "mil", which would
  // otherwise take its first word.
  // Single letters ("$5 M", "£30 K", "₹ 85 L") count only when no clothing size or
  // word follows them: "$19.99 M L XL" lists sizes, "$5 M&Ms" is a sweet.
  const SINGLE_LETTER_END = "(?![&/'’\\-])(?![\\s\\u00a0\\u202f]+(?:X{0,3}[SML]|XXL)(?![\\p{L}\\p{N}]))";
  const MAGNITUDE_WORDS = Object.freeze([
    // Mexican "M.N." (moneda nacional) after a peso price names the currency.
    { pattern: "m\\.\\s?n\\.", value: 1, only: ["MXN"] },
    { pattern: "mil\\s+millones|mil\\s+milh(?:ões|oes)", value: 1e9 },
    // Spanish-language finance writes millions "MM": "$5.000 MM" is five thousand
    // million. Only in capitals and only after the amount: "5 mm" is a size, and
    // "Bohrer 5 mm € 2,99" costs 2.99 euros.
    { pattern: "mm", value: 1e6, exact: "MM", afterOnly: true },
    {
      pattern: "thousands?|tsd\\.?|tausend|tys\\.?|tis\\.?|тыс\\.?|тис\\.?|ribu|rb|nghìn|ngàn|mila|duizend|tusen|tusind|" +
        "ezer|mii|\\u0939\\u091c\\u093c?\\u093e\\u0930|\\u0939\\u095b\\u093e\\u0930|พัน",
      value: 1e3
    },
    { pattern: `k${SINGLE_LETTER_END}`, value: 1e3 },
    // Hungarian "500 e Ft" is 500 ezer (thousand) forints.
    { pattern: "e", value: 1e3, only: ["HUF"] },
    { pattern: "lakhs?|lacs?|लाख|লাখ|لاکھ|แสน", value: 1e5 },
    { pattern: `l${SINGLE_LETTER_END}`, value: 1e5, only: SOUTH_ASIAN_CURRENCIES },
    { pattern: "crores?|करो(?:ड\\u093c?|\\u095c)|কোটি|کروڑ", value: 1e7 },
    { pattern: "cr\\.?", value: 1e7, only: SOUTH_ASIAN_CURRENCIES },
    { pattern: "arab|अरब|ارب", value: 1e9, only: SOUTH_ASIAN_CURRENCIES },
    { pattern: "bin", value: 1e3, only: ["TRY"] },
    // Mexican news writes millions of pesos "mdp", thousands of millions "mmdp".
    { pattern: "mdp", value: 1e6, only: ["MXN"] },
    { pattern: "mmdp", value: 1e9, only: ["MXN"] },
    // Vietnamese "15 tr ₫" is 15 triệu (million) đồng.
    { pattern: "tr\\.?", value: 1e6, only: ["VND"] },
    // Brazilian "R$ 300 mi", "R$ 5 bi", "R$ 1,2 tri", also of dollars.
    { pattern: "mi", value: 1e6, only: ["BRL", "USD"] },
    { pattern: "bi", value: 1e9, only: ["BRL", "USD"] },
    { pattern: "tri", value: 1e12, only: ["BRL", "USD"] },
    // "MN" after a peso price is moneda nacional, not millions.
    { pattern: "mn", value: { default: 1e6, MXN: 1 } },
    {
      pattern: "millions?|millionen|millioner|mio\\.?|mill\\.?|mln\\.?|millón|millon(?:es)?|" +
        "milhão|milhao|milhões|milhoes|miljoen(?:en)?|milion(?:y|ów)?|milione|milioni|miljon(?:er)?|" +
        "milyon|juta|jt|triệu|млн\\.?|миллион(?:ов|а)?|мільйон(?:ів|а)?|مليون|ملايين|" +
        "millió|milioane|εκατ\\.?|ล้าน",
      value: 1e6
    },
    // Indonesian "Rp 1,5 M" is 1.5 miliar (billion).
    { pattern: `m${SINGLE_LETTER_END}`, value: { default: 1e6, IDR: 1e9 } },
    {
      pattern: "billions?|bn|bln|mrd\\.?|mia\\.?|milliards?|milliarden?|milliarder|miliard(?:y|ów)?|" +
        "miljard(?:er)?|miliardo|miliardi|bilhão|bilhao|bilhões|bilhoes|bilion|miliar|milyar|mld\\.?|" +
        "млрд\\.?|tỷ|مليار|milliárd|miliarde|δισ\\.?|mds?",
      value: 1e9
    },
    {
      pattern: "trillions?|tn|trn|billionen|billón|billones|trilhão|trilhao|trilhões|trilhoes|triliun|trilyon",
      value: 1e12
    },
    { pattern: `t${SINGLE_LETTER_END}`, value: 1e12, only: ["IDR"] },
    { pattern: "mil\\.?", value: { CZK: 1e6, ARS: 1e3, BRL: 1e3, CLP: 1e3, COP: 1e3, MXN: 1e3, PEN: 1e3 } }
  ]);
  // Thai writes the next word straight on: "3.5 ล้านบาท".
  const MAGNITUDE_WORD_END = "(?:(?<=\\p{sc=Thai})|(?![\\p{L}\\p{M}\\p{N}]))";
  const MAGNITUDE_AFTER_PATTERN = new RegExp(
    `^[\\s\\u00a0\\u202f]+(?:${MAGNITUDE_WORDS.map(({ pattern }) => `(${pattern})`).join("|")})${MAGNITUDE_WORD_END}`,
    "iu"
  );
  // The same words between an amount and a symbol written after it: "1,5 Mio. €".
  const MAGNITUDE_BEFORE_MARKER =
    `[\\s\\u00a0\\u202f]+((?:${MAGNITUDE_WORDS.filter(({ afterOnly }) => !afterOnly).map(({ pattern }) => pattern).join("|")})${MAGNITUDE_WORD_END})`;
  const NO_MAGNITUDE = Object.freeze({ value: 1, length: 0 });
  // Size letters written straight after an amount with a symbol before it: "$50K",
  // "$2.3M", "£5m", "€2.5bn", "₹5L", "Rp150rb", "Rp1,5jt". Without the symbol such
  // a number is a model or a size ("5K run", "2M pixels") and stays unread.
  const ATTACHED_MAGNITUDES = Object.freeze([
    { pattern: "k", value: 1e3 },
    { pattern: "mil", value: { CZK: 1e6, ARS: 1e3, BRL: 1e3, CLP: 1e3, COP: 1e3, MXN: 1e3, PEN: 1e3 } },
    { pattern: "mm|mln|mio", value: 1e6 },
    { pattern: "mn", value: { default: 1e6, MXN: 1 } },
    { pattern: "m", value: { default: 1e6, IDR: 1e9 } },
    { pattern: "bn|bln|b", value: 1e9 },
    { pattern: "tn|t", value: 1e12 },
    { pattern: "jt", value: 1e6 },
    { pattern: "rb", value: 1e3 },
    { pattern: "cr", value: 1e7, only: SOUTH_ASIAN_CURRENCIES },
    { pattern: "lakhs?|lacs?|l", value: 1e5, only: SOUTH_ASIAN_CURRENCIES }
  ]);
  const ATTACHED_MAGNITUDE_SOURCE =
    `(?:${ATTACHED_MAGNITUDES.map(({ pattern }) => `(?:${pattern})`).join("|")})(?![\\p{L}\\p{N}])`;
  const ATTACHED_MAGNITUDE_PATTERN = new RegExp(
    `^(?:${ATTACHED_MAGNITUDES.map(({ pattern }) => `(${pattern})`).join("|")})(?![\\p{L}\\p{N}])`,
    "iu"
  );
  // What may follow the far end of a range that has no symbol of its own: nothing,
  // or punctuation, or Chinese. "$5 - 10 left" and "$10 - 15%" are not ranges.
  const RANGE_END_FOLLOWER = /^(?![\s\u00a0\u202f]*(?:%|(?![\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}])\p{L}))/u;
  const RANGE_START_PATTERN = /^[\s  ]*[-–—~～]/u;
  const RANGE_PATTERNS = new Map();
  const RANGE_NEAR_END_PATTERN = new RegExp(
    `(?<![\\p{L}\\p{N}.,，．+\\-−])${NUMBER_CAPTURE}[\\s\\u00a0\\u202f]*[\\-–—~～][\\s\\u00a0\\u202f]*$`,
    "u"
  );
  // A measurement unit straight after a number makes it a measurement, whatever
  // came before it: "SAR 1.26 W/kg" is a phone's radiation rating (specific
  // absorption rate), and "SHOWER GEL 500 ml" a bottle size.
  const MILLIONS_AFTER_PATTERN = /^[\s\u00a0\u202f]+MM(?![\p{L}\p{N}])/u;
  const MEASUREMENT_AFTER_PATTERN =
    /^[\s  ]*(?:W\/kg|mAh|ml|mg|mm|cm|GB|TB|MB|GHz|MHz|Hz)(?![\p{L}\p{N}])/iu;
  // A symbol written after the amount must not run on into a word ("5 Rp" is not
  // "5 Rpm"), but Korean and Japanese attach particles straight to it: 6,000원부터
  // is "from 6,000 won" and 1,000円から "from 1,000 yen". A symbol that ends in one
  // of those scripts may therefore be followed by letters, never by digits.
  const SUFFIX_MARKER_END =
    "(?!\\p{N})(?:(?<=[\\p{sc=Han}\\p{sc=Hangul}\\p{sc=Hiragana}\\p{sc=Katakana}])|(?!\\p{L}))";
  // Chinese, Japanese and Korean put no space between words, so an amount may touch
  // the word before or after it: 现价¥4299, ¥99起 ("from ¥99"), 立减5元 ("5 yuan
  // off"). Only a Latin, Cyrillic or other spaced-script letter there makes the
  // number part of a word, as in "ABC100 USD".
  // Thai, Lao, Khmer and Burmese also write words without spaces: "ราคา1,290บาท".
  const NON_CJK_LETTER =
    "(?![\\p{sc=Han}\\p{sc=Hangul}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Thai}\\p{sc=Lao}\\p{sc=Khmer}\\p{sc=Myanmar}])\\p{L}";
  // Currencies written before the amount with a space: in "Galaxy S23 $ 3.999.000" or
  // "Pack x 2 S/ 50.00" the symbol belongs to the number after it.
  const LEADING_SYMBOL_CURRENCIES = new Set(["CLP", "COP", "PEN"]);
  const LEADING_SYMBOL_END = "(?![\\s\\u00a0\\u202f]*\\p{N})";
  // Words that begin with a currency character after a number: 3원칙 is "three
  // principles" and 2원리 "two principles", not prices in won.
  // The naira's "N" and the quetzal's "Q" only before an amount written as a price:
  // "N12,900" and "Q1,299.00" are prices, "N95" a mask and "Q3" a quarter.
  const MARKER_WORD_GUARDS = Object.freeze({
    "원": "(?![칙리])",
    "N": "(?=[\\s\\u00a0\\u202f]*(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+\\.[0-9]{2}(?![0-9])))",
    "Q": "(?=[\\s\\u00a0\\u202f]*(?:[0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+[.,][0-9]{2}(?![0-9])|[0-9]{2,}))"
  });
  // Danish, and some Norwegian and Swedish, shops abbreviate kroner before the
  // amount: "kr. 99". The dot may also end a sentence, so it only counts when what
  // stands before it does not already make "kr." the end of an amount ("99-149 kr.
  // 3 stk") or of a phrase ("2 mio. kr.", "priser i kr."). A dot that does not count
  // rules the marker out: read as a decimal point, it made "kr.99" 0.99.
  const KR_PHRASE_WORDS =
    "i|mio|mia|mill|mrd|million|millioner|miljon|miljoner|milliard|milliarder|miljard|miljarder|" +
    "tusind|tusinde|tusen|hundrede|hundre|hundra|danske|norske|svenske|svenska|mange|flere|många|flera";
  // Peruvian shops write both "S/ 50" and "S/. 50". The dot must not leave "S/" in
  // front of it, or "S/.50" becomes 0.50.
  // Abbreviations written with a dot before the amount: "Rs. 1,299", "Rs.1,299/-",
  // "Tk. 999", "Gs. 150.000", "Bs. 1.299". The dot belongs to the marker, so it is
  // never read as a decimal point.
  const LEADING_ZERO_PATTERN = new RegExp(`^[+\\-−]?[0０٠۰०০੦૦୦௦౦೦൦๐໐၀០]${DIGIT}`, "u");
  const ABBREVIATION_DOT = "(?:\\.(?!\\p{L})|(?!\\.))";
  const PREFIX_MARKER_ENDINGS = Object.freeze({
    "Rs": ABBREVIATION_DOT,
    "Tk": ABBREVIATION_DOT,
    "Gs": ABBREVIATION_DOT,
    "Bs": ABBREVIATION_DOT,
    "Dhs": ABBREVIATION_DOT,
    "Kshs": ABBREVIATION_DOT,
    "KShs": ABBREVIATION_DOT,
    "Rp": ABBREVIATION_DOT,
    "Rf": ABBREVIATION_DOT,
    "Lps": ABBREVIATION_DOT,
    // Rupees in Devanagari, Tamil and Sinhala: "रु. १२,९९९", "ரூ. 49,000", "රු. 49,000".
    "रु": ABBREVIATION_DOT,
    "ரூ": ABBREVIATION_DOT,
    "රු": ABBREVIATION_DOT,
    // "Euro" counts only after the amount: "Euro 2024" is a football championship.
    "Euro": "(?!)",
    "Euros": "(?!)",
    // Won, yen and yuan are written after the amount, and their characters end many
    // words: 회원 1,234명 is "1,234 members", 半円3つ "three semicircles", 公元2026年
    // "the year 2026".
    "원": "(?!)",
    "円": "(?!)",
    "元": "(?!)",
    "S/": "(?!\\.)",
    "kr": "(?:\\.(?![A-Za-z])" +
      `(?<!(?:\\p{N}[.,]?[\\-–—−]?|(?<!\\p{L})(?:${KR_PHRASE_WORDS})\\.?)\\s*kr\\.)|(?!\\.))`
  });
  // A sign in front of a marker. One set off by a space after other text separates:
  // "$99 - $149" is a range and "Shirt - $25" a label, neither is negative. "-$10",
  // and "- $10" with nothing before it, are.
  // A hyphen straight after a letter joins a word: "YZF-R1" is a motorcycle.
  const PREFIX_SIGN = "((?:(?<![\\p{L}\\p{N}])[+\\-−](?:(?!\\s)|(?<!\\S\\s*[+\\-−])))?)";
  const BARE_AMOUNT_PATTERN =new RegExp(`^\\s*${NUMBER_CAPTURE}\\s*$`, "u");
  // Endings that close a price instead of a symbol, by the currency whose shops
  // write them.
  const DASH_PRICE_ENDINGS = Object.freeze({
    SEK: [":-", ",-"], NOK: [",-"], DKK: [",-"], ISK: [",-"], THB: [".-"], CHF: [".-"],
    CZK: [",-"], EUR: [",-"], HUF: [",-"], PLN: [",-"]
  });
  const DASH_PRICE_PATTERN = new RegExp(
    `(?<![\\p{L}\\p{N}.,，．:+\\-−])${NUMBER_CAPTURE}(:[\\-–])?(?![\\p{L}\\p{N}])`,
    "gu"
  );
  const EURO_CENTS_PATTERN = /(?<![\p{L}\p{N}.,€])([0-9]{1,5})€([0-9]{2})(?!\p{N})/gu;
  const PENCE_PATTERN = /(?<![\p{L}\p{N}.,£$€])([0-9]{1,2})p(?![\p{L}\p{N}])/gu;
  const CENTS_PATTERN = /(?<![\p{L}\p{N}.,$])([0-9]{1,2})[\s\u00a0]?¢/gu;
  const CENT_CURRENCIES = new Set(["USD", "CAD", "AUD", "NZD"]);
  const NON_PRICE_CONTEXT_PATTERN =
    /\b(?:available|availability|delivery|items?|left|quantity|rating|reviews?|stock|stück|stueck|verfügbar|lieferung|anzahl|оцінок|наявност[іи]|товар(?:ів|а)?|залишилось)\b/iu;
  let pageCurrencyDetection = null;

  function resetPageCurrencyDetection() {
    pageCurrencyDetection = null;
  }

  function getPageCurrencyDetection() {
    pageCurrencyDetection ||= detectPageCurrency();
    return pageCurrencyDetection;
  }

  // keepTarget keeps prices already in the target currency, which are normally dropped
  // because there is nothing to convert. Selection uses it to tell "not a price" apart
  // from "already in your currency".
  function findMatchesForContext(text, element, settings, { selection = false, keepTarget = false } = {}) {
    const detection = getPageCurrencyDetection();
    const manualCurrency = settings.fromCurrency !== "AUTO"
      ? settings.fromCurrency
      : null;
    // A chosen source currency still yields to the page: "1,064,700" beside a
    // separate "원" is won, and reading it as the chosen currency put an NZ$ rate
    // on a Korean price.
    const allowBare = manualCurrency
      ? selection || (
        isLikelyStandalonePriceText(text, element) &&
        !hasMarkedPriceInContainer(element, manualCurrency) &&
        !hasMarkedPriceInContainer(element)
      )
      : detection.confidence === "high" && (
        selection || (
          isLikelyStandalonePriceText(text, element) &&
          !hasMarkedPriceInContainer(element)
        )
      );

    return findCurrencyMatches(text, {
      forcedCurrency: manualCurrency,
      allowBare,
      pageDetection: detection
    }).filter((match) =>
      (keepTarget || match.currency !== settings.toCurrency) &&
      (selection || !isLikelyLinkedTitle(text, element, match)) &&
      !closesPreviousAmount(text, element, match) &&
      (
        match.strength !== "code" ||
        !WORD_LIKE_CURRENCY_CODES.has(match.currency) ||
        detection.currency === match.currency ||
        (
          manualCurrency === match.currency &&
          isLikelyPriceElement(element)
        )
      )
    );
  }

  // In "<b>29</b> kr. 3 stk" the "kr." belongs to the 29 in the element before it,
  // which the text node alone cannot show.
  // The same for "1<wbr>299,99 €": a line-break hint inside the number leaves
  // "299,99 €" whole-looking in a node of its own, and the price is the element's.
  function closesPreviousAmount(text, element, match) {
    if (text.slice(0, match.index).trim()) return false;
    const node = [...(element?.childNodes || [])].find((child) => child.nodeValue === text);
    const before = node?.previousSibling;
    if (before?.nodeName === "WBR" && /^\s*[0-9]/.test(match.raw)) {
      return /[0-9][.,'’\s\u00a0\u202f]?$/.test(before.previousSibling?.textContent || "");
    }
    if (!/^kr\./i.test(match.raw.trimStart())) return false;
    return BARE_AMOUNT_PATTERN.test(before?.textContent || "");
  }

  function isLikelyLinkedTitle(text, element, match) {
    const link = element?.closest?.("a[href]");
    if (!link || isLikelyPriceElement(element)) return false;
    const surroundingText = `${text.slice(0, match.index)} ${text.slice(match.index + match.raw.length)}`;
    return (surroundingText.match(/\p{L}{2,}/gu) || []).length >= 2;
  }

  // Characters that take no room: zero-width spaces and joiners shops put inside
  // long numbers so they can wrap ("1\u200b299,99 €"), soft hyphens, and the
  // direction marks right-to-left pages put between a number and its sign
  // ("٢٩٩\u200f ر.س"). Each is read as a space, which keeps every position the same,
  // and the text the page shows is kept for the badge.
  const INVISIBLE_CHARACTERS = /[\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;

  // Which codes and symbol groups a text mentions, found in one pass over it. One
  // includes() per code and per spelling, several hundred of them, was most of the
  // time spent matching.
  function createMarkerIndex() {
    const index = new Map();
    for (const group of SYMBOL_GROUPS) {
      for (const marker of new Set(group.lowerMarkers)) {
        if (!marker) continue;
        const first = marker[0];
        if (!index.has(first)) index.set(first, []);
        index.get(first).push({ marker, group });
      }
    }
    return index;
  }

  function groupsIn(lowerText) {
    const present = new Set();
    for (let i = 0; i < lowerText.length; i += 1) {
      const candidates = MARKER_INDEX.get(lowerText[i]);
      if (!candidates) continue;
      for (const { marker, group } of candidates) {
        if (!present.has(group) && lowerText.startsWith(marker, i)) present.add(group);
      }
    }
    return present;
  }

  function codesIn(upperText) {
    const present = new Set();
    for (let i = 0; i + 3 <= upperText.length; i += 1) {
      const code = upperText.charCodeAt(i);
      if (code < 65 || code > 90) continue;
      const candidate = upperText.slice(i, i + 3);
      if (CURRENCY_CODE_SET.has(candidate)) present.add(candidate);
    }
    return present;
  }

  function findCurrencyMatches(text, options = {}) {
    INVISIBLE_CHARACTERS.lastIndex = 0;
    if (!text || !INVISIBLE_CHARACTERS.test(text)) return findCurrencyMatchesInText(text, options);
    return findCurrencyMatchesInText(text.replace(INVISIBLE_CHARACTERS, " "), options)
      .map((match) => ({ ...match, raw: text.slice(match.index, match.index + match.raw.length) }));
  }

  function findCurrencyMatchesInText(
    text,
    { forcedCurrency = null, allowBare = false, pageDetection = getPageCurrencyDetection() } = {}
  ) {
    if (!text?.trim()) {
      return [];
    }

    if (forcedCurrency) {
      const marked = findMarkedMatchesForCurrency(text, forcedCurrency);
      return marked.length
        ? marked
        : allowBare && !findCurrencyMatches(text, { pageDetection }).length
          ? findBareMatches(text, forcedCurrency)
          : [];
    }

    const matches = [];
    const upperText = text.toUpperCase();
    const lowerText = text.toLocaleLowerCase();
    const presentCodes = codesIn(upperText);
    const presentGroups = groupsIn(lowerText);

    for (const currency of CURRENCY_CODES) {
      if (!presentCodes.has(currency)) continue;
      const found = findMatchesWithMarkers(text, [currency], currency, "code")
        .filter((match) =>
          writesCodeExactly(match) &&
          !isYearAfterCode(match, pageDetection) &&
          !isModelNumber(match, pageDetection) &&
          !isQuoteOrRate(text, match) &&
          !isAbbreviationAmount(match, pageDetection, text));
      matches.push(...(PRODUCT_WORD_CURRENCY_CODES.has(currency)
        ? found.filter((match) => isCodedPrice(match, pageDetection))
        : found));
    }

    for (const group of SYMBOL_GROUPS) {
      if (!presentGroups.has(group)) {
        continue;
      }
      const needsContext = group.needsContext;
      let currency =
        group.currencies.length === 1 && !needsContext
          ? group.currencies[0]
          : null;

      if (
        !currency &&
        pageDetection.currency &&
        pageDetection.confidence !== "low" &&
        group.currencies.includes(pageDetection.currency)
      ) {
        currency = pageDetection.currency;
      }

      // "C$" is Canadian unless the page is in Nicaraguan córdobas.
      if (!currency && group.owner && !needsContext) currency = group.owner;

      // Cambodian shops price most goods in US dollars beside the riel, so "$" on a
      // riel page is the US dollar.
      if (
        !currency && group.markers.includes("$") && pageDetection.confidence !== "low" &&
        US_DOLLAR_ECONOMIES.has(pageDetection.currency)
      ) currency = "USD";

      // A dollar code beside a "$" price names its dollar wherever the page is:
      // "$49.99 USD" on a Canadian page, "AUD $49.99" on an American one.
      const dollar = group.markers.includes("$");
      if (!currency && !dollar) continue;
      const found = findMatchesWithMarkers(text, group.markers, currency || "USD", "symbol")
        .filter((match) =>
          (!group.exactCase || writesMarkerExactly(match, group.markers)) &&
          !isModelName(text, match, group.markers) &&
          !(/^[\s\u00a0\u202f]*[A-Z]{3}[\s\u00a0\u202f]*[0-9]/.test(match.raw) && isQuoteOrRate(text, match)) &&
          !isYearAfterLetters(match, pageDetection));
      for (const match of found) {
        const named = dollar ? dollarCodeBeside(text, match) : null;
        if (named) matches.push(named);
        else if (currency) matches.push(match);
      }
    }

    matches.push(...findSymbollessPrices(text, pageDetection));
    const merged = mergeNonOverlappingMatches(matches);

    if (!merged.length && allowBare && pageDetection.currency) {
      return findBareMatches(text, pageDetection.currency);
    }

    return merged;
  }

  // Whether a code that is also a product word is written as a price here: in capitals,
  // not joined like a model number, and either on a page that names the currency or
  // with an amount in the thousands ("COP 100.000"). Pens are sold at such amounts in
  // rupees and rupiah, so "PEN 1,299" needs the page.
  function isCodedPrice({ raw, currency, amount }, pageDetection) {
    const spellings = [currency, ...(CURRENCY_META[currency]?.codeSpellings || [])];
    if (!spellings.some((spelling) => raw.includes(spelling)) || /[A-Z][+\-−]/.test(raw)) return false;
    // No price in pesos is that small: "COP16" and "la COP 16" are UN conferences.
    if ((currency === "COP" || currency === "CLP") && amount < 100) return false;
    return pageDetection.currency === currency ||
      (currency !== "PEN" && GROUPED_AMOUNT_PATTERN.test(raw));
  }

  // A code counts only in capitals ("Gel 2", "usd 5" are words), or as one of its
  // own spellings ("Php 1,299").
  function writesCodeExactly({ raw, currency }) {
    return [currency, ...(CURRENCY_META[currency]?.codeSpellings || [])].some((spelling) => raw.includes(spelling));
  }

  // Exchange rates and stock quotes: "USD/JPY 155.23", "JPY 161.25 165.30" (buy and
  // sell), "NOK 4.65 +0.02 (+0.43%)".
  function isQuoteOrRate(text, match) {
    const before = text.slice(0, match.index + match.raw.length - match.raw.trimStart().length);
    const after = text.slice(match.index + match.raw.length);
    return /[A-Z]{3}[\s\u00a0\u202f]*\/[\s\u00a0\u202f]*$/.test(before) ||
      /^[\s\u00a0\u202f]+[+\-−]?[0-9]/.test(after) ||
      /^[\s\u00a0\u202f]*\(?[+\-−][0-9.,]+\s*%/.test(after);
  }

  // See ABBREVIATION_CURRENCY_CODES.
  function isAbbreviationAmount({ raw, amount, currency, index }, pageDetection, text = "") {
    // On a page in the currency itself, "100 RON" and "INR 500 per month" are prices.
    const ownPage = pageDetection.currency === currency && pageDetection.confidence !== "low";
    if (currency === "RON" && !ownPage && OCTANE_PATTERN.test(raw)) return true;
    // "ZOLL AED 3 Defibrillator": a whole number and then a word. "AMD 760 chipset"
    // even on an Armenian page: the chip maker's models are everywhere, and dram
    // prices are large enough to be grouped.
    if (
      (ABBREVIATION_CURRENCY_CODES.has(currency) || WORD_LIKE_CURRENCY_CODES.has(currency)) &&
      (!ownPage || currency === "AMD") &&
      new RegExp(`^[\\s\\u00a0\\u202f]*${currency}[\\s\\u00a0\\u202f]*[0-9]+$`).test(raw) &&
      /^[\s\u00a0\u202f]+\p{sc=Latin}/u.test(text.slice(index + raw.length))
    ) return true;
    if (!ABBREVIATION_CURRENCY_CODES.has(currency) || ownPage) return false;
    const decimals = CurrencyCatalog.currencyFractionDigits(currency) || 2;
    return !GROUPED_AMOUNT_PATTERN.test(raw) &&
      !new RegExp(`[0-9][.,][0-9]{${decimals}}(?![0-9])`).test(raw) &&
      Number.isFinite(amount);
  }

  // See MODEL_PRONE_MARKERS. A whole number written straight onto the symbol
  // ("R5", "KD17"), with one decimal ("R 4.4"), or followed by a capitalised word
  // ("R 1250 GS", "KD 17 Basketball") names a model or a version, not a price.
  function isModelName(text, { raw, index }, markers) {
    const written = raw.trim();
    const marker = markers.find((candidate) =>
      MODEL_PRONE_MARKERS.has(candidate) && written.toUpperCase().startsWith(candidate));
    if (!marker) return false;
    const amount = written.slice(marker.length);
    const digits = amount.trim();
    // Grouped amounts and amounts with their cents are prices.
    if (/^[0-9]{1,3}(?:[.,\s\u00a0\u202f][0-9]{3})+(?:[.,][0-9]{2,3})?$/.test(digits) || /[.,][0-9]{2,3}$/.test(digits)) {
      return false;
    }
    // One decimal is a version ("R 4.4"), except in dinars with three, which drop
    // their trailing zeros ("KD 49.5").
    if (/^[0-9]+[.,][0-9]$/.test(digits)) return !["KD", "BD", "JD", "RO"].includes(marker);
    if (!/^[0-9]+$/.test(digits)) return false;
    // South African "R99" and Peruvian "S/36" are prices; "R5" and "KD17" are not.
    const attached = !/^[\s\u00a0\u202f]/.test(amount);
    if (attached && (digits.length === 1 || (digits.length === 2 && marker !== "R" && marker !== "S/"))) return true;
    return /^[\s\u00a0\u202f]+[A-Z]/.test(text.slice(index + raw.length));
  }

  // "CHF 2025 outlook": a year after a symbol spelled in capitals, as after a code.
  function isYearAfterLetters(match, pageDetection) {
    return /^[\s\u00a0\u202f]*[A-Z]{2,4}\.?[\s\u00a0\u202f]*[0-9]{4}$/.test(match.raw) &&
      isYearAfterCode(match, pageDetection);
  }

  // A "$" price with a dollar code just before or after it, or Mexico's "Dlls",
  // as that dollar. Null when no such code is there.
  function dollarCodeBeside(text, match) {
    if (!/(?<![A-Za-z])[$＄]/.test(match.raw)) return null;
    const after = DOLLAR_CODE_AFTER.exec(text.slice(match.index + match.raw.length));
    if (after && (after[2] || DOLLAR_SIGN_CURRENCIES.has(after[1]))) {
      return { ...match, currency: after[2] ? "USD" : after[1], raw: match.raw + after[0], strength: "code" };
    }
    const before = DOLLAR_CODE_BEFORE.exec(text.slice(0, match.index));
    if (before && DOLLAR_SIGN_CURRENCIES.has(before[1])) {
      return {
        ...match,
        currency: before[1],
        index: before.index,
        raw: text.slice(before.index, match.index) + match.raw,
        strength: "code"
      };
    }
    return null;
  }

  // "CAD 2024 course" is computer-aided design in 2024. A year after a code, written
  // as a bare four-digit number, is a price only on a page in that currency, and
  // after a code that is also a word ("BAM 2024 tour") not even there.
  function isYearAfterCode({ raw, amount, currency }, pageDetection) {
    const digits = raw.replace(/[^0-9]/g, "");
    return (pageDetection.currency !== currency || WORD_LIKE_CURRENCY_CODES.has(currency) || currency === "CNY") &&
      /^(?:19|20)[0-9]{2}$/.test(digits) &&
      amount === Number(digits) &&
      !/[0-9][.,'’\s\u00a0\u202f][0-9]/u.test(raw);
  }

  // A code written straight onto a whole number is a model name: Philips sells a
  // hair dryer "BHD837/10". Only on a page in that currency is it a price.
  // "PLN46.19", with decimals, is a price anywhere.
  function isModelNumber({ raw, currency }, pageDetection) {
    return pageDetection.currency !== currency &&
      new RegExp(`^[\\s\\u00a0\\u202f]*${currency}[0-9]+$`).test(raw);
  }

  // A match through a capitals-only marker must have been written in capitals:
  // "99,00 KM" is in Bosnian marks, "5 km" is a distance.
  function writesMarkerExactly(match, markers) {
    const lowerRaw = match.raw.toLocaleLowerCase();
    return markers.every((marker) =>
      !(EXACT_CASE_MARKERS.has(marker) || /^[A-Z]{3}$/.test(marker)) ||
      !lowerRaw.includes(marker.toLocaleLowerCase()) ||
      match.raw.includes(marker));
  }

  // Prices written with no symbol of their own. "2€99" (French for €2.99) anywhere;
  // the rest only on a page whose currency is known: Swedish "1 390:-", Norwegian
  // and Danish "2 990,-", Thai "1,290.-", Swiss "29.-", British "85p", American "99¢".
  function findSymbollessPrices(text, pageDetection) {
    const results = [];
    const add = (found, amount, currency) => {
      if (Number.isFinite(amount)) {
        results.push({ raw: found[0], amount, currency, index: found.index, strength: "symbol" });
      }
    };
    let found;
    if (text.includes("€")) {
      EURO_CENTS_PATTERN.lastIndex = 0;
      while ((found = EURO_CENTS_PATTERN.exec(text)) !== null) {
        add(found, Number(found[1]) + Number(found[2]) / 100, "EUR");
      }
    }
    const currency = pageDetection?.confidence !== "low" ? pageDetection?.currency : null;
    if (!currency) return results;

    const endings = DASH_PRICE_ENDINGS[currency];
    if (endings && /[0-9][.,:][-–—−]/.test(text)) {
      const allowThreeDecimals = CurrencyCatalog.currencyFractionDigits(currency) === 3;
      DASH_PRICE_PATTERN.lastIndex = 0;
      while ((found = DASH_PRICE_PATTERN.exec(text)) !== null) {
        const ending = found[2] ? ":-" : found[1].slice(-2).replace(/[–—−]/, "-");
        if (!endings.includes(ending) || (!found[2] && !/[.,][-–—−]$/.test(found[1]))) continue;
        add(found, parseLocaleNumber(found[1], { allowThreeDecimals }), currency);
      }
    }
    if (currency === "GBP" && /[0-9]p/.test(text)) {
      PENCE_PATTERN.lastIndex = 0;
      while ((found = PENCE_PATTERN.exec(text)) !== null) add(found, Number(found[1]) / 100, "GBP");
    }
    if (CENT_CURRENCIES.has(currency) && text.includes("¢")) {
      CENTS_PATTERN.lastIndex = 0;
      while ((found = CENTS_PATTERN.exec(text)) !== null) add(found, Number(found[1]) / 100, currency);
    }
    return results;
  }

  function findMarkedMatchesForCurrency(text, currency) {
    const meta = CURRENCY_META[currency];

    if (!meta) {
      return findMatchesWithMarkers(text, [currency], currency, "code");
    }

    const symbols = priceSymbols(meta);
    return mergeNonOverlappingMatches([
      ...findMatchesWithMarkers(text, [currency], currency, "code"),
      ...findMatchesWithMarkers(text, symbols, currency, "symbol")
        .filter((match) => writesMarkerExactly(match, symbols)),
      ...findSymbollessPrices(text, { currency, confidence: "high" })
    ]);
  }

  function priceSymbols(meta) {
    return [...(meta?.symbols || []), ...(meta?.aliases || []), ...(meta?.sharedSymbols || [])];
  }

  function hasCurrencyMarker(text, currency) {
    const markers = [currency, ...priceSymbols(CURRENCY_META[currency])];
    const markerPattern = [...new Set(markers)]
      .map(buildMarkerPattern)
      .sort((a, b) => b.length - a.length)
      .join("|");
    return Boolean(markerPattern && new RegExp(`(?:${markerPattern})`, "iu").test(text || ""));
  }

  function findMatchesWithMarkers(text, markers, currency, strength) {
    const matcher = markerMatcher(markers, currency, strength);
    if (!matcher) return [];
    const { regex, prefixPattern } = matcher;
    regex.lastIndex = 0;
    const allowThreeDecimals = CurrencyCatalog.currencyFractionDigits(currency) === 3;
    const threeDecimalComma = COMMA_THREE_DECIMAL_CURRENCIES.has(currency);
    const parse = (value) => parseLocaleNumber(value, { allowThreeDecimals, threeDecimalComma });
    const results = [];
    const push = (raw, amount, index) => {
      if (Number.isFinite(amount)) results.push({ raw, amount: roundScaled(amount), currency, index, strength });
    };
    let found;

    while ((found = regex.exec(text)) !== null) {
      const prefixed = found[2] !== undefined;
      const amountText = found[2] ?? found[4];
      const end = found.index + found[0].length;
      const after = text.slice(end);
      if (prefixed && MEASUREMENT_AFTER_PATTERN.test(after) && !MILLIONS_AFTER_PATTERN.test(after)) continue;
      // An amount never starts with a zero followed by more digits: "£ 0800 123 456"
      // is a phone number, and "00 Ҕ" the cents of a price split across elements.
      if (LEADING_ZERO_PATTERN.test(amountText)) continue;
      // Nor, before a symbol, with its decimal separator: 21vek.by writes "3 499" and
      // ",00 Ҕ" in two elements, and the second alone read as 0. (Before the amount,
      // "$.50" is fifty cents.)
      if (!prefixed && /^[+\-−]?[.,，．٫]/.test(amountText)) continue;
      // After a symbol spelled in letters, a hyphen is a dash: daraz.pk writes
      // "Rs-299" for 299 rupees.
      const dashAfterLetters = prefixed && /^[\-−]/.test(amountText) &&
        /[\p{L}.]$/u.test(found[0].slice(0, found[0].length - amountText.length - (found[3]?.length || 0)));
      const number = parse(`${found[1] || ""}${dashAfterLetters ? amountText.slice(1) : amountText}`);
      let raw = found[0];
      let size = found[6] ? magnitudeAfter(` ${found[6]}`, currency) : NO_MAGNITUDE;
      // "2 bin TL" is 2,000 lira, but in a currency where "bin" is only a word, the
      // number is not the one the symbol belongs to.
      if (found[6] && size === NO_MAGNITUDE) continue;
      let rangeEnd = null;
      if (prefixed && found[3]) {
        size = NO_MAGNITUDE;
      } else if (prefixed) {
        const attached = attachedMagnitudeAfter(after, currency);
        size = attached === NO_MAGNITUDE ? magnitudeAfter(after, currency) : attached;
        if (size === NO_MAGNITUDE) {
          rangeEnd = rangeEndAfter(after, currency, prefixPattern);
          size = rangeEnd?.size ?? NO_MAGNITUDE;
          // "¥99-199" is a range; "$5-555-1234" is a phone number. Japanese shops
          // end a price with a dash: "¥1,298-".
          if (!rangeEnd && /^-[0-9０-９]/.test(after)) continue;
        } else if (size) {
          raw += after.slice(0, size.length);
        }
      }
      // A size word this currency leaves open: no amount is better than a wrong one.
      if (!size) continue;
      const units = found[3] || found[5];

      // "99-149 kr" and "99-199元": a range written with one symbol, after its far
      // end. The near end takes the far end's symbol and size.
      if (!prefixed) {
        const near = RANGE_NEAR_END_PATTERN.exec(text.slice(0, found.index));
        if (near) {
          const nearNumber = parse(near[1]);
          const nearAmount = units && !/[0-9０-９]/.test(units) ? eastAsianAmount(nearNumber, units) : nearNumber;
          push(near[1], nearAmount * size.value, near.index);
        }
      }

      push(raw, (units ? eastAsianAmount(number, units) : number) * size.value, found.index);

      // "₹ 6.49 - 9.64 lakh" and "¥99-199": the far end has no symbol of its own, so
      // it would not be read at all.
      if (rangeEnd && !rangeEnd.marked) {
        push(rangeEnd.raw, parse(rangeEnd.number) * size.value, end + rangeEnd.offset);
        regex.lastIndex = end + rangeEnd.offset + rangeEnd.raw.length;
      }
    }

    return results;
  }

  // 8.47 lakh is 847000, not the 847000.0000000001 a binary multiply gives.
  function roundScaled(amount) {
    return Number(amount.toPrecision(15));
  }

  // An amount with East Asian units after it: 1万5千 is 15,000 and 3억 5천만
  // 350,000,000. Thousands and hundreds add up within a group of ten thousand;
  // 万 and 億 close the group.
  function eastAsianAmount(first, units) {
    let total = 0;
    let group = 0;
    let current = first;
    for (const token of units.match(EAST_ASIAN_TOKEN) || []) {
      const unit = EAST_ASIAN_NUMBER_UNITS[token];
      if (!unit) {
        current = parseLocaleNumber(token);
        continue;
      }
      if (unit < 1e4) {
        group += (current ?? 1) * unit;
      } else {
        total += (((current ?? 0) + group) || 1) * unit;
        group = 0;
      }
      current = null;
    }
    return total + group + (current ?? 0);
  }

  // The compiled pattern for a set of markers, built once: it is long, and every text
  // node is matched against several of them.
  function markerMatcher(markers, currency, strength) {
    const key = `${strength}:${currency}:${markers.join("\u0000")}`;
    if (MARKER_MATCHERS.has(key)) return MARKER_MATCHERS.get(key);
    const markerPattern = [...new Set(markers)]
      .map((marker) => priceMarkerPattern(marker, currency))
      .sort((a, b) => b.length - a.length)
      .join("|");
    let matcher = null;
    if (markerPattern) {
      const prefixPattern = prefixMarkerPattern(markers, currency);
      const suffixEnd = strength === "symbol" && LEADING_SYMBOL_CURRENCIES.has(currency)
        ? `${SUFFIX_MARKER_END}${LEADING_SYMBOL_END}`
        : SUFFIX_MARKER_END;
      // After a marker, the amount may run on into a size letter ("$50K") but no other
      // letter. Before a marker, the amount may follow a hyphen only as the far end of
      // a range ("99-149 kr"), never a word ("XB-500 €").
      // Groups: 1 sign, 2 amount and 3 its East Asian units after a marker ("¥3万");
      // 4 amount, 5 its units and 6 its size word before a marker.
      const regex = new RegExp(
        `(?:(?<![\\p{N}.,，．\\u066b\\u066c+−]|(?<![\\p{N}][\\s\\u00a0\\u202f]*)[\\-])${PREFIX_SIGN}\\s*(?:${prefixPattern})[\\s\\u00a0\\u202f]*${NUMBER_CAPTURE}` +
          `(?:${EAST_ASIAN_UNIT_CAPTURE}(?![\\p{N}.,，．])|(?=${ATTACHED_MAGNITUDE_SOURCE})|(?![${EAST_ASIAN_UNITS}]|${NON_CJK_LETTER}|[\\p{N}.,，．\\u066b\\u066c+−]|-(?=${NON_CJK_LETTER})))` +
          `|(?<!${NON_CJK_LETTER}|[\\p{N}.,，．\\u066b\\u066c+−]|(?<![\\p{N}][\\s\\u00a0\\u202f]*)-)${NUMBER_CAPTURE}` +
          `(?:[\\s\\u00a0\\u202f]*${EAST_ASIAN_UNIT_CAPTURE}|${MAGNITUDE_BEFORE_MARKER})?[\\s\\u00a0\\u202f]*(?:${markerPattern})${suffixEnd})`,
        "giu"
      );
      matcher = { regex, prefixPattern };
    }
    MARKER_MATCHERS.set(key, matcher);
    return matcher;
  }

  // The size word after an amount: its value and its length with the space before
  // it. NO_MAGNITUDE when none follows, and null when this currency leaves the
  // word's value open.
  function magnitudeAfter(text, currency) {
    const found = MAGNITUDE_AFTER_PATTERN.exec(text);
    if (!found) return NO_MAGNITUDE;
    const index = found.slice(1).findIndex((group) => group !== undefined);
    const { value, only, exact } = MAGNITUDE_WORDS[index];
    if (only && !only.includes(currency)) return NO_MAGNITUDE;
    if (exact && found[index + 1] !== exact) return NO_MAGNITUDE;
    const size = typeof value === "number" ? value : value[currency] ?? value.default;
    return size ? { value: size, length: found[0].length } : null;
  }

  // A size letter written straight after the amount ("$50K", "Rp150rb"). Unlike a
  // word set off by a space, one this currency does not use makes the whole thing
  // something other than an amount, so it returns null rather than NO_MAGNITUDE.
  function attachedMagnitudeAfter(text, currency) {
    const found = ATTACHED_MAGNITUDE_PATTERN.exec(text);
    if (!found) return NO_MAGNITUDE;
    const { value, only } = ATTACHED_MAGNITUDES[found.slice(1).findIndex((group) => group !== undefined)];
    if (only && !only.includes(currency)) return null;
    const size = typeof value === "number" ? value : value[currency] ?? value.default;
    return size ? { value: size, length: found[0].length } : null;
  }

  // The far end of a range after an amount with a symbol: "₹ 6.49 - 9.64 lakh",
  // "$1.2 - $1.5 million", "¥99-199". A size word after it sizes both ends. A far end
  // with no symbol and no size word counts only when nothing but punctuation or
  // Chinese follows it. Null when no such range follows.
  function rangeEndAfter(text, currency, markerPattern = null) {
    if (!RANGE_START_PATTERN.test(text)) return null;
    let pattern = RANGE_PATTERNS.get(markerPattern);
    if (!pattern) {
      pattern = new RegExp(
        `^([\\s\\u00a0\\u202f]*[\\-–—~～][\\s\\u00a0\\u202f]*)` +
          `(${markerPattern ? `(?:${markerPattern})[\\s\\u00a0\\u202f]*` : "(?!)"})?` +
          `${NUMBER_CAPTURE}(?![\\p{L}\\p{N}.,，．\\-–—/])`,
        "iu"
      );
      RANGE_PATTERNS.set(markerPattern, pattern);
    }
    const found = pattern.exec(text);
    if (!found) return null;
    const rest = text.slice(found[0].length);
    const size = magnitudeAfter(rest, currency);
    if (
      size === NO_MAGNITUDE &&
      (found[2] || !RANGE_END_FOLLOWER.test(rest) || MEASUREMENT_AFTER_PATTERN.test(rest))
    ) return null;
    const offset = found[1].length;
    return {
      size,
      marked: Boolean(found[2]),
      number: found[3],
      offset,
      raw: text.slice(offset, found[0].length + (size?.length || 0))
    };
  }

  function priceMarkerPattern(marker, currency) {
    const key = `${currency}:${marker}`;
    if (PRICE_MARKER_PATTERNS.has(key)) return PRICE_MARKER_PATTERNS.get(key);
    // A short symbol must not match inside an explicit foreign marker, e.g.
    // USD's "$" in "CA$". Preserve symbols beside non-Latin labels such as 価格￥.
    const prefixes = Object.entries(CURRENCY_META).flatMap(([code, meta]) => code === currency ? [] :
      [...meta.symbols, ...(meta.aliases || [])]
        .filter((other) => other.length > marker.length && other.endsWith(marker))
        .map((other) => other.slice(0, -marker.length).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    );
    // A bare dollar sign straight after a letter belongs to a spelling this catalog
    // does not know ("Z$ 1,000", "MM$ 5.000"), not to the page's dollar.
    const letterBefore = /^[$＄]$/.test(marker) ? `(?<!${NON_CJK_LETTER})` : "";
    const pattern = `${letterBefore}${prefixes.length ? `(?<!${[...new Set(prefixes)].join("|")})` : ""}${buildMarkerPattern(marker)}${MARKER_WORD_GUARDS[marker] || ""}`;
    PRICE_MARKER_PATTERNS.set(key, pattern);
    return pattern;
  }

  // Markers as written before an amount, where some take an ending of their own.
  function prefixMarkerPattern(markers, currency) {
    return [...new Set(markers)]
      .map((marker) => priceMarkerPattern(marker, currency) + (PREFIX_MARKER_ENDINGS[marker] || ""))
      .sort((a, b) => b.length - a.length)
      .join("|");
  }

  function findBareMatches(text, currency) {
    const regex = new RegExp(
      `(?<![\\p{L}\\p{N}.,，．\\u066b\\u066c+\\-−])${NUMBER_CAPTURE}(?![\\p{L}\\p{N}.,，．\\u066b\\u066c+\\-−])`,
      "gu"
    );
    const results = [];
    let found;

    while ((found = regex.exec(text)) !== null) {
      const before = text.slice(0, found.index).trimEnd();
      const rest = text.slice(found.index + found[0].length);
      const after = rest.trimStart();

      if (before.endsWith("%") || after.startsWith("%") || MEASUREMENT_AFTER_PATTERN.test(rest)) {
        continue;
      }

      // The near end of a range takes the size word after the far end, which this
      // loop reads on its own.
      const direct = magnitudeAfter(rest, currency);
      const size = direct === NO_MAGNITUDE
        ? rangeEndAfter(rest, currency)?.size ?? NO_MAGNITUDE
        : direct;
      if (!size) continue;
      const amount = parseLocaleNumber(found[1], {
        allowThreeDecimals: CurrencyCatalog.currencyFractionDigits(currency) === 3,
        threeDecimalComma: COMMA_THREE_DECIMAL_CURRENCIES.has(currency)
      }) * size.value;

      if (Number.isFinite(amount)) {
        results.push({
          raw: found[0] + rest.slice(0, direct.length),
          amount: roundScaled(amount),
          currency,
          index: found.index,
          strength: "bare"
        });
      }
    }

    return results;
  }

  function mergeNonOverlappingMatches(matches) {
    const strength = { code: 3, symbol: 2, bare: 1 };
    const sorted = [...matches].sort((a, b) =>
      a.index - b.index ||
      strength[b.strength] - strength[a.strength] ||
      b.raw.length - a.raw.length
    );
    const merged = [];

    for (const match of sorted) {
      const overlaps = merged.some((existing) =>
        match.index < existing.index + existing.raw.length &&
        existing.index < match.index + match.raw.length
      );

      if (!overlaps) {
        merged.push(match);
      }
    }

    return merged.sort((a, b) => a.index - b.index);
  }

  function detectPageCurrency() {
    const scores = Object.fromEntries(CURRENCY_CODES.map((code) => [code, 0]));
    const signals = Object.fromEntries(CURRENCY_CODES.map((code) => [code, []]));
    const add = (currency, points, signal) => {
      if (!scores[currency]) scores[currency] = 0;
      if (!signals[currency]) signals[currency] = [];
      scores[currency] += points;
      signals[currency].push(signal);
    };

    const selectors = [
      "meta[itemprop='priceCurrency']",
      "meta[property='product:price:currency']",
      // Shopify's themes (Dawn and its descendants) write only this one.
      "meta[property='og:price:currency']",
      "meta[name='priceCurrency']",
      "[itemprop='priceCurrency']",
      "[data-currency]",
      "input[name='currencyCode']",
      "input[name$='[currencyCode]']",
      "input[id='currencyCode']",
      "input[id$='[currencyCode]']"
    ];

    // A currency switcher marks each of its choices with data-currency, so three or
    // more different ones say what the shop offers, not what the page shows.
    const metadataElements = [...document.querySelectorAll(selectors.join(","))];
    const isSwitcherChoice = (element) =>
      Boolean(element.getAttribute("data-currency")) && !element.getAttribute("content") &&
      element.getAttribute("itemprop") !== "priceCurrency";
    const switcherValues = new Set(metadataElements
      .filter(isSwitcherChoice)
      .map((element) => normalizeCurrencyCode(element.getAttribute("data-currency")))
      .filter(Boolean));
    for (const element of metadataElements) {
      if (switcherValues.size >= 3 && isSwitcherChoice(element)) continue;
      const value =
        element.getAttribute("content") ||
        element.getAttribute("data-currency") ||
        element.getAttribute("value") ||
        element.textContent;
      const currency = normalizeCurrencyCode(value);
      if (currency) add(currency, 100, "structured metadata");
    }

    for (const script of document.querySelectorAll("script[type='application/ld+json']")) {
      try {
        collectStructuredCurrencies(JSON.parse(script.textContent), (currency) => {
          add(currency, 100, "JSON-LD priceCurrency");
        });
      } catch (_error) {
        // Ignore invalid third-party JSON-LD.
      }
    }

    // Shop data inside scripts: JSON ("currency":"NZD", BigCommerce's
    // "currency_code"), and Shopify's own Shopify.currency = {"active":"NZD"}.
    // Unquoted keys, as in gtag('event', ..., {currency: 'NZD'}), are code rather
    // than data and can be a library's default, so they count for less.
    const embeddedPattern =
      /["'](?:priceCurrency|currencyCode|currency_code|currency)["']\s*:\s*["']([A-Z]{3})["']|Shopify\.currency\s*=\s*\{[^{}]{0,200}?["']active["']\s*:\s*["']([A-Z]{3})["']|(?<![\w$."'])(?:priceCurrency|currencyCode|currency_code|currency)\s*:\s*["']([A-Z]{3})["']/gi;
    const embeddedSources = document.querySelectorAll(
      "script:not([type='application/ld+json'])"
    );

    let inspectedScriptCharacters = 0;
    for (const script of embeddedSources) {
      if (inspectedScriptCharacters >= 500000) break;
      const source = script.textContent?.slice(0, 100000) || "";
      inspectedScriptCharacters += source.length;
      let embedded;
      while ((embedded = embeddedPattern.exec(source)) !== null) {
        const currency = normalizeCurrencyCode(embedded[1] || embedded[2] || embedded[3]);
        if (currency) add(currency, embedded[3] ? 40 : 75, "embedded shop data");
      }
      embeddedPattern.lastIndex = 0;
    }

    addLocationSignals(add);
    const bodyText = shopTextOf(document.body).slice(0, 100000);
    if (simplifiedChineseText(bodyText)) add("CNY", 15, "Simplified Chinese text");
    const codeCounts = {};
    let visibleCode;
    const listedCodes = codesInLists(bodyText);
    CURRENCY_CODE_PATTERN.lastIndex = 0;
    while ((visibleCode = CURRENCY_CODE_PATTERN.exec(bodyText)) !== null) {
      if (listedCodes.has(visibleCode.index)) continue;
      // "AMD Ryzen", and "Try it free" in a capitalised button (innerText applies
      // text-transform), are words, even right after a price ("$899.00 AMD Radeon").
      // Like a context-required symbol, such a code only corroborates a currency
      // the metadata, domain or language already named.
      // "RON 95" on a page about fuel and "INR" on one about blood tests name no
      // currency either.
      const isWord = WORD_LIKE_CURRENCY_CODES.has(visibleCode[1]) ||
        PRODUCT_WORD_CURRENCY_CODES.has(visibleCode[1]) ||
        ABBREVIATION_CURRENCY_CODES.has(visibleCode[1]);
      if (isWord && !scores[visibleCode[1]]) continue;
      codeCounts[visibleCode[1]] = (codeCounts[visibleCode[1]] || 0) + 1;
    }
    for (const [currency, count] of Object.entries(codeCounts)) {
      add(currency, Math.min(30, count * 10), "visible currency code");
    }
    addVisiblePriceMarkerSignals(bodyText, scores, add);

    const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
    const [currency, score] = ranked[0];
    const secondScore = ranked[1]?.[1] || 0;
    const confidence =
      score >= 70 && score >= secondScore + 20
        ? "high"
        : score >= 30 && score >= secondScore + 10
          ? "medium"
          : "low";

    return {
      currency: score > 0 ? currency : null,
      confidence,
      score,
      signals: currency ? signals[currency] : []
    };
  }

  // The positions of codes in a list of three or more ("USD EUR GBP AUD NZD CAD", a
  // currency picker's labels): they say what the shop offers, not what it charges.
  function codesInLists(text) {
    const positions = [];
    CURRENCY_CODE_PATTERN.lastIndex = 0;
    let found;
    while ((found = CURRENCY_CODE_PATTERN.exec(text)) !== null) positions.push([found.index, found.index + 3]);
    const listed = new Set();
    let run = [];
    const close = () => {
      if (run.length >= 3) run.forEach((start) => listed.add(start));
      run = [];
    };
    for (let i = 0; i < positions.length; i += 1) {
      const gap = i ? text.slice(positions[i - 1][1], positions[i][0]) : null;
      if (gap === null || !/^[\s|/,·•]{1,4}$/.test(gap)) close();
      run.push(positions[i][0]);
    }
    close();
    return listed;
  }

  // The page's visible text as the shop wrote it. Detection runs again whenever the
  // page changes, by then over our own output: "≈ 25,00 €" badges and notices such
  // as "Detected: TRY" counted as the page's prices and codes, and converted-only
  // mode hid the shop's "1.250,00 TL" from innerText. A lira page then read as euro
  // and the next lira price it loaded did not convert.
  function shopTextOf(body) {
    const text = body?.innerText || "";
    const own = body?.querySelectorAll?.(`${OWN_BADGE_SELECTOR}, ${OWN_UI_SELECTOR}`) || [];
    if (!own.length) return text;
    // innerText lists the page in document order, as querySelectorAll does, so each
    // piece of our own text is found after the previous one.
    let shopText = "";
    let from = 0;
    for (const element of own) {
      // A hidden badge is not in the page's innerText, but its own innerText still
      // returns its text, and searching for it could skip past badges that are.
      if (!element.getClientRects().length) continue;
      const ownText = element.innerText;
      const at = ownText ? text.indexOf(ownText, from) : -1;
      if (at < 0) continue;
      shopText += text.slice(from, at);
      from = at + ownText.length;
    }
    shopText += text.slice(from);
    const hidden = [...body.querySelectorAll(HIDDEN_ORIGINAL_SELECTOR)]
      .filter((original) => original.style.display === "none")
      .map((original) => original.textContent);
    // A split price in converted-only mode keeps its own nodes in place but hides
    // them, so innerText leaves those out too.
    for (const badge of body.querySelectorAll(HIDDEN_SPLIT_BADGE_SELECTOR)) {
      const host = badge.parentElement;
      if (!host) continue;
      hidden.push([...host.childNodes].filter((node) => node !== badge)
        .map((node) => node.textContent).join(""));
    }
    // First, so the length cap applied by the caller cannot cut them off.
    return hidden.length ? `${hidden.join("\n")}\n${shopText}` : shopText;
  }

  // Prices written with a symbol rather than an ISO code are the only currency
  // evidence many storefronts give: a Turkish page says "249,90 TL" and never
  // "TRY". Counting those markers is what lets a context-required symbol resolve
  // at all, so it stays deliberately conservative — unambiguous markers score on
  // their own, ambiguous ones only corroborate a currency another signal named.
  function addVisiblePriceMarkerSignals(bodyText, scores, add) {
    if (!bodyText) return;
    const lowerBodyText = bodyText.toLocaleLowerCase();
    for (const { currency, needsContext, lowerMarkers, pattern } of SINGLE_CURRENCY_MARKER_PATTERNS) {
      if (needsContext && !scores[currency]) continue;
      // A substring test first: without it every currency absent from the page
      // still costs a full regex pass over the body text.
      if (!lowerMarkers.some((marker) => lowerBodyText.includes(marker))) continue;
      pattern.lastIndex = 0;
      let count = 0;
      while (count < MAX_COUNTED_PRICE_MARKERS && pattern.exec(bodyText) !== null) count += 1;
      if (!count) continue;
      // A corroborated marker is worth more per occurrence than an unambiguous
      // one, which reads backwards until you notice what the gate above already
      // did: the page independently named this currency, so each priced "TL" only
      // has to confirm that, not discover it. Weighting it like a first sighting
      // left product pages — one price, not a grid of them — unresolvable, which
      // is the whole case the marker signal exists to serve.
      add(currency, Math.min(30, count * (needsContext ? 15 : 10)), "visible price marker");
    }

    // A shared symbol such as "$" cannot name a currency, but a page full of "$8.97"
    // confirms the dollar its language or domain already suggested. Without this,
    // amazon.com, whose only other evidence is lang="en-us", stayed at low confidence
    // and none of its "$" prices converted. Only a currency that exactly one other
    // signal named is corroborated, so the symbol never picks between candidates.
    // A symbol one currency owns and others share, like "C$", names its owner when
    // nothing named any of them, as an unambiguous symbol would.
    const namedScores = { ...scores };
    for (const group of SHARED_MARKER_GROUPS) {
      const named = group.currencies.filter((currency) => namedScores[currency] > 0);
      const counted = named.length === 1
        ? named[0]
        : !named.length && group.owner && !group.needsContext ? group.owner : null;
      if (!counted) continue;
      if (!group.lowerMarkers.some((marker) => lowerBodyText.includes(marker))) continue;
      const pattern = sharedMarkerPattern(group, counted);
      pattern.lastIndex = 0;
      let count = 0;
      while (count < MAX_COUNTED_PRICE_MARKERS && pattern.exec(bodyText) !== null) count += 1;
      if (count) add(counted, Math.min(30, count * (named.length ? 15 : 10)), "visible price marker");
    }
  }

  // The same marker rules as conversion (priceMarkerPattern), so "$" does not count
  // the dollar inside "CA$" or "NZ$".
  function sharedMarkerPattern(group, currency) {
    const key = `${currency}:${group.lowerMarkers.join("|")}`;
    if (SHARED_MARKER_PATTERNS.has(key)) return SHARED_MARKER_PATTERNS.get(key);
    const markerPattern = [...new Set(group.markers)]
      .map((marker) => priceMarkerPattern(marker, currency))
      .sort((a, b) => b.length - a.length)
      .join("|");
    const pattern = new RegExp(
      `(?:${prefixMarkerPattern(group.markers, currency)})[\\s\\u00a0\\u202f]*${DIGIT}|${DIGIT}[\\s\\u00a0\\u202f]*(?:${markerPattern})`,
      "giu"
    );
    SHARED_MARKER_PATTERNS.set(key, pattern);
    return pattern;
  }

  function createSingleCurrencyMarkerPatterns() {
    return SYMBOL_GROUPS
      .filter((group) => group.currencies.length === 1)
      .map((group) => ({
        currency: group.currencies[0],
        needsContext: group.needsContext,
        lowerMarkers: group.lowerMarkers,
        pattern: buildPriceMarkerPattern(group.markers)
      }));
  }

  function buildPriceMarkerPattern(markers) {
    const markerPattern = [...new Set(markers)]
      .map(buildMarkerPattern)
      .sort((a, b) => b.length - a.length)
      .join("|");
    return new RegExp(
      `(?:${markerPattern})[\\s\\u00a0\\u202f]*${DIGIT}|${DIGIT}[\\s\\u00a0\\u202f]*(?:${markerPattern})`,
      "giu"
    );
  }

  // Country-code domains and the regions of page languages, and the currency each
  // names. Euro countries are listed apart, below.
  const COUNTRY_CURRENCIES = Object.freeze({
    ch: "CHF", li: "CHF", jp: "JPY", cn: "CNY", uk: "GBP", gb: "GBP", pl: "PLN", cz: "CZK",
    tr: "TRY", in: "INR", kr: "KRW", br: "BRL", ca: "CAD", au: "AUD",
    nz: "NZD", sg: "SGD", hk: "HKD", mx: "MXN", se: "SEK", no: "NOK",
    dk: "DKK", za: "ZAR", us: "USD", ua: "UAH", ro: "RON", hu: "HUF",
    il: "ILS", th: "THB", id: "IDR", my: "MYR", ph: "PHP", vn: "VND",
    tw: "TWD", pk: "PKR", bd: "BDT", lk: "LKR", ng: "NGN", ke: "KES",
    eg: "EGP", ma: "MAD", qa: "QAR", kw: "KWD", bh: "BHD", om: "OMR",
    jo: "JOD", ge: "GEL", am: "AMD", az: "AZN", kz: "KZT", ae: "AED",
    sa: "SAR", ar: "ARS", cl: "CLP", co: "COP", pe: "PEN",
    // Ecuador, El Salvador, Panama and Puerto Rico price in US dollars.
    ec: "USD", sv: "USD", pa: "USD", pr: "USD",
    is: "ISK", ru: "RUB", by: "BYN", uz: "UZS", uy: "UYU", cr: "CRC", do: "DOP",
    gt: "GTQ", bo: "BOB", py: "PYG", rs: "RSD", mk: "MKD", ba: "BAM", al: "ALL",
    md: "MDL", mn: "MNT", kh: "KHR", mo: "MOP", gh: "GHS", tn: "TND", dz: "DZD",
    tz: "TZS", ug: "UGX", et: "ETB", jm: "JMD", tt: "TTD", fj: "FJD", bn: "BND",
    // The Faroe Islands and Greenland use the Danish krone; Zimbabwe prices mostly in
    // US dollars, and its own ZiG has a symbol of its own.
    fo: "DKK", gl: "DKK", zw: "USD",
    mu: "MUR", np: "NPR", ni: "NIO",
    bb: "BBD", bm: "BMD", bs: "BSD", bt: "BTN", bw: "BWP", gy: "GYD", hn: "HNL", iq: "IQD",
    ky: "KYD", mm: "MMK", mv: "MVR", na: "NAD", pg: "PGK", rw: "RWF", sb: "SBD", sr: "SRD",
    ag: "XCD", dm: "XCD", gd: "XCD", kn: "XCD", lc: "XCD",
    // The West and Central African CFA francs, and the CFP franc of the Pacific.
    sn: "XOF", ci: "XOF", ml: "XOF", bf: "XOF", ne: "XOF", tg: "XOF", bj: "XOF", gw: "XOF",
    cm: "XAF", ga: "XAF", cg: "XAF", td: "XAF", cf: "XAF", gq: "XAF",
    pf: "XPF", nc: "XPF", wf: "XPF"
  });
  // Croatia has used the euro since 2023 and Bulgaria since 2026-01-01.
  const EURO_COUNTRIES = new Set([
    "de", "fr", "es", "it", "nl", "at", "be", "ie", "pt", "fi", "gr",
    "sk", "si", "ee", "lv", "lt", "lu", "cy", "mt", "hr", "bg", "ad", "mc", "sm", "va"
  ]);
  // Montenegro and Kosovo use the euro too, but .me is sold worldwide as a word.
  const EURO_LANGUAGE_REGIONS = new Set(["me", "xk"]);
  // A page language alone, with no region, where it is written in one country only
  // or overwhelmingly in one.
  const LANGUAGE_CURRENCIES = Object.freeze({
    ja: "JPY", ko: "KRW", pl: "PLN", cs: "CZK", tr: "TRY", uk: "UAH",
    ro: "RON", hu: "HUF", he: "ILS", th: "THB", id: "IDR", ms: "MYR",
    vi: "VND", ka: "GEL", hy: "AMD", az: "AZN", kk: "KZT", hr: "EUR", bg: "EUR",
    sv: "SEK", da: "DKK", nb: "NOK", nn: "NOK", no: "NOK", is: "ISK",
    ru: "RUB", be: "BYN", uz: "UZS", sr: "RSD", mk: "MKD", sq: "ALL", bs: "BAM",
    mn: "MNT", km: "KHR", ne: "NPR", si: "LKR", am: "ETB", bn: "BDT", fo: "DKK", kl: "DKK",
    my: "MMK", lo: "LAK", dv: "MVR", dz: "BTN", rw: "RWF", to: "TOP", sm: "WST",
    // Not language codes, but written as the page language by sites that confuse
    // them with countries: lang="cn".
    cn: "CNY",
    et: "EUR", lv: "EUR", lt: "EUR", sk: "EUR", sl: "EUR", el: "EUR", fi: "EUR", mt: "EUR"
  });
  // Three-letter language codes some sites use instead (ivory.co.il sets "heb").
  const LANGUAGE_CODE_ALIASES = Object.freeze({
    heb: "he", jpn: "ja", kor: "ko", pol: "pl", ces: "cs", cze: "cs", tur: "tr",
    ukr: "uk", ron: "ro", rum: "ro", hun: "hu", tha: "th", ind: "id", msa: "ms",
    may: "ms", vie: "vi", kat: "ka", geo: "ka", hye: "hy", arm: "hy", aze: "az",
    kaz: "kk", hrv: "hr", bul: "bg", swe: "sv", dan: "da", nor: "no", nob: "nb",
    nno: "nn", isl: "is", ice: "is", rus: "ru", srp: "sr", est: "et", lav: "lv",
    lit: "lt", slk: "sk", slo: "sk", slv: "sl", ell: "el", gre: "el", fin: "fi",
    mlt: "mt", bel: "be", uzb: "uz", mkd: "mk", mac: "mk", sqi: "sq", alb: "sq",
    bos: "bs", mon: "mn", khm: "km", nep: "ne", sin: "si", amh: "am", zho: "zh", chi: "zh",
    mya: "my", bur: "my", lao: "lo", div: "dv", dzo: "dz", kin: "rw", ton: "to", smo: "sm",
    // Country codes some sites write as the page language (lang="jp", "kr", "ua"),
    // and the old codes for Hebrew and Indonesian.
    jp: "ja", kr: "ko", ua: "uk", cz: "cs", dk: "da", se: "sv", vn: "vi", gr: "el",
    iw: "he", in: "id"
  });
  // Two letters in a subdomain or path that are as often a language as a country:
  // es.example.com and /pt/ are usually a language version, /uk/ can be Ukrainian
  // and /sv/ Swedish. Only an unambiguous label names a country there.
  const AMBIGUOUS_COUNTRY_LABELS = new Set([
    "am", "ar", "be", "bn", "bo", "ca", "co", "cy", "de", "dz", "ee", "es", "et", "fr",
    "ga", "it", "ml", "my", "ne", "om", "pa", "pt", "si", "sn", "sv", "tg", "tn", "tt",
    "ug", "uk"
  ]);
  const LANGUAGE_REGION_PATTERN = /[-_]([a-z]{2})(?![a-z])/;

  function countryCurrency(code) {
    return EURO_COUNTRIES.has(code) ? "EUR" : COUNTRY_CURRENCIES[code];
  }

  // The currency a host's country-code domain names, if any.
  function domainCurrencyOf(host, language) {
    const [tld, secondLevel] = host.toLowerCase().split(".").reverse();
    // Plain .co needs a page in Spanish that names no other country, so that a US
    // shop on .co with a bare "$" is not read as Colombian.
    if (
      tld === "co" &&
      !COLOMBIAN_SECOND_LEVEL_DOMAINS.has(secondLevel) &&
      !/^es(?:-419|-co)?$/.test(language)
    ) return null;
    return countryCurrency(tld) || null;
  }

  // A country named in the address of a site on a generic domain: nz.iherb.com,
  // nike.com/nz/, lego.com/zh-tw/, clasohlson.com/se/.
  function addressCountryCurrency(host, pathname) {
    const labels = host.toLowerCase().split(".");
    const subdomain = labels.length >= 3 ? labels[0] : "";
    if (/^[a-z]{2}$/.test(subdomain) && !AMBIGUOUS_COUNTRY_LABELS.has(subdomain)) {
      const currency = countryCurrency(subdomain);
      if (currency) return currency;
    }
    const segment = /^\/([a-z]{2,3})(?:[-_]([a-z]{2}))?(?=\/|$)/i.exec(pathname || "");
    if (!segment) return null;
    const [, first, region] = segment.map((part) => part?.toLowerCase());
    if (region) return countryCurrency(region) || null;
    return first.length === 2 && !AMBIGUOUS_COUNTRY_LABELS.has(first)
      ? countryCurrency(first) || null
      : null;
  }

  function addLocationSignals(add) {
    const language = document.documentElement.lang?.toLowerCase() || "";
    const ogLocale = (
      document.querySelector("meta[property='og:locale']")?.getAttribute("content") || ""
    ).toLowerCase();

    const currentHost = window.location.hostname;
    const domainCurrency = currentHost ? domainCurrencyOf(currentHost, language) : null;
    if (domainCurrency) add(domainCurrency, 20, "country domain");
    // Sites whose domain and language name no currency, and whose pages often do not
    // either. Alquiler Argentina lists prices in pesos on a .com with lang="es".
    // eBay's search results on ebay.com print bare "$" prices under lang="en" with no
    // product data; its country sites (ebay.co.uk, ebay.de, ebay.ca...) have domains.
    const siteCurrency = siteCurrencyFor(currentHost);
    if (siteCurrency) add(siteCurrency, 40, "site currency");
    if (currentHost && !domainCurrency && !siteCurrency) {
      const addressCurrency = addressCountryCurrency(currentHost, window.location.pathname);
      if (addressCurrency) add(addressCurrency, 15, "country in address");
    }

    const canonicalUrl = document.querySelector("link[rel='canonical']")?.href;
    if (canonicalUrl) {
      try {
        const canonicalHost = new URL(canonicalUrl, window.location.href).hostname;
        if (canonicalHost && canonicalHost !== currentHost) {
          const canonicalCurrency = domainCurrencyOf(canonicalHost, language);
          if (canonicalCurrency) add(canonicalCurrency, 40, "canonical country domain");
        }
      } catch (_error) {
        // Ignore malformed third-party canonical URLs.
      }
    }

    // The page language's region ("en-NZ", also written "en_NZ"), or failing that
    // the og:locale Shopify and WordPress write ("zh_TW").
    // og:locale is often a theme's default: Plaza Lama (.do) keeps "es_CO", which
    // would name the Colombian peso beside the Dominican one, so that neither "$"
    // counted. It yields to a country domain that names another currency.
    const ogRegion = LANGUAGE_REGION_PATTERN.exec(ogLocale)?.[1];
    const region = LANGUAGE_REGION_PATTERN.exec(language)?.[1] ||
      (ogRegion && (!domainCurrency || countryCurrency(ogRegion) === domainCurrency) ? ogRegion : undefined);
    let languageCurrency = region
      ? COUNTRY_CURRENCIES[region] || (EURO_COUNTRIES.has(region) || EURO_LANGUAGE_REGIONS.has(region) ? "EUR" : null)
      : null;
    const rawLanguageCode = (language || ogLocale).split(/[-_]/)[0];
    const languageCode = LANGUAGE_CODE_ALIASES[rawLanguageCode] || rawLanguageCode;
    // The language alone names a currency only where it is spoken at home or no
    // region is given: Moldova writes Romanian ("ro-MD") but prices in Moldovan lei,
    // and Brunei writes Malay ("ms-BN") but prices in Brunei dollars. A country
    // domain outranks it: a Russian-language page on .kz prices in tenge.
    if (!languageCurrency && (!region || region === languageCode)) {
      const spoken = LANGUAGE_CURRENCIES[languageCode];
      if (spoken && (!domainCurrency || domainCurrency === spoken)) languageCurrency = spoken;
    }
    // zh-Hans is Simplified Chinese, written in mainland China. A bare "zh" says
    // nothing about the script, so the page text decides (simplifiedChineseText).
    if (!languageCurrency && /^zh-hans$/.test(language)) languageCurrency = "CNY";
    if (languageCurrency) add(languageCurrency, 15, "page language");
  }

  // Characters written one way in Simplified and another in Traditional Chinese,
  // among the commonest on a shop page. Taiwan and Hong Kong write the right-hand
  // forms, so only a page in the left-hand ones is read as mainland China.
  const SIMPLIFIED_ONLY = /[们这个为国会买价优选发实无关还后门东车动级货产网单广购费亿万专转运话让领满减]/gu;
  const TRADITIONAL_ONLY = /[們這個為國會買價優選發實無關還後門東車動級貨產網單廣購費億萬專轉運話讓領滿減]/gu;
  const JAPANESE_KANA = /[\p{sc=Hiragana}\p{sc=Katakana}]/gu;

  // Many Chinese shops (1688, Dangdang, NetEase Yanxuan) set no lang at all, and
  // print "¥" — the yen sign too. A page in Simplified Chinese with no kana is not
  // Japanese, so its "¥" is yuan.
  function simplifiedChineseText(text) {
    const sample = text.slice(0, 20000);
    const simplified = sample.match(SIMPLIFIED_ONLY)?.length || 0;
    if (simplified < 5) return false;
    const traditional = sample.match(TRADITIONAL_ONLY)?.length || 0;
    const kana = sample.match(JAPANESE_KANA)?.length || 0;
    return simplified >= traditional * 3 && kana * 10 < simplified;
  }

  function collectStructuredCurrencies(value, callback) {
    if (!value || typeof value !== "object") return;

    if (typeof value.priceCurrency === "string") {
      const currency = normalizeCurrencyCode(value.priceCurrency);
      if (currency) callback(currency);
    }

    for (const child of Object.values(value)) {
      if (child && typeof child === "object") {
        collectStructuredCurrencies(child, callback);
      }
    }
  }

  // Shops' own names for currencies in their product data ("RMB", "NTD", "TL").
  const CURRENCY_CODE_SPELLINGS = Object.freeze({
    RMB: "CNY", NTD: "TWD", "NT$": "TWD", TL: "TRY", YTL: "TRY", YEN: "JPY", EURO: "EUR",
    EUROS: "EUR", "US$": "USD", RM: "MYR", RP: "IDR"
  });

  function normalizeCurrencyCode(value) {
    const code = String(value || "").trim().toUpperCase();
    return CURRENCY_CODES.includes(code) ? code : CURRENCY_CODE_SPELLINGS[code] || null;
  }

  function isLikelyPriceElement(element) {
    let current = element;

    for (let level = 0; current && level < 2; level += 1, current = current.parentElement) {
      const attributes = [
        current.id,
        current.className,
        current.getAttribute?.("data-testid"),
        current.getAttribute?.("data-test"),
        current.getAttribute?.("itemprop"),
        current.getAttribute?.("aria-label")
      ]
        .filter((value) => typeof value === "string")
        .join(" ");

      // Suning's cart counter is <b id="showTotalQty" class="total-num J_cart_total_num">0</b>:
      // "total" reads as a price, but it counts items.
      if (/(availability|delivery|quantity|qty|cart[\w-]*(?:num|count)|rating|review|stock|inventory)/i.test(attributes)) {
        return false;
      }

      if (/(price|pricing|preis|amount|cost|subtotal|total|summe)/i.test(attributes)) {
        return true;
      }
    }

    return false;
  }

  function isLikelyStandalonePriceText(text, element) {
    const trimmed = text?.trim();
    if (
      !trimmed ||
      trimmed.length > 40 ||
      NON_PRICE_CONTEXT_PATTERN.test(trimmed) ||
      /[A-Za-z\p{L}]{2,}/u.test(trimmed) ||
      isFollowedByPercentSign(trimmed, element) ||
      isFollowedByCountWord(trimmed, element)
    ) {
      return false;
    }

    return isLikelyPriceElement(element);
  }

  // Chinese counts things with a measure word after the number: ZOL's
  // <span class="total">共 <b>4775</b> 款</span> is "4775 models in all", and its
  // "total" class made the bare number look like a price.
  const COUNT_WORD_AFTER = /^[\s ]*[款件个個条條人次台家种種位张張本份]/u;
  function isFollowedByCountWord(text, element) {
    let node = element;
    for (let level = 0; node && level < 2; level += 1, node = node.parentElement) {
      const nodeText = node.textContent || "";
      const at = nodeText.indexOf(text);
      if (at >= 0 && COUNT_WORD_AFTER.test(nodeText.slice(at + text.length))) return true;
    }
    return false;
  }

  // React writes a discount as "37<!-- -->%": the "%" sits in the next text node,
  // where the bare-number check cannot see it.
  function isFollowedByPercentSign(text, element) {
    const elementText = element?.textContent || "";
    const at = elementText.indexOf(text);
    return at >= 0 && elementText.slice(at + text.length).trimStart().startsWith("%");
  }

  function hasMarkedPriceInContainer(element, forcedCurrency = null) {
    const text = siteTextOf(element?.parentElement).trim();
    if (!text || text.length > 100) return false;

    return findCurrencyMatches(text, {
      forcedCurrency,
      allowBare: false,
      pageDetection: getPageCurrencyDetection()
    }).length > 0;
  }

  // The container's text without our own "≈ 2 560 000,00 zł" badges. Read with
  // them, a converted price made its block look priced in the target currency,
  // and a sibling price the shop re-rendered afterwards was refused. Reading stops
  // once the trimmed text is too long to accept, which more text cannot undo; a
  // cap on the raw length stopped inside an indented block's leading whitespace,
  // before its "원".
  function siteTextOf(container) {
    if (!container?.querySelector?.(OWN_BADGE_SELECTOR)) return container?.textContent || "";
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let text = "";
    while (walker.nextNode()) {
      if (walker.currentNode.parentElement?.closest(OWN_BADGE_SELECTOR)) continue;
      text += walker.currentNode.nodeValue;
      if (text.trim().length > 100) break;
    }
    return text;
  }

  function describeDetectedCurrencies(...planGroups) {
    const currencies = new Set();
    for (const plans of planGroups) {
      for (const plan of plans) {
        for (const match of plan.matches) currencies.add(match.currency);
      }
    }
    return [...currencies].join(", ") || "none";
  }

  function createSymbolGroups() {
    const groups = new Map();
    for (const [currency, meta] of Object.entries(CURRENCY_META)) {
      const shared = new Set(meta.sharedSymbols || []);
      for (const symbol of priceSymbols(meta)) {
        const key = symbol.toLocaleLowerCase();
        const group = groups.get(key) || {
          markers: [], lowerMarkers: [], currencies: [], owners: [], needsContext: false, exactCase: false
        };
        group.markers.push(symbol);
        group.lowerMarkers.push(key);
        group.needsContext ||= CONTEXT_REQUIRED_SYMBOLS.has(key);
        // A symbol spelled like a code ("CHF", "RMB") is one only in capitals.
        group.exactCase ||= EXACT_CASE_MARKERS.has(symbol) || /^[A-Z]{3}$/.test(symbol);
        if (!group.currencies.includes(currency)) group.currencies.push(currency);
        if (!shared.has(symbol) && !group.owners.includes(currency)) group.owners.push(currency);
        groups.set(key, group);
      }
    }
    // The owner of a symbol others only share: "C$" is the Canadian dollar's own
    // symbol and Nicaragua's shared one.
    // A symbol only shared, by one currency or several, needs the page ("L$", "₨").
    return [...groups.values()].map((group) => ({
      ...group,
      needsContext: group.needsContext || !group.owners.length,
      owner: group.currencies.length > 1 && group.owners.length === 1 ? group.owners[0] : null
    }));
  }

  global.CurrencyDetector = Object.freeze({
    resetPageCurrencyDetection,
    getPageCurrencyDetection,
    findMatchesForContext,
    findCurrencyMatches,
    closesPreviousAmount,
    hasCurrencyMarker,
    isLikelyPriceElement,
    describeDetectedCurrencies
  });
})(globalThis);
