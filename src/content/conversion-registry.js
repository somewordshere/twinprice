(function initializeConversionRegistry(global) {
  const TEXT_NODE = 3;

  // Converting a price cuts its text around the badge. The website's own text node
  // stays on the page and keeps what stands before the first price; the wrappers and
  // the rest of the text follow it as nodes of ours. React, Vue, Angular and Svelte
  // hold on to that node: taken off the page, as it once was, their next price went
  // into a node nobody saw, and removing it threw an error inside the website's code.
  //
  // One cut text: { anchor, prefix, fullText, parts, values, end, linked, language }.
  const cutTexts = new WeakMap();

  function cutText(node, prefix, newParts) {
    const document = node.ownerDocument;
    const held = cutTexts.get(node);
    const fullText = node.nodeValue;
    const parts = [...newParts];
    if (held && isIntact(held)) {
      // A piece of a text cut before: a price whose rate has only now arrived. It
      // joins that cut, so the whole text still goes back in one piece.
      insertAfter(node, parts);
      node.nodeValue = prefix;
      if (node === held.anchor) held.prefix = prefix;
      held.parts.splice(held.parts.indexOf(node) + 1, 0, ...parts);
      held.values = held.parts.map(textValue);
      for (const part of parts) cutTexts.set(part, held);
      return held;
    }
    // An empty text node always ends the parts. When the website's node goes and this
    // one stays, the website removed its text; when both go, something swept the text
    // nodes (normalize(), a translator), and the price has to stay.
    const end = document.createTextNode("");
    parts.push(end);
    const cut = {
      anchor: node, prefix, fullText, parts, values: parts.map(textValue), end, linked: new Set(),
      language: pageLanguage(document)
    };
    insertAfter(node, parts);
    node.nodeValue = prefix;
    for (const part of [node, ...parts]) cutTexts.set(part, cut);
    return cut;
  }

  function insertAfter(node, nodes) {
    const fragment = node.ownerDocument.createDocumentFragment();
    fragment.append(...nodes);
    node.parentNode.insertBefore(fragment, node.nextSibling);
  }

  function textValue(node) {
    return node.nodeType === TEXT_NODE ? node.nodeValue : null;
  }

  function cutTextOf(node) {
    return cutTexts.get(node) || null;
  }

  // Cuts that belong to one price: "$4.5" and the "million" in the next element.
  function linkCutTexts(cuts) {
    for (const cut of cuts) {
      for (const other of cuts) if (other !== cut) cut.linked.add(other);
    }
  }

  // Every node still where it was put. An empty text node may be missing: normalize()
  // takes those, and nothing is lost with them.
  function isIntact({ anchor, prefix, parts, values }) {
    if (!anchor.parentNode || anchor.nodeValue !== prefix) return false;
    let node = anchor.nextSibling;
    for (let index = 0; index < parts.length; index += 1) {
      const part = parts[index];
      if (part !== node) {
        if (values[index] === "" && !part.parentNode) continue;
        return false;
      }
      if (textValue(part) !== values[index]) return false;
      node = node.nextSibling;
    }
    return true;
  }

  function forget(cut) {
    for (const node of [cut.anchor, ...cut.parts]) {
      if (cutTexts.get(node) === cut) cutTexts.delete(node);
    }
    for (const other of cut.linked) other.linked.delete(cut);
  }

  // Puts the text back as the website wrote it, in the website's own node.
  function restoreCutText(cut) {
    if (settleCutText(cut) === "dropped") return;
    if (cutTexts.get(cut.anchor) !== cut || !isIntact(cut)) {
      restoreInPlace(cut);
      return;
    }
    forget(cut);
    for (const part of cut.parts) part.remove();
    cut.anchor.nodeValue = cut.fullText;
  }

  // A translator or the website has changed the nodes around the prices since. Only
  // the prices go back, each where it stands, and pieces side by side become one node.
  function restoreInPlace(cut) {
    const own = new Set([cut.anchor, ...cut.parts]);
    // A piece that has been cut again since belongs to that cut.
    for (const node of own) if ((cutTexts.get(node) || cut) !== cut) own.delete(node);
    for (const wrapper of cut.parts.filter((part) => part.nodeType !== TEXT_NODE && part.parentNode)) {
      const restored = wrapper.ownerDocument.createTextNode(originalTextOf(wrapper));
      own.add(restored);
      wrapper.replaceWith(restored);
      joinPieces(restored, own, cut.anchor);
    }
    forget(cut);
  }

  function joinPieces(node, own, anchor) {
    const joins = (sibling) => sibling?.nodeType === TEXT_NODE && own.has(sibling);
    let first = node;
    while (joins(first.previousSibling)) first = first.previousSibling;
    const run = [first];
    while (joins(run[run.length - 1].nextSibling)) run.push(run[run.length - 1].nextSibling);
    const target = run.includes(anchor) ? anchor : node;
    target.nodeValue = run.map((piece) => piece.nodeValue).join("");
    for (const piece of run) if (piece !== target) piece.remove();
  }

  // The website wrote a new text into its node, or took the node away: what stands
  // after it says the old price.
  function dropCutText(cut) {
    forget(cut);
    for (const part of cut.parts) part.remove();
  }

  // What became of the website's own node. "dropped": the text is no longer the one
  // that was converted, and its prices are gone. "kept": a translator or normalize()
  // took the node, and the prices stay. "same": nothing the prices depend on changed.
  //
  // written: the website wrote into its node; removed: it took the node off its place.
  function settleCutText(cut, { written = false, removed = false } = {}) {
    const { anchor, prefix, fullText, parts, end } = cut;
    if (cutTexts.get(anchor) !== cut) return "same";
    const shown = parts.filter((part) => part.parentNode);
    // Taken off the page to be put back elsewhere, the node carries its whole text.
    const giveBackText = () => {
      if (anchor.nodeValue === prefix && !written) anchor.nodeValue = fullText;
    };
    if (!shown.some((part) => part.nodeType !== TEXT_NODE)) {
      forget(cut);
      if (!shown.length) {
        // morphdom and Idiomorph turn "Now 99 zł" into "Now " by finding those words
        // already there and removing all that follows. Their node stays, and the price goes.
        if (removed || !anchor.parentNode || !prefix.trim()) giveBackText();
      }
      else if (anchor.parentNode && anchor.parentNode === end.parentNode && anchor.nodeValue === prefix && !written) {
        // A script removed every element here. To it, the price was only text.
        for (const part of shown) part.remove();
        anchor.nodeValue = fullText;
      }
      return "dropped";
    }
    const together = anchor.parentNode === shown[0].parentNode;
    if (!together && (!end.parentNode || shown[0].previousSibling?.nodeName === "FONT")) {
      // From here on the website's node and the prices go separate ways.
      cutTexts.delete(anchor);
      for (const other of cut.linked) other.linked.delete(cut);
      return "kept";
    }
    if (!together || (removed && anchor.nextSibling !== shown[0])) {
      dropCutText(cut);
      giveBackText();
      return "dropped";
    }
    if (anchor.nodeValue === prefix && !written) return "same";
    if (isTranslated(cut)) {
      adoptTranslation(cut);
      return "same";
    }
    dropCutText(cut);
    return "dropped";
  }

  // The empty text that ends the parts stands where the website's own text ended. A script
  // that finds its text as "the last node" or "the one before the icon" writes here.
  function adoptEndText(cut) {
    const text = cut.end.nodeValue;
    const parent = cut.end.parentNode;
    if (!text || !parent) return false;
    if (cut.anchor.parentNode === parent) {
      dropCutText(cut);
      cut.anchor.nodeValue = text;
    } else {
      forget(cut);
      for (const part of cut.parts) if (part !== cut.end) part.remove();
    }
    return true;
  }

  // What the website puts right after its text goes after all of it.
  function moveBehindParts(cut) {
    const { anchor, parts, end } = cut;
    const first = parts.find((part) => part.parentNode);
    const parent = anchor.parentNode;
    if (!parent || first?.parentNode !== parent || end.parentNode !== parent) return;
    const between = [];
    for (let node = anchor.nextSibling; node && node !== first; node = node.nextSibling) between.push(node);
    // A translator's <font> takes the place of the text itself.
    if (anchor.nextSibling === first || between.some((node) => node.nodeName === "FONT" || node === end)) return;
    const after = end.nextSibling;
    for (const node of between) parent.insertBefore(node, after);
  }

  // Some translators write into the text nodes they find. They change the pieces after
  // the price too, which no website knows about, or keep the space before it. That space
  // alone says nothing: "Od 5,00 zł" becomes "Wyprzedane " (sold out) in a shop whose
  // template ends in one, so the page has to be marked as translated too.
  function isTranslated(cut) {
    const { anchor, prefix, parts, values } = cut;
    if (parts.some((part, index) => values[index]?.trim() && textValue(part) !== values[index])) return true;
    const space = /\s*$/.exec(prefix)[0];
    return Boolean(prefix.trim() && anchor.nodeValue.trim()) &&
      anchor.nodeValue.endsWith(space) && !/\p{N}/u.test(anchor.nodeValue) && isTranslatedPage(cut);
  }

  // Google marks <html> with a class and Microsoft the elements it changed. Firefox
  // writes the new language into <html lang>.
  function isTranslatedPage({ anchor, language }) {
    const root = anchor.ownerDocument?.documentElement;
    return /(?:^|\s)translated-(?:ltr|rtl)(?:\s|$)/.test(root?.className || "") ||
      Boolean(anchor.parentElement?.closest?.("[_msttexthash], [_mstmutation]")) ||
      pageLanguage(anchor.ownerDocument) !== language;
  }

  function pageLanguage(document) {
    return document?.documentElement?.lang || "";
  }

  // Restoring then leaves the translated text around the website's own prices.
  function adoptTranslation(cut) {
    cut.prefix = cut.anchor.nodeValue;
    cut.values = cut.parts.map(textValue);
    cut.fullText = cut.prefix + cut.parts
      .map((part) => (part.nodeType === TEXT_NODE ? part.nodeValue : originalTextOf(part)))
      .join("");
  }

  function originalTextOf(wrapper) {
    return wrapper.querySelector?.(".ccp-original")?.textContent || "";
  }

  function create({
    restoreWrapper = restoreConvertedWrapper,
    releaseWrapper = () => {},
    updateWrapperPresentation = () => {}
  } = {}) {
    const wrappers = new Set();
    // Prices in a part of the page the website put aside and may show again, such as a
    // cached view. They are restored with the rest; weakly held, since most never return.
    let setAside = new Set();
    let setAsideLimit = 1000;

    function add(wrapper) {
      if (wrapper) wrappers.add(wrapper);
      return wrapper;
    }

    function has(wrapper) {
      return wrappers.has(wrapper);
    }

    function all() {
      return [...wrappers];
    }

    function drop(wrapper) {
      wrappers.delete(wrapper);
      if (!wrapper?.parentNode) {
        // The website took only the badge. What it hides must not stay hidden.
        if (wrapper) releaseWrapper(wrapper);
        return;
      }
      setAside.add(new WeakRef(wrapper));
      if (setAside.size < setAsideLimit) return;
      setAside = new Set([...setAside].filter((reference) => reference.deref()));
      setAsideLimit = Math.max(1000, setAside.size * 2);
    }

    function prune() {
      let hasConnectedWrapper = false;
      for (const wrapper of [...wrappers]) {
        if (wrapper?.isConnected) hasConnectedWrapper = true;
        else drop(wrapper);
      }
      return hasConnectedWrapper;
    }

    function hasAny() {
      return prune();
    }

    function restoreAll() {
      for (const wrapper of [...wrappers]) {
        restore(wrapper);
      }
      const away = setAside;
      setAside = new Set();
      for (const reference of away) {
        const wrapper = reference.deref();
        if (wrapper?.parentNode) restoreWrapper(wrapper);
      }
    }

    function restore(wrapper) {
      wrappers.delete(wrapper);
      if (wrapper?.isConnected || wrapper?.parentNode) restoreWrapper(wrapper);
      else if (wrapper) releaseWrapper(wrapper);
    }

    function updatePresentation(settings) {
      for (const wrapper of [...wrappers]) {
        if (!wrapper?.isConnected) {
          drop(wrapper);
          continue;
        }
        updateWrapperPresentation(wrapper, settings);
      }
    }

    function size() {
      prune();
      return wrappers.size;
    }

    function count(matches) {
      prune();
      return [...wrappers].filter(matches).length;
    }

    return Object.freeze({
      add,
      has,
      all,
      prune,
      hasAny,
      restoreAll,
      restore,
      updatePresentation,
      size,
      count
    });
  }

  function restoreConvertedWrapper(wrapper) {
    if (wrapper.dataset?.ccpAppended === "true") {
      // A badge appended to a split price holds none of the site's nodes; the
      // converter unhides them (it hid them in place) before this runs.
      wrapper.remove();
      return;
    }
    const cut = cutTexts.get(wrapper);
    if (cut) restoreCutText(cut);
    else unwrapCopy(wrapper);
  }

  // A wrapper that is not from a cut here: a copy the website made of a converted
  // price, or one left by the extension from before an update. The text joins the text
  // node before it, so a text that was cut reads as one again.
  function unwrapCopy(wrapper) {
    const text = originalTextOf(wrapper);
    const before = wrapper.previousSibling?.nodeType === TEXT_NODE ? wrapper.previousSibling : null;
    const after = wrapper.nextSibling?.nodeType === TEXT_NODE ? wrapper.nextSibling : null;
    const target = before || (wrapper.ownerDocument || global.document).createTextNode("");
    target.nodeValue += text + (after?.nodeValue || "");
    // Emptied, not removed: the website may hold on to it.
    if (after) after.nodeValue = "";
    if (before) wrapper.remove();
    else wrapper.replaceWith(target);
  }

  global.CurrencyConversionRegistry = Object.freeze({
    create,
    restoreConvertedWrapper,
    cutText,
    cutTextOf,
    linkCutTexts,
    settleCutText,
    adoptEndText,
    moveBehindParts,
    restoreCutText,
    adoptTranslation
  });
})(globalThis);
