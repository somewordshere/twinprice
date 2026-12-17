(function initializeCurrencyDetector(global) {
  const {
    CURRENCY_META,
    CURRENCY_CODES,
    CONTEXT_REQUIRED_SYMBOLS
  } = global.CurrencyCatalog;
  const {
    NUMBER_CAPTURE,
    parseLocaleNumber,
    buildMarkerPattern
  } = global.CurrencyNumberParser;
  const SYMBOL_GROUPS = createSymbolGroups();
  const PRICE_MARKER_PATTERNS = new Map();
  const MARKER_MATCHERS = new Map();
  const SINGLE_CURRENCY_MARKER_PATTERNS = createSingleCurrencyMarkerPatterns();
  const SHARED_MARKER_GROUPS = SYMBOL_GROUPS.filter((group) => group.currencies.length > 1);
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
  const WORD_LIKE_CURRENCY_CODES = new Set(["AMD", "MAD", "TRY"]);
  // Codes that are also product words: gel pens, "Beverly Hills Cop 2", Samsung
  // CLP-320 printers, the EU's "CLP 1272/2008" chemical labelling rules, and the
  // PHP programming language, whose "PHP 8.4" made php.net a page priced in
  // Philippine pesos (the year in "19 Nov 2026" converted too).
  const PRODUCT_WORD_CURRENCY_CODES = new Set(["CLP", "COP", "PEN", "PHP"]);
  const GROUPED_AMOUNT_PATTERN = /[0-9]{1,3}(?:[.,][0-9]{3})+/;
  // Second-level domains of .co that belong to Colombia. Plain .co is also sold as a
  // short ".com" to shops anywhere.
  const COLOMBIAN_SECOND_LEVEL_DOMAINS = new Set(["com", "net", "org", "edu", "gov", "nom", "mil"]);
  // Chinese shops sit on .com, often set no lang, and print "¥", which is also the
  // yen sign. Visitors from abroad may get an English page (1688 serves one), so
  // neither the language nor the text names the yuan. Their subdomains (item.jd.com,
  // s.taobao.com) count too. Tsannkuen (tk3c.com), a Taiwanese electronics chain,
  // likewise sets no lang and prints "$" on a .com.
  const SITE_CURRENCIES = Object.freeze({
    "alquilerargentina.com": "ARS",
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
  const EAST_ASIAN_NUMBER_UNITS = Object.freeze({ "만": 1e4, "万": 1e4, "억": 1e8, "億": 1e8 });
  const EAST_ASIAN_UNIT_CAPTURE = `([${Object.keys(EAST_ASIAN_NUMBER_UNITS).join("")}])`;
  // Other languages write the size of an amount as a word after it: "$1.5 million",
  // "₹ 6.49 lakh", "R$ 15 mil", "€ 1,5 Mio.", "2 Mrd. €". Read without that word,
  // the price was a millionth of itself. "mil" is a thousand in Spanish and
  // Portuguese but a million in Czech (and in English slang), so it only counts in
  // a currency that settles which, and elsewhere the amount is dropped rather than
  // guessed. "Cr" is a crore in South Asia but a credit on a bank statement, and
  // "bin" a thousand in Turkish but a bin in English, so outside those currencies
  // they are ordinary words. "mil millones" comes before "mil", which would
  // otherwise take its first word.
  const MAGNITUDE_WORDS = Object.freeze([
    { pattern: "mil\\s+millones", value: 1e9 },
    {
      pattern: "thousands?|tsd\\.?|tausend|tys\\.?|tis\\.?|тыс\\.?|тис\\.?|ribu|rb|nghìn|ngàn|mila|duizend|tusen|tusind",
      value: 1e3
    },
    { pattern: "lakhs?|lacs?|लाख|লাখ|لاکھ", value: 1e5 },
    { pattern: "crores?|करो(?:ड\\u093c?|\\u095c)|কোটি|کروڑ", value: 1e7 },
    { pattern: "cr\\.?", value: 1e7, only: ["INR", "PKR", "LKR", "BDT"] },
    { pattern: "bin", value: 1e3, only: ["TRY"] },
    {
      pattern: "millions?|millionen|millioner|mio\\.?|mill\\.?|mln\\.?|mn|millón|millon(?:es)?|" +
        "milhão|milhao|milhões|milhoes|miljoen(?:en)?|milion(?:y|ów)?|milione|milioni|miljon(?:er)?|" +
        "milyon|juta|jt|triệu|млн\\.?|миллион(?:ов|а)?|мільйон(?:ів|а)?|مليون|ملايين",
      value: 1e6
    },
    {
      pattern: "billions?|bn|mrd\\.?|mia\\.?|milliards?|milliarden?|milliarder|miliard(?:y|ów)?|" +
        "miljard(?:er)?|miliardo|miliardi|bilhão|bilhao|bilhões|bilhoes|bilion|miliar|milyar|mld\\.?|" +
        "млрд\\.?|tỷ|مليار",
      value: 1e9
    },
    {
      pattern: "trillions?|billionen|billón|billones|trilhão|trilhao|trilhões|trilhoes|triliun|trilyon",
      value: 1e12
    },
    { pattern: "mil\\.?", value: { CZK: 1e6, ARS: 1e3, BRL: 1e3, CLP: 1e3, COP: 1e3, MXN: 1e3, PEN: 1e3 } }
  ]);
  const MAGNITUDE_WORD_END = "(?![\\p{L}\\p{M}\\p{N}])";
  const MAGNITUDE_AFTER_PATTERN = new RegExp(
    `^[\\s\\u00a0\\u202f]+(?:${MAGNITUDE_WORDS.map(({ pattern }) => `(${pattern})`).join("|")})${MAGNITUDE_WORD_END}`,
    "iu"
  );
  // The same words between an amount and a symbol written after it: "1,5 Mio. €".
  const MAGNITUDE_BEFORE_MARKER =
    `[\\s\\u00a0\\u202f]+((?:${MAGNITUDE_WORDS.map(({ pattern }) => pattern).join("|")})${MAGNITUDE_WORD_END})`;
  const NO_MAGNITUDE = Object.freeze({ value: 1, length: 0 });
  const RANGE_START_PATTERN = /^[\s  ]*[-–—~～]/u;
  const RANGE_PATTERNS = new Map();
  // A measurement unit straight after a number makes it a measurement, whatever
  // came before it: "SAR 1.26 W/kg" is a phone's radiation rating (specific
  // absorption rate), and "SHOWER GEL 500 ml" a bottle size.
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
  const NON_CJK_LETTER = "(?![\\p{sc=Han}\\p{sc=Hangul}\\p{sc=Hiragana}\\p{sc=Katakana}])\\p{L}";
  // Currencies written before the amount with a space: in "Galaxy S23 $ 3.999.000" or
  // "Pack x 2 S/ 50.00" the symbol belongs to the number after it.
  const LEADING_SYMBOL_CURRENCIES = new Set(["CLP", "COP", "PEN"]);
  const LEADING_SYMBOL_END = "(?![\\s\\u00a0\\u202f]*\\p{N})";
  // Words that begin with a currency character after a number: 3원칙 is "three
  // principles" and 2원리 "two principles", not prices in won.
  const MARKER_WORD_GUARDS = Object.freeze({ "원": "(?![칙리])" });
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
  const PREFIX_MARKER_ENDINGS = Object.freeze({
    "S/": "(?!\\.)",
    "kr": "(?:\\.(?![A-Za-z])" +
      `(?<!(?:\\p{N}[.,]?[\\-–—−]?|(?<!\\p{L})(?:${KR_PHRASE_WORDS})\\.?)\\s*kr\\.)|(?!\\.))`
  });
  // A sign in front of a marker. One set off by a space after other text separates:
  // "$99 - $149" is a range and "Shirt - $25" a label, neither is negative. "-$10",
  // and "- $10" with nothing before it, are.
  const PREFIX_SIGN = "((?:[+\\-−](?:(?!\\s)|(?<!\\S\\s*[+\\-−])))?)";
  const BARE_AMOUNT_PATTERN =new RegExp(`^\\s*${NUMBER_CAPTURE}\\s*$`, "u");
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
  function closesPreviousAmount(text, element, match) {
    if (!/^kr\./i.test(match.raw.trimStart()) || text.slice(0, match.index).trim()) return false;
    const node = [...(element?.childNodes || [])].find((child) => child.nodeValue === text);
    return BARE_AMOUNT_PATTERN.test(node?.previousSibling?.textContent || "");
  }

  function isLikelyLinkedTitle(text, element, match) {
    const link = element?.closest?.("a[href]");
    if (!link || isLikelyPriceElement(element)) return false;
    const surroundingText = `${text.slice(0, match.index)} ${text.slice(match.index + match.raw.length)}`;
    return (surroundingText.match(/\p{L}{2,}/gu) || []).length >= 2;
  }

  function findCurrencyMatches(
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

    for (const currency of CURRENCY_CODES) {
      if (!upperText.includes(currency)) continue;
      const found = findMatchesWithMarkers(text, [currency], currency, "code");
      matches.push(...(PRODUCT_WORD_CURRENCY_CODES.has(currency)
        ? found.filter((match) => isCodedPrice(match, pageDetection))
        : found));
    }

    for (const group of SYMBOL_GROUPS) {
      if (!group.lowerMarkers.some((marker) => lowerText.includes(marker))) {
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

      if (currency) {
        matches.push(
          ...findMatchesWithMarkers(text, group.markers, currency, "symbol")
        );
      }
    }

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
  function isCodedPrice({ raw, currency }, pageDetection) {
    const spellings = [currency, ...(CURRENCY_META[currency]?.codeSpellings || [])];
    if (!spellings.some((spelling) => raw.includes(spelling)) || /[A-Z][+\-−]/.test(raw)) return false;
    return pageDetection.currency === currency ||
      (currency !== "PEN" && GROUPED_AMOUNT_PATTERN.test(raw));
  }

  function findMarkedMatchesForCurrency(text, currency) {
    const meta = CURRENCY_META[currency];

    if (!meta) {
      return findMatchesWithMarkers(text, [currency], currency, "code");
    }

    return mergeNonOverlappingMatches([
      ...findMatchesWithMarkers(text, [currency], currency, "code"),
      ...findMatchesWithMarkers(text, priceSymbols(meta), currency, "symbol")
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
    const results = [];
    let found;

    while ((found = regex.exec(text)) !== null) {
      const prefixed = found[2] !== undefined;
      const end = found.index + found[0].length;
      const after = text.slice(end);
      if (prefixed && MEASUREMENT_AFTER_PATTERN.test(after)) continue;
      const number = parseLocaleNumber(`${found[1] || ""}${found[2] || found[3]}`, { allowThreeDecimals });
      let raw = found[0];
      let size = found[5] ? magnitudeAfter(` ${found[5]}`, currency) : NO_MAGNITUDE;
      // "2 bin TL" is 2,000 lira, but in a currency where "bin" is only a word, the
      // number is not the one the symbol belongs to.
      if (found[5] && size === NO_MAGNITUDE) continue;
      let rangeEnd = null;
      if (prefixed) {
        size = magnitudeAfter(after, currency);
        if (size === NO_MAGNITUDE) {
          rangeEnd = rangeEndAfter(after, currency, prefixPattern);
          size = rangeEnd?.size ?? NO_MAGNITUDE;
        } else if (size) {
          raw += after.slice(0, size.length);
        }
      }
      // A size word this currency leaves open: no amount is better than a wrong one.
      if (!size) continue;
      const amount = (found[4] ? number * EAST_ASIAN_NUMBER_UNITS[found[4]] : number) * size.value;

      if (Number.isFinite(amount)) {
        results.push({
          raw,
          amount,
          currency,
          index: found.index,
          strength
        });
      }
      // "₹ 6.49 - 9.64 lakh": the far end has no symbol of its own, so it would not be
      // read at all.
      if (rangeEnd && !rangeEnd.marked) {
        const farAmount = parseLocaleNumber(rangeEnd.number, { allowThreeDecimals }) * size.value;
        if (Number.isFinite(farAmount)) {
          results.push({
            raw: rangeEnd.raw,
            amount: farAmount,
            currency,
            index: end + rangeEnd.offset,
            strength
          });
        }
        regex.lastIndex = end + rangeEnd.offset + rangeEnd.raw.length;
      }
    }

    return results;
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
      const regex = new RegExp(
        `(?:(?<![\\p{N}.,，．\\u066b\\u066c+\\-−])${PREFIX_SIGN}\\s*(?:${prefixPattern})[\\s\\u00a0\\u202f]*${NUMBER_CAPTURE}(?![${Object.keys(EAST_ASIAN_NUMBER_UNITS).join("")}]|${NON_CJK_LETTER}|[\\p{N}.,，．\\u066b\\u066c+\\-−])|(?<!${NON_CJK_LETTER}|[\\p{N}.,，．\\u066b\\u066c+\\-−])${NUMBER_CAPTURE}(?:[\\s\\u00a0\\u202f]*${EAST_ASIAN_UNIT_CAPTURE}|${MAGNITUDE_BEFORE_MARKER})?[\\s\\u00a0\\u202f]*(?:${markerPattern})${suffixEnd})`,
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
    const { value, only } = MAGNITUDE_WORDS[found.slice(1).findIndex((group) => group !== undefined)];
    if (only && !only.includes(currency)) return NO_MAGNITUDE;
    const size = typeof value === "number" ? value : value[currency];
    return size ? { value: size, length: found[0].length } : null;
  }

  // The end of a range whose size word follows it, as in "₹ 6.49 - 9.64 lakh" or
  // "$1.2 - $1.5 million". The word sizes both ends. Null when no range with a size
  // word follows.
  function rangeEndAfter(text, currency, markerPattern = null) {
    if (!RANGE_START_PATTERN.test(text)) return null;
    let pattern = RANGE_PATTERNS.get(markerPattern);
    if (!pattern) {
      pattern = new RegExp(
        `^([\\s\\u00a0\\u202f]*[\\-–—~～][\\s\\u00a0\\u202f]*)` +
          `(${markerPattern ? `(?:${markerPattern})[\\s\\u00a0\\u202f]*` : "(?!)"})?` +
          `${NUMBER_CAPTURE}(?![\\p{L}\\p{N}.,，．])`,
        "iu"
      );
      RANGE_PATTERNS.set(markerPattern, pattern);
    }
    const found = pattern.exec(text);
    if (!found) return null;
    const size = magnitudeAfter(text.slice(found[0].length), currency);
    if (size === NO_MAGNITUDE) return null;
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
    const pattern = `${prefixes.length ? `(?<!${[...new Set(prefixes)].join("|")})` : ""}${buildMarkerPattern(marker)}${MARKER_WORD_GUARDS[marker] || ""}`;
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
        allowThreeDecimals: CurrencyCatalog.currencyFractionDigits(currency) === 3
      }) * size.value;

      if (Number.isFinite(amount)) {
        results.push({
          raw: found[0] + rest.slice(0, direct.length),
          amount,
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
      "meta[name='priceCurrency']",
      "[itemprop='priceCurrency']",
      "[data-currency]",
      "input[name='currencyCode']",
      "input[name$='[currencyCode]']",
      "input[id='currencyCode']",
      "input[id$='[currencyCode]']"
    ];

    for (const element of document.querySelectorAll(selectors.join(","))) {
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

    const embeddedPattern =
      /["'](?:priceCurrency|currencyCode|currency)["']\s*:\s*["']([A-Z]{3})["']/gi;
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
        const currency = normalizeCurrencyCode(embedded[1]);
        if (currency) add(currency, 75, "embedded shop data");
      }
      embeddedPattern.lastIndex = 0;
    }

    addLocationSignals(add);
    const bodyText = shopTextOf(document.body).slice(0, 100000);
    if (simplifiedChineseText(bodyText)) add("CNY", 15, "Simplified Chinese text");
    const codeCounts = {};
    let visibleCode;
    CURRENCY_CODE_PATTERN.lastIndex = 0;
    while ((visibleCode = CURRENCY_CODE_PATTERN.exec(bodyText)) !== null) {
      // "AMD Ryzen", and "Try it free" in a capitalised button (innerText applies
      // text-transform), are words, even right after a price ("$899.00 AMD Radeon").
      // Like a context-required symbol, such a code only corroborates a currency
      // the metadata, domain or language already named.
      const isWord = WORD_LIKE_CURRENCY_CODES.has(visibleCode[1]) ||
        PRODUCT_WORD_CURRENCY_CODES.has(visibleCode[1]);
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
    const namedScores = { ...scores };
    for (const group of SHARED_MARKER_GROUPS) {
      const named = group.currencies.filter((currency) => namedScores[currency] > 0);
      if (named.length !== 1) continue;
      if (!group.lowerMarkers.some((marker) => lowerBodyText.includes(marker))) continue;
      const pattern = sharedMarkerPattern(group, named[0]);
      pattern.lastIndex = 0;
      let count = 0;
      while (count < MAX_COUNTED_PRICE_MARKERS && pattern.exec(bodyText) !== null) count += 1;
      if (count) add(named[0], Math.min(30, count * 15), "visible price marker");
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
      `(?:${prefixMarkerPattern(group.markers, currency)})[\\s\\u00a0\\u202f]*[0-9０-９]|[0-9０-９][\\s\\u00a0\\u202f]*(?:${markerPattern})`,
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
      `(?:${markerPattern})[\\s\\u00a0\\u202f]*[0-9０-９]|[0-9０-９][\\s\\u00a0\\u202f]*(?:${markerPattern})`,
      "giu"
    );
  }

  function addLocationSignals(add) {
    const language = document.documentElement.lang?.toLowerCase() || "";
    const domainMap = {
      ch: "CHF", jp: "JPY", cn: "CNY", uk: "GBP", pl: "PLN", cz: "CZK",
      tr: "TRY", in: "INR", kr: "KRW", br: "BRL", ca: "CAD", au: "AUD",
      nz: "NZD", sg: "SGD", hk: "HKD", mx: "MXN", se: "SEK", no: "NOK",
      dk: "DKK", za: "ZAR", us: "USD", ua: "UAH", ro: "RON", hu: "HUF",
      il: "ILS", th: "THB", id: "IDR", my: "MYR", ph: "PHP", vn: "VND",
      tw: "TWD", pk: "PKR", bd: "BDT", lk: "LKR", ng: "NGN", ke: "KES",
      eg: "EGP", ma: "MAD", qa: "QAR", kw: "KWD", bh: "BHD", om: "OMR",
      jo: "JOD", ge: "GEL", am: "AMD", az: "AZN", kz: "KZT", ae: "AED",
      sa: "SAR", ar: "ARS", cl: "CLP", co: "COP", pe: "PEN"
    };
    // Croatia has used the euro since 2023 and Bulgaria since 2026-01-01.
    const euroDomains = new Set([
      "de", "fr", "es", "it", "nl", "at", "be", "ie", "pt", "fi", "gr",
      "sk", "si", "ee", "lv", "lt", "lu", "cy", "mt", "hr", "bg"
    ]);
    const addDomainSignal = (host, points, signal) => {
      const [tld, secondLevel] = host.toLowerCase().split(".").reverse();
      // Plain .co needs a page in Spanish that names no other country, so that a US
      // shop on .co with a bare "$" is not read as Colombian.
      if (
        tld === "co" &&
        !COLOMBIAN_SECOND_LEVEL_DOMAINS.has(secondLevel) &&
        !/^es(?:-419|-co)?$/.test(language)
      ) return;
      const currency = euroDomains.has(tld) ? "EUR" : domainMap[tld];
      if (currency) add(currency, points, signal);
    };

    const currentHost = window.location.hostname;
    if (currentHost) addDomainSignal(currentHost, 20, "country domain");
    // Sites whose domain and language name no currency, and whose pages often do not
    // either. Alquiler Argentina lists prices in pesos on a .com with lang="es".
    // eBay's search results on ebay.com print bare "$" prices under lang="en" with no
    // product data; its country sites (ebay.co.uk, ebay.de, ebay.ca...) have domains.
    const siteCurrency = siteCurrencyFor(currentHost);
    if (siteCurrency) add(siteCurrency, 40, "site currency");

    const canonicalUrl = document.querySelector("link[rel='canonical']")?.href;
    if (canonicalUrl) {
      try {
        const canonicalHost = new URL(canonicalUrl, window.location.href).hostname;
        if (canonicalHost && canonicalHost !== currentHost) {
          addDomainSignal(canonicalHost, 40, "canonical country domain");
        }
      } catch (_error) {
        // Ignore malformed third-party canonical URLs.
      }
    }

    const region = language.match(/-([a-z]{2})\b/)?.[1];
    let languageCurrency = domainMap[region];
    const languagePrefixes = {
      ja: "JPY", ko: "KRW", pl: "PLN", cs: "CZK", tr: "TRY", uk: "UAH",
      ro: "RON", hu: "HUF", he: "ILS", th: "THB", id: "IDR", ms: "MYR",
      vi: "VND", ka: "GEL", hy: "AMD", az: "AZN", kk: "KZT", hr: "EUR", bg: "EUR"
    };
    // The language alone names a currency only where it is spoken at home or no
    // region is given: Moldova writes Romanian ("ro-MD") but prices in Moldovan lei,
    // and Brunei writes Malay ("ms-BN") but prices in Brunei dollars.
    const languageCode = language.split(/[-_]/)[0];
    if (!region || region === languageCode) languageCurrency ||= languagePrefixes[languageCode];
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

  function normalizeCurrencyCode(value) {
    const code = String(value || "").trim().toUpperCase();
    return CURRENCY_CODES.includes(code) ? code : null;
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
      for (const symbol of priceSymbols(meta)) {
        const key = symbol.toLocaleLowerCase();
        const group = groups.get(key) ||
          { markers: [], lowerMarkers: [], currencies: [], needsContext: false };
        group.markers.push(symbol);
        group.lowerMarkers.push(key);
        group.needsContext ||= CONTEXT_REQUIRED_SYMBOLS.has(key);
        if (!group.currencies.includes(currency)) group.currencies.push(currency);
        groups.set(key, group);
      }
    }
    return [...groups.values()];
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
