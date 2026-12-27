const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const context = vm.createContext({ WeakRef });
vm.runInContext(
  fs.readFileSync(path.join(root, "src/content/conversion-registry.js"), "utf8"),
  context
);

const { create } = context.CurrencyConversionRegistry;

test("prunes every detached conversion even when a connected entry appears first", () => {
  const registry = create();
  const connected = { isConnected: true };
  const detachedOne = { isConnected: false };
  const detachedTwo = { isConnected: false };
  registry.add(connected);
  registry.add(detachedOne);
  registry.add(detachedTwo);

  assert.equal(registry.hasAny(), true);
  assert.equal(registry.size(), 1);
});

test("restores every connected conversion and clears the registry", () => {
  const restored = [];
  const registry = create({ restoreWrapper: (wrapper) => restored.push(wrapper.id) });
  registry.add({ id: "first", isConnected: true });
  registry.add({ id: "detached", isConnected: false });
  registry.add({ id: "second", isConnected: true });

  registry.restoreAll();

  assert.deepEqual(restored, ["first", "second"]);
  assert.equal(registry.size(), 0);
  assert.equal(registry.hasAny(), false);
});

test("default restoration removes appended badges and replaces inline wrappers with original text", () => {
  const replacement = { value: null };
  const appended = {
    isConnected: true,
    dataset: { ccpAppended: "true" },
    remove() {
      this.removed = true;
    }
  };
  const inline = {
    isConnected: true,
    dataset: {},
    ownerDocument: {
      createTextNode(value) {
        return { nodeValue: value };
      }
    },
    querySelector() {
      return { textContent: "$10.00" };
    },
    replaceWith(node) {
      replacement.value = node;
    }
  };
  const registry = create();
  registry.add(appended);
  registry.add(inline);

  registry.restoreAll();

  assert.equal(appended.removed, true);
  assert.deepEqual(replacement.value, { nodeValue: "$10.00" });
  assert.equal(registry.size(), 0);
});

test("restoring an appended badge removes only the badge, never moving site nodes", () => {
  const moved = [];
  const appended = {
    isConnected: true,
    dataset: { ccpAppended: "true" },
    querySelector() {
      throw new Error("an appended badge holds none of the site's nodes to look for");
    },
    before(...nodes) {
      moved.push(...nodes);
    },
    remove() {
      this.removed = true;
    }
  };
  const registry = create();
  registry.add(appended);

  registry.restoreAll();

  assert.deepEqual(moved, [], "no site node is moved when a split-price badge goes");
  assert.equal(appended.removed, true);
  assert.equal(registry.size(), 0);
});

test("a custom restore runs for each connected conversion", () => {
  const restored = [];
  const registry = create({ restoreWrapper: (wrapper) => restored.push(wrapper.id) });
  registry.add({ id: "a", isConnected: true });
  registry.add({ id: "b", isConnected: false });

  registry.restoreAll();

  assert.deepEqual(restored, ["a"]);
  assert.equal(registry.size(), 0);
});

test("updates presentation in place for connected conversions only", () => {
  const updated = [];
  const registry = create({
    updateWrapperPresentation: (wrapper, settings) => updated.push([wrapper.id, settings.displayMode])
  });
  const connected = { id: "connected", isConnected: true };
  registry.add(connected);
  registry.add({ id: "detached", isConnected: false });

  registry.updatePresentation({ displayMode: "replace" });

  assert.deepEqual(updated, [["connected", "replace"]]);
  assert.equal(registry.size(), 1);
  assert.equal(registry.hasAny(), true);
});

