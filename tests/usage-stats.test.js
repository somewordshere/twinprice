const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const context = vm.createContext({
  console, Error, Object, Promise, Number, Math, Date,
  ExtensionAPI: { storage: { local: {} } }
});
vm.runInContext(
  fs.readFileSync(path.join(root, "src/background/usage-stats.js"), "utf8"),
  context,
  { filename: "src/background/usage-stats.js" }
);
const { create, STORAGE_KEY } = context.CurrencyUsageStats;

function createStats({ stored, date = "2026-12-08T10:00:00Z" } = {}) {
  const local = stored === undefined ? {} : { [STORAGE_KEY]: stored };
  const service = create({
    api: {
      storage: {
        local: {
          get: async (key) => (Object.hasOwn(local, key) ? { [key]: local[key] } : {}),
          set: async (value) => Object.assign(local, value)
        }
      }
    },
    now: () => new Date(date)
  });
  return { service, local };
}

test("a fresh count starts at nothing, with no date", async () => {
  const { service } = createStats();
  const stats = await service.getStats();
  assert.equal(stats.ok, true);
  assert.equal(stats.prices, 0);
  assert.equal(stats.pages, 0);
  assert.equal(stats.since, null);
});

test("each converted page adds its prices and keeps the day counting began", async () => {
  const { service, local } = createStats();
  await service.record(12);
  await service.record(3);
  assert.deepEqual({ ...local[STORAGE_KEY] }, { prices: 15, pages: 2, since: "2026-12-08" });

  const later = createStats({ stored: { ...local[STORAGE_KEY] }, date: "2027-01-02T00:00:00Z" });
  await later.service.record(1);
  assert.equal(later.local[STORAGE_KEY].since, "2026-12-08");
});

test("a page with no usable count counts one price, and one page is capped", async () => {
  const { service, local } = createStats();
  for (const value of [undefined, 0, -4, 2.5, "9"]) await service.record(value);
  assert.equal(local[STORAGE_KEY].prices, 5);
  await service.record(10_000_000);
  assert.equal(local[STORAGE_KEY].prices, 5005);
});

test("simultaneous pages from several tabs are all counted", async () => {
  const { service, local } = createStats();
  await Promise.all(Array.from({ length: 6 }, () => service.record(2)));
  assert.equal(local[STORAGE_KEY].prices, 12);
  assert.equal(local[STORAGE_KEY].pages, 6);
});

test("damaged stored counts read as a fresh start", async () => {
  for (const stored of [null, "lots", { prices: -1, pages: "2", since: "yesterday" }, { prices: 1.5 }]) {
    const { service } = createStats({ stored });
    const stats = await service.getStats();
    assert.equal(stats.prices, 0, JSON.stringify(stored));
    assert.equal(stats.since, null, JSON.stringify(stored));
  }
});

test("counting begins on the day it is where the person is", () => {
  const { spawnSync } = require("node:child_process");
  const script = `
    const vm = require("node:vm");
    const context = vm.createContext({ console, ExtensionAPI: { storage: { local: {} } } });
    vm.runInContext(require("node:fs").readFileSync("src/background/usage-stats.js", "utf8"), context);
    let saved;
    const service = context.CurrencyUsageStats.create({
      api: { storage: { local: { get: async () => ({}), set: async (value) => { saved = value; } } } },
      now: () => new Date("2026-12-24T03:30:00Z")
    });
    service.record(1).then(() => console.log(saved.usageStats.since));
  `;
  const dayIn = (TZ) => spawnSync(process.execPath, ["-e", script], {
    cwd: root, env: { ...process.env, TZ }, encoding: "utf8"
  }).stdout.trim();
  assert.equal(dayIn("America/Los_Angeles"), "2026-12-23");
  assert.equal(dayIn("Asia/Tokyo"), "2026-12-24");
});
