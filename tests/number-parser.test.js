const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.resolve(__dirname, "../src/content/number-parser.js"), "utf8"),
  context
);
const { parseLocaleNumber, normalizeDigits } = context.CurrencyNumberParser;

test("parses common international price formats", () => {
  assert.equal(parseLocaleNumber("1,234.56"), 1234.56);
  assert.equal(parseLocaleNumber("1.234,56"), 1234.56);
  assert.equal(parseLocaleNumber("1'234.56"), 1234.56);
  assert.equal(parseLocaleNumber("1\u202f234,56"), 1234.56);
  assert.equal(parseLocaleNumber("1.234"), 1234);
});

test("a mark after four digits without grouping is a decimal mark", () => {
  assert.equal(parseLocaleNumber("1234.567"), 1234.567);
  assert.equal(parseLocaleNumber("1234,567"), 1234.567);
  assert.equal(parseLocaleNumber("1 234.567"), 1234.567);
  assert.equal(parseLocaleNumber("1,234.567"), 1234.567);
  assert.equal(parseLocaleNumber("5'50"), 5.5);
});

test("normalizes full-width digits", () => {
  assert.equal(normalizeDigits("１２３４"), "1234");
  assert.equal(parseLocaleNumber("１，２３４．５０"), 1234.5);
});

test("parses Indian grouping and Arabic digit systems", () => {
  assert.equal(parseLocaleNumber("1,23,456"), 123456);
  assert.equal(parseLocaleNumber("12,34,567.89"), 1234567.89);
  assert.equal(normalizeDigits("١٢٣٤ ۱۲۳۴"), "1234 1234");
  assert.equal(parseLocaleNumber("١٬٢٣٤٫٥٦"), 1234.56);
  assert.equal(parseLocaleNumber("۱٬۲۳۴٫۵۶"), 1234.56);
});

test("supports three-decimal currencies without changing ordinary thousands parsing", () => {
  assert.equal(parseLocaleNumber("1.234"), 1234);
  assert.equal(parseLocaleNumber("1.234", { allowThreeDecimals: true }), 1.234);
  assert.equal(parseLocaleNumber("1,234", { allowThreeDecimals: true }), 1.234);
  assert.equal(parseLocaleNumber("1.234.567", { allowThreeDecimals: true }), 1234567);
  assert.equal(parseLocaleNumber("1,234,567", { allowThreeDecimals: true }), 1234567);
  assert.equal(parseLocaleNumber("1,234.567", { allowThreeDecimals: true }), 1234.567);
  assert.equal(parseLocaleNumber("1.234,567", { allowThreeDecimals: true }), 1234.567);
});

test("reads a comma before three decimals as a thousands mark only where it can be one", () => {
  const dinars = { allowThreeDecimals: true, threeDecimalComma: false };
  // Jordan, Kuwait, Bahrain and Oman group thousands with a comma: "JD 12,500".
  assert.equal(parseLocaleNumber("12,500", dinars), 12500);
  assert.equal(parseLocaleNumber("1,250", dinars), 1250);
  assert.equal(parseLocaleNumber("1,250.500", dinars), 1250.5);
  // French and Spanish formats write the same dinars with a decimal comma.
  assert.equal(parseLocaleNumber("1 299,990", dinars), 1299.99);
  assert.equal(parseLocaleNumber("1\u202f234\u202f567,500", dinars), 1234567.5);
  assert.equal(parseLocaleNumber("1299,990", dinars), 1299.99);
  assert.equal(parseLocaleNumber("1.234.567,500", dinars), 1234567.5);
  // On a page whose language writes decimals with a comma, "49,000" is 49.
  assert.equal(parseLocaleNumber("49,000", { ...dinars, decimalComma: true }), 49);
  assert.equal(parseLocaleNumber("1,234,567", { ...dinars, decimalComma: true }), 1234567);
  // Currencies with two decimals are not affected.
  assert.equal(parseLocaleNumber("1 299,990"), 1299990);
});

test("rejects malformed amounts instead of converting their numeric prefix", () => {
  for (const value of ["100oops", "1.2.3", "1.234.56", "12 34", "--10", "", "Infinity", "1e3"]) {
    assert.ok(Number.isNaN(parseLocaleNumber(value)), value);
  }
  assert.equal(parseLocaleNumber("-10.00"), -10);
  assert.equal(parseLocaleNumber("−10,00"), -10);
  assert.equal(parseLocaleNumber(".5"), 0.5);
  assert.equal(parseLocaleNumber("1'234.50"), 1234.5);
});

test("reads four to eight decimals, which no thousands mark can be", () => {
  assert.equal(parseLocaleNumber("1.0842"), 1.0842);
  assert.equal(parseLocaleNumber("0.00001234"), 0.00001234);
  assert.equal(parseLocaleNumber("97,123.4567"), 97123.4567);
  assert.equal(parseLocaleNumber("0,2516"), 0.2516);
  assert.equal(parseLocaleNumber("1.234"), 1234);
});

test("four or more decimals follow only the page's own decimal mark, unless the whole part is 0", () => {
  assert.ok(Number.isNaN(parseLocaleNumber("1.29999", { longDecimalMark: "," })));
  assert.ok(Number.isNaN(parseLocaleNumber("1,29999", { longDecimalMark: "." })));
  assert.ok(Number.isNaN(parseLocaleNumber("67,000.1234", { longDecimalMark: "," })));
  assert.equal(parseLocaleNumber("1.0842", { longDecimalMark: "." }), 1.0842);
  assert.equal(parseLocaleNumber("1,0842", { longDecimalMark: "," }), 1.0842);
  assert.equal(parseLocaleNumber("0.0003343", { longDecimalMark: "," }), 0.0003343);
  assert.equal(parseLocaleNumber("1.299", { longDecimalMark: "," }), 1299);
  assert.equal(parseLocaleNumber("1.299,99", { longDecimalMark: "," }), 1299.99);
});

test("a number groups its thousands with one kind of mark", () => {
  const capture = new RegExp(`^${context.CurrencyNumberParser.NUMBER_CAPTURE}`, "u");
  for (const [text, number] of [
    ["2.39 300 Cal", "2.39"],
    ["1,299 500 pcs", "1,299"],
    ["2,99 250 g", "2,99"],
    ["99.00 500 g", "99.00"],
    ["1 299 999", "1 299 999"],
    ["1,23,456.50", "1,23,456.50"],
    ["1 299,99", "1 299,99"]
  ]) {
    assert.equal(capture.exec(text)?.[1], number, text);
  }
});

test("a lone zero before three digits is a decimal, never a thousand", () => {
  assert.equal(parseLocaleNumber("0.125"), 0.125);
  assert.equal(parseLocaleNumber("0,125"), 0.125);
  assert.equal(parseLocaleNumber("-0.005"), -0.005);
  assert.equal(parseLocaleNumber("0,750", { allowThreeDecimals: true, threeDecimalComma: false }), 0.75);
  assert.equal(parseLocaleNumber("10.125"), 10125);
});