// Just enough of a page to cut a text in: a parent, its children and their siblings.
function createPage(...texts) {
  const children = [];
  const siblings = { children };
  const ownerDocument = {
    createTextNode: (value) => createText(value),
    createDocumentFragment() {
      const nodes = [];
      return { nodes, append: (...added) => nodes.push(...added) };
    }
  };
  siblings.insertBefore = (fragment, before) => {
    const index = before ? children.indexOf(before) : children.length;
    children.splice(index, 0, ...fragment.nodes);
    for (const node of fragment.nodes) node.parentNode = siblings;
  };
  function createNode(fields) {
    return Object.defineProperties({
      ownerDocument,
      parentNode: null,
      remove() {
        if (this.parentNode) children.splice(children.indexOf(this), 1);
        this.parentNode = null;
      },
      replaceWith(node) {
        children.splice(children.indexOf(this), 1, node);
        node.parentNode = siblings;
        this.parentNode = null;
      },
      ...fields
    }, {
      isConnected: { configurable: true, get() { return Boolean(this.parentNode); } },
      previousSibling: { get() { return children[children.indexOf(this) - 1] || null; } },
      nextSibling: { get() { return children[children.indexOf(this) + 1] || null; } }
    });
  }
  const createText = (nodeValue) => createNode({ nodeType: 3, nodeName: "#text", nodeValue });
  const createPrice = (raw) => createNode({
    nodeType: 1, nodeName: "CCP-CONVERSION", dataset: {}, querySelector: () => ({ textContent: raw })
  });
  const nodes = texts.map((value) => {
    const node = createText(value);
    node.parentNode = siblings;
    children.push(node);
    return node;
  });
  const shown = () => children.map((node) => (node.nodeType === 3 ? node.nodeValue : `[${node.querySelector().textContent}]`));
  return { nodes, children, createText, createPrice, shown };
}

const { cutText, cutTextOf, settleCutText } = context.CurrencyConversionRegistry;

test("a cut text goes back whole, in the website's own node, and never joins its neighbours", () => {
  const page = createPage("Site: ", "Loft $80-120", " a night");
  const own = page.nodes[1];
  const [low, high] = [page.createPrice("$80"), page.createPrice("-120")];
  cutText(own, "Loft ", [low, page.createText(""), high]);
  assert.deepEqual(page.shown(), ["Site: ", "Loft ", "[$80]", "", "[-120]", "", " a night"]);
  assert.equal(page.children[1], own, "the website's node never leaves the page");

  const registry = create();
  registry.add(low);
  registry.add(high);
  registry.restoreAll();
  assert.deepEqual(page.shown(), ["Site: ", "Loft $80-120", " a night"]);
  assert.equal(page.children[1], own);
  assert.equal(cutTextOf(own), null);
});

test("a price found later in the rest of a text joins the first cut", () => {
  const page = createPage("$10 or £5 each");
  const own = page.nodes[0];
  const dollar = page.createPrice("$10");
  const rest = page.createText(" or £5 each");
  const cut = cutText(own, "", [dollar, rest]);
  const pound = page.createPrice("£5");
  assert.equal(cutText(rest, " or ", [pound, page.createText(" each")]), cut);
  assert.deepEqual(page.shown(), ["", "[$10]", " or ", "[£5]", " each", ""]);
  const registry = create();
  registry.add(dollar);
  registry.restoreAll();
  assert.deepEqual(page.shown(), ["$10 or £5 each"]);
  assert.equal(page.children[0], own);
});

test("a new text from the website takes the old prices away, and the same text leaves them", () => {
  const page = createPage("Now $10 only");
  const own = page.nodes[0];
  const cut = cutText(own, "Now ", [page.createPrice("$10"), page.createText(" only")]);
  assert.equal(settleCutText(cut), "same");
  own.nodeValue = "Now $12 only";
  assert.equal(settleCutText(cut, { written: true }), "dropped");
  assert.deepEqual(page.shown(), ["Now $12 only"]);
});

test("a node the website takes away leaves with its whole text", () => {
  const page = createPage("Now $10 only", " tail");
  const own = page.nodes[0];
  const cut = cutText(own, "Now ", [page.createPrice("$10"), page.createText(" only")]);
  own.remove();
  assert.equal(settleCutText(cut, { removed: true }), "dropped");
  assert.deepEqual(page.shown(), [" tail"]);
  assert.equal(own.nodeValue, "Now $10 only");
});

