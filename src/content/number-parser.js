(function initializeNumberParser(global) {
  // The zero of each set of decimal digits shops write besides 0-9: Arabic-Indic,
  // Persian, Devanagari, Bengali, Gurmukhi, Gujarati, Odia, Tamil, Telugu, Kannada,
  // Malayalam, Thai, Lao, Myanmar, Khmer and full-width.
  const DIGIT_ZEROS = [
    0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6,
    0x0d66, 0x0e50, 0x0ed0, 0x1040, 0x17e0, 0xff10
  ];
  const digitRanges = DIGIT_ZEROS
    .map((zero) => `\\u${zero.toString(16).padStart(4, "0")}-\\u${(zero + 9).toString(16).padStart(4, "0")}`)
    .join("");
  const digit = `[0-9${digitRanges}]`;
  const OTHER_DIGIT = new RegExp(`[${digitRanges}]`, "g");
  const thousandsSeparator = "[.,，．'’\\s\\u00a0\\u202f\\u066b\\u066c]";
  const decimalSeparator = "[.,，．\\u066b]";
  const dash = "[\\-–—−]";
  // A number groups its thousands with one kind of mark throughout. Mixed, they are two
  // numbers: in "$2.39 300 Cal" and "€2,99 250 g" the second number is calories or
  // grams, and "$1,299 500 pcs" is not 1,299,500 dollars.
  const separatorKinds = [",，", ".．", "'’", "\\s\\u00a0\\u202f", "\\u066b\\u066c"];
  const westernGroupedInteger = `${digit}{1,3}(?:${separatorKinds
    .map((kind) => `(?:[${kind}]${digit}{3})+`).join("|")})`;
  // Lakhs ("15,79,990") are written with spaces only in the rupees and the taka. In
  // "iPhone 15 79 990 ₽" the 15 belongs to the name, and the price is 79,990.
  const indianGroupedInteger = (kinds) => `${digit}{1,2}(?:${kinds
    .map((kind) => `(?:[${kind}]${digit}{2})+[${kind}]${digit}{3}`).join("|")})`;
  // Up to eight decimals: exchange rates and coins are quoted to four or more
  // ("$1.0842", "$0.0003343"), which no thousands mark can be.
  // Handwritten menus and small Spanish shops put an apostrophe before the cents:
  // "5'50 €", "1.299'50 €". Mexico writes its millions "1´500,000.00".
  const apostropheCents = `['’´]${digit}{2}(?![\\p{L}\\p{N}'’´"”″]|[.,]${digit})`;
  const mexicanMillions = `${digit}{1,3}['’´]${digit}{3}(?:,${digit}{3})+`;
  const captureWith = (lakhKinds) => {
    const integer = `(?:${mexicanMillions}|${indianGroupedInteger(lakhKinds)}|${westernGroupedInteger}|${digit}+)`;
    return `([+\\-−]?(?:${integer}(?:${apostropheCents}|${decimalSeparator}${digit}{1,8}|${decimalSeparator}${dash})?|${decimalSeparator}${digit}{1,3}))`;
  };
  const capture = captureWith(separatorKinds.filter((kind) => !kind.includes("\\s")));
  const lakhCapture = captureWith(separatorKinds);

  // A single comma before three digits, in a currency with three decimals ("JD
  // 12,500"), groups thousands where dinars are written the English way. It is the
  // decimal point where it cannot group them: after thousands grouped with spaces
  // ("1 299,990 KWD", French) or after more than three digits ("1299,990 KWD",
  // Spanish), on a page whose language writes decimals with a comma (decimalComma),
  // and in currencies written the French way (threeDecimalComma).
  // Four or more decimals follow only the page's own decimal mark (longDecimalMark),
  // unless the whole part is 0: on a Romanian page "1.29999 Lei" is eMAG's
  // "1.299<sup>99</sup> Lei" run together, not 1.3 lei, while "$1.0842" on an
  // English page and "0,0003343 €" anywhere are rates.
  function parseLocaleNumber(
    value,
    {
      allowThreeDecimals = false,
      threeDecimalComma = allowThreeDecimals,
      decimalComma = false,
      longDecimalMark = null
    } = {}
  ) {
    const input = normalizeDigits(value).trim().replace(/−/g, "-")
      .replace(/[，٬]/g, ",").replace(/[．٫]/g, ".")
      .replace(/^([+-]?\d{1,3})´(\d{3}(?:,\d{3})+)/, "$1,$2")
      .replace(/´/g, "'")
      .replace(/^([+-]?\d[\d.,\s\u00a0\u202f]*)['’](\d{2})$/, (_all, whole, cents) =>
        `${whole}${whole.includes(".") ? "," : "."}${cents}`);
    // Validate the whole input before removing grouping marks. parseFloat would
    // silently accept a numeric prefix such as "100oops" or "1.2.3".
    const validNumber = /^[+-]?(?:(?:\d{1,2}(?:[.,'’\s\u00a0\u202f]\d{2})+[.,'’\s\u00a0\u202f]\d{3}|\d{1,3}(?:[.,'’\s\u00a0\u202f]\d{3})+|\d+)(?:[.,]\d{1,8}|[.,][\-–—])?|[.,]\d{1,3})$/u;
    if (!validNumber.test(input)) return NaN;
    const compact = input
      .replace(/[’']/g, "")
      .replace(/[\s\u00a0\u202f]/g, "")
      .replace(/[，]/g, ",")
      .replace(/[．]/g, ".")
      .replace(/[.,][\-–—−]$/, "");
    const lastDot = compact.lastIndexOf(".");
    const lastComma = compact.lastIndexOf(",");
    const lastMark = Math.max(lastDot, lastComma);
    if (
      longDecimalMark &&
      lastMark > -1 &&
      compact.length - lastMark > 4 &&
      compact[lastMark] !== longDecimalMark &&
      Number(compact.slice(0, lastMark).replace(/[^0-9]/g, "")) !== 0
    ) return NaN;
    let normalized = compact;
    // A mark before three digits groups thousands, unless more than three digits stand
    // right before it ("1234.567") or they are grouped another way ("1 234.567").
    const ungrouped = /\d{4}[.,]\d{3}$/.test(input);
    const groupedOtherwise = compact.slice(0, lastMark).replace(/^[+-]/, "").length > 3;

    if (/^[+-]?0[.,]\d{3}$/.test(compact)) {
      // Thousands never start with a lone zero: "0.125" is an eighth, not 125.
      normalized = compact.replace(",", ".");
    } else if (lastDot > -1 && lastComma > -1) {
      normalized = lastDot > lastComma
        ? compact.replace(/,/g, "")
        : compact.replace(/\./g, "").replace(",", ".");
    } else if (lastComma > -1) {
      const decimals = compact.length - lastComma - 1;
      const singleComma = compact.indexOf(",") === lastComma;
      const commaIsDecimal = singleComma && (
        ungrouped || (allowThreeDecimals && (threeDecimalComma || decimalComma || groupedOtherwise))
      );
      normalized = (decimals <= 2 || decimals > 3 || commaIsDecimal)
        ? compact.replace(/\./g, "").replace(",", ".")
        : compact.replace(/,/g, "");
    } else {
      const decimals = compact.length - lastDot - 1;
      if (lastDot > -1 && compact.indexOf(".") !== lastDot && decimals !== 3) return NaN;
      normalized = lastDot > -1 && (
        compact.indexOf(".") !== lastDot || decimals === 3 && !allowThreeDecimals && !groupedOtherwise
      )
        ? compact.replace(/\./g, "")
        : compact;
    }

    return Number(normalized);
  }

  function normalizeDigits(value) {
    return value.replace(OTHER_DIGIT, (character) => {
      const code = character.charCodeAt(0);
      const zero = DIGIT_ZEROS.find((start) => code >= start && code <= start + 9);
      return String(code - zero);
    });
  }

  function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // Letters of scripts that put spaces between words. A marker spelled in one must
  // not start or end inside a word: "Rp" is not in "Rpm", nor the rouble's "руб" in
  // "рубашка" (a shirt). Chinese, Japanese, Korean and Thai attach words to amounts and
  // are left out. A script's own digits are not letters: "৳১২০" is 120 taka.
  const spacedLetter = "(?:(?!\\p{N})[\\p{sc=Latin}\\p{sc=Cyrillic}\\p{sc=Greek}\\p{sc=Armenian}" +
    "\\p{sc=Georgian}\\p{sc=Hebrew}\\p{sc=Arabic}\\p{sc=Devanagari}" +
    "\\p{sc=Bengali}\\p{sc=Sinhala}])";
  const spacedLetterAtStart = new RegExp(`^${spacedLetter}`, "u");
  const spacedLetterOrDotAtEnd = new RegExp(`(?:${spacedLetter}|\\.)$`, "u");

  function buildMarkerPattern(marker) {
    // A space inside a marker ("US $", "F CFA") may be any space a page uses.
    const escaped = escapeRegex(marker).replace(/ /g, "[\\s\\u00a0\\u202f]");
    const start = spacedLetterAtStart.test(marker) ? `(?<!${spacedLetter})` : "";
    const end = spacedLetterOrDotAtEnd.test(marker) ? `(?!${spacedLetter})` : "";
    return `${start}${escaped}${end}`;
  }

  // The same marker guarded against Latin letters only: it matches wherever
  // buildMarkerPattern's pattern does, and a little more. It is for quick checks
  // that only pick which text the full reading looks at. The script classes above
  // are slow to build and compile: the converter's check joins every marker, and
  // with them it was 146,652 characters long and took most of a second in Chrome.
  function buildLooseMarkerPattern(marker) {
    const escaped = escapeRegex(marker).replace(/ /g, "[\\s\\u00a0\\u202f]");
    const start = /^[A-Za-z]/.test(marker) ? "(?<![A-Za-z])" : "";
    const end = /[A-Za-z.]$/.test(marker) ? "(?![A-Za-z])" : "";
    return `${start}${escaped}${end}`;
  }

  global.CurrencyNumberParser = Object.freeze({
    NUMBER_CAPTURE: capture,
    LAKH_NUMBER_CAPTURE: lakhCapture,
    DIGIT: digit,
    parseLocaleNumber,
    normalizeDigits,
    buildMarkerPattern,
    buildLooseMarkerPattern
  });
})(globalThis);
