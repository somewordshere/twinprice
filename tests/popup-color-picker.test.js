const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({});
vm.runInContext(
  fs.readFileSync(path.resolve(__dirname, "../src/popup/color-picker.js"), "utf8"),
  context,
  { filename: "src/popup/color-picker.js" }
);
const { hexToHsl, hslToHex } = context.CurrencyPopupColorPicker;

test("colors survive the trip to hue, saturation and lightness and back", () => {
  const levels = ["00", "16", "65", "80", "dc", "ff"];
  for (const r of levels) for (const g of levels) for (const b of levels) {
    const color = `#${r}${g}${b}`;
    assert.equal(hslToHex(hexToHsl(color)), color);
  }
  assert.equal(hslToHex({ h: 360, s: 100, l: 50 }), "#ff0000");
});

test("gray, black and white keep the hue the sliders were on", () => {
  const previous = { h: 210, s: 60, l: 40 };
  assert.equal(hexToHsl("#808080", previous).h, 210);
  assert.equal(hexToHsl("#000000", previous).s, 60);
  assert.equal(hexToHsl("#ffffff", previous).s, 60);
});
