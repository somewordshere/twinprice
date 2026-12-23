(function initializeConversionRegistry(global) {
  // Converting a price cuts its text node into pieces around the badge. Which pieces
  // came from one node is kept here, so restoring puts the text back in one node: cut
  // up, "$80-120" was "$80" and "-120", and converting it again missed the 120.
  const textPieces = new WeakMap();

  function trackPieces(nodes) {
    const text = {};
    for (const node of nodes) textPieces.set(node, text);
  }

  function joinPieces(node) {
    const text = textPieces.get(node);
    if (!text) return;
    const joins = (sibling) => sibling?.nodeType === 3 && textPieces.get(sibling) === text;
    while (joins(node.previousSibling)) {
      node.nodeValue = node.previousSibling.nodeValue + node.nodeValue;
      node.previousSibling.remove();
    }
    while (joins(node.nextSibling)) {
      node.nodeValue += node.nextSibling.nodeValue;
      node.nextSibling.remove();
    }
  }

  function create({
    restoreWrapper = restoreConvertedWrapper,
    updateWrapperPresentation = () => {}
  } = {}) {
    const wrappers = new Set();

    function add(wrapper) {
      if (wrapper) wrappers.add(wrapper);
      return wrapper;
    }

    function prune() {
      let hasConnectedWrapper = false;
      for (const wrapper of [...wrappers]) {
        if (wrapper?.isConnected) hasConnectedWrapper = true;
        else wrappers.delete(wrapper);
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
    }

    function restore(wrapper) {
      wrappers.delete(wrapper);
      if (wrapper?.isConnected) restoreWrapper(wrapper);
    }

    function updatePresentation(settings) {
      for (const wrapper of [...wrappers]) {
        if (!wrapper?.isConnected) {
          wrappers.delete(wrapper);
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
    const originalText = wrapper.querySelector?.(".ccp-original")?.textContent || "";
    const ownerDocument = wrapper.ownerDocument || global.document;
    const restored = ownerDocument.createTextNode(originalText);
    wrapper.replaceWith(restored);
    if (textPieces.has(wrapper)) {
      textPieces.set(restored, textPieces.get(wrapper));
      joinPieces(restored);
    }
  }

  global.CurrencyConversionRegistry = Object.freeze({ create, restoreConvertedWrapper, trackPieces });
})(globalThis);
