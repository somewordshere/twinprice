// The color picker inside the popup. A browser's own picker for <input type="color">
// is a system window in Firefox on Windows: opening it takes focus from the popup,
// the popup closes, and the picked color has nowhere to go. This one never leaves
// the popup. It writes to the color input it was opened from and dispatches the same
// input and change events, so previews and saving work as if the input had changed.
(function exposePopupColorPicker(root) {
  "use strict";

  const SWATCHES = Object.freeze([
    "#000000", "#4b5563", "#ffffff", "#b91c1c", "#c2410c", "#facc15",
    "#166534", "#dcfce7", "#0f766e", "#1d4ed8", "#dbeafe", "#7e22ce"
  ]);

  function create({ panel, swatchRow, sliders, inputs, titleFor }) {
    let active = null;
    // Kept apart from the color itself: gray has no hue and black no saturation,
    // so reading them back from the color would make the sliders jump.
    let hsl = { h: 0, s: 0, l: 0 };

    for (const color of SWATCHES) {
      const swatch = document.createElement("button");
      swatch.type = "button";
      swatch.className = "color-swatch";
      swatch.dataset.color = color;
      swatch.style.backgroundColor = color;
      swatch.setAttribute("aria-label", color.toUpperCase());
      swatch.title = color.toUpperCase();
      swatch.addEventListener("click", () => {
        hsl = hexToHsl(color, hsl);
        write(color);
        active?.dispatchEvent(new Event("change", { bubbles: true }));
      });
      swatchRow.append(swatch);
    }

    for (const [part, slider] of Object.entries(sliders)) {
      slider.addEventListener("input", () => {
        hsl = { ...hsl, [part]: Number(slider.value) };
        write(hslToHex(hsl));
      });
      slider.addEventListener("change", () => {
        active?.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }

    for (const input of inputs) {
      input.setAttribute("aria-expanded", "false");
      input.setAttribute("aria-controls", panel.id);
      // Enter and Space arrive as a click too.
      input.addEventListener("click", (event) => {
        event.preventDefault();
        if (active === input) close();
        else open(input);
      });
      input.addEventListener("keydown", closeOnEscape);
    }
    panel.addEventListener("keydown", closeOnEscape);

    function open(input) {
      active = input;
      for (const candidate of inputs) {
        candidate.setAttribute("aria-expanded", String(candidate === input));
      }
      panel.setAttribute("aria-label", titleFor(input));
      panel.hidden = false;
      hsl = hexToHsl(input.value, hsl);
      render();
      panel.scrollIntoView({ block: "nearest" });
    }

    function close() {
      if (!active) return;
      const input = active;
      const hadFocus = panel.contains(document.activeElement);
      active = null;
      input.setAttribute("aria-expanded", "false");
      panel.hidden = true;
      if (hadFocus) input.focus();
    }

    function closeOnEscape(event) {
      if (event.key !== "Escape" || !active) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }

    function write(color) {
      if (!active) return;
      active.value = color;
      render();
      active.dispatchEvent(new Event("input", { bubbles: true }));
    }

    // Follows a color set elsewhere: typed as hex, reset, or loaded from settings.
    function sync() {
      if (!active) return;
      if (active.disabled) {
        close();
        return;
      }
      panel.setAttribute("aria-label", titleFor(active));
      if (hslToHex(hsl) !== active.value) hsl = hexToHsl(active.value, hsl);
      render();
    }

    function render() {
      for (const [part, slider] of Object.entries(sliders)) {
        slider.value = String(Math.round(hsl[part]));
        panel.style.setProperty(`--picker-${part}`, part === "h" ? hsl.h : `${hsl[part]}%`);
      }
      for (const swatch of swatchRow.children) {
        swatch.setAttribute("aria-pressed", String(swatch.dataset.color === active?.value));
      }
    }

    return Object.freeze({ close, sync });
  }

  function hexToHsl(hex, previous = { h: 0, s: 0, l: 0 }) {
    const [r, g, b] = hex.slice(1).match(/.{2}/g).map((part) => parseInt(part, 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const range = max - min;
    const l = (max + min) / 2;
    if (range === 0) {
      return { h: previous.h, s: l === 0 || l === 1 ? previous.s : 0, l: l * 100 };
    }
    const s = range / (1 - Math.abs(2 * l - 1));
    const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
    return { h: sector * 60, s: s * 100, l: l * 100 };
  }

  function hslToHex({ h, s, l }) {
    const light = l / 100;
    const reach = (s / 100) * Math.min(light, 1 - light);
    const channel = (offset) => {
      const k = (offset + h / 30) % 12;
      const value = light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(value * 255).toString(16).padStart(2, "0");
    };
    return `#${channel(0)}${channel(8)}${channel(4)}`;
  }

  root.CurrencyPopupColorPicker = Object.freeze({ create, hexToHsl, hslToHex });
})(globalThis);