test("a page updater that keeps the words before a price and removes the rest takes the price away", () => {
  // Taken off its place meanwhile and put back, the text is still the website's own.
  for (const [change, left] of [[{}, "Now "], [{ removed: true }, "Now 99 zł"]]) {
    const page = createPage("Now 99 zł");
    const cut = cutText(page.nodes[0], "Now ", [page.createPrice("99 zł")]);
    for (const part of cut.parts) part.remove();
    assert.equal(settleCutText(cut, change), "dropped");
    assert.deepEqual(page.shown(), [left]);
  }
});

test("a price stays when normalize() clears the empty text nodes around it", () => {
  const page = createPage("$10");
  const price = page.createPrice("$10");
  const cut = cutText(page.nodes[0], "", [price]);
  for (const node of [...page.children]) if (node.nodeValue === "") node.remove();
  assert.equal(settleCutText(cut, { removed: true }), "kept");
  assert.deepEqual(page.shown(), ["[$10]"]);
  const registry = create();
  registry.add(price);
  registry.restoreAll();
  assert.deepEqual(page.shown(), ["$10"]);
});

test("a translated text keeps its prices, and restoring keeps the translation", () => {
  const page = createPage("Costs $10 today");
  const own = page.nodes[0];
  const price = page.createPrice("$10");
  const rest = page.createText(" today");
  const cut = cutText(own, "Costs ", [price, rest]);
  own.nodeValue = "Kostet ";
  rest.nodeValue = " heute";
  assert.equal(settleCutText(cut, { written: true }), "same");
  const registry = create();
  registry.add(price);
  registry.restoreAll();
  assert.deepEqual(page.shown(), ["Kostet $10 heute"]);
  assert.equal(page.children[0], own);
});

// A shop whose template ends in a space writes one text for another: "Od 5,00 zł
// dzisiaj" becomes "Wyprzedane " (sold out). The old price stayed beside it.
test("words a website writes over its price take the price away", () => {
  for (const [prefix, whole] of [["Od ", "Wyprzedane "], ["Od ", "Od "], ["Razem: ", "Razem: "]]) {
    const page = createPage(`${prefix}5,00 zł dzisiaj`);
    const cut = cutText(page.nodes[0], prefix, [page.createPrice("5,00 zł"), page.createText(" dzisiaj")]);
    page.nodes[0].nodeValue = whole;
    assert.equal(settleCutText(cut, { written: true }), "dropped", whole);
    assert.deepEqual(page.shown(), [whole]);
  }
});

test("a translator that writes only the words before a price keeps it", () => {
  for (const mark of [
    (root) => { root.className = "translated-ltr"; },
    (root) => { root.lang = "de"; }
  ]) {
    const page = createPage("Costs $10");
    const root = { className: "", lang: "en" };
    const own = page.nodes[0];
    own.ownerDocument.documentElement = root;
    const cut = cutText(own, "Costs ", [page.createPrice("$10")]);
    mark(root);
    own.nodeValue = "Kostet ";
    assert.equal(settleCutText(cut, { written: true }), "same");
    assert.deepEqual(page.shown(), ["Kostet ", "[$10]", ""]);
  }
});

test("a price in a part of the page put aside is restored with the rest", () => {
  const page = createPage("$10");
  const price = page.createPrice("$10");
  cutText(page.nodes[0], "", [price]);
  Object.defineProperty(price, "isConnected", { value: false });
  const registry = create();
  registry.add(price);
  assert.equal(registry.size(), 0, "it no longer counts");
  registry.restoreAll();
  assert.deepEqual(page.shown(), ["$10"]);
});

test("a copied price gives its text back to the text around it", () => {
  const page = createPage("Now ", " only");
  const copy = page.createPrice("$10");
  page.children[0].parentNode.insertBefore({ nodes: [copy] }, page.nodes[1]);
  context.CurrencyConversionRegistry.restoreConvertedWrapper(copy);
  assert.deepEqual(page.shown(), ["Now $10 only", ""]);
});
