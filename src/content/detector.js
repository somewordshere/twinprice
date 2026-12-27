(function initializeCurrencyDetector(global) {
  const {
    CURRENCY_META,
    CURRENCY_CODES,
    CONTEXT_REQUIRED_SYMBOLS
  } = global.CurrencyCatalog;
  const {
    NUMBER_CAPTURE,
    LAKH_NUMBER_CAPTURE,
    DIGIT,
    parseLocaleNumber,
    normalizeDigits,
    buildMarkerPattern
  } = global.CurrencyNumberParser;
  const ANY_DIGIT = new RegExp(DIGIT, "u");
  // Markers that are only a currency in capitals: "DA" is an Algerian dinar but "da"
  // anything, "LE" an Egyptian pound but "le" a French word. N and P are the naira
  // and the Philippine peso only before an amount that looks like a price (see
  // MARKER_WORD_GUARDS).
  const EXACT_CASE_MARKERS = new Set([
    "DA", "N", "LE", "L.E.", "P",
    // "SFR" is a French phone network.
    "SFr", "SFr.", "sFr", "sFr."
  ]);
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
  // Also a dry RUB: these codes count only on a page already in their currency.
  const WORD_LIKE_CURRENCY_CODES = new Set(["AMD", "MAD", "TRY", "RUB"]);
  // Codes that are also product words: gel pens, "Beverly Hills Cop 2", Samsung
  // CLP-320 printers, the EU's "CLP 1272/2008" chemical labelling rules, and the
  // PHP programming language, whose "PHP 8.4" made php.net a page priced in
  // Philippine pesos (the year in "19 Nov 2026" converted too).
  const PRODUCT_WORD_CURRENCY_CODES = new Set(["CLP", "COP", "PEN", "PHP"]);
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
  const MODEL_PRONE_MARKERS = new Set(["R", "KD", "RO", "QR", "BD", "JD", "S/", "RS", "SR", "LE", "Q"]);
  // Of those, the ones that open a model name only when written in capitals: "Audi
  // RS5", "RS232 cable", "Yamaha SR400", "Lego SR-71", "Corolla LE 2024", "Infiniti
  // Q50". "Rs5" and "Q 50" are prices.
  const CAPITALS_MODEL_MARKERS = new Set(["RS", "SR", "LE", "Q"]);
  const MODEL_YEAR = /^(?:19[5-9][0-9]|20[0-4][0-9])$/;
  // Makers whose models are named with such letters, or with a code, and a number:
  // "Nike KD 16", "Polo S/36", "ZOLL AED 3".
  const MODEL_MAKER_BEFORE = new RegExp(
    "(?<![\\p{L}\\p{N}])(?:Nike|Jordan|Adidas|Puma|Reebok|Audi|BMW|Yamaha|Honda|Kawasaki|Suzuki|Ducati|Toyota|Canon|" +
      "Nikon|Sony|Fujifilm|Polo|Lacoste|ZOLL|Philips|HeartSine|Lifepak|Infiniti|Lexus|Lego|LEGO|Mercedes|Nissan|" +
      "Hyundai|Kia|Mazda|Mitsubishi|Volkswagen|VW|Corolla|Camry|Civic|Accord|Elantra|Sentra)[\\s\\u00a0\\u202f]*$",
    "u"
  );
  // A road or an age rating: "Take the R21 to OR Tambo", "Age restriction: R18".
  const ROAD_OR_RATING_BEFORE =
    /(?<![\p{L}\p{N}])(?:the|onto|via|road|route|highway|age|ages|rated|rating|restriction|classification)[\s\u00a0\u202f:]*$/iu;
  const ROAD_AFTER =
    /^[\s\u00a0\u202f]+(?:to|road|highway|freeway|motorway|north|south|east|west|exit|off-?ramp|interchange)(?![\p{L}\p{N}])/iu;
  // Words that make the number after them a price: "only R8 per km", "from KD 16".
  const PRICE_WORD_BEFORE =
    /(?<![\p{L}\p{N}])(?:only|from|for|at|just|costs?|price[sd]?|pay|save|was|now|fee|total|deposit)[\s\u00a0\u202f:]*$/iu;
  // Symbols that name one currency but are words elsewhere ("rm" removes a file,
  // "TL" is a teaspoon). With no page in their currency, they count before an
  // amount written as a price: "RM71,000" and "RM2.05" on a Malaysian car site on
  // a .org, "1.299,90 TL" on a page about Turkey.
  const PRICE_SHAPED_SYMBOL_CURRENCIES = Object.freeze({
    rm: "MYR", rp: "IDR", tl: "TRY", ksh: "KES", kshs: "KES", qr: "QAR", nis: "ILS"
  });
  const PRICE_SHAPED_AMOUNT = /[0-9]{1,3}(?:[.,\s\u00a0\u202f][0-9]{3})+(?:[.,][0-9]{2})?|[0-9][.,][0-9]{2}(?![0-9])/;
  // Fuel words before an octane rating: "Benzină 95 RON".
  const FUEL_WORD_BEFORE =
    /(?<![\p{L}\p{N}])(?:benzin[aăe]?|motorin[aă]|petrol|gasoline|gas|fuel|octane|oktan|bensin|essence|carburant|combustibil)[\s\u00a0\u202f,:]*$/iu;
  // "CHF 3 months after MI" is chronic heart failure: a whole number of months.
  const DURATION_AFTER =
    /^[\s\u00a0\u202f]+(?:months?|years?|weeks?|days?|hours?|minutes?|mins?|yrs?)(?![\p{L}\p{N}])/iu;
  // Words in brackets after a price that annotate it rather than name a fund:
  // "(Inkl. MwSt.)", "(Prix TTC)", "(Sale Price)", "(Gift Card)".
  const PRICE_NOTE_WORDS = new RegExp(
    "^(?:incl|inkl|inklusive|including|inc|excl|exkl|excluding|zzgl|ex|vat|mwst|ust|tax|taxes|gst|hst|ttc|ht|tva|iva|btw|" +
      "moms|alv|dph|áfa|kdv|approx|approximately|ca|per|each|net|netto|gross|brutto|total|shipping|delivery|versand|" +
      "livraison|envío|plus|with|without|from|ab|only|price|prices|preis|prix|precio|preço|prezzo|prijs|cena|pris|sale|" +
      "offer|deal|promo|discount|rabatt|was|now|rrp|msrp|uvp|retail|regular|reduced|gift|card|voucher|coupon)\\.?$",
    "iu"
  );
  // Currencies written with "$", which a code beside a "$" price can name.
  const DOLLAR_SIGN_CURRENCIES = new Set(Object.entries(CURRENCY_META)
    .filter(([, meta]) => [...(meta.symbols || []), ...(meta.sharedSymbols || [])].includes("$"))
    .map(([code]) => code));
  // See codeInProse. The US dollar is left out: the shared "$" falls to it anyway
  // when no other dollar is named.
  const PROSE_ABBREVIATION_CODES = new Set([...DOLLAR_SIGN_CURRENCIES].filter((code) => code !== "USD"));
  const DOLLAR_MARKERS = new Set(["$", "＄", "dollars", "dollar"]);
  const DOLLAR_CODE_AFTER = /^[\s\u00a0\u202f]*(?:([A-Z]{3})|(Dlls\.?|DLLS|dlls|dls\.?|[Dd][óo]lar(?:es)?(?![\s\u00a0\u202f]+(?:canad|austral|neo|de)))|([a-z]{3}))(?![\p{L}])/u;
  const DOLLAR_CODE_BEFORE = /(?<![A-Za-z])([A-Z]{3})[\s\u00a0\u202f]*$/;
  const GROUPED_AMOUNT_PATTERN = /[0-9]{1,3}(?:[.,\s\u00a0\u202f][0-9]{3})+(?![0-9])/;
  // Second-level domains of .co that belong to Colombia. Plain .co is also sold as a
  // short ".com" to shops anywhere.
  const COLOMBIAN_SECOND_LEVEL_DOMAINS = new Set(["com", "net", "org", "edu", "gov", "nom", "mil"]);
  // Countries whose own money Twinprice does not read. A page on one of their domains
  // is not priced in the currency its language alone would name: a Belarusian shop
  // in Russian prices in Belarusian roubles and a Moldovan one in Romanian in
  // Moldovan lei, written as Russia and Romania write theirs.
  const UNREAD_COUNTRY_DOMAINS = new Set([
    "af", "ag", "al", "ba", "bb", "bm", "bn", "bo", "bs", "bt", "bw", "by", "cr", "dm",
    "et", "fj", "gd", "gh", "gt", "gy", "hn", "ht", "ir", "is", "jm", "kg", "kh", "kn",
    "ky", "lb", "lc", "lr", "md", "mk", "mm", "mn", "mo", "mu", "mv", "mz", "na", "nc",
    "ni", "np", "pf", "pg", "py", "rs", "rw", "sb", "sr", "tn", "tt", "tz", "ug", "uy",
    "uz", "ve", "wf", "zm"
  ]);
  // Country domains used far more as words than by their country: .tv, .fm (radio),
  // .nu ("now" in Swedish and Dutch), .pw, .as. They name a currency only beside a
  // page language of that same country.
  const GLOBAL_WORD_DOMAINS = new Set(["tv", "fm", "nu", "pw", "as"]);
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
    // Ouedkniss, Algeria's largest classifieds site, writes "129 900 DA" on a .com.
    "ouedkniss.com": "DZD",
    // Alkosto, a Colombian electronics chain, writes "$ 1.299.900" on a .com.
    "alkosto.com": "COP",
    // Ayoub Computers, a Lebanese shop on a .com, prices in US dollars.
    "ayoubcomputers.com": "USD",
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
  const SOUTH_ASIAN_CURRENCIES = ["INR", "PKR", "LKR", "BDT"];
  const numberCaptureFor = (currency) =>
    SOUTH_ASIAN_CURRENCIES.includes(currency) ? LAKH_NUMBER_CAPTURE : NUMBER_CAPTURE;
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
  // Nor when "size" follows: "₹ 299 L size T-shirt" is a large shirt.
  // A slash after the letter lists sizes too ("$19.99 M/L"), unless a period or an area
  // follows it: "$50 K/year", "₹85 L/acre".
  const SIZED_PER = "(?:years?|yrs?|annum|months?|mos?|mth|weeks?|wks?|days?|hours?|hrs?|acres?)(?![\\p{L}\\p{N}])";
  const SINGLE_LETTER_END =
    `(?![&'’\\-]|\\/(?![\\s\\u00a0\\u202f]*${SIZED_PER}))` +
    "(?![\\s\\u00a0\\u202f]+(?:X{0,3}[SML]|XXL|sizes?|sized)(?![\\p{L}\\p{N}]))";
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
    // "₹5 lakh crore", a million million, is the unit of Indian budgets.
    { pattern: "(?:lakhs?|lacs?)[\\s\\u00a0\\u202f]+crores?", value: 1e12 },
    { pattern: "lakhs?|lacs?|लाख|লাখ|لاکھ|แสน", value: 1e5 },
    // "₹12 LPA" is a salary of twelve lakh per annum.
    { pattern: "lpa", value: 1e5, only: SOUTH_ASIAN_CURRENCIES },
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
    // Brazilian "R$ 300 mi", "R$ 5 bi", "R$ 1,2 tri", also of dollars on a page in
    // Portuguese. Elsewhere, and before a hyphen, they start a word: "$50 bi-weekly",
    // "$30 tri-fold wallet".
    { pattern: "mi(?![\\-‐])", value: 1e6, only: ["BRL", "USD"], portuguese: true },
    { pattern: "bi(?![\\-‐])", value: 1e9, only: ["BRL", "USD"], portuguese: true },
    { pattern: "tri(?![\\-‐])", value: 1e12, only: ["BRL", "USD"], portuguese: true },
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
        "млрд\\.?|tỷ|مليار|milliárd|miliarde|δισ\\.?",
      value: 1e9
    },
    // French "2 Md€", "1,5 Mds €"; in capitals, "$150 MD visit" is a doctor.
    { pattern: "mds?", value: 1e9, notCapitals: true },
    // "£1.2 tn"; in capitals, "$500 TN sales tax" is Tennessee.
    { pattern: "tn", value: 1e12, notCapitals: true },
    {
      pattern: "trillions?|trn|billionen|billón|billones|trilhão|trilhao|trilhões|trilhoes|triliun|trilyon",
      value: 1e12
    },
    { pattern: `t${SINGLE_LETTER_END}`, value: 1e12, only: ["IDR"] },
    { pattern: "mil\\.?", value: { CZK: 1e6, ARS: 1e3, BRL: 1e3, CLP: 1e3, COP: 1e3, MXN: 1e3, PEN: 1e3 } }
  ]);
  // Size words that mean something else on some pages: a street or town ("$1,500 Mill
  // Valley"), Minnesota ("$15 MN residents") and a clothing size after a price with its
  // cents ("$19.99 M Black") or before another size ("$45 M 10-12").
  const RETAIL_CENTS = /[.,](?:00|50|95|[0-9]9)$/;
  function isOtherWord(word, rest, currency, amountText) {
    // "$5 Mill Deal" is a headline: millions are written small.
    if (word === "Mill") return pageIsEnglish() && /[0-9]{3}/.test(amountText) && /^[\s\u00a0\u202f]+\p{Lu}/u.test(rest);
    if (word === "MN") return currency === "USD" && pageIsEnglish() && /^[\s\u00a0\u202f]+\p{L}/u.test(rest);
    return word === "M" && (/^[\s\u00a0\u202f]+[0-9]{1,2}[-–/][0-9]{1,2}(?![0-9])/.test(rest) ||
      (RETAIL_CENTS.test(amountText) && /^[\s\u00a0\u202f]+\p{Lu}/u.test(rest)));
  }

  function pageIsEnglish() {
    return /^en(?:[-_]|$)/i.test(global.document?.documentElement?.lang?.trim() || "");
  }

  // Thai writes the next word straight on: "3.5 ล้านบาท".
  const MAGNITUDE_WORD_END = "(?:(?<=\\p{sc=Thai})|(?![\\p{L}\\p{M}\\p{N}]))";
  const MAGNITUDE_AFTER_PATTERN = new RegExp(
    `^[\\s\\u00a0\\u202f]+(?:${MAGNITUDE_WORDS.map(({ pattern }) => `(${pattern})`).join("|")})${MAGNITUDE_WORD_END}`,
    "iu"
  );
  // The same words between an amount and a symbol written after it: "1,5 Mio. €".
  // Size letters may also be written onto the amount: "45-55k €", "120k CHF".
  const MAGNITUDE_BEFORE_MARKER =
    `(?:[\\s\\u00a0\\u202f]+|(?<=\\p{N}))((?:${MAGNITUDE_WORDS.filter(({ afterOnly }) => !afterOnly).map(({ pattern }) => pattern).join("|")})${MAGNITUDE_WORD_END})`;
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
  // British rents, salaries and fares write the period onto the amount: "£1,200pcm"
  // (per calendar month), "£250pw", "£35kpa", "£99pp" (per person).
  const PER_PERIOD_SUFFIX = "(?:pcm|pw|pa|pp|ph|pppn)";
  const ATTACHED_MAGNITUDE_SOURCE =
    `(?:${ATTACHED_MAGNITUDES.map(({ pattern }) => `(?:${pattern})`).join("|")})${PER_PERIOD_SUFFIX}?(?![\\p{L}\\p{N}])`;
  const ATTACHED_MAGNITUDE_PATTERN = new RegExp(
    `^(?:${ATTACHED_MAGNITUDES.map(({ pattern }) => `(${pattern})`).join("|")})(?=${PER_PERIOD_SUFFIX}?(?![\\p{L}\\p{N}]))`,
    "iu"
  );
  // What may follow the far end of a range that has no symbol of its own: nothing,
  // or punctuation, or Chinese. "$5 - 10 left" and "$10 - 15%" are not ranges.
  // A period after it still makes a range: "$45-60/hr", "₹ 25,000 - 35,000 a month".
  // So does a tight dash up to a larger amount, whatever word comes next ("Save $5-10 on
  // orders"), unless the word counts or measures ("$5-10 left", "$20-30 pcs").
  const COUNTED_AFTER = /^[\s\u00a0\u202f]*(?:%|[-‐]|x(?![\p{L}])|(?:left|people|persons?|items?|products?|results?|reviews?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?|yrs?|miles?|km|packs?|points?|pts|inch(?:es)?|in|ft)(?![\p{L}\p{N}]))/iu;
  const RANGE_END_FOLLOWER = /^(?![\s\u00a0\u202f]*(?:%|(?!(?:a|an|per|each|every|monthly|yearly|annually|hourly|weekly|daily)(?![\p{L}\p{N}]))(?![\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Hangul}])\p{L}))/u;
  // "$110 to $170 million": a word between the ends of a range. It counts only before a
  // far end with a symbol or a size word of its own, so "$5 to 10 people" is one price.
  const RANGE_WORD = "(?:to|bis|à|a|al|tot|till|até)";
  const RANGE_START_PATTERN = new RegExp(`^[\\s\\u00a0\\u202f]*[-–—~～]|^[\\s\\u00a0\\u202f]+${RANGE_WORD}[\\s\\u00a0\\u202f]`, "u");
  // Chinese, Japanese and Korean put no space between words, so an amount may touch
  // the word before or after it: 现价¥4299, ¥99起 ("from ¥99"), 立减5元 ("5 yuan
  // off"). Only a Latin, Cyrillic or other spaced-script letter there makes the
  // number part of a word, as in "ABC100 USD".
  // Thai, Lao, Khmer and Burmese also write words without spaces: "ราคา1,290บาท".
  const NON_CJK_LETTER =
    "(?![\\p{sc=Han}\\p{sc=Hangul}\\p{sc=Hiragana}\\p{sc=Katakana}\\p{sc=Thai}\\p{sc=Lao}\\p{sc=Khmer}\\p{sc=Myanmar}])\\p{L}";
  const RANGE_PATTERNS = new Map();
  const rangeNearEndPattern = (capture) => new RegExp(
    `(?<!${NON_CJK_LETTER}|[\\p{N}.,，．+\\-−])${capture}(?:${EAST_ASIAN_UNIT_CAPTURE})?[\\s\\u00a0\\u202f]*[\\-–—~～][\\s\\u00a0\\u202f]*$`,
    "u"
  );
  const RANGE_NEAR_END_PATTERN = rangeNearEndPattern(NUMBER_CAPTURE);
  const LAKH_RANGE_NEAR_END_PATTERN = rangeNearEndPattern(LAKH_NUMBER_CAPTURE);
  // In "iPhone 15 - 999 €" and "Größe 42 - 129,99 €" the number before the dash ends a
  // name or a size and is no price. A word straight before it makes it one, unless the
  // word leads to an amount ("ab 20 - 30 €"), the number is written as a price ("Damen
  // 19,99 - 29,99 €"), the dash is tight between two amounts of one kind ("Hotel
  // 80-120 €"), or both are round hundreds of one size ("Гонорар 500 - 800 ₽").
  const NAME_BEFORE = /[\p{L}\p{M}\p{N}®™][\s\u00a0\u202f]*$/u;
  const SIZE_LABEL_BEFORE = new RegExp(
    "(?<![\\p{L}\\p{N}])(?:sizes?|größen?|gr|tailles?|storlek|str|størrelse|rozmiar|размер|розмір|velikost|veľkosť|" +
      "maat|tallas?|taglia|tamanho|méret|mărimea?|beden|no|nr|nº|n°|№|#|art|model|modell|modèle|modelo)" +
      "\\.?[\\s\\u00a0\\u202f]*:?[\\s\\u00a0\\u202f]*$",
    "iu"
  );
  const AMOUNT_WORD_BEFORE = new RegExp(
    "(?<![\\p{L}\\p{N}])(?:from|for|between|prices?|priced|costs?|pay|only|now|was|sale|about|around|approx|ca|circa|" +
      "just|at|salary|wage|fee|budget|rent|" +
      "ab|von|für|zwischen|preise?|kostet|kosten|gehalt|lohn|nur|jetzt|statt|etwa|rund|ungefähr|miete|" +
      "de|des|dès|entre|prix|coûte|coûtent|salaire|environ|pour|à|loyer|seulement|" +
      "desde|precios?|cuestan?|por|salario|sueldo|unos|preços?|custa|custam|" +
      "da|di|tra|fra|prezz[oi]|costa|costano|stipendio|solo|" +
      "vanaf|van|tussen|prijs|prijzen|kost|voor|ongeveer|salaris|" +
      "od|cen[ay]|kosztuje|kosztują|około|za|między|pensja|wynagrodzenie|stojí|plat|mzda|asi|cijena|" +
      "från|mellan|mellem|mellom|pris|priser|kostar|koster|för|for|lön|lønn?|cirka|omkring|" +
      "ára?|kb|la|între|preț|pret|costă|salariu|fiyatı?|hinta|noin|alk|maksaa|από|τιμή|" +
      "от|за|цен[аы]|стоит|стоимость|около|примерно|зарплата|между|від|ціна|коштує|зарплатня|між)" +
      "[\\s\\u00a0\\u202f]*$",
    "iu"
  );
  const TIGHT_DASH_AFTER = /^[+\-−]?[^\s\u00a0\u202f]*[\-–—~～]$/u;
  const decimalsOf = (written) => /[.,，．٫](\p{N}{1,2})$/u.exec(written)?.[1].length || 0;

  function isRangeNearEnd(before, near, nearNumber, farText, farNumber) {
    if (CLOCK_BEFORE.test(before) || SIZE_LABEL_BEFORE.test(before)) return false;
    if (!NAME_BEFORE.test(before) || AMOUNT_WORD_BEFORE.test(before)) return true;
    if (PRICE_WRITTEN_AMOUNT.test(normalizeDigits(near[1]))) return true;
    if (nearNumber > farNumber || decimalsOf(near[1]) !== decimalsOf(farText)) return false;
    if (TIGHT_DASH_AFTER.test(near[0])) return farNumber <= nearNumber * 10;
    return nearNumber >= 100 && nearNumber % 100 === 0 && farNumber % 100 === 0 && farNumber <= nearNumber * 3;
  }
  // A measurement unit straight after a number makes it a measurement, whatever
  // came before it: "SAR 1.26 W/kg" is a phone's radiation rating (specific
  // absorption rate), and "SHOWER GEL 500 ml" a bottle size.
  const SPACE_GROUPED_AMOUNT = /^[0-9]{1,3}(?:[\s\u00a0\u202f][0-9]{3})+$/;
  const QUANTITY_AFTER = /^[\s\u00a0\u202f]*(?:g|gm|gms|gr|grams?|kg|kgs|mg|ml|ltr|cl|oz|lbs?|cal|kcal|pcs|pieces?|sheets?|count|tablets?|capsules?|units?|Stück|Stk\.?|szt\.?|шт\.?)(?![\p{L}\p{N}])/iu;
  const CLOCK_AFTER = /^:[0-5][0-9](?![0-9])/;
  const CLOCK_BEFORE = /(?<![0-9])[0-9]{1,2}:$/;
  // "in 2009 dollars", "constant 2015 euros": the year prices are measured in.
  const PRICE_YEAR_BEFORE =
    /(?<![\p{L}])(?:in|constant|chained|real|current|nominal|inflation[-\s]adjusted)[\s\u00a0]+$/iu;
  const SCORE_AFTER = /^[\s\u00a0\u202f]*[-–:][\s\u00a0\u202f]*[0-9]{1,2}[\s\u00a0\u202f]+[A-Z]{3}(?![\p{L}\p{N}])/u;
  const MILLIONS_AFTER_PATTERN = /^[\s\u00a0\u202f]+MM(?![\p{L}\p{N}])/u;
  const MEASUREMENT_AFTER_PATTERN =
    /^[\s  ]*(?:W\/kg|mAh|ml|mg|mm|cm|GB|TB|MB|GHz|MHz|Hz|pts|points)(?![\p{L}\p{N}])/iu;
  // A symbol written after the amount must not run on into a word ("5 Rp" is not
  // "5 Rpm"), but Korean and Japanese attach particles straight to it: 6,000원부터
  // is "from 6,000 won" and 1,000円から "from 1,000 yen". A symbol that ends in one
  // of those scripts may therefore be followed by letters, never by digits.
  const SUFFIX_MARKER_END =
    "(?!\\p{N})(?:(?<=[\\p{sc=Han}\\p{sc=Hangul}\\p{sc=Hiragana}\\p{sc=Katakana}])|(?!\\p{L}))";
  // Currencies written before the amount with a space: in "Galaxy S23 $ 3.999.000" or
  // "Pack x 2 S/ 50.00" the symbol belongs to the number after it.
  const LEADING_SYMBOL_CURRENCIES = new Set(["CLP", "COP", "PEN"]);
  // Markers that carry a size of their own: "k€ 45" is 45,000 euros, Chile's and
  // Colombia's "MM$ 5.000" five thousand million pesos, Quebec's "1,5 M$" and "2 G$"
  // 1.5 million and 2 billion dollars, "45 k$" 45,000.
  const MARKER_SCALES = Object.freeze([
    { currency: "EUR", pattern: /k€/iu, value: 1e3 },
    // German writes thousands of euros "T€": "60–70 T€" for a salary.
    { currency: "EUR", pattern: /T€/u, value: 1e3 },
    { currency: "CLP", pattern: /MM\$/u, value: 1e6 },
    { currency: "COP", pattern: /MM\$/u, value: 1e6 },
    { currency: "CAD", pattern: /(?<![A-Za-z])M\$/u, value: 1e6 },
    { currency: "CAD", pattern: /(?<![A-Za-z])G\$/u, value: 1e9 },
    { currency: "CAD", pattern: /(?<![A-Za-z])k\$/iu, value: 1e3 }
  ]);
  const MARKER_SCALES_BY_CURRENCY = new Map();
  for (const entry of MARKER_SCALES) {
    if (!MARKER_SCALES_BY_CURRENCY.has(entry.currency)) MARKER_SCALES_BY_CURRENCY.set(entry.currency, []);
    MARKER_SCALES_BY_CURRENCY.get(entry.currency).push(entry);
  }
  // Quebec writes those after the amount; before it, "G$" is the Guyanese dollar
  // and "M$" Microsoft. Russian shops write "р." only after the amount: before it,
  // "р. 46" is a clothing size (размер) and "р. Волга" a river.
  const SUFFIX_ONLY_MARKERS = Object.freeze({ CAD: ["M$", "G$", "k$"], RUB: ["р."] });
  // "$ 2.0 beta", "€ 3.1 release": a version, not a price.
  const THREE_DECIMAL_AMOUNT = /^([+\-−]?[0-9]{1,3})([.,])([0-9]{3})$/;
  // A unit after a price: per litre, gallon, kilowatt hour or cubic metre.
  const UNIT_PRICE_AFTER = /^[\s\u00a0\u202f]*(?:(?:\/|(?:per|pro|je|par|por)[\s\u00a0\u202f])[\s\u00a0\u202f]*(?:l|L|lt|ltr|litre|liter|Liter|litro|gal|gallon|US gal|kWh|KWh|kwh|MWh|m³|m3)|gal|kWh)(?![\p{L}\p{N}])/u;
  // "version 1.29999 $": a version number, which no price with four decimals follows.
  const VERSION_WORD_BEFORE = /(?<![\p{L}])(?:version|ver\.?|v)[\s\u00a0]*$/iu;
  const VERSION_WORD_AFTER = /^[\s\u00a0\u202f]+(?:alpha|beta|rc[0-9]*|release|version|update|build|preview)(?![\p{L}\p{N}])/iu;
  // A stop after a day number, before a month or a word in lower case: "kr. 3. december",
  // "\u20ac 3. Dezember". German months are capitalised, the Nordic ones are not.
  const ORDINAL_STOP_AFTER = /^\.[\s\u00a0\u202f]+(?:\p{Ll}|(?:Jan|Feb|M[a\u00e4]r|Apr|Ma[iy]|Jun|Jul|Aug|Sep|O[ck]t|Nov|De[cz])\p{L}*\.?(?![\p{L}]))/u;
  const LEADING_SYMBOL_END = "(?![\\s\\u00a0\\u202f]*\\p{N})";
  // Words that begin with a currency character after a number: 3원칙 is "three
  // principles" and 2원리 "two principles", not prices in won.
  // The naira's "N" only before an amount written as a price: "N12,900" is a price,
  // "N95" a mask.
  // The Philippine peso's "P", also a size or a grade, counts only beside an amount
  // written as a price: before one grouped or with its cents, after one with cents.
  const PRICE_SHAPED_AFTER_MARKER =
    "[\\s\\u00a0\\u202f]*(?:[0-9]{1,3}(?:[.,\\s\\u00a0\\u202f][0-9]{3})+(?:[.,][0-9]{2})?|[0-9]+[.,][0-9]{2})(?![0-9])";
  const CENTS_BEFORE = "[0-9][.,][0-9]{2}";
  const priceShapedGuard = (marker, before) =>
    `(?:(?=${PRICE_SHAPED_AFTER_MARKER})|(?<=${before}[\\s\\u00a0\\u202f]*${marker.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}))`;
  const MARKER_WORD_GUARDS = Object.freeze({
    "P": priceShapedGuard("P", CENTS_BEFORE),
    "원": "(?![칙리])",
    "N": "(?=[\\s\\u00a0\\u202f]*(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+\\.[0-9]{2}(?![0-9])))",
    // An emission class after "Euro" names a standard, not the euro: Petron's fuel
    // "Blaze 100 Euro 4M", an engine "Euro 6d", "Euro VI".
    "Euro": "(?![\\s\\u00a0\\u202f]+(?:[1-7][A-Za-z]{1,2}|I{1,3}|IV|VI?)(?![\\p{L}\\p{N}]))"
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
  // "Tk. 999". The dot belongs to the marker, so it is
  // never read as a decimal point.
  const LEADING_ZERO_PATTERN = new RegExp(`^[+\\-−]?[0０٠۰०০੦૦୦௦౦೦൦๐໐၀០]${DIGIT}`, "u");
  const ABBREVIATION_DOT = "(?:\\.(?!\\p{L})|(?!\\.))";
  const PREFIX_MARKER_ENDINGS = Object.freeze({
    "Rs": ABBREVIATION_DOT,
    "Tk": ABBREVIATION_DOT,
    "Dhs": ABBREVIATION_DOT,
    "Kshs": ABBREVIATION_DOT,
    "KShs": ABBREVIATION_DOT,
    "Rp": ABBREVIATION_DOT,
    // Rupees in Devanagari, Tamil and Sinhala: "रु. १२,९९९", "ரூ. 49,000", "රු. 49,000".
    "रु": ABBREVIATION_DOT,
    "ரூ": ABBREVIATION_DOT,
    "රු": ABBREVIATION_DOT,
    // "Euro" counts only after the amount: "Euro 2024" is a football championship.
    "Euro": "(?!)",
    "Euros": "(?!)",
    "dollars": "(?!)",
    "dollar": "(?!)",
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
    SEK: [":-", ",-"], NOK: [",-"], DKK: [",-"], THB: [".-"], CHF: [".-"],
    CZK: [",-"], EUR: [",-"], HUF: [",-"], PLN: [",-"]
  });
  const DASH_PRICE_PATTERN = new RegExp(
    `(?<![\\p{L}\\p{N}.,，．:+\\-−])${NUMBER_CAPTURE}(:[\\-–])?(?![\\p{L}\\p{N}])`,
    "gu"
  );
  const KANJI_DIGITS = Object.freeze({ "〇": 0, "零": 0, "一": 1, "二": 2, "两": 2, "兩": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9 });
  const KANJI_SMALL_UNITS = Object.freeze({ "十": 10, "百": 100, "千": 1000 });
  const KANJI_LARGE_UNITS = Object.freeze({ "万": 1e4, "萬": 1e4, "億": 1e8, "亿": 1e8 });
  // "数十万円", "十数万円", "何万円" and "几千元" are several, a dozen-odd or how many
  // tens of thousands: no amount at all.
  const KANJI_AMOUNT_PATTERN =
    /(?<![〇零一二三四五六七八九十百千万萬億亿两兩0-9０-９.,数數何幾几上多余餘来來])([〇零一二三四五六七八九两兩]*[十百千万萬億亿][〇零一二三四五六七八九十百千万萬億亿两兩]*)([円元])/gu;

  function kanjiAmount(numerals) {
    let total = 0;
    let section = 0;
    let digit = null;
    for (const character of numerals) {
      if (character in KANJI_DIGITS) {
        digit = KANJI_DIGITS[character];
      } else if (character in KANJI_SMALL_UNITS) {
        section += (digit ?? 1) * KANJI_SMALL_UNITS[character];
        digit = null;
      } else {
        total += ((section + (digit ?? 0)) || 1) * KANJI_LARGE_UNITS[character];
        section = 0;
        digit = null;
      }
    }
    return total + section + (digit ?? 0);
  }
  const EURO_CENTS_PATTERN = /(?<![\p{L}\p{N}.,€])([0-9]{1,3}(?:[\s\u00a0\u202f][0-9]{3})+|[0-9]{1,5})€([0-9]{2})(?!\p{N})/gu;
  // French menus also set the symbol off: "12 €50". Elsewhere that is a count and a
  // price ("Pack of 12 €50").
  const SPACED_EURO_CENTS_PATTERN =
    /(?<![\p{L}\p{N}.,€])([0-9]{1,3}(?:[\s\u00a0\u202f][0-9]{3})+|[0-9]{1,5})[\s\u00a0\u202f]?€([0-9]{2})(?![.,]?\p{N})/gu;
  const PENCE_PATTERN = /(?<![\p{L}\p{N}.,£$€/])([0-9]{1,2})p(?![\p{L}\p{N}])/gu;
  const FRAME_RATES = new Set(["24", "25", "30", "48", "50", "60"]);
  const VIDEO_CONTEXT = /(?<![\p{L}\p{N}])(?:[48]K|1080|720|2160|fps|video|RAW|HDR|frame rates?|record(?:s|ing)?)(?![\p{L}])/iu;
  const CENTS_PATTERN = /(?<![\p{L}\p{N}.,$])([0-9]{1,2})[\s\u00a0]?(?:¢|cents?(?![\p{L}\p{N}]))/giu;
  const CENT_CURRENCIES = new Set(["USD", "CAD", "AUD", "NZD"]);
  const MINOR_UNIT_AFTER =
    "(?=[\\s\\u00a0]*(?:\\/|per[\\s\\u00a0])[\\s\\u00a0]*(?:l|L|litre|liter|Liter|ltr|kWh|kwh|KWh|gal|gallon|unit|day|km|mile|min|minute)(?![\\p{L}\\p{N}]))";
  const minorUnitPattern = (units) =>
    new RegExp(`(?<![\\p{L}\\p{N}.,£$€])([0-9]{1,3}(?:[.,][0-9]{1,2})?)[\\s\\u00a0]?(?:${units})${MINOR_UNIT_AFTER}`, "gu");
  const MINOR_UNIT_PRICE_PATTERNS = Object.freeze({
    GBP: minorUnitPattern("p"),
    USD: minorUnitPattern("¢|c"),
    CAD: minorUnitPattern("¢|c"),
    AUD: minorUnitPattern("¢|c"),
    NZD: minorUnitPattern("¢|c"),
    EUR: minorUnitPattern("ct|Cent|cent")
  });
  const NON_PRICE_CONTEXT_PATTERN =
    /\b(?:available|availability|delivery|items?|left|quantity|rating|reviews?|stock|stück|stueck|verfügbar|lieferung|anzahl|оцінок|наявност[іи]|товар(?:ів|а)?|залишилось)\b/iu;
  let pageCurrencyDetection = null;
  let pageCurrencyDetectedAt = 0;
  let pageDecimalComma = null;
  const pageSymbolFirst = new Map();
  // A confident reading holds this long while the page changes under it. Reading
  // the page again takes its whole innerText, its scripts and its JSON-LD, and a
  // shop with a carousel or infinite scroll changes many times a second.
  const SETTLED_DETECTION_MS = 10000;

  function resetPageCurrencyDetection() {
    pageCurrencyDetection = null;
    pageDecimalComma = null;
    pageSymbolFirst.clear();
    clearMatchCache();
  }

  // For prices the page adds later on the same address: a page still unsure of its
  // currency is read again (its first prices may be what settles it, see the
  // "rechecks prices added later" test), and a confident one only after a while.
  function recheckPageCurrencyDetection() {
    if (
      pageCurrencyDetection?.confidence === "high" &&
      Date.now() - pageCurrencyDetectedAt < SETTLED_DETECTION_MS
    ) return;
    resetPageCurrencyDetection();
  }

  // Whether the page's language writes decimals with a comma ("1,5"), as CLDR has
  // it. A page with no language says nothing: the browser's own locale is the
  // reader's, not the shop's.
  function pageWritesDecimalComma() {
    if (pageDecimalComma !== null) return pageDecimalComma;
    pageDecimalComma = false;
    try {
      const language = global.document?.documentElement?.lang?.trim();
      if (language) {
        const parts = new Intl.NumberFormat(language).formatToParts(1.5);
        pageDecimalComma = parts.find((part) => part.type === "decimal")?.value === ",";
      }
    } catch (_error) {
      // An invalid language tag says nothing either.
    }
    return pageDecimalComma;
  }

  const COMMA_DECIMAL_PRICE_CURRENCIES = new Set(["EUR", "BRL"]);

  // How to read the decimals of an amount in this currency: see parseLocaleNumber.
  function amountReading(currency) {
    const allowThreeDecimals = CurrencyCatalog.currencyFractionDigits(currency) === 3;
    return {
      allowThreeDecimals,
      // Dinars with three decimals are written after a dot ("KD 17.500"), and a
      // comma groups their thousands ("JD 12,500").
      threeDecimalComma: false,
      decimalComma: allowThreeDecimals && pageWritesDecimalComma(),
      longDecimalMark: pageWritesDecimalComma() ? "," : "."
    };
  }

  function getPageCurrencyDetection() {
    if (!pageCurrencyDetection) {
      pageCurrencyDetection = detectPageCurrency();
      pageCurrencyDetectedAt = Date.now();
    }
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
      : detection.confidence === "high" && !isExchangeRatePage() && (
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
        (selection && writesCodeExactly(match)) ||
        (
          manualCurrency === match.currency &&
          (isLikelyPriceElement(element) || isWrittenAsCodedPrice(match))
        )
      )
    );
  }

  // With the lira chosen, "250 TRY" and "TRY 1,500" are prices anywhere, but "TRY 2 FREE"
  // and "MAD 7" are still words: before the amount, it takes three digits or cents.
  function isWrittenAsCodedPrice({ raw, currency, rangeOf }) {
    if (rangeOf !== undefined) return true;
    const written = normalizeDigits(raw.trim());
    return new RegExp(`^[0-9].*${currency}$|^${currency}.*[0-9](?:[0-9]{2}|[.,][0-9]{2})$`, "u").test(written);
  }

  // A page about one currency pair ("USD/JPY", investing.com/currencies/usd-jpy)
  // shows rates and changes, and its page currency is the quoted one: its bare
  // numbers are not prices.
  let exchangeRatePage = { title: null, pathname: null, value: false };
  function isExchangeRatePage() {
    const title = global.document?.title || "";
    const pathname = global.window?.location?.pathname || "";
    if (title !== exchangeRatePage.title || pathname !== exchangeRatePage.pathname) {
      exchangeRatePage = { title, pathname, value: readExchangeRatePage(title, pathname) };
    }
    return exchangeRatePage.value;
  }

  function readExchangeRatePage(title, pathname) {
    const pair = /(?<![A-Za-z])([A-Z]{3})[\s\u00a0]?[\/\-][\s\u00a0]?([A-Z]{3})(?![A-Za-z])/.exec(title) ||
      /(?:^|\/)([a-z]{3})[-_]([a-z]{3})(?=$|[\/._-])/i.exec(pathname);
    if (!pair) return false;
    const [first, second] = [pair[1].toUpperCase(), pair[2].toUpperCase()];
    return first !== second && CURRENCY_CODE_SET.has(first) && CURRENCY_CODE_SET.has(second);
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
    // "<span>174.7</span><span>万円</span>" is 1,747,000 yen: a unit with no number of
    // its own closes the number before it, and is 10,000 yen only without one.
    if (LONE_KANJI_UNIT.test(match.raw)) return ENDS_IN_NUMBER.test(textBefore(node || element));
    if (!/^kr\./i.test(match.raw.trimStart())) return false;
    return BARE_AMOUNT_PATTERN.test(before?.textContent || "");
  }

  const LONE_KANJI_UNIT = /^\s*[十百千万萬億亿]+[円元]/u;
  const ENDS_IN_NUMBER = /[\p{N}〇零一二三四五六七八九][\s\u00a0\u202f]*$/u;
  const TEXT_BLOCKS = new Set(["P", "LI", "TD", "TH", "DD", "DT", "H1", "H2", "H3", "H4", "H5", "H6", "BODY"]);

  // The text just before a node inside its own paragraph, cell or list item.
  function textBefore(node) {
    let current = node;
    for (let level = 0; current && level < 4; level += 1, current = current.parentElement) {
      for (let sibling = current.previousSibling; sibling; sibling = sibling.previousSibling) {
        if (sibling.nodeType !== 8 && sibling.textContent?.trim()) return sibling.textContent;
      }
      if (TEXT_BLOCKS.has(current.nodeName)) return "";
    }
    return "";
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
  // ("٢٩٩\u200f ر.س"). Between two digits, or a digit and its separator, one joins
  // the number ("29\u00ad,99 €" is 29,99 €; read as a space it left ",99" to be
  // read as 0.99). Anywhere else it is read as a space. The text the page shows is
  // kept for the badge.
  const INVISIBLE_CHARACTERS = /[\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g;
  const INVISIBLE_CHARACTER = /[\u00ad\u061c\u200b\u200e\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/;
  const NUMBER_PART = new RegExp(`^(?:${DIGIT}|[.,'’٫٬])$`, "u");
  const DIGIT_CHARACTER = new RegExp(`^${DIGIT}$`, "u");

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

  const CODE_ORDER = new Map(CURRENCY_CODES.map((code, index) => [code, index]));
  const byCodeOrder = (a, b) => CODE_ORDER.get(a) - CODE_ORDER.get(b);

  // The currency a group's symbol names when its amount has a price's shape: see
  // PRICE_SHAPED_SYMBOL_CURRENCIES. Worked out once per group.
  const SHAPED_CURRENCIES = new Map();
  function shapedCurrencyOf(group) {
    if (!SHAPED_CURRENCIES.has(group)) {
      SHAPED_CURRENCIES.set(group, group.lowerMarkers.map((marker) => PRICE_SHAPED_SYMBOL_CURRENCIES[marker]).find(Boolean));
    }
    return SHAPED_CURRENCIES.get(group);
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

  // A page repeats its texts ("$12.99", "Add to cart"), and one conversion reads the
  // same text node more than once (as a split price's part and as a text price), so
  // each reading is kept until the page's currency is read again. The readings
  // depend only on the text, these options and the page detection; nothing changes
  // the match objects they hold.
  const MAX_CACHED_MATCH_TEXTS = 5000;
  const MAX_CACHED_MATCH_TEXT_LENGTH = 1000;
  let matchCache = new Map();
  let matchCacheDetection = null;

  function clearMatchCache() {
    if (matchCache.size) matchCache = new Map();
    matchCacheDetection = null;
  }

  function findCurrencyMatches(text, options = {}) {
    if (!text || text.length > MAX_CACHED_MATCH_TEXT_LENGTH) return readCurrencyMatches(text, options);
    const pageDetection = options.pageDetection || getPageCurrencyDetection();
    if (pageDetection !== matchCacheDetection) {
      matchCache = new Map();
      matchCacheDetection = pageDetection;
    }
    const key = `${options.forcedCurrency || ""}|${options.allowBare ? 1 : 0}|${text}`;
    let matches = matchCache.get(key);
    if (!matches) {
      matches = readCurrencyMatches(text, { ...options, pageDetection });
      if (matchCache.size >= MAX_CACHED_MATCH_TEXTS) matchCache = new Map();
      matchCache.set(key, matches);
    }
    return matches;
  }

  // A range written tight, with a symbol or a size on its near end, hides its hyphen
  // from the reading below: "10€-20€" read as 10 and minus 20 euros, "$50K-$70K" as
  // 50,000 alone, and "₹50 L-₹1 Cr" as 50 rupees. An en dash there is read as a range,
  // so the hyphen is read as one. It is one only when both ends carry the same symbol,
  // or both carry a size. The wave dash "〜" is read as the "～" it stands for. Every
  // change is one character for another, so positions in the text stay the same.
  const RANGE_HYPHEN = "[\\-‐‑−]";
  const RANGE_GAP = "[\\s\\u00a0\\u202f]?";
  const RANGE_NUMBER = `${DIGIT}(?:[.,，．'’\\s\\u00a0\\u202f]?${DIGIT})*`;
  const RANGE_SYMBOL = "(?:\\p{Sc}|(?<![\\p{L}\\p{N}])[\\p{L}\\p{Sc}][\\p{L}\\p{Sc}./]{0,4})";
  const TIGHT_RANGES = [
    // "8.98万-12.98万元", "3억-5억원".
    `(${DIGIT}[${EAST_ASIAN_UNITS}])${RANGE_HYPHEN}(?=${RANGE_NUMBER}[${EAST_ASIAN_UNITS}])`,
    // The symbol after each amount: "10 zł-20 zł", "5 Mio. €-10 Mio. €"; or, for a
    // currency sign, on either side of the far one: "10€-€20".
    `(${DIGIT}(?:[.,][\\-–—−])?${RANGE_GAP}(?:\\p{L}{1,8}\\.?${RANGE_GAP})?(\\p{Sc}|\\p{L}[\\p{L}\\p{M}\\p{Sc}.]{0,7}))${RANGE_HYPHEN}` +
      `(?=${RANGE_NUMBER}(?:[.,][\\-–—−])?${RANGE_GAP}(?:\\p{L}{1,8}\\.?${RANGE_GAP})?\\2(?!\\p{L})|(?=\\p{Sc})\\2${RANGE_GAP}${DIGIT})`,
    // The symbol before each amount, with a size or a period written onto the near one or
    // a size word after it: "$50K-$70K", "$5 million-$10 million", "Rp15.000-Rp20.000".
    `((${RANGE_SYMBOL})${RANGE_GAP}${RANGE_NUMBER}(?:\\p{L}{1,5}|${RANGE_GAP}\\p{L}{2,10}\\.?)?(?:\\/\\p{L}{1,6})?)${RANGE_HYPHEN}` +
      `(?=\\2${RANGE_GAP}${DIGIT})`,
    // A size letter set off by a space may be a clothing size, so the far end must carry
    // a size of the same kind: "₹50 L-₹1 Cr", "$5 M-10 M".
    `(\\p{Sc}${RANGE_GAP}${RANGE_NUMBER}[\\s\\u00a0\\u202f](?:k|m|b))${RANGE_HYPHEN}` +
      `(?=\\p{Sc}?${RANGE_GAP}${RANGE_NUMBER}${RANGE_GAP}(?:k|m|b|mn|bn|thousand|million|billion)(?![\\p{L}\\p{N}]))`,
    `((?:₹|₨|Rs\\.?|INR)${RANGE_GAP}${RANGE_NUMBER}[\\s\\u00a0\\u202f]l)${RANGE_HYPHEN}` +
      `(?=(?:₹|₨|Rs\\.?|INR)?${RANGE_GAP}${RANGE_NUMBER}${RANGE_GAP}(?:l|lakhs?|lacs?|cr|crores?)(?![\\p{L}\\p{N}]))`
  ].map((pattern) => new RegExp(pattern, "giu"));
  const MAY_HOLD_TIGHT_RANGE = new RegExp(`[^\\s\\p{N}]${RANGE_HYPHEN}[\\p{N}\\p{L}\\p{Sc}]|${DIGIT}${RANGE_HYPHEN}[\\p{L}\\p{Sc}]`, "u");

  // "kr. 99-kr. 149": after a dash "kr." would close the amount before it.
  const KRONE_RANGE = new RegExp(`(kr\\.${RANGE_GAP}${RANGE_NUMBER})[\\-‐‑−–](?=kr\\.${RANGE_GAP}${DIGIT})`, "giu");
  // "$2.5-million" is "$2.5 million".
  const HYPHENED_SIZE = new RegExp(`(\\p{Sc}${RANGE_GAP}${RANGE_NUMBER})[-‐‑](?=(?:thousand|million|billion|trillion)(?!\\p{L}))`, "giu");
  // A footnote's number: "9,99 €¹", "$9.99²". Two together may be raised cents, and
  // after a whole number one is an exponent.
  const SUPERSCRIPT = "[⁰¹²³⁴-⁹]";
  const FOOTNOTE_DIGIT = new RegExp(
    `(?<=\\p{Sc}|${DIGIT}[.,]${DIGIT}{2}|${DIGIT}[\\s\\u00a0\\u202f]?\\p{L}{2,5}\\.?)${SUPERSCRIPT}(?!${SUPERSCRIPT})`, "gu"
  );
  const HAS_SUPERSCRIPT = new RegExp(SUPERSCRIPT);

  function withReadableRanges(text) {
    let read = text.includes("〜") ? text.replaceAll("〜", "～") : text;
    if (HAS_SUPERSCRIPT.test(read)) read = read.replace(FOOTNOTE_DIGIT, "*");
    if (MAY_HOLD_TIGHT_RANGE.test(read) && ANY_DIGIT.test(read)) {
      read = read.replace(KRONE_RANGE, "$1～").replace(HYPHENED_SIZE, "$1 ");
      for (const pattern of TIGHT_RANGES) read = read.replace(pattern, "$1–");
    }
    return read;
  }

  function readCurrencyMatches(text, options = {}) {
    const read = text ? withReadableRanges(text) : text;
    if (read === text) return readVisibleMatches(text, options);
    return readVisibleMatches(read, options).map((match) => ({
      ...match,
      raw: text.slice(match.index, match.index + match.raw.length)
    }));
  }

  function readVisibleMatches(text, options) {
    INVISIBLE_CHARACTERS.lastIndex = 0;
    if (!text || !INVISIBLE_CHARACTERS.test(text)) return findCurrencyMatchesInText(text, options);
    // The text as read, and where each of its characters stands in the page's text.
    let read = "";
    const positions = [];
    const characters = [...text];
    let offset = 0;
    characters.forEach((character, i) => {
      if (INVISIBLE_CHARACTER.test(character)) {
        let before = i - 1;
        while (before >= 0 && INVISIBLE_CHARACTER.test(characters[before])) before -= 1;
        let after = i + 1;
        while (after < characters.length && INVISIBLE_CHARACTER.test(characters[after])) after += 1;
        const joins = before >= 0 && after < characters.length &&
          NUMBER_PART.test(characters[before]) && NUMBER_PART.test(characters[after]) &&
          (DIGIT_CHARACTER.test(characters[before]) || DIGIT_CHARACTER.test(characters[after])) ||
          // Arabic puts a direction mark between a minus and its number. After a word or
          // another number that hyphen is no minus.
          before >= 0 && after < characters.length && /[+\-−]/.test(characters[before]) &&
          DIGIT_CHARACTER.test(characters[after]) && !/[\p{L}\p{N}]/u.test(characters[before - 1] || "");
        if (!joins) {
          positions.push(offset);
          read += " ";
        }
      } else {
        for (let unit = 0; unit < character.length; unit += 1) positions.push(offset + unit);
        read += character;
      }
      offset += character.length;
    });
    return findCurrencyMatchesInText(read, options).map((match) => {
      const start = positions[match.index];
      const end = positions[match.index + match.raw.length - 1] + 1;
      return { ...match, index: start, raw: text.slice(start, end) };
    });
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
    // Every marker pattern reads an amount in digits, so text with none is not run
    // through them: its words alone started dozens ("form" the ringgit's "RM",
    // "Europe" the euro's "Euro"). Kanji amounts are read below, without digits.
    const hasDigit = ANY_DIGIT.test(text);
    // "15 000 F CFA" is written with a no-break space inside the marker too.
    const plainText = hasDigit ? text.replace(/[\u00a0\u202f]/g, " ") : "";
    const upperText = plainText.toUpperCase();
    const lowerText = plainText.toLowerCase();
    // Only the codes and symbols the text holds, in the catalog's order.
    for (const currency of [...codesIn(upperText)].sort(byCodeOrder)) {
      // A code counts only as written (writesCodeExactly), so one the text never
      // writes is not looked for: "made" and "try" ran the patterns for MAD and TRY
      // on every text node that held them.
      if (!codeSpellingsOf(currency).some((spelling) => text.includes(spelling))) continue;
      matches.push(...keepRanges(findMatchesWithMarkers(text, [currency], currency, "code"), (match) =>
        writesCodeExactly(match) &&
        !isYearAfterCode(match, pageDetection) &&
        !isModelNumber(match, pageDetection) &&
        !isQuoteOrRate(text, match) &&
        !isAbbreviationAmount(match, pageDetection, text) &&
        !isDurationOrModel(text, match, pageDetection) &&
        (!PRODUCT_WORD_CURRENCY_CODES.has(currency) || isCodedPrice(match, pageDetection))));
    }

    for (const group of [...groupsIn(lowerText)].sort((a, b) => a.order - b.order)) {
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

      // A symbol one currency owns and others only share is the owner's, unless the
      // page is in one of the others.
      if (!currency && group.owner && !needsContext) currency = group.owner;

      const shapedCurrency = !currency ? shapedCurrencyOf(group) : null;
      if (shapedCurrency) currency = shapedCurrency;

      // "$" on a page in a currency never written with "$" is the US dollar: "$12.99"
      // on a Japanese or German page. Likewise "29.99 dollars" on a page whose
      // currency is not a dollar.
      const dollarGroup = group.markers.some((marker) => DOLLAR_MARKERS.has(marker));
      if (
        !currency && dollarGroup && pageDetection.currency && pageDetection.confidence !== "low" &&
        !DOLLAR_SIGN_CURRENCIES.has(pageDetection.currency)
      ) currency = "USD";

      // A dollar code beside a "$" price names its dollar wherever the page is:
      // "$49.99 USD" on a Canadian page, "AUD $49.99" on an American one.
      const dollar = group.markers.includes("$") || group.markers.includes("＄");
      if (!currency && !dollar) continue;
      const found = findMatchesWithMarkers(text, group.markers, currency || "USD", "symbol")
        .filter((match) =>
          (!group.exactCase || writesMarkerExactly(match, group.markers) || capitalsOnOwnPage(match, pageDetection)) &&
          !isModelName(text, match, group.markers) &&
          !(/^[\s\u00a0\u202f]*[A-Z]{3}[\s\u00a0\u202f]*[+\-−]?[0-9]/.test(match.raw) && isQuoteOrRate(text, match)) &&
          !isDurationOrModel(text, match, pageDetection) &&
          !isYearAfterLetters(match, pageDetection) &&
          !isRoubleAbbreviation(text, match) &&
          !isCfaNonPrice(text, match));
      const read = found.map((match) => withCountryWord(text, withKopecks(text, match))).filter(Boolean);
      const names = dollar ? dollarNamesOf(text, read) : [];
      for (const [position, match] of read.entries()) {
        const named = names[position];
        if (named) matches.push(named);
        else if (shapedCurrency) {
          if (PRICE_SHAPED_AMOUNT.test(match.raw)) matches.push(match);
        } else if (currency) matches.push(match);
      }
    }

    matches.push(...findSymbollessPrices(text, pageDetection));
    const merged = mergeNonOverlappingMatches(matches);

    if (!merged.length && allowBare && pageDetection.currency) {
      return findBareMatches(text, pageDetection.currency);
    }

    return merged;
  }

  // The matches a test keeps. An end of a range without the code ("30" in "EUR 20-30")
  // stays or goes with the end that has it.
  function keepRanges(matches, test) {
    const kept = new Set(matches.filter((match) => match.rangeOf === undefined && test(match)).map(({ index }) => index));
    return matches.filter((match) => kept.has(match.rangeOf ?? match.index));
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
    return codeSpellingsOf(currency).some((spelling) => raw.includes(spelling));
  }

  function codeSpellingsOf(currency) {
    return [currency, ...(CURRENCY_META[currency]?.codeSpellings || [])];
  }

  // Exchange rates and stock quotes: "USD/JPY 155.23", "JPY 161.25 165.30" (buy and
  // sell), "NOK 4.65 +0.02 (+0.43%)".
  function isQuoteOrRate(text, match) {
    const before = text.slice(0, match.index + match.raw.length - match.raw.trimStart().length);
    const after = text.slice(match.index + match.raw.length);
    const bracketed = /^[\s\u00a0\u202f]*\(([^()]{3,60})\)/.exec(after)?.[1].trim().split(/\s+/) || [];
    const fundName = bracketed.length >= 2 && bracketed.every((word) => /^\p{Lu}/u.test(word)) &&
      !bracketed.some((word) => PRICE_NOTE_WORDS.test(word));
    return fundName ||
      /[A-Z]{3}[\s\u00a0\u202f]*\/[\s\u00a0\u202f]*$/.test(before) ||
      /^[\s\u00a0\u202f]*\/[\s\u00a0\u202f]*[A-Z]{3}(?![A-Za-z])/.test(after) ||
      quoteColumnAfter(after) ||
      /^[\s\u00a0\u202f]*\(?[+\-−][0-9.,]+\s*%/.test(after);
  }

  // The next column of a quote table: a change ("NOK 4.65 +0.02"), another rate
  // ("JPY 161.25 165.30") or more whole numbers. A count ("EUR 19,99 2 Stück") is not one, nor a price
  // with a currency of its own ("19,99 USD 24,99 USD").
  function quoteColumnAfter(after) {
    const next = /^[\s\u00a0\u202f]+([+\-−]?)([0-9][0-9.,]*)/.exec(after);
    if (!next) return false;
    if (next[1]) return true;
    const rest = after.slice(next[0].length);
    if (/[.,][0-9]/.test(next[2])) return !/^[\s\u00a0\u202f]*(?:[A-Z]{3}(?![A-Za-z])|\p{Sc})/u.test(rest);
    // Whole numbers in a row are a table: "ARS 38 26 8 4 91 29 +62 86" is Arsenal's
    // line in a league table.
    return /^[\s\u00a0\u202f]+[+\-−]?[0-9]/.test(rest);
  }

  // A code before a whole number of months ("CHF 3 months") on a page in another
  // currency, or after a maker's name ("ZOLL AED 3"), is not a price.
  const CODE_AND_WHOLE_NUMBER = new Map();
  function codeAndWholeNumber(currency) {
    let pattern = CODE_AND_WHOLE_NUMBER.get(currency);
    if (!pattern) {
      pattern = new RegExp(`^[\\s\\u00a0\\u202f]*${currency}[\\s\\u00a0\\u202f]*[0-9]+$`);
      CODE_AND_WHOLE_NUMBER.set(currency, pattern);
    }
    return pattern;
  }

  function isDurationOrModel(text, { raw, currency, index }, pageDetection) {
    if (!codeAndWholeNumber(currency).test(raw)) return false;
    const after = text.slice(index + raw.length);
    if (pageDetection.currency !== currency && DURATION_AFTER.test(after)) return true;
    return MODEL_MAKER_BEFORE.test(text.slice(Math.max(0, index - 40), index + raw.length - raw.trimStart().length));
  }

  // See ABBREVIATION_CURRENCY_CODES.
  function isAbbreviationAmount({ raw, amount, currency, index }, pageDetection, text = "") {
    // On a page in the currency itself, "100 RON" and "INR 500 per month" are prices.
    const ownPage = pageDetection.currency === currency && pageDetection.confidence !== "low";
    if (
      currency === "RON" && OCTANE_PATTERN.test(raw) &&
      (!ownPage || FUEL_WORD_BEFORE.test(text.slice(Math.max(0, index - 30), index)))
    ) return true;
    // "ZOLL AED 3 Defibrillator": a whole number and then a word. "AMD 760 chipset"
    // even on an Armenian page: the chip maker's models are everywhere, and dram
    // prices are large enough to be grouped.
    if (
      (ABBREVIATION_CURRENCY_CODES.has(currency) || WORD_LIKE_CURRENCY_CODES.has(currency)) &&
      (!ownPage || currency === "AMD") &&
      codeAndWholeNumber(currency).test(raw) &&
      /^[\s\u00a0\u202f]+\p{sc=Latin}/u.test(text.slice(index + raw.length))
    ) return true;
    if (!ABBREVIATION_CURRENCY_CODES.has(currency) || ownPage) return false;
    const decimals = CurrencyCatalog.currencyFractionDigits(currency) || 2;
    return !GROUPED_AMOUNT_PATTERN.test(raw) &&
      !decimalsPattern(decimals).test(raw) &&
      Number.isFinite(amount);
  }

  const DECIMALS_PATTERNS = new Map();
  function decimalsPattern(decimals) {
    let pattern = DECIMALS_PATTERNS.get(decimals);
    if (!pattern) {
      pattern = new RegExp(`[0-9][.,][0-9]{${decimals}}(?![0-9])`);
      DECIMALS_PATTERNS.set(decimals, pattern);
    }
    return pattern;
  }

  // Russian abbreviates more than the rouble with "р.": a size ("Размеры: 44 р.,
  // 46 р."), "times" ("в 2 р. дешевле", twice as cheap), and after a label or a
  // fraction an article number ("Артикул 4607 р.", "№ 5 р.", "1/2 р.").
  const ROUBLE_LETTER_AFTER = /(?<!\p{L})р\.?$/iu;
  const SIZE_WORD_BEFORE = /(?<!\p{L})(?:размер\p{L}*|р-р|рост)(?!\p{L})/iu;
  const TIMES_BEFORE = /(?<!\p{L})в[\s\u00a0\u202f]*$/iu;
  const COMPARATIVE_AFTER =
    /^\.?[\s\u00a0\u202f]*(?:больше|меньше|дешевле|дороже|выше|ниже|чаще|реже|быстрее|медленнее|лучше|хуже|сильнее|слабее|легче|тяжелее|дольше|короче|длиннее|мощнее|экономнее|эффективнее|выгоднее)(?!\p{L})/iu;
  const NUMBER_LABEL_BEFORE =
    /(?:№|(?<!\p{L})(?:арт(?:икул)?|гост|код|кв|д|стр|ст|п|гл|рис|табл)\.?|\p{N}\/)[\s\u00a0\u202f]*$/iu;
  function isRoubleAbbreviation(text, { raw, index, currency, amount }) {
    if (currency !== "RUB" || !ROUBLE_LETTER_AFTER.test(raw.trim())) return false;
    const start = index + raw.length - raw.trimStart().length;
    const before = text.slice(Math.max(0, start - 40), start);
    const after = text.slice(index + raw.length);
    if (SIZE_WORD_BEFORE.test(before) && Number.isInteger(amount) && amount <= 70) return true;
    if (TIMES_BEFORE.test(before) && COMPARATIVE_AFTER.test(after)) return true;
    return NUMBER_LABEL_BEFORE.test(before);
  }

  // "99 руб. 90 коп.", "1 299 р. 99 к.": the kopecks after a whole number of roubles
  // belong to the price. The short "к." takes two digits and no flat after it:
  // "25 000 руб. 2 к. кв." is a two-room flat (комнатная квартира).
  const ROUBLE_MARKER_END = /(?:р\.?|руб\.?|рубл\p{L}*|₽)$/iu;
  const KOPECKS_AFTER = new RegExp(
    "^\\.?[\\s\\u00a0\\u202f]*(?:([0-9]{1,2})[\\s\\u00a0\\u202f]*коп(?:еек|ейки|ейка)?\\.?(?!\\p{L})" +
      "|([0-9]{2})[\\s\\u00a0\\u202f]*к\\.(?![\\s\\u00a0\\u202f]*(?:кв|комн)))",
    "iu"
  );
  function withKopecks(text, match) {
    if (match.currency !== "RUB" || !Number.isInteger(match.amount) || !ROUBLE_MARKER_END.test(match.raw.trim())) {
      return match;
    }
    const kopecks = KOPECKS_AFTER.exec(text.slice(match.index + match.raw.length));
    if (!kopecks) return match;
    return { ...match, raw: match.raw + kopecks[0], amount: roundScaled(match.amount + Number(kopecks[1] ?? kopecks[2]) / 100) };
  }

  // A word several countries' money shares names one of them when the country
  // follows it: "100 دينار كويتي" is in Kuwaiti dinars on an Iraqi page, "100 pesos
  // argentinos" in Argentine pesos on a Chilean one, "100元人民幣" in yuan on a
  // Taiwanese one. A country whose money the catalog lacks leaves no amount: a wrong
  // currency is worse than none.
  const COUNTRY_WORDS = [
    {
      word: /(?<!\p{L})دينار$/u,
      after: [["كويتي", "KWD"], ["أردني", "JOD"], ["اردني", "JOD"], ["بحريني", "BHD"], ["عراقي", "IQD"],
        ["جزائري", "DZD"], ["تونسي", null], ["ليبي", null], ["صربي", null], ["مقدوني", null]]
    },
    {
      word: /(?<!\p{L})(?:ريال|﷼)$/u,
      after: [["سعودي", "SAR"], ["قطري", "QAR"], ["عماني", "OMR"], ["عُماني", "OMR"], ["يمني", null],
        ["إيراني", null], ["ايراني", null], ["برازيلي", "BRL"]]
    },
    {
      word: /(?<!\p{L})درهم$/u,
      after: [["إماراتي", "AED"], ["اماراتي", "AED"], ["مغربي", "MAD"]]
    },
    {
      // The Arabic word for pound is Egypt's own, and sterling's with a word after it.
      word: /(?<!\p{L})جنيه$/u,
      after: [["إسترليني", "GBP"], ["استرليني", "GBP"], ["بريطاني", "GBP"], ["سوداني", null]]
    },
    {
      word: /(?<!\p{L})dirhams$/iu,
      after: [["marocains", "MAD"], ["émiratis", "AED"], ["des Émirats", "AED"]]
    },
    {
      word: /(?<!\p{L})pesos$/iu,
      after: [["mexicanos", "MXN"], ["argentinos", "ARS"], ["chilenos", "CLP"], ["colombianos", "COP"],
        ["dominicanos", "DOP"], ["filipinos", "PHP"], ["uruguayos", null], ["cubanos", null]]
    },
    {
      word: /(?<!\p{L})dollars?$/iu,
      after: [["américains", "USD"], ["américain", "USD"], ["US", "USD"], ["canadiens", "CAD"], ["canadien", "CAD"],
        ["australiens", "AUD"], ["australien", "AUD"], ["néo-zélandais", "NZD"], ["de Hong Kong", "HKD"],
        ["hongkongais", "HKD"], ["de Singapour", "SGD"], ["singapouriens", "SGD"], ["taïwanais", "TWD"],
        ["jamaïcains", null], ["zimbabwéens", null], ["namibiens", null], ["libériens", null],
        ["bahaméens", null], ["barbadiens", null], ["fidjiens", null], ["brunéiens", null],
        ["des Caraïbes orientales", null]]
    },
    {
      // Written straight after 元, with no space.
      word: /元$/u,
      after: [["人民幣", "CNY"], ["人民币", "CNY"], ["港幣", "HKD"], ["港币", "HKD"], ["新台幣", "TWD"],
        ["新臺幣", "TWD"], ["台幣", "TWD"], ["臺幣", "TWD"], ["台币", "TWD"], ["美金", "USD"]],
      attached: true
    }
  ];
  const COUNTRY_WORD_PATTERNS = COUNTRY_WORDS.map(({ word, after, attached }) => ({
    word,
    pattern: new RegExp(
      `^${attached ? "" : "[\\s\\u00a0\\u202f]+"}(${after.map(([name]) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})` +
        (attached ? "" : "(?![\\p{L}\\p{M}])"),
      "iu"
    ),
    currencyOf: new Map(after.map(([name, currency]) => [name.toLowerCase(), currency]))
  }));
  function withCountryWord(text, match) {
    const written = match.raw.trimEnd();
    const entry = COUNTRY_WORD_PATTERNS.find(({ word }) => word.test(written));
    if (!entry) return match;
    const found = entry.pattern.exec(text.slice(match.index + written.length));
    if (!found) return match;
    const currency = entry.currencyOf.get(found[1].toLowerCase());
    if (!currency) return null;
    return { ...match, currency, raw: written + found[0] };
  }

  // A bare "CFA" is also a French football division ("CFA 2"), the finance exam
  // ("Level 2 CFA") and a rate's unit ("1 CFA = 0,0015 €"). No price in CFA francs
  // is below 100, and none is followed by "=".
  const BARE_CFA = /(?<!F[\s\u00a0\u202f]?)CFA/;
  function isCfaNonPrice(text, { raw, index, currency, amount }) {
    if (currency !== "XOF" && currency !== "XAF") return false;
    if (/^[\s\u00a0\u202f]*=/.test(text.slice(index + raw.length))) return true;
    return BARE_CFA.test(raw) && amount < 100;
  }

  // See MODEL_PRONE_MARKERS. A whole number written straight onto the symbol
  // ("R5", "KD17"), with one decimal ("R 4.4"), or followed by a capitalised word
  // ("R 1250 GS", "KD 17 Basketball") names a model or a version, not a price.
  function isModelName(text, { raw, index }, markers) {
    const written = raw.trim();
    const start = index + raw.length - raw.trimStart().length;
    const before = text.slice(Math.max(0, start - 40), start);
    const after = text.slice(index + raw.length);
    // "BMW R 1250 GS": guaraníes written after the number, in capitals, after a
    // model letter or a maker.
    if (/^[0-9]+[\s  ]*GS$/.test(written) &&
      (/(?<![\p{L}\p{N}])[A-Z][\s  ]*$/u.test(before) || MODEL_MAKER_BEFORE.test(before))) return true;
    const marker = markers.map((candidate) => candidate.toUpperCase()).find((candidate) =>
      MODEL_PRONE_MARKERS.has(candidate) &&
      (CAPITALS_MODEL_MARKERS.has(candidate) ? written : written.toUpperCase()).startsWith(candidate));
    if (!marker) return false;
    const amount = written.slice(marker.length);
    const capitals = CAPITALS_MODEL_MARKERS.has(marker);
    // "SR-71": a hyphen after the letters joins a model's name.
    if (capitals && /^[\-−][0-9]+$/.test(amount) &&
      (/^[\s  ]+[A-Z]/.test(after) || MODEL_MAKER_BEFORE.test(before))) return true;
    const digits = amount.trim();
    // Grouped amounts and amounts with their cents are prices.
    if (/^[0-9]{1,3}(?:[.,\s\u00a0\u202f][0-9]{3})+(?:[.,][0-9]{2,3})?$/.test(digits) || /[.,][0-9]{2,3}$/.test(digits)) {
      return false;
    }
    if (/^[0-9]+$/.test(digits)) {
      if (MODEL_MAKER_BEFORE.test(before)) return true;
      if (capitals) {
        // "LE 2024": a trim level and a model year. "RS232", "SR400": letters and a
        // number written as one word in capitals. "Q50 2024": a model and its year.
        if (marker === "LE") return MODEL_YEAR.test(digits);
        if (marker !== "Q" && !/^[\s  ]/.test(amount) && !PRICE_WORD_BEFORE.test(before)) return true;
        if (/^[\s  ]+(?:19|20)[0-9]{2}(?![\p{L}\p{N}])/u.test(after)) return true;
      }
      if (marker === "R" && (ROAD_OR_RATING_BEFORE.test(before) || ROAD_AFTER.test(after))) return true;
      if (PRICE_WORD_BEFORE.test(before)) return false;
    }
    if (capitals) return false;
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
  // A code after a "$" price that starts a word or a phrase is not the price's
  // dollar: "$15 COP costume", "$20 COP-CAR toy". The dollars
  // shops price in most may still be followed by words: "$49.99 USD Free shipping".
  const MAJOR_DOLLAR_CODES = new Set(["USD", "CAD", "AUD", "NZD", "SGD", "HKD"]);
  const PRICE_WORD_AFTER_CODE =
    /^[\s\u00a0\u202f]+(?:per|each|a|an|pp|incl|excl|plus|only|monthly|yearly|weekly|daily|nightly|total|approx)\.?(?![\p{L}\p{N}])/iu;
  function codeStartsWords(code, rest) {
    if (/^[\-‐]\p{L}/u.test(rest)) return true;
    return !MAJOR_DOLLAR_CODES.has(code) && /^[\s\u00a0\u202f]+\p{L}/u.test(rest) && !PRICE_WORD_AFTER_CODE.test(rest);
  }

  function dollarCodeBeside(text, match) {
    if (!/(?<![A-Za-z])[$＄]/.test(match.raw) && match.rangeOf === undefined) return null;
    const following = text.slice(match.index + match.raw.length);
    const after = DOLLAR_CODE_AFTER.exec(following);
    const rest = after ? following.slice(after[0].length) : "";
    // "$20.00 usd" and "$5 cad": in small letters only the dollars shops price in most,
    // and before a word only one that belongs to a price ("$500 cad software").
    const small = after?.[3] && MAJOR_DOLLAR_CODES.has(after[3].toUpperCase()) &&
      (!/^(?:[-‐]|[\s\u00a0\u202f]+)\p{L}/u.test(rest) || PRICE_WORD_AFTER_CODE.test(rest))
      ? after[3].toUpperCase()
      : null;
    if (after && (after[2] || small || (DOLLAR_SIGN_CURRENCIES.has(after[1]) && !codeStartsWords(after[1], rest)))) {
      return { ...match, currency: after[2] ? "USD" : small || after[1], raw: match.raw + after[0], strength: "code" };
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

  // The dollar each "$" price names, or null. A range names it once: "$100-$200 USD",
  // "CAD $1,299 - $1,499" and "AUD $5-10" are each in one dollar at both ends. Two
  // amounts with the smaller one second are a price and what it is worth elsewhere.
  const RANGE_JOIN = new RegExp(
    `^(?:[\\s\\u00a0\\u202f]*[-‐‑−–—~～][\\s\\u00a0\\u202f]*|[\\s\\u00a0\\u202f]+${RANGE_WORD}[\\s\\u00a0\\u202f]+)$`, "iu"
  );
  function dollarNamesOf(text, matches) {
    const own = matches.map((match) => dollarCodeBeside(text, match));
    const written = (position) => own[position] || matches[position];
    const start = (position) => written(position).index +
      written(position).raw.length - written(position).raw.trimStart().length;
    const end = (position) => written(position).index + written(position).raw.length;
    const names = [...own];
    for (let position = 1; position < matches.length; position += 1) {
      const near = matches[position - 1];
      const far = matches[position];
      if (near.amount > far.amount || !RANGE_JOIN.test(text.slice(end(position - 1), start(position)))) continue;
      if (own[position] && !own[position - 1]) {
        names[position - 1] = { ...near, currency: own[position].currency, strength: "code" };
      } else if (own[position - 1] && !own[position]) {
        names[position] = { ...far, currency: own[position - 1].currency, strength: "code" };
      }
    }
    return names;
  }

  // "CAD 2024 course" is computer-aided design in 2024. A year after a code, written
  // as a bare four-digit number, is a price only on a page in that currency, and
  // after a code that is also a word ("AMD 2024 roadmap") not even there.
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
  const CODE_ON_NUMBER = new Map();
  function isModelNumber({ raw, currency }, pageDetection) {
    if (pageDetection.currency === currency) return false;
    let pattern = CODE_ON_NUMBER.get(currency);
    if (!pattern) {
      pattern = new RegExp(`^[\\s\\u00a0\\u202f]*${currency}[0-9]+$`);
      CODE_ON_NUMBER.set(currency, pattern);
    }
    return pattern.test(raw);
  }

  // A match through a capitals-only marker must have been written in capitals:
  // "1 299 DA" is in Algerian dinars, "1 299 da" is not.
  // A group may hold several such spellings ("LE" and "L.E." for the Egyptian
  // pound): one of those the text contains must be written exactly.
  // "SFR 49.90" in capitals is in francs on a page already priced in them, not
  // elsewhere (see EXACT_CASE_MARKERS).
  function capitalsOnOwnPage({ raw, currency }, pageDetection) {
    return currency === pageDetection.currency && pageDetection.confidence !== "low" &&
      /(?<![A-Za-z])SFR(?![A-Za-z])/.test(raw);
  }

  function writesMarkerExactly(match, markers) {
    const lowerRaw = match.raw.toLowerCase();
    const present = markers.filter((marker) =>
      (EXACT_CASE_MARKERS.has(marker) || /^[A-Z]{3}$/.test(marker)) &&
      lowerRaw.includes(marker.toLowerCase()));
    return !present.length || present.some((marker) => match.raw.includes(marker));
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
      const pattern = /^fr(?:[-_]|$)/i.test(global.document?.documentElement?.lang?.trim() || "")
        ? SPACED_EURO_CENTS_PATTERN
        : EURO_CENTS_PATTERN;
      pattern.lastIndex = 0;
      while ((found = pattern.exec(text)) !== null) {
        add(found, Number(found[1].replace(/\s/g, "")) + Number(found[2]) / 100, "EUR");
      }
    }
    // Amounts in kanji numerals: 五千円 is 5,000 yen, 一万円 10,000. Only with a
    // ten, hundred, thousand or larger unit, since 一元 starts 一元化 ("unification").
    if (/[十百千万萬億亿][円元]/u.test(text)) {
      KANJI_AMOUNT_PATTERN.lastIndex = 0;
      while ((found = KANJI_AMOUNT_PATTERN.exec(text)) !== null) {
        const sign = found[2] === "円" ? "JPY"
          : ["CNY", "TWD"].includes(pageDetection?.currency) && pageDetection.confidence !== "low" ? pageDetection.currency : null;
        if (sign) add(found, kanjiAmount(found[1]), sign);
      }
    }
    const currency = pageDetection?.confidence !== "low" ? pageDetection?.currency : null;
    if (!currency) return results;

    const endings = DASH_PRICE_ENDINGS[currency];
    if (endings && /[0-9][.,:][-–—−]/.test(text)) {
      const reading = amountReading(currency);
      DASH_PRICE_PATTERN.lastIndex = 0;
      while ((found = DASH_PRICE_PATTERN.exec(text)) !== null) {
        const ending = found[2] ? ":-" : found[1].slice(-2).replace(/[–—−]/, "-");
        if (!endings.includes(ending) || (!found[2] && !/[.,][-–—−]$/.test(found[1]))) continue;
        add(found, parseLocaleNumber(found[1], reading), currency);
      }
    }
    if (currency === "GBP" && /[0-9]p/.test(text)) {
      PENCE_PATTERN.lastIndex = 0;
      // "4K 60p and 8K 30p RAW": frame rates beside video words are not pence.
      const video = VIDEO_CONTEXT.test(text);
      while ((found = PENCE_PATTERN.exec(text)) !== null) {
        if (video && FRAME_RATES.has(found[1])) continue;
        add(found, Number(found[1]) / 100, "GBP");
      }
    }
    if (CENT_CURRENCIES.has(currency) && /¢|cent/i.test(text)) {
      CENTS_PATTERN.lastIndex = 0;
      while ((found = CENTS_PATTERN.exec(text)) !== null) add(found, Number(found[1]) / 100, currency);
    }
    // Unit prices in the minor unit, with a decimal of their own: "145.9p/litre",
    // "16.5¢/kWh", "Unleaded 191.9c/L", "28,9 ct/kWh".
    const minor = MINOR_UNIT_PRICE_PATTERNS[currency];
    if (minor && /[0-9][\s\u00a0]?(?:p|¢|c|ct|Cent)[\s\u00a0]*(?:\/|per[\s\u00a0])/iu.test(text)) {
      minor.lastIndex = 0;
      while ((found = minor.exec(text)) !== null) {
        if (results.some((result) => found.index < result.index + result.raw.length && result.index < found.index + found[0].length)) continue;
        add(found, Number(found[1].replace(",", ".")) / 100, currency);
      }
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
        .filter((match) => writesMarkerExactly(match, symbols))
        .map((match, position, all) => inChosenCurrency(text, match, all))
        .filter(Boolean),
      ...findSymbollessPrices(text, { currency, confidence: "high" })
    ]);
  }

  // A price whose text names another currency is not in the chosen one: with US dollars
  // chosen, "$49.99 CAD" is still Canadian, and "100 dollars canadiens" too.
  function inChosenCurrency(text, match, matches) {
    const read = withCountryWord(text, match);
    const named = read && (dollarCodeBeside(text, read) || dollarNamesOf(text, matches)[matches.indexOf(match)] || read);
    return named?.currency === match.currency ? named : null;
  }

  function priceSymbols(meta) {
    return [...(meta?.symbols || []), ...(meta?.aliases || []), ...(meta?.sharedSymbols || [])];
  }

  // Built once per currency: the converter asks this for every text node that may
  // be part of a split price, and building the dollar's pattern took about 2 ms.
  const CURRENCY_MARKER_TESTS = new Map();
  function hasCurrencyMarker(text, currency) {
    if (!CURRENCY_MARKER_TESTS.has(currency)) {
      const markers = [currency, ...priceSymbols(CURRENCY_META[currency])];
      const markerPattern = [...new Set(markers)]
        .map(buildMarkerPattern)
        .sort((a, b) => b.length - a.length)
        .join("|");
      CURRENCY_MARKER_TESTS.set(currency, markerPattern ? new RegExp(`(?:${markerPattern})`, "iu") : null);
    }
    return Boolean(CURRENCY_MARKER_TESTS.get(currency)?.test(text || ""));
  }

  function findMatchesWithMarkers(text, markers, currency, strength) {
    const matcher = markerMatcher(markers, currency, strength);
    if (!matcher) return [];
    const { regex, prefixPattern } = matcher;
    regex.lastIndex = 0;
    const reading = amountReading(currency);
    const parse = (value) => parseLocaleNumber(value, reading);
    // An amount as its price reads it, decimals included: see threeDecimalValue.
    const parseAmount = (value, after, size) =>
      threeDecimalValue(value, after, size, currency, strength) ?? parse(value);
    const results = [];
    // rangeOf: where the end stands whose marker this end of the range is read with.
    const push = (raw, amount, index, sized = false, rangeOf = null) => {
      const scale = sized ? undefined : MARKER_SCALES_BY_CURRENCY.get(currency)?.find((entry) => entry.pattern.test(raw));
      const scaled = scale ? amount * scale.value : amount;
      if (Number.isFinite(scaled)) {
        results.push({ raw, amount: roundScaled(scaled), currency, index, strength, ...(rangeOf === null ? {} : { rangeOf }) });
      }
    };
    let found;

    while ((found = regex.exec(text)) !== null) {
      const prefixed = found[2] !== undefined;
      const amountText = found[2] ?? found[4];
      const end = found.index + found[0].length;
      const after = text.slice(end);
      // An amount read before its symbol leaves that symbol free until it is taken:
      // if the reading is turned down below, the symbol may still open the amount
      // after it ("Melk 1 l € 1,29", "Vertrek 10:45 € 12,99").
      if (!prefixed) {
        const markerStart = end - found[7].length;
        regex.lastIndex = markerStart;
        if (symbolOpensNextAmount(text, markerStart, amountText, found[5], found[6], matcher, currency)) continue;
      }
      if (prefixed && MEASUREMENT_AFTER_PATTERN.test(after) && !MILLIONS_AFTER_PATTERN.test(after)) continue;
      // An amount never starts with a zero followed by more digits: "£ 0800 123 456"
      // is a phone number, and "00 Ҕ" the cents of a price split across elements.
      if (LEADING_ZERO_PATTERN.test(amountText)) continue;
      // "CHF+0.06420%": how much a rate moved.
      if (prefixed && /^[\s\u00a0\u202f]*%/.test(after)) continue;
      // A slash and more digits after the amount make it a date or a fraction:
      // "JPY16/12" in a market table is the 16th of December.
      if (prefixed && /^\/[0-9]/.test(after)) continue;
      // TeX between dollar signs: "Let $n = 3$", "$x^2 + 5$", "$3$ apples".
      if (found[0].includes("$") && isTexMath(text, found, prefixed, after)) continue;
      // "₹ 99 500 g": a price and a quantity, not 99,500 rupees.
      if (
        prefixed && !found[3] && SPACE_GROUPED_AMOUNT.test(amountText) &&
        (QUANTITY_AFTER.test(after) || isPriceAndCount(found[0], amountText, after, currency))
      ) {
        const first = amountText.slice(0, amountText.search(/[\s\u00a0\u202f]/));
        const short = found[0].slice(0, found[0].length - amountText.length + first.length);
        push(short, parse(`${found[1] || ""}${first}`), found.index);
        regex.lastIndex = found.index + short.length;
        continue;
      }
      // An older Swedish way to write öre, still on menus: "12:90 kr", "1 299:50 kr".
      const ore = currency === "SEK" ? colonOre(text, found, prefixed, strength) : null;
      if (ore) {
        push(ore.raw, parse(ore.amount), ore.index);
        regex.lastIndex = ore.index + ore.raw.length;
        continue;
      }
      // A clock time: "HKD 18:20" and "10:45 PEN" on a departures board are airports.
      if (prefixed && CLOCK_AFTER.test(after)) continue;
      if (!prefixed && /^[0-5][0-9]$/.test(amountText) && CLOCK_BEFORE.test(text.slice(0, found.index + found[0].length - found[0].trimStart().length))) continue;
      if (
        !prefixed &&
        /^(?:19|20)[0-9]{2}$/.test(amountText) &&
        /^[\s\u00a0]*\p{L}/u.test(found[0].slice(found[0].indexOf(amountText) + amountText.length)) &&
        PRICE_YEAR_BEFORE.test(text.slice(0, found.index + found[0].indexOf(amountText)))
      ) continue;
      // A score between two teams: "ARS 2 - 1 CHE". And a market move: "SAR +1.234".
      if (prefixed && /[A-Z]{3}/.test(found[0]) && SCORE_AFTER.test(after)) continue;
      if (prefixed && /^\+[0-9]{1,3}[.,][0-9]{3}$/.test(amountText)) continue;
      if (prefixed && /^[0-9]+\.[0-9]$/.test(amountText) && VERSION_WORD_AFTER.test(after)) continue;
      if (
        !prefixed &&
        /^[0-9]+\.[0-9]{4,}$/.test(amountText) &&
        VERSION_WORD_BEFORE.test(text.slice(0, found.index + found[0].indexOf(amountText)))
      ) continue;
      // A text that is only "PLN 79." is a price whose cents are in the next element.
      // "$1,299.99." has its cents.
      if (
        prefixed && /^[.,][\s\u00a0\u202f]*$/.test(after) && !/[.,][0-9]{2}$/.test(amountText) &&
        !text.slice(0, found.index).trim()
      ) continue;
      // "kr. 3. december": a stop after a day number is an ordinal, not a full stop. It is
      // one only before a month or a word in lower case: in "Tickets are $25. Parking is
      // $10." the stop ends a sentence.
      if (prefixed && ORDINAL_STOP_AFTER.test(after) && /^[0-9]{1,2}$/.test(amountText)) continue;
      // Nor, before a symbol, with its decimal separator: 21vek.by writes "3 499" and
      // ",00 Ҕ" in two elements, and the second alone read as 0. (Before the amount,
      // "$.50" is fifty cents.)
      if (!prefixed && /^[+\-−]?[.,，．٫]/.test(amountText)) continue;
      // After a symbol spelled in letters, a hyphen is a dash: daraz.pk writes
      // "Rs-299" for 299 rupees.
      // "CHF-25.00" is how browsers and Swiss shops write minus 25 francs.
      const dashAfterLetters = prefixed && /^[\-−]/.test(amountText) &&
        !(currency === "CHF" && /CHF[\-−]/.test(found[0]) && /[.,][0-9]{2}$/.test(amountText)) &&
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
        size = attached === NO_MAGNITUDE ? magnitudeAfter(after, currency, amountText) : attached;
        if (size === NO_MAGNITUDE) {
          rangeEnd = rangeEndAfter(after, currency, prefixPattern, strength === "code" ? null : number);
          size = rangeEnd?.size ?? NO_MAGNITUDE;
          // "$110 to $170 million" sizes both ends, but in "$500 to $10K" and
          // "$900 - $1.2M" a near end above the far one is a whole amount of its own.
          if (size && size !== NO_MAGNITUDE && number > parse(rangeEnd.number)) size = NO_MAGNITUDE;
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
      // Both ends of a range are read by what follows its far end: "$3.499-3.899/gal".
      const afterRange = rangeEnd && !rangeEnd.marked
        ? after.slice(rangeEnd.offset + rangeEnd.raw.length)
        : after;
      const value = threeDecimalValue(amountText, afterRange, size, currency, strength) ?? number;

      // "99-149 kr" and "99-199元": a range written with one symbol, after its far
      // end. The near end takes the far end's symbol and size.
      if (!prefixed) {
        const near = (SOUTH_ASIAN_CURRENCIES.includes(currency) ? LAKH_RANGE_NEAR_END_PATTERN : RANGE_NEAR_END_PATTERN)
          .exec(text.slice(0, found.index));
        const nearNumber = near ? parseAmount(near[1], after, size) : NaN;
        if (near && LEADING_ZERO_PATTERN.test(near[1])) {
          // "Tel. 030-123 EUR": part of a number, no amount.
        } else if (near?.[2]) {
          // "8.98万-12.98万元": each end has its unit.
          push(near[1] + near[2], eastAsianAmount(nearNumber, near[2]), near.index, true, found.index);
        } else if (near && isRangeNearEnd(text.slice(0, near.index), near, nearNumber, amountText, value)) {
          const nearAmount = units && !/[0-9０-９]/.test(units) ? eastAsianAmount(nearNumber, units) : nearNumber;
          // "60–70 T€": a symbol that carries a size sizes the near end too, but not
          // a near end above the far one ("500 - 10k €").
          // The "k" of "35-40 k€" is read as the size word or as part of the symbol,
          // and counts once.
          const scale = size === NO_MAGNITUDE
            ? MARKER_SCALES_BY_CURRENCY.get(currency)?.find((entry) => entry.pattern.test(found[0]))
            : null;
          const shared = Boolean(units) || nearNumber <= value;
          push(near[1], nearAmount * (shared ? size.value * (scale?.value ?? 1) : 1), near.index, shared, found.index);
        }
      }

      push(raw, (units ? eastAsianAmount(value, units) : value) * size.value, found.index, size !== NO_MAGNITUDE);
      if (!prefixed) regex.lastIndex = Math.max(regex.lastIndex, end);

      // "₹ 50 L - 1 Cr": a far end with a size word of its own.
      if (prefixed && size !== NO_MAGNITUDE && !rangeEnd) {
        const sizedEnd = rangeEndAfter(after.slice(size.length), currency, prefixPattern);
        if (sizedEnd && !sizedEnd.marked && sizedEnd.size && sizedEnd.size !== NO_MAGNITUDE) {
          const at = end + size.length + sizedEnd.offset;
          push(sizedEnd.raw, parseAmount(sizedEnd.number, "", sizedEnd.size) * sizedEnd.size.value, at, true, found.index);
          regex.lastIndex = at + sizedEnd.raw.length;
        }
      }

      // "₹ 6.49 - 9.64 lakh" and "¥99-199": the far end has no symbol of its own, so
      // it would not be read at all.
      if (rangeEnd && !rangeEnd.marked) {
        push(rangeEnd.raw, parseAmount(rangeEnd.number, afterRange, rangeEnd.size) * rangeEnd.size.value, end + rangeEnd.offset, false, found.index);
        regex.lastIndex = end + rangeEnd.offset + rangeEnd.raw.length;
      }
    }

    return currency === "EUR" ? withEuroCents(text, results) : results;
  }

  function colonOre(text, found, prefixed, strength) {
    const end = found.index + found[0].length;
    if (prefixed) {
      const cents = strength === "symbol" && /^[0-9\s\u00a0\u202f]+$/.test(found[2]) && /^:([0-9]{2})(?!\p{N})/u.exec(text.slice(end));
      return cents ? { raw: found[0] + cents[0], amount: `${found[2]},${cents[1]}`, index: found.index } : null;
    }
    if (!/^[0-9]{2}$/.test(found[4])) return null;
    const at = found.index + found[0].indexOf(found[4]);
    const kronor = /(?<![\p{L}\p{N}.,:])([0-9]{1,3}(?:[ .\u00a0\u202f][0-9]{3})+|[0-9]+):$/u.exec(text.slice(0, at));
    return kronor
      ? { raw: text.slice(kronor.index, end), amount: `${kronor[1]},${found[4]}`, index: kronor.index }
      : null;
  }

  // "20 euro cents" is a fifth of a euro. The near end of a range goes with the far one.
  const EURO_WORD_END = /euros?$/iu;
  const CENTS_WORD_AFTER = /^[\s\u00a0\u202f]+cents?(?![\p{L}\p{N}])/iu;
  function withEuroCents(text, matches) {
    const cents = new Map();
    for (const match of matches) {
      const word = EURO_WORD_END.test(match.raw) && CENTS_WORD_AFTER.exec(text.slice(match.index + match.raw.length));
      if (word) cents.set(match.index, word[0]);
    }
    if (!cents.size) return matches;
    return matches.map((match) => cents.has(match.rangeOf ?? match.index)
      ? { ...match, raw: match.raw + (cents.get(match.index) || ""), amount: roundScaled(match.amount / 100) }
      : match);
  }

  // "$49 500 reviews" on an English page, where no space groups thousands: a price and a
  // count. Canadians and South Africans do write "$15 500", and "$49 000 raised" is one
  // number, for no count starts with a zero.
  function isPriceAndCount(raw, amountText, after, currency) {
    return raw.trimStart().startsWith("$") && /^[0-9]{1,3} [1-9][0-9]{2}$/.test(amountText) &&
      /^[\s\u00a0]+\p{L}/u.test(after) && !/^[\s\u00a0]+[A-Z]{3}(?![A-Za-z])/.test(after) &&
      !PRICE_WORD_AFTER_CODE.test(after) && magnitudeAfter(after, currency) === NO_MAGNITUDE &&
      /^en(?![-_](?:ca|za))(?:[-_]|$)/i.test(global.document?.documentElement?.lang?.trim() || "");
  }

  // "Set van 2 € 9,99", "Pack of 2 ₹ 499", "Größe 36-38 € 19,99": a symbol between two
  // numbers, set off from the second by a space, opens that second amount when the
  // first is a whole number (a count, a size, an article number) and the second is
  // written as a price, or the page's language writes this currency's symbol first.
  // "19,99 € 24,99 €" and "99 € 79 €" keep each symbol after its own amount.
  const PRICE_WRITTEN_AMOUNT = /[.,，．٫][0-9]{2,3}$|[0-9][.,，．'’\s  ٬][0-9]{3}(?:$|[.,，．٫])/;
  // A single size letter before the symbol is a unit then: "Stoff 2,50 m € 12,99".
  function symbolOpensNextAmount(text, markerStart, amountText, units, size, matcher, currency) {
    if (units || !(/^[+\-−]?\p{N}+$/u.test(amountText) || /^\p{L}$/u.test(size || ""))) return false;
    matcher.prefixAt.lastIndex = markerStart;
    const next = matcher.prefixAt.exec(text);
    if (!next) return false;
    const rest = text.slice(markerStart + next[0].length);
    // "100 USD 92.50 EUR": the next amount has a currency of its own.
    if (matcher.markerNext.test(rest) || /^[\s\u00a0\u202f]*(?:[A-Z]{3}(?![A-Za-z])|\p{Sc})/u.test(rest)) return false;
    return PRICE_WRITTEN_AMOUNT.test(normalizeDigits(next[1])) ||
      (pageWritesSymbolFirst(currency) && !/^[\s  ]*\p{L}/u.test(rest));
  }

  // Whether the page's language writes this currency's symbol before the amount, as
  // CLDR has it ("€ 9,99" in Dutch, "9,99 €" in German). A page with no language goes
  // by the currency's own country.
  function pageWritesSymbolFirst(currency) {
    if (pageSymbolFirst.has(currency)) return pageSymbolFirst.get(currency);
    let first = false;
    try {
      const language = global.document?.documentElement?.lang?.trim() || CURRENCY_META[currency]?.locale;
      const parts = new Intl.NumberFormat(language, { style: "currency", currency }).formatToParts(1);
      first = parts.findIndex((part) => part.type === "currency") < parts.findIndex((part) => part.type === "integer");
    } catch (_error) {
      // An invalid language tag says nothing.
    }
    pageSymbolFirst.set(currency, first);
    return first;
  }

  // Three digits after a single stop or comma are decimals, not thousands, where a
  // price can have no more than two otherwise: in a unit price ("$3.499/gal",
  // "1,789 €/l", "0,289 €/kWh"), after a zero ("$0.125"), before a size word of a
  // million or more written with the page's own decimal mark ("$3.430 trillion" on an
  // English page; "1.299 millones" on a Spanish one is still 1,299 million), and after
  // a comma on a page whose language writes decimals with one ("1,789 €" for petrol on
  // a German page, "€ 2,335" on a Dutch one: neither writes thousands with a comma).
  // Null when the amount is read as parseLocaleNumber reads it.
  function threeDecimalValue(amountText, after, size, currency, strength) {
    const found = THREE_DECIMAL_AMOUNT.exec(amountText);
    if (!found || CurrencyCatalog.currencyFractionDigits(currency) !== 2) return null;
    const [, whole, separator, decimals] = found;
    const value = Number(`${whole.replace("−", "-")}.${decimals}`);
    if (/^[+\-−]?0$/.test(whole) || UNIT_PRICE_AFTER.test(after)) return value;
    if (separator !== (pageWritesDecimalComma() ? "," : ".")) return null;
    // Petrol in a table, "1,789 €": a comma before three digits is a decimal comma for
    // an amount under ten euros or reais written with its symbol, on a page in a
    // language other than English. "$1,299" quoted on a German page is still a
    // thousand dollars, "R 1,299" on a South African page 1,299 rand, and "RUB 1,500"
    // 1,500 roubles.
    if (separator === ",") {
      return strength !== "code" && COMMA_DECIMAL_PRICE_CURRENCIES.has(currency) && /^[+\-−]?[1-9]$/.test(whole) &&
        !/^en(?:[-_]|$)/i.test(global.document?.documentElement?.lang?.trim() || "") ? value : null;
    }
    return size !== NO_MAGNITUDE && size.value >= 1e6 ? value : null;
  }

  // An amount inside TeX maths: a dollar sign closes it straight after the number, or
  // opens it before a formula ("=", "^", "\\", "_", braces) that ends in the number.
  function isTexMath(text, found, prefixed, after) {
    if (prefixed) return /^\$(?![\s\u00a0\u202f]*[0-9])/.test(after);
    const start = found.index + found[0].length - found[0].trimStart().length;
    const open = /\$([^$]*)$/.exec(text.slice(0, start));
    return Boolean(open && (open[1] === "" || /[=^\\_{}]/.test(open[1])));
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
    const numberCapture = numberCaptureFor(currency);
    if (markerPattern) {
      const prefixPattern = prefixMarkerPattern(markers, currency);
      const suffixEnd = strength === "symbol" && LEADING_SYMBOL_CURRENCIES.has(currency)
        ? `${SUFFIX_MARKER_END}${LEADING_SYMBOL_END}`
        : SUFFIX_MARKER_END;
      // After a marker, the amount may run on into a size letter ("$50K") but no other
      // letter, nor into a separator with more number after it ("$1.2.3"). A full stop
      // or comma with a space or the end after it ends a sentence or a list: "It costs
      // $71,000." and "$1,299, $999". Before a marker, the amount may follow a hyphen only as the far end of
      // a range ("99-149 kr"), never a word ("XB-500 €").
      // Groups: 1 sign, 2 amount and 3 its East Asian units after a marker ("¥3万");
      // 4 amount, 5 its units, 6 its size word and 7 the marker after them.
      const regex = new RegExp(
        `(?:(?:(?<![\\p{N}.,，．\\u066b\\u066c+−]|(?<![\\p{N}][\\s\\u00a0\\u202f]*)[\\-])|(?<=\\p{N}[.,]\\p{N}{2},?))${PREFIX_SIGN}\\s*(?:${prefixPattern})[\\s\\u00a0\\u202f]*${numberCapture}` +
          `(?:${EAST_ASIAN_UNIT_CAPTURE}(?![\\p{N}.,，．])|(?=${ATTACHED_MAGNITUDE_SOURCE}|${PER_PERIOD_SUFFIX}(?![\\p{L}\\p{N}]))|(?![${EAST_ASIAN_UNITS}]|${NON_CJK_LETTER}|[\\p{N}，．\\u066b\\u066c−]|[.,](?![\\s\\u00a0\\u202f]|$|(?<=\\p{N}[.,]\\p{N}{2},)\\p{Sc})|\\+[\\s\\u00a0\\u202f]*\\p{N}|-(?=${NON_CJK_LETTER})))` +
          `|(?<!${NON_CJK_LETTER}|[\\p{N}.,，．\\u066b\\u066c+−]|\\p{N}['’´]|(?<![\\p{N}][\\s\\u00a0\\u202f]*)-)${numberCapture}` +
          `(?:[\\s\\u00a0\\u202f]*${EAST_ASIAN_UNIT_CAPTURE}|${MAGNITUDE_BEFORE_MARKER})?\\+?[\\s\\u00a0\\u202f]*((?:${markerPattern}))${suffixEnd})`,
        "giu"
      );
      // For symbolOpensNextAmount: the amount after a marker, and the marker again.
      matcher = {
        regex,
        prefixPattern,
        prefixAt: new RegExp(`(?:${prefixPattern})[\\s\\u00a0\\u202f]*${numberCapture}`, "yiu"),
        markerNext: new RegExp(`^[\\s\\u00a0\\u202f]*(?:${markerPattern})`, "iu")
      };
    }
    MARKER_MATCHERS.set(key, matcher);
    return matcher;
  }

  // The size word after an amount: its value and its length with the space before
  // it. NO_MAGNITUDE when none follows, and null when this currency leaves the
  // word's value open.
  function magnitudeAfter(text, currency, amountText = "") {
    const found = MAGNITUDE_AFTER_PATTERN.exec(text);
    if (!found) return NO_MAGNITUDE;
    const index = found.slice(1).findIndex((group) => group !== undefined);
    const { value, only, exact, notCapitals, portuguese } = MAGNITUDE_WORDS[index];
    if (only && !only.includes(currency)) return NO_MAGNITUDE;
    if (exact && found[index + 1] !== exact) return NO_MAGNITUDE;
    if (notCapitals && found[index + 1] === found[index + 1].toUpperCase()) return NO_MAGNITUDE;
    if (portuguese && currency !== "BRL" && !/^pt(?:[-_]|$)/i.test(global.document?.documentElement?.lang?.trim() || "")) {
      return NO_MAGNITUDE;
    }
    if (isOtherWord(found[index + 1], text.slice(found[0].length), currency, amountText)) return NO_MAGNITUDE;
    // "₹ 12,345.67 Cr" on a bank statement is a credit: an amount of crores is
    // written small ("₹ 1.13 Cr"), never with thousands and paise together.
    if (/^cr\.?$/i.test(found[index + 1]) && /[0-9][,'][0-9]{2,3}\.[0-9]{2}$/.test(amountText)) return NO_MAGNITUDE;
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
  function rangeEndAfter(text, currency, markerPattern = null, nearNumber = null) {
    if (!RANGE_START_PATTERN.test(text)) return null;
    const numberCapture = numberCaptureFor(currency);
    const key = `${numberCapture === LAKH_NUMBER_CAPTURE}|${markerPattern}`;
    let pattern = RANGE_PATTERNS.get(key);
    if (!pattern) {
      pattern = new RegExp(
        `^([\\s\\u00a0\\u202f]*[\\-–—~～][\\s\\u00a0\\u202f]*|[\\s\\u00a0\\u202f]+${RANGE_WORD}[\\s\\u00a0\\u202f]+)` +
          `(${markerPattern ? `(?:${markerPattern})[\\s\\u00a0\\u202f]*` : "(?!)"})?` +
          `${numberCapture}(${ATTACHED_MAGNITUDE_SOURCE})?(?![\\p{L}\\p{N}，．\\-–—]|[.,]\\p{N}|\\/[\\p{N}])`,
        "iu"
      );
      RANGE_PATTERNS.set(key, pattern);
    }
    const found = pattern.exec(text);
    if (!found) return null;
    const rest = text.slice(found[0].length);
    // "$80–100k": a size letter on the far end sizes both ends.
    const attached = found[4] ? attachedMagnitudeAfter(found[4], currency) : NO_MAGNITUDE;
    if (!attached) return null;
    const size = attached === NO_MAGNITUDE ? magnitudeAfter(rest, currency) : { value: attached.value, length: 0 };
    if (/\p{L}/u.test(found[1]) && !found[2] && size === NO_MAGNITUDE) return null;
    if (
      size === NO_MAGNITUDE &&
      (found[2] || MEASUREMENT_AFTER_PATTERN.test(rest) || QUANTITY_AFTER.test(rest) ||
        (!RANGE_END_FOLLOWER.test(rest) &&
          !(nearNumber !== null && /^[-–]$/.test(found[1]) && parseLocaleNumber(found[3]) > nearNumber &&
            !MODEL_YEAR.test(found[3]) && !COUNTED_AFTER.test(rest))))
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
    // A bare dollar or pound sign straight after a letter belongs to a spelling this
    // catalog does not know ("Z$ 1,000", "MM$ 5.000", South Sudan's "SS£ 15,000"), not
    // to the page's dollar or to sterling.
    const letterBefore = /^[$＄£]$/.test(marker) ? `(?<!${NON_CJK_LETTER})` : "";
    // The start of a foreign spelling counts only as a word of its own: "C $5" is
    // Canadian, "Basic $5", "Plus $9.99" and "Africa $25" are the page's dollar, and
    // so is "3rd $5 off", an ordinal and not the Dominican "RD $".
    const pattern = `${letterBefore}${prefixes.length ? `(?<!(?<!${NON_CJK_LETTER}|[0-9])(?:${[...new Set(prefixes)].join("|")}))` : ""}${buildMarkerPattern(marker)}${MARKER_WORD_GUARDS[marker] || ""}`;
    PRICE_MARKER_PATTERNS.set(key, pattern);
    return pattern;
  }

  // Markers as written before an amount, where some take an ending of their own.
  function prefixMarkerPattern(markers, currency) {
    return [...new Set(markers)]
      .map((marker) => priceMarkerPattern(marker, currency) +
        (SUFFIX_ONLY_MARKERS[currency]?.includes(marker) ? "(?!)" : PREFIX_MARKER_ENDINGS[marker] || ""))
      .sort((a, b) => b.length - a.length)
      .join("|");
  }

  const bareNumberPattern = (capture) => new RegExp(
    `(?<![\\p{L}\\p{N}.,，．\\u066b\\u066c+\\-−])${capture}(?![\\p{L}\\p{N}.,，．\\u066b\\u066c+\\-−])`,
    "gu"
  );
  const BARE_NUMBER_PATTERN = bareNumberPattern(NUMBER_CAPTURE);
  const BARE_LAKH_PATTERN = bareNumberPattern(LAKH_NUMBER_CAPTURE);

  // Numbers in a price element that are no price: a date ("12/24/2026", "24.12.2026"), a
  // clock time ("10:30", "10:30 - 12:00") and a score or a page ("4.8 / 5").
  const NOT_BARE_PRICE = new RegExp(
    "^(?:[0-9]{1,2}([./-])[0-9]{1,2}\\1(?:[0-9]{4}|[0-9]{2})|[0-9]{4}([./-])[0-9]{1,2}\\2[0-9]{1,2}|" +
      "[0-9]{1,2}:[0-5][0-9](?::[0-5][0-9])?(?:\\s*[-–—]\\s*[0-9]{1,2}:[0-5][0-9])?|" +
      "[0-9]{1,3}(?:[.,][0-9])?\\s*/\\s*[0-9]{1,3}(?:[.,][0-9])?)$"
  );
  const HAS_CENTS = /[.,][0-9]{2}$/;
  // "3 x 19.99" and "19.99 x 3": the number without cents is how many.
  function isMultiplier(number, before, after) {
    const next = /^[x×]\s*([0-9][0-9.,]*)/iu.exec(after);
    if (next) return !HAS_CENTS.test(number) || HAS_CENTS.test(next[1]);
    const previous = /(?<![\p{L}\p{N}])([0-9][0-9.,]*)\s*[x×]$/iu.exec(before);
    return Boolean(previous) && HAS_CENTS.test(previous[1]) && !HAS_CENTS.test(number);
  }
  // A screen size: 11.6", 18”.
  const INCH_SIGN_AFTER = /^(?:["″”](?![0-9])|'')/;

  function findBareMatches(text, currency) {
    const results = [];
    if (NOT_BARE_PRICE.test(normalizeDigits(text).trim())) return results;

    // matchAll reads a copy of the pattern, so the shared one keeps no position.
    for (const found of text.matchAll(SOUTH_ASIAN_CURRENCIES.includes(currency) ? BARE_LAKH_PATTERN : BARE_NUMBER_PATTERN)) {
      const before = text.slice(0, found.index).trimEnd();
      const rest = text.slice(found.index + found[0].length);
      const after = rest.trimStart();

      if (before.endsWith("%") || after.startsWith("%") || MEASUREMENT_AFTER_PATTERN.test(rest)) {
        continue;
      }
      if (INCH_SIGN_AFTER.test(rest) && !/["“„]$/.test(before)) continue;
      if (isMultiplier(found[1], before, after)) continue;
      // ",99" on its own is the cents of a price split elsewhere, never a price.
      if (/^[+\-−]?[.,，．٫]/.test(found[1])) continue;

      // The near end of a range takes the size word after the far end, which this
      // loop reads on its own.
      const direct = magnitudeAfter(rest, currency);
      const size = direct === NO_MAGNITUDE
        ? rangeEndAfter(rest, currency)?.size ?? NO_MAGNITUDE
        : direct;
      if (!size) continue;
      const amount = parseLocaleNumber(found[1], amountReading(currency)) * size.value;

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

    // Product data that gives the currency as "$" names a dollar, not which one.
    let structuredDollar = false;
    for (const script of document.querySelectorAll("script[type='application/ld+json']")) {
      try {
        collectStructuredCurrencies(JSON.parse(script.textContent), (currency) => {
          add(currency, 100, "JSON-LD priceCurrency");
        }, () => {
          structuredDollar = true;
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
    // It is the dollar the address or language names, or with none named, the US one.
    if (structuredDollar) {
      const named = [...DOLLAR_SIGN_CURRENCIES].filter((code) => scores[code] > 0);
      if (named.length <= 1) add(named[0] || "USD", 60, "JSON-LD priceCurrency $");
    }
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
      // A dollar code between words is often an abbreviation: coronary artery
      // disease and computer-aided design (CAD), alcohol use disorder (AUD),
      // stochastic gradient descent (SGD) and The Walking Dead (TWD). It would then pick the dollar every "$" on the page is
      // read as. Away from a page in its currency it counts beside an amount, alone
      // (a currency picker's "CAD ▾") or after "in" ("prices in CAD").
      if (
        PROSE_ABBREVIATION_CODES.has(visibleCode[1]) &&
        !scores[visibleCode[1]] &&
        codeInProse(bodyText, visibleCode.index, visibleCode[1].length)
      ) continue;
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

  // Whether the code at this position stands between words of a sentence ("patients
  // with CAD", "SGD vs Adam", "Best CAD software") or in an identifier
  // ("CVE-2024-1234"), rather than beside an amount or after "in".
  function codeInProse(text, index, length) {
    const lineStart = text.lastIndexOf("\n", index) + 1;
    const lineEnd = text.indexOf("\n", index + length);
    const before = text.slice(Math.max(lineStart, index - 40), index);
    const after = text.slice(index + length, Math.min(lineEnd < 0 ? text.length : lineEnd, index + length + 40));
    if (/^[\-‐–][0-9]/.test(after)) return true;
    if (/[0-9][\s  ]*$/.test(before)) return false;
    const amount = /^[\s  ]*[$＄]?[\s  ]*[0-9][0-9.,]*/.exec(after);
    if (amount && !/^[\s  ]*%/.test(after.slice(amount[0].length))) return false;
    if (/(?:^|[\s  (])(?:in|en|em|currency|devise|moneda|moeda|währung)[\s  :]*$/iu.test(before)) return false;
    return /\p{Ll}[\s  (]*$/u.test(before) || /^[\s  ),]*\p{L}\p{Ll}/u.test(after);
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
    const lowerBodyText = bodyText.toLowerCase();
    for (const markers of SINGLE_CURRENCY_MARKER_PATTERNS) {
      const { currency, needsContext, lowerMarkers } = markers;
      if (needsContext && !scores[currency]) continue;
      // A substring test first: without it every currency absent from the page
      // still costs a full regex pass over the body text, and its pattern is built.
      if (!lowerMarkers.some((marker) => lowerBodyText.includes(marker))) continue;
      const { pattern } = markers;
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
    // A symbol one currency owns and others share names its owner when nothing named
    // any of them, as an unambiguous symbol would. A site known to price in one of
    // them (SITE_CURRENCIES) settles it: Alkosto's "$" is the Colombian peso.
    const namedScores = { ...scores };
    const siteCurrency = siteCurrencyFor(window.location.hostname);
    for (const group of SHARED_MARKER_GROUPS) {
      const named = group.currencies.filter((currency) => namedScores[currency] > 0);
      const counted = siteCurrency && group.currencies.includes(siteCurrency)
        ? siteCurrency
        : named.length === 1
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

  // Each pattern is built the first time a page shows one of its markers. Built
  // for all of them at once, the hundreds of patterns took about 140 ms on every
  // page load in Chrome, for the few currencies any page mentions.
  function createSingleCurrencyMarkerPatterns() {
    return SYMBOL_GROUPS
      .filter((group) => group.currencies.length === 1)
      .map((group) => {
        let pattern = null;
        return {
          currency: group.currencies[0],
          needsContext: group.needsContext,
          lowerMarkers: group.lowerMarkers,
          get pattern() {
            pattern ||= buildPriceMarkerPattern(group.markers);
            return pattern;
          }
        };
      });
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
    ru: "RUB", do: "DOP", dz: "DZD", iq: "IQD",
    // The Faroe Islands and Greenland use the Danish krone; Zimbabwe prices mostly in
    // US dollars.
    fo: "DKK", gl: "DKK", zw: "USD",
    // The West and Central African CFA francs.
    sn: "XOF", ci: "XOF", ml: "XOF", bf: "XOF", ne: "XOF", tg: "XOF", bj: "XOF", gw: "XOF",
    cm: "XAF", ga: "XAF", cg: "XAF", td: "XAF", cf: "XAF", gq: "XAF",
    // Territories and small states that use another country's money: the US dollar,
    // the New Zealand and Australian dollars, and the Norwegian krone on Svalbard.
    tl: "USD", fm: "USD", mh: "USD", pw: "USD", gu: "USD", as: "USD", mp: "USD", vg: "USD",
    tc: "USD", bq: "USD", vi: "USD", ck: "NZD", nu: "NZD", ki: "AUD", tv: "AUD", nr: "AUD", sj: "NOK"
  });
  // Croatia has used the euro since 2023 and Bulgaria since 2026-01-01.
  const EURO_COUNTRIES = new Set([
    "de", "fr", "es", "it", "nl", "at", "be", "ie", "pt", "fi", "gr",
    "sk", "si", "ee", "lv", "lt", "lu", "cy", "mt", "hr", "bg", "ad", "mc", "sm", "va",
    // Åland and France's overseas departments and collectivities.
    "ax", "re", "mq", "gp", "gf", "yt", "pm", "bl", "mf"
  ]);
  // Montenegro and Kosovo use the euro too, but .me is sold worldwide as a word.
  const EURO_LANGUAGE_REGIONS = new Set(["me", "xk"]);
  // A page language alone, with no region, where it is written in one country only
  // or overwhelmingly in one.
  const LANGUAGE_CURRENCIES = Object.freeze({
    ja: "JPY", ko: "KRW", pl: "PLN", cs: "CZK", tr: "TRY", uk: "UAH",
    ro: "RON", hu: "HUF", he: "ILS", th: "THB", id: "IDR", ms: "MYR",
    vi: "VND", ka: "GEL", hy: "AMD", az: "AZN", kk: "KZT", hr: "EUR", bg: "EUR",
    sv: "SEK", da: "DKK", nb: "NOK", nn: "NOK", no: "NOK",
    ru: "RUB", si: "LKR", bn: "BDT", fo: "DKK", kl: "DKK",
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
    nno: "nn", rus: "ru", est: "et", lav: "lv",
    lit: "lt", slk: "sk", slo: "sk", slv: "sl", ell: "el", gre: "el", fin: "fi",
    mlt: "mt", sin: "si", zho: "zh", chi: "zh",
    // Country codes some sites write as the page language (lang="jp", "kr", "ua"),
    // and the old codes for Hebrew and Indonesian.
    jp: "ja", kr: "ko", ua: "uk", cz: "cs", dk: "da", se: "sv", vn: "vi", gr: "el",
    iw: "he", in: "id"
  });
  // Two letters in a subdomain or path that are as often a language as a country:
  // es.example.com and /pt/ are usually a language version, /uk/ can be Ukrainian
  // and /sv/ Swedish. Only an unambiguous label names a country there.
  const AMBIGUOUS_COUNTRY_LABELS = new Set([
    "af", "am", "ar", "be", "bn", "bo", "ca", "co", "cy", "de", "dz", "ee", "es", "et", "fr",
    "ga", "it", "ml", "my", "ne", "om", "pa", "pt", "si", "sn", "sv", "tg", "tn", "tt",
    "ug", "uk",
    // Regions: na.example.com is North America, la.example.com Latin America.
    "na", "la",
    // Territories whose codes are also languages (vi, tl, gu, as, nr, ki, mh) or words.
    "ax", "re", "mq", "gp", "gf", "yt", "pm", "bl", "mf", "tl", "fm", "mh", "pw", "gu", "as", "mp",
    "vg", "tc", "bq", "vi", "ck", "nu", "ki", "tv", "nr", "sj"
  ]);
  const LANGUAGE_REGION_PATTERN = /[-_]([a-z]{2})(?![a-z])/;
  const PSEUDO_LOCALES = new Set(["ar_ar", "es_la", "en_ud", "en_pi", "fb_lt", "ja_ks", "eo_eo", "tl_st"]);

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
    const region = LANGUAGE_REGION_PATTERN.exec(language || "")?.[1];
    if (GLOBAL_WORD_DOMAINS.has(tld) && region !== tld) return null;
    return countryCurrency(tld) || null;
  }

  // A country named in the address of a site on a generic domain: nz.iherb.com,
  // nike.com/nz/, lego.com/zh-tw/, clasohlson.com/se/.
  // A label that is the page's own language is that language, unless the language
  // names the same currency: on pl.example.com in Polish, both say złoty.
  function addressCountryCurrency(host, pathname, languageCode = "") {
    const countryOf = (label) => {
      if (AMBIGUOUS_COUNTRY_LABELS.has(label)) return null;
      const currency = countryCurrency(label);
      if (label === languageCode && currency !== LANGUAGE_CURRENCIES[label]) return null;
      return currency || null;
    };
    const labels = host.toLowerCase().split(".");
    const subdomain = labels.length >= 3 ? labels[0] : "";
    if (/^[a-z]{2}$/.test(subdomain)) {
      const currency = countryOf(subdomain);
      if (currency) return currency;
    }
    const segment = /^\/([a-z]{2,3})(?:[-_]([a-z]{2}))?(?=\/|$)/i.exec(pathname || "");
    if (!segment) return null;
    const [, first, region] = segment.map((part) => part?.toLowerCase());
    if (region) return countryCurrency(region) || null;
    return first.length === 2 ? countryOf(first) : null;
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
      const addressCurrency = addressCountryCurrency(currentHost, window.location.pathname, (language || ogLocale).split(/[-_]/)[0]);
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
    // Facebook's locales without a country ("ar_AR" for all Arabic, "es_LA" for Latin
    // American Spanish) name no region: "AR" there is not Argentina, nor "LA" Laos.
    const ogRegion = PSEUDO_LOCALES.has(ogLocale.replace("-", "_")) ? undefined : LANGUAGE_REGION_PATTERN.exec(ogLocale)?.[1];
    const region = (PSEUDO_LOCALES.has(language.toLowerCase().replace("-", "_")) ? undefined : LANGUAGE_REGION_PATTERN.exec(language)?.[1]) ||
      (ogRegion && (!domainCurrency || countryCurrency(ogRegion) === domainCurrency) ? ogRegion : undefined);
    // On the domain of a country Twinprice does not read, the region of the page's
    // language says nothing either: templates write "ru-RU" and "en-US" everywhere, and
    // a Belarusian shop's 129 roubles are not Russian.
    const unreadCountry = UNREAD_COUNTRY_DOMAINS.has(currentHost?.toLowerCase().split(".").pop());
    let languageCurrency = region && !unreadCountry
      ? COUNTRY_CURRENCIES[region] || (EURO_COUNTRIES.has(region) || EURO_LANGUAGE_REGIONS.has(region) ? "EUR" : null)
      : null;
    // Templates write "en-US" everywhere, so a country's domain names its own dollar
    // over the one of the language's region, as it does over og:locale.
    if (
      domainCurrency && languageCurrency !== domainCurrency &&
      DOLLAR_SIGN_CURRENCIES.has(domainCurrency) && DOLLAR_SIGN_CURRENCIES.has(languageCurrency)
    ) languageCurrency = domainCurrency;
    const rawLanguageCode = (language || ogLocale).split(/[-_]/)[0];
    const languageCode = LANGUAGE_CODE_ALIASES[rawLanguageCode] || rawLanguageCode;
    // The language alone names a currency only where it is spoken at home or no
    // region is given: Moldova writes Romanian ("ro-MD") but prices in Moldovan lei,
    // and Brunei writes Malay ("ms-BN") but prices in Brunei dollars. A country
    // domain outranks it: a Russian-language page on .kz prices in tenge, and one on
    // .by in Belarusian roubles (UNREAD_COUNTRY_DOMAINS).
    if (!languageCurrency && (!region || region === languageCode) && !unreadCountry) {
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

  function collectStructuredCurrencies(value, callback, onDollar = () => {}) {
    if (!value || typeof value !== "object") return;

    if (typeof value.priceCurrency === "string") {
      const currency = normalizeCurrencyCode(value.priceCurrency);
      if (currency) callback(currency);
      else if (/^[$＄]$/.test(value.priceCurrency.trim())) onDollar();
    }

    for (const child of Object.values(value)) {
      if (child && typeof child === "object") {
        collectStructuredCurrencies(child, callback, onDollar);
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

      // A footnote marker: Wikipedia's "[6]" sits in <sup id="cite_ref-EIAgasPrices_6-0"
      // class="reference">, and the source's name says "Prices".
      if (/(?:^|\s)(?:reference|cite_ref|footnote|noteref|mw-ref)/i.test(attributes) || /^cite_ref|^fnref/i.test(current.id || "")) {
        return false;
      }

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
      isFollowedByCountWord(trimmed, element) ||
      isStarRating(trimmed, element) ||
      /^\[[0-9]{1,3}\]$/.test(trimmed)
    ) {
      return false;
    }

    return isLikelyPriceElement(element);
  }

  // Telemart's stars: "4.9" in <span class="rate-item__total">. "rate" is also a tariff,
  // so only a number a rating can be counts.
  function isStarRating(text, element) {
    if (!/^(?:[0-4](?:[.,][0-9])?|5(?:[.,]0)?)$/.test(text)) return false;
    return [element, element?.parentElement].some((node) =>
      /(?:^|[\s_-])(?:rate|stars?|score|votes?)(?![a-z])/i.test(
        [node?.id, node?.className].filter((value) => typeof value === "string").join(" ")
      ));
  }

  // Chinese counts things with a measure word after the number: ZOL's
  // <span class="total">共 <b>4775</b> 款</span> is "4775 models in all", and its
  // "total" class made the bare number look like a price. Other languages count
  // with a word ("128 Ergebnisse", "3 Artikel im Warenkorb", "1.234 Produkte") or
  // label the number a quantity first ("Menge: 2", "Qty 2").
  const COUNT_WORD_AFTER = new RegExp(
    "^[\\s\\u00a0]*(?:[款件个個条條人次台家种種位张張本份]|(?:results?|items?|products?|articles?|offers?|hits|matches|" +
      "reviews?|ratings?|pieces?|pcs|units?|ergebnisse?|treffer|produkte?|artikel|angebote?|stück|stk|bewertungen|" +
      "résultats?|produits?|avis|pièces?|resultados?|productos?|artículos?|unidades|risultati|prodotti|articoli|" +
      "pezzi|resultaten|producten|artikelen|stuks|wyników|produktów|szt|результат\\p{L}*|товар\\p{L}*|шт|" +
      // Swedish, Danish and Norwegian, Finnish, Portuguese, Czech and Slovak.
      "produkter|varor|varer|artiklar|artikler|resultat(?:er)?|träffar|treff|omdömen|anmeldelser|" +
      "tuotetta|tuotteita|tulosta|arvostelua|kpl|produtos?|itens|artigos|avaliações|" +
      "produkt(?:y|ů|ov)|zboží|položek|položiek|výsledk(?:y|ů|ov)|hodnocení|hodnotení|recenz(?:e|í|ií)|ks|" +
      // Hungarian, Romanian, Turkish, Greek, Bulgarian, Ukrainian.
      "termék|találat|értékelés|darab|db|produse|rezultate|recenzii|buc|ürün|sonuç|adet|yorum|değerlendirme|" +
      "προϊόντα|αποτελέσματα|κριτικές|τεμάχια|продукт\\p{L}*|отзив\\p{L}*|отзыв\\p{L}*|відгук\\p{L}*|" +
      // Hebrew, Arabic, Vietnamese, Indonesian and Malay, Thai, Hindi.
      "מוצרים|פריטים|תוצאות|ביקורות|منتج(?:ات|ا)?|نتيجة|نتائج|تقييم(?:ات)?|" +
      "sản phẩm|kết quả|đánh giá|produk|hasil|ulasan|barang|รายการ|สินค้า|ผลลัพธ์|उत्पाद|परिणाम)(?![\\p{L}\\p{N}]))",
    "iu"
  );
  const QUANTITY_LABEL_BEFORE =
    /(?<![\p{L}\p{N}])(?:menge|anzahl|qty|quantity|quantité|cantidad|quantità|aantal|ilość|количество)[\s\u00a0:.]*$/iu;
  function isFollowedByCountWord(text, element) {
    let node = element;
    for (let level = 0; node && level < 2; level += 1, node = node.parentElement) {
      const nodeText = node.textContent || "";
      const at = nodeText.indexOf(text);
      if (at >= 0 && COUNT_WORD_AFTER.test(nodeText.slice(at + text.length))) return true;
      if (at >= 0 && QUANTITY_LABEL_BEFORE.test(nodeText.slice(0, at))) return true;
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
        const key = symbol.toLowerCase();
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
    // The owner of a symbol others only share decides it when the page does not.
    // A symbol only shared, by one currency or several, needs the page ("G$", "₨").
    return [...groups.values()].map((group, order) => ({
      ...group,
      order,
      needsContext: group.needsContext || !group.owners.length,
      owner: group.currencies.length > 1 && group.owners.length === 1 ? group.owners[0] : null
    }));
  }

  global.CurrencyDetector = Object.freeze({
    resetPageCurrencyDetection,
    recheckPageCurrencyDetection,
    getPageCurrencyDetection,
    findMatchesForContext,
    findCurrencyMatches,
    closesPreviousAmount,
    hasCurrencyMarker,
    isLikelyPriceElement,
    describeDetectedCurrencies
  });
})(globalThis);
