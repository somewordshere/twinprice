(function initializeMutationRootScheduler(global) {
  const TEXT_NODE = 3;
  const ELEMENT_NODE = 1;
  const DOCUMENT_FRAGMENT_NODE = 11;
  // How long after the last look undefined web components are looked at again. Many
  // websites never define some of their element names, so the looks become rare and end.
  const DEFINITION_CHECKS_MS = [500, 1000, 2000, 4000, 8000, 15000, 30000, 60000];
  const MAX_UNDEFINED_ELEMENTS = 2000;
  // Scroll effects write "style" and "class" on every frame, often around the whole page.
  const ATTRIBUTE_READ_EVERY_MS = 1000;
  // Menus and tabs show their prices in a few quick steps.
  const ATTRIBUTE_READS_AT_ONCE = 3;

  function create({
    windowRef = global.window || global,
    MutationObserverCtor = global.MutationObserver,
    rootProvider = () => global.document?.body || null,
    onFlush,
    onBeforeMutations = null,
    onError = () => {},
    shouldIgnore = () => false,
    maxPendingRoots = 100,
    maxShadowHosts = 10000,
    idleTimeout = 750,
    fallbackDelay = 150
  } = {}) {
    const pendingRoots = new Set();
    let observer = null;
    let observedRoots = new WeakSet();
    let scheduledHandle = null;
    let scheduledWithIdleCallback = false;
    let active = false;
    let startedRoot = null;
    let flushing = false;
    let lifecycle = 0;
    // Elements whose component has not loaded yet. Defining one changes nothing an
    // observer reports, and gives it a shadow root nobody watches.
    let undefinedElements = new Set();
    let definitionTimer = null;
    let definitionChecks = 0;
    // Element → when a change of its "style" or "class" was last followed by a read.
    let restyledAt = new WeakMap();
    // Element → how many of its changes since then were read at once.
    let readsAtOnce = new WeakMap();
    const restyledAgain = new Set();
    let restyledTimer = null;

    // Starting again on the root already watched does nothing. Another root takes over:
    // Turbo and htmx replace the whole <body>, and the old one never changes again.
    function start(root = rootProvider()) {
      if (!root || typeof MutationObserverCtor !== "function") return false;
      if (active && root === startedRoot) return false;
      if (active) stop();
      active = true;
      startedRoot = root;
      lifecycle += 1;
      flushing = false;
      observedRoots = new WeakSet();
      observer = new MutationObserverCtor(handleMutations);
      observeMutationRoot(root);
      observeOpenShadowRoots(root);
      return true;
    }

    function stop() {
      active = false;
      startedRoot = null;
      lifecycle += 1;
      flushing = false;
      observer?.disconnect();
      observer = null;
      cancelScheduledFlush();
      pendingRoots.clear();
      observedRoots = new WeakSet();
      restyledAt = new WeakMap();
      readsAtOnce = new WeakMap();
      restyledAgain.clear();
      if (restyledTimer !== null) windowRef.clearTimeout(restyledTimer);
      restyledTimer = null;
      undefinedElements = new Set();
      if (definitionTimer !== null) windowRef.clearTimeout(definitionTimer);
      definitionTimer = null;
    }

    function handleMutations(mutations) {
      if (!active) return;
      onBeforeMutations?.(mutations, controller);
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && isRestyledAgain(mutation)) continue;
        if (mutation.type === "characterData" || mutation.type === "attributes") {
          queue(mutation.target);
          continue;
        }
        for (const node of mutation.addedNodes || []) {
          observeOpenShadowRoots(node);
          queue(node);
        }
      }
    }

    // The first three changes are read at once, and the ones that follow within a second
    // together at its end. An element that goes on changing is then read once a second.
    function isRestyledAgain({ target, attributeName }) {
      if (attributeName !== "style" && attributeName !== "class") return false;
      if (restyledAgain.has(target)) return true;
      const now = Date.now();
      if (now - (restyledAt.get(target) ?? -Infinity) >= ATTRIBUTE_READ_EVERY_MS) {
        restyledAt.set(target, now);
        readsAtOnce.set(target, 1);
        return false;
      }
      const reads = readsAtOnce.get(target);
      if (reads < ATTRIBUTE_READS_AT_ONCE) {
        readsAtOnce.set(target, reads + 1);
        return false;
      }
      restyledAgain.add(target);
      if (restyledTimer === null) restyledTimer = windowRef.setTimeout(readRestyled, ATTRIBUTE_READ_EVERY_MS);
      return true;
    }

    function readRestyled() {
      restyledTimer = null;
      const targets = [...restyledAgain];
      restyledAgain.clear();
      for (const target of targets) {
        restyledAt.set(target, Date.now());
        readsAtOnce.set(target, ATTRIBUTE_READS_AT_ONCE);
        if (target.isConnected !== false) queue(target);
      }
    }

    function queue(node) {
      if (!active) return;
      const root = normalizePendingRoot(node);
      if (!root || shouldIgnore(root)) return;
      const fallbackRoot = rootProvider();
      if (fallbackRoot && pendingRoots.has(fallbackRoot)) return;

      for (const existing of [...pendingRoots]) {
        if (existing === root || contains(existing, root)) return;
        if (contains(root, existing)) pendingRoots.delete(existing);
      }

      pendingRoots.add(root);
      if (pendingRoots.size > maxPendingRoots) gatherPendingRoots(fallbackRoot);
      if (pendingRoots.size) scheduleFlush();
    }

    // Too many places at once: the parts of the page they share take their place, and
    // the whole page only when they share nothing smaller. A pass over the whole page of a
    // long list ended before it reached the new products at its end.
    function gatherPendingRoots(fallbackRoot) {
      let roots = new Set(pendingRoots);
      for (let level = 0; level < 8 && roots.size > maxPendingRoots / 2; level += 1) {
        const parents = new Set([...roots].map((root) => root.parentElement || root.parentNode?.host || root.host || root));
        roots = new Set([...parents].filter((root) => !hasAncestorIn(root, parents)));
        if (fallbackRoot && roots.has(fallbackRoot)) break;
      }
      pendingRoots.clear();
      if (roots.size > maxPendingRoots / 2 || (fallbackRoot && roots.has(fallbackRoot))) {
        if (fallbackRoot && !shouldIgnore(fallbackRoot)) pendingRoots.add(fallbackRoot);
        return;
      }
      for (const root of roots) if (!shouldIgnore(root)) pendingRoots.add(root);
    }

    function scheduleFlush() {
      if (!active || flushing || scheduledHandle !== null || !pendingRoots.size) return;
      const scheduledLifecycle = lifecycle;
      const run = () => {
        scheduledHandle = null;
        if (!active || scheduledLifecycle !== lifecycle) return;
        flushNow().catch(onError);
      };
      if (typeof windowRef.requestIdleCallback === "function") {
        scheduledWithIdleCallback = true;
        scheduledHandle = windowRef.requestIdleCallback(run, { timeout: idleTimeout });
      } else {
        scheduledWithIdleCallback = false;
        scheduledHandle = windowRef.setTimeout(run, fallbackDelay);
      }
    }

    async function flushNow() {
      cancelScheduledFlush();
      if (!active || flushing || !pendingRoots.size) return;
      const flushLifecycle = lifecycle;
      const roots = [...pendingRoots];
      pendingRoots.clear();
      flushing = true;
      try {
        await onFlush?.(roots);
      } finally {
        if (flushLifecycle !== lifecycle) return;
        flushing = false;
        if (active && pendingRoots.size) scheduleFlush();
      }
    }

    function cancelScheduledFlush() {
      if (scheduledHandle === null) return;
      if (scheduledWithIdleCallback && typeof windowRef.cancelIdleCallback === "function") {
        windowRef.cancelIdleCallback(scheduledHandle);
      } else {
        windowRef.clearTimeout(scheduledHandle);
      }
      scheduledHandle = null;
    }

    function observeMutationRoot(root) {
      if (!observer || !root || observedRoots.has(root)) return;
      observedRoots.add(root);
      observer.observe(root, {
        childList: true, characterData: true, subtree: true,
        attributes: true,
        attributeFilter: ["hidden", "inert", "aria-hidden", "class", "style", "open"]
      });
    }

    function observeOpenShadowRoots(root) {
      if (!observer || !root) return;
      const stack = [];
      if (root.nodeType === ELEMENT_NODE) stack.push(root);
      else pushChildren(root, stack);
      let inspected = 0;

      while (stack.length && inspected < maxShadowHosts) {
        const element = stack.pop();
        inspected += 1;
        // Our own elements hold nothing of the website's.
        if (isOwnName(element.localName)) continue;
        if (element.shadowRoot) {
          observeMutationRoot(element.shadowRoot);
          pushChildren(element.shadowRoot, stack);
        } else if (isUndefined(element)) awaitDefinition(element);
        pushChildren(element, stack);
      }
    }

    function awaitDefinition(element) {
      if (undefinedElements.size >= MAX_UNDEFINED_ELEMENTS || typeof WeakRef !== "function") return;
      undefinedElements.add(new WeakRef(element));
      definitionChecks = 0;
      if (definitionTimer === null) scheduleDefinitionCheck();
    }

    function scheduleDefinitionCheck() {
      if (definitionChecks >= DEFINITION_CHECKS_MS.length) {
        undefinedElements.clear();
        return;
      }
      definitionTimer = windowRef.setTimeout(checkDefinitions, DEFINITION_CHECKS_MS[definitionChecks]);
      definitionChecks += 1;
    }

    function checkDefinitions() {
      definitionTimer = null;
      if (!active) return;
      const defined = [];
      for (const reference of undefinedElements) {
        const element = reference.deref();
        if (element?.isConnected && isUndefined(element)) continue;
        undefinedElements.delete(reference);
        if (element?.isConnected) defined.push(element);
      }
      for (const element of defined) {
        observeOpenShadowRoots(element);
        queue(element);
      }
      if (undefinedElements.size && definitionTimer === null) scheduleDefinitionCheck();
    }

    function clearPending() {
      cancelScheduledFlush();
      pendingRoots.clear();
    }

    // The extension writes into the page it watches. Handling what the website did
    // before such a write, and dropping the records the write itself left, means every
    // change handled is one the website made.
    function deliverRecords() {
      const records = observer?.takeRecords?.() || [];
      if (records.length) handleMutations(records);
    }

    function discardRecords() {
      observer?.takeRecords?.();
    }

    function isActive() {
      return active;
    }

    function isBusy() {
      return flushing || pendingRoots.size > 0;
    }

    const controller = Object.freeze({
      start,
      stop,
      queue,
      observeRoot: observeMutationRoot,
      flushNow,
      clearPending,
      deliverRecords,
      discardRecords,
      isActive,
      isBusy
    });
    return controller;
  }

  function normalizePendingRoot(node) {
    if (!node) return null;
    // A text directly in a shadow root has no parent element.
    if (node.nodeType === TEXT_NODE) return node.parentElement || node.parentNode || null;
    return node.nodeType === ELEMENT_NODE || node.nodeType === DOCUMENT_FRAGMENT_NODE
      ? node
      : null;
  }

  function isOwnName(name) {
    return typeof name === "string" && name.startsWith("ccp-");
  }

  function isUndefined(element) {
    return Boolean(element.localName?.includes?.("-")) && element.matches?.(":defined") === false;
  }

  function hasAncestorIn(node, set) {
    for (let parent = node.parentNode || node.host; parent; parent = parent.parentNode || parent.host) {
      if (set.has(parent)) return true;
    }
    return false;
  }

  function contains(container, candidate) {
    return Boolean(container?.contains?.(candidate));
  }

  function pushChildren(root, stack) {
    let children = root?.children;
    // In a form, a field named "children" stands in its place.
    if (children?.nodeType) children = [...root.childNodes].filter((node) => node.nodeType === ELEMENT_NODE);
    if (!children) return;
    for (let index = 0; index < children.length; index += 1) stack.push(children[index]);
  }

  global.CurrencyMutationRootScheduler = Object.freeze({ create });
})(globalThis);
