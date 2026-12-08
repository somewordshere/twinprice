const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const workerUrl = pathToFileURL(path.resolve(__dirname, "../website/worker.js")).href;
const FEEDBACK = Object.freeze({ reason: "convert-every-time", browser: "firefox", language: "de" });

function request({ method = "POST", origin = "https://twinprice.com", body = FEEDBACK, ip = "203.0.113.9" } = {}) {
  const headers = { "Content-Type": "application/json", "CF-Connecting-IP": ip };
  if (origin) headers.Origin = origin;
  return new Request("https://twinprice.com/api/feedback", {
    method,
    headers,
    body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined
  });
}

// A stand-in for the GitHub API that records every call.
function fakeGitHub({ issues = [], fail = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const call = { url: String(url), method: init.method || "GET", headers: init.headers, body: init.body && JSON.parse(init.body) };
    calls.push(call);
    if (fail) return new Response("{}", { status: 500 });
    if (call.url.includes("/search/issues")) return Response.json({ items: issues });
    return Response.json({ number: 11 }, { status: 201 });
  };
  return { calls, fetchImpl };
}

function env(overrides = {}) {
  return { GITHUB_TOKEN: "test-token", GITHUB_REPO: "somewordshere/twinprice", ...overrides };
}

test("a first goodbye reason opens one labelled issue for that reason with only the three fields", async () => {
  const { handleFeedback } = await import(workerUrl);
  const github = fakeGitHub();
  const response = await handleFeedback(request(), env(), github.fetchImpl);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null, "same-origin only, no CORS");

  const [search, create] = github.calls;
  assert.equal(github.calls.length, 2);
  assert.match(
    decodeURIComponent(search.url),
    /repo:somewordshere\/twinprice is:issue is:open label:uninstall-feedback in:title "Uninstall feedback: I had to press Convert on every page"/
  );
  assert.equal(create.url, "https://api.github.com/repos/somewordshere/twinprice/issues");
  assert.equal(create.body.title, "Uninstall feedback: I had to press Convert on every page");
  assert.deepEqual(create.body.labels, ["uninstall-feedback"]);
  assert.match(create.body.body, /\| Browser \| firefox \|/);
  assert.match(create.body.body, /\| Page language \| de \|/);
  assert.match(create.body.body, /\| Date \| \d{4}-\d\d-\d\d \|/);
  assert.doesNotMatch(create.body.body, /203\.0\.113\.9/, "the visitor's address never reaches GitHub");
});

test("a later press of the same reason adds a comment to its issue", async () => {
  const { handleFeedback } = await import(workerUrl);
  const github = fakeGitHub({
    issues: [
      { number: 4, title: "Uninstall feedback: Something else" },
      { number: 9, title: "Uninstall feedback: I had to press Convert on every page" }
    ]
  });
  const response = await handleFeedback(request(), env(), github.fetchImpl);
  assert.equal(response.status, 200);
  assert.equal(github.calls.length, 2);
  assert.equal(github.calls[1].url, "https://api.github.com/repos/somewordshere/twinprice/issues/9/comments");
  assert.match(github.calls[1].body.body, /\| Browser \| firefox \|/);
});

test("every goodbye reason has its own fixed issue title", async () => {
  const { handleFeedback } = await import(workerUrl);
  const titles = new Set();
  for (const reason of ["no-prices", "wrong-currency", "in-the-way", "convert-every-time", "permissions", "other"]) {
    const github = fakeGitHub();
    const response = await handleFeedback(request({ body: { ...FEEDBACK, reason } }), env(), github.fetchImpl);
    assert.equal(response.status, 200, reason);
    titles.add(github.calls[1].body.title);
  }
  assert.equal(titles.size, 6);
});

test("goodbye feedback is refused from any page but twinprice.com, and for other methods", async () => {
  const { handleFeedback } = await import(workerUrl);
  for (const origin of ["https://evil.example", "chrome-extension://mocmiipnkiobjgjkfehpcmlapgjaepfk", "http://twinprice.com", null]) {
    const github = fakeGitHub();
    const response = await handleFeedback(request({ origin }), env(), github.fetchImpl);
    assert.equal(response.status, 403, String(origin));
    assert.equal(github.calls.length, 0);
  }
  const get = await handleFeedback(request({ method: "GET" }), env(), fakeGitHub().fetchImpl);
  assert.equal(get.status, 405);
});

test("anything outside the closed feedback format is refused, and unknown fields are dropped", async () => {
  const { handleFeedback, parseFeedback } = await import(workerUrl);
  for (const body of [{ ...FEEDBACK, reason: "free text here" }, {}, "not json", "x".repeat(2000)]) {
    const github = fakeGitHub();
    const response = await handleFeedback(request({ body }), env(), github.fetchImpl);
    assert.equal(response.status, 400);
    assert.equal(github.calls.length, 0);
  }
  assert.deepEqual(
    parseFeedback({ reason: "other", browser: "netscape", language: "<b>", site: "secret.example", note: "hi" }),
    { reason: "other", browser: "other", language: null }
  );
});

test("goodbye feedback is rate limited by visitor before anything is sent", async () => {
  const { handleFeedback } = await import(workerUrl);
  const keys = [];
  const limiter = { async limit({ key }) { keys.push(key); return { success: false }; } };
  const github = fakeGitHub();
  const response = await handleFeedback(request(), env({ REPORT_LIMITER: limiter }), github.fetchImpl);
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["203.0.113.9"]);
  assert.equal(github.calls.length, 0);
});

test("a GitHub failure or a missing token answers unavailable", async () => {
  const { handleFeedback } = await import(workerUrl);
  const failed = await handleFeedback(request(), env(), fakeGitHub({ fail: true }).fetchImpl);
  assert.equal(failed.status, 502);
  const noToken = await handleFeedback(request(), env({ GITHUB_TOKEN: "" }), fakeGitHub().fetchImpl);
  assert.equal(noToken.status, 503);
});

test("the Worker routes /api/feedback to the goodbye-feedback handler", async () => {
  const worker = (await import(workerUrl)).default;
  const response = await worker.fetch(request({ origin: "https://evil.example" }), env());
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { ok: false, error: "origin" });
});
