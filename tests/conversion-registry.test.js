const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const context = vm.createContext({});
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

test("restoring joins the pieces of one text node again, and never the site's own neighbours", () => {
  // Just enough of a parent and its children for replaceWith, remove and siblings.
  const children = [];
  const at = (node, step) => children[children.indexOf(node) + step] || null;
  const inParent = (node) => Object.defineProperties(node, {
    previousSibling: { get: () => at(node, -1) },
    nextSibling: { get: () => at(node, 1) }
  });
  const text = (nodeValue) => inParent({
    nodeType: 3,
    nodeValue,
    remove() { children.splice(children.indexOf(this), 1); }
  });
  const wrapper = (raw) => inParent({
    nodeType: 1,
    isConnected: true,
    dataset: {},
    ownerDocument: { createTextNode: text },
    querySelector: () => ({ textContent: raw }),
    replaceWith(node) { children.splice(children.indexOf(this), 1, node); }
  });
  const pieces = [text("Loft "), wrapper("$80"), text(""), wrapper("-120"), text("")];
  children.push(text("Site: "), ...pieces, text(" a night"));
  context.CurrencyConversionRegistry.trackPieces(pieces);
  const registry = create();
  registry.add(pieces[1]);
  registry.add(pieces[3]);

  assert.equal(registry.count(() => true), 2);
  registry.restoreAll();

  assert.deepEqual(children.map((node) => node.nodeValue), ["Site: ", "Loft $80-120", " a night"]);
});
