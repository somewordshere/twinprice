const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const packageJson = readJson("package.json");
const packageLock = readJson("package-lock.json");
const baseManifest = readJson("manifests/base.json");
const chromeManifest = readJson("manifests/chrome.json");
const firefoxManifest = readJson("manifests/firefox.json");
// .gitignore is kept on the owner's machine only, so a fresh clone or CI has none.
const gitignorePath = path.join(root, ".gitignore");
const gitignore = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, "utf8") : null;
const nodeVersion = fs.readFileSync(path.join(root, ".nvmrc"), "utf8").trim();
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
const changelog = fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8");
const popupHtml = fs.readFileSync(path.join(root, "src/popup/popup.html"), "utf8");
const backgroundMain = fs.readFileSync(path.join(root, "src/background/main.js"), "utf8");
const backgroundPageActions = fs.readFileSync(
  path.join(root, "src/background/page-actions.js"),
  "utf8"
);
const contentScriptResources = fs.readFileSync(
  path.join(root, "src/shared/content-script-resources.js"),
  "utf8"
);
const backgroundRuntime = fs.readdirSync(path.join(root, "src/background"))
  .filter((name) => name.endsWith(".js") && name !== "chrome-worker.js")
  .map((name) => fs.readFileSync(path.join(root, "src/background", name), "utf8"))
  .join("\n");
const chromeWorker = fs.readFileSync(path.join(root, "src/background/chrome-worker.js"), "utf8");

assert.equal(baseManifest.manifest_version, 3);
assert.equal(baseManifest.version, packageJson.version, "manifest and package versions must match");
// The store name and summary come from src/_locales so each store can list the
// extension in the shopper's own language. Chrome allows 75 characters in a
// name; AMO rejects anything over 45, so Firefox reads a shorter message.
assert.equal(baseManifest.default_locale, "en");
assert.equal(baseManifest.name, "__MSG_extName__");
assert.equal(baseManifest.description, "__MSG_extDescription__");
assert.equal({ ...baseManifest, ...chromeManifest }.name, "__MSG_extName__");
assert.equal({ ...baseManifest, ...firefoxManifest }.name, "__MSG_extNameFirefox__");
const localeLimits = { extName: 75, extNameFirefox: 45, extDescription: 132 };
const locales = fs.readdirSync(path.join(root, "src/_locales"));
assert.ok(locales.includes(baseManifest.default_locale), "the default locale must have messages");
for (const locale of locales) {
  const localeMessages = readJson(`src/_locales/${locale}/messages.json`);
  for (const [key, limit] of Object.entries(localeLimits)) {
    const message = localeMessages[key]?.message;
    assert.ok(typeof message === "string" && message.trim(), `${locale} is missing ${key}`);
    assert.ok(
      message.length <= limit,
      `${locale} ${key} must not exceed ${limit} characters (has ${message.length})`
    );
  }
  // Search words lead the Chrome name, and the brand closes it (test started in 2.8.1).
  assert.ok(localeMessages.extName.message.endsWith(" - Twinprice"), `${locale} name must end with " - Twinprice"`);
  assert.ok(localeMessages.extNameFirefox.message.includes("Twinprice"), `${locale} Firefox name must include Twinprice`);
}
assert.ok(
  !Object.hasOwn(baseManifest, "short_name") || baseManifest.short_name.length <= 12,
  "manifest short_name must not exceed 12 characters"
);
assert.equal(packageLock.version, packageJson.version, "lockfile and package versions must match");
assert.equal(nodeVersion, "22", ".nvmrc must match the Node.js version used by CI");
assert.equal(
  packageLock.packages?.[""]?.version,
  packageJson.version,
  "lockfile root package version must match"
);
assert.ok(
  readme.includes(`**Current version:** ${packageJson.version}`),
  "README current version must match the package"
);
assert.ok(
  readme.includes(`release/${packageJson.version}/twinprice-${packageJson.version}-chrome.zip`) &&
    readme.includes(`release/${packageJson.version}/twinprice-${packageJson.version}-firefox.zip`),
  "README release links must match the package version"
);
for (const match of readme.matchAll(/(?:Chrome|Firefox)-Build[^)]*\)\]\(release\/([^/]+)\//g)) {
  assert.equal(match[1], packageJson.version, "README build badges must link the current release");
}
assert.ok(
  changelog.includes(`## ${packageJson.version} -`),
  "changelog must include the package version"
);
assert.ok(
  fs.readFileSync(path.join(root, "WHATS-NEW.md"), "utf8").includes(`## ${packageJson.version} · `),
  "WHATS-NEW.md (the user changelog) must include the package version"
);
assert.ok(
  fs.readFileSync(path.join(root, "website/dist/whats-new/index.html"), "utf8")
    .includes(`id="v${packageJson.version.replaceAll(".", "-")}"`),
  "the website's What's new page is stale; run node sync-whats-new.mjs and npm run i18n in website/"
);
assert.deepEqual(
  baseManifest.host_permissions,
  ["https://api.frankfurter.dev/*"],
  "required host access must be limited to the exchange-rate provider"
);
assert.deepEqual(baseManifest.optional_host_permissions, ["http://*/*", "https://*/*"],
  "activating pre-existing tabs may request optional access to ordinary websites");
assert.ok(Array.isArray(baseManifest.content_scripts) && baseManifest.content_scripts.length === 1);
assert.deepEqual(
  baseManifest.content_scripts[0].matches,
  ["http://*/*", "https://*/*"],
  "ordinary websites must receive the always-on local price detector"
);
assert.equal(baseManifest.content_scripts[0].run_at, "document_idle");
assert.ok(baseManifest.content_scripts[0].js?.length > 0, "content script JavaScript must be declared");
assert.ok(baseManifest.content_scripts[0].css?.length > 0, "content script styles must be declared");
assert.ok(baseManifest.permissions.includes("activeTab"));
assert.ok(baseManifest.permissions.includes("scripting"));
assert.doesNotMatch(
  backgroundRuntime,
  /ExtensionAPI\.permissions/,
  "the always-on runtime must not restore optional-origin permission branching"
);
assert.doesNotMatch(
  backgroundRuntime,
  /\.(?:registerContentScripts|updateContentScripts)\(/,
  "the always-on runtime must not dynamically register per-site content scripts"
);
assert.match(
  backgroundPageActions,
  /contentScriptResources\.createInjector/,
  "fallback injection must reuse the shared content-script resource module"
);
assert.match(
  contentScriptResources,
  /manifest\?\.content_scripts/,
  "content-script resources must derive from the declarative manifest"
);
assert.match(
  backgroundRuntime,
  /settingsSchema\.sanitize/,
  "background settings must use the shared CurrencySettings schema"
);
assert.doesNotMatch(
  backgroundRuntime,
  /const DEFAULT_SETTINGS\b/,
  "background settings defaults must not diverge from CurrencySettings.DEFAULTS"
);
assert.ok(
  backgroundMain.split(/\r?\n/).length <= 150,
  "background/main.js must remain a small listener and routing entry point"
);
if (gitignore !== null) {
  assert.match(gitignore, /^artifacts\/$/m, "generated browser artifacts must stay ignored");
  assert.match(
    gitignore,
    /^release\/\*\/\*\/$/m,
    "unpacked release directories must stay ignored"
  );
  assert.match(gitignore, /^\/\.gitignore$/m, ".gitignore must ignore itself so it is never committed");
}
assert.equal(
  spawnSync("git", ["ls-files", ".gitignore"], { cwd: root, encoding: "utf8" }).stdout.trim(),
  "",
  ".gitignore must not be tracked by Git"
);
assert.equal(chromeManifest.background.service_worker, "background/chrome-worker.js");
assert.ok(Array.isArray(firefoxManifest.background.scripts));
const chromeBackgroundScripts = [...chromeWorker.matchAll(/["']([^"']+\.js)["']/g)]
  .map((match) => match[1].startsWith("../")
    ? match[1].slice(3)
    : `background/${match[1]}`);
assert.deepEqual(
  chromeBackgroundScripts,
  firefoxManifest.background.scripts,
  "Chrome and Firefox background scripts must load in the same order"
);
assert.equal(firefoxManifest.browser_specific_settings.gecko.strict_min_version, "140.0");
assert.equal(firefoxManifest.browser_specific_settings.gecko_android.strict_min_version, "142.0");
assert.deepEqual(
  firefoxManifest.browser_specific_settings.gecko.data_collection_permissions.required,
  ["websiteContent"]
);
// Only "Report this website" sends a hostname, so Firefox asks for that the first
// time someone reports, not on install or update.
assert.deepEqual(
  firefoxManifest.browser_specific_settings.gecko.data_collection_permissions.optional,
  ["browsingActivity"]
);

const popupScripts = [...popupHtml.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
  .map((match) => match[1]);
assert.deepEqual(
  popupScripts,
  [
    "../shared/browser-api.js",
    "../shared/currencies.js",
    "../shared/settings.js",
    "../shared/i18n.js",
    "../shared/translations-page.js",
    "../shared/translations-app.js",
    "../shared/messages.js",
    "../shared/page-access.js",
    "../shared/page-address.js",
    "../shared/content-script-resources.js",
    "../content/number-parser.js",
    "settings-controller.js",
    "color-picker.js",
    "popup.js"
  ],
  "popup classic scripts must preserve their dependency order"
);
for (const source of popupScripts) {
  const file = path.resolve(root, "src/popup", source);
  assert.ok(fs.existsSync(file), `popup references missing script: ${source}`);
}

for (const file of [
  ...baseManifest.content_scripts[0].js,
  ...baseManifest.content_scripts[0].css,
  ...firefoxManifest.background.scripts
]) {
  assert.ok(fs.existsSync(path.join(root, "src", file)), `manifest references missing file: ${file}`);
}

const runtimeFiles = [
  "src/background/catalog.js",
  "src/background/chrome-worker.js",
  "src/background/main.js",
  "src/background/page-actions.js",
  "src/background/rates.js",
  "src/background/settings-service.js",
  "src/background/site-preferences.js",
  "src/content/content.js",
  "src/content/converter.js",
  "src/content/detector.js",
  "src/content/number-parser.js",
  "src/content/page-ui.js",
  "src/content/styles.css",
  "src/popup/popup.css",
  "src/popup/popup.html",
  "src/popup/popup.js",
  "src/popup/settings-controller.js",
  "src/popup/color-picker.js",
  "src/shared/browser-api.js",
  "src/shared/currencies.js",
  "src/shared/settings.js",
  "src/shared/i18n.js",
  "src/shared/translations-page.js",
  "src/shared/translations-app.js",
  "src/shared/messages.js",
  "src/shared/page-access.js",
  "src/shared/page-address.js",
  "src/shared/content-script-resources.js",
  "src/background/http.js",
  "src/background/catalog-snapshot.js",
  "src/background/onboarding.js",
  "src/background/review-prompt.js",
  "src/background/usage-stats.js",
  "src/background/site-report.js",
  "src/popup/report.html",
  "src/popup/report.js",
  "src/popup/report.css",
  "src/_locales/en/messages.json",
  "src/onboarding/onboarding.html",
  "src/onboarding/onboarding.css",
  "src/onboarding/onboarding.js",
  "src/icons/icon16.png",
  "src/icons/icon32.png",
  "src/icons/icon48.png",
  "src/icons/icon128.png"
];

for (const relativePath of runtimeFiles) {
  assert.ok(fs.existsSync(path.join(root, relativePath)), `missing runtime file: ${relativePath}`);
}

for (const directory of ["background", "content", "onboarding", "popup", "shared"]) {
  for (const name of fs.readdirSync(path.join(root, "src", directory))) {
    if (!name.endsWith(".js")) continue;
    const file = path.join(root, "src", directory, name);
    const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || `syntax check failed: ${file}`);
  }
}

for (const file of walkJavaScript(path.join(root, "src"))) {
  const contents = fs.readFileSync(file, "utf8");
  if (file.endsWith("browser-api.js")) continue;
  // Translation files are prose, and sentences about "your browser." are not API calls.
  if (/translations-[a-z]+\.js$/.test(file)) continue;
  assert.doesNotMatch(contents, /\b(?:chrome|browser)\./, `use ExtensionAPI in ${file}`);
}

assert.equal(
  baseManifest.options_ui?.page,
  "onboarding/onboarding.html",
  "the onboarding page must stay reachable from the browser's own extension list"
);
assert.ok(
  fs.readFileSync(path.join(root, "src/background/onboarding.js"), "utf8")
    .includes('details?.reason !== "install"'),
  "onboarding must open only on a first install, never on an update or restart"
);

assert.ok(
  fs.readFileSync(path.join(root, "privacy-policy.md"), "utf8")
    .includes(`(version ${packageJson.version})`),
  "privacy-policy.md must record the version it describes, or it silently goes stale"
);

// Every Chrome listing has an AMO description in the same locale, and each AMO
// description points at its own language's pages on twinprice.com. Firefox may
// have more (Uzbek, which Chrome does not support).
{
  const listingLocales = fs.readdirSync(path.join(root, "store/listings"))
    .filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3));
  const firefoxDir = path.join(root, "store/firefox/descriptions");
  const firefoxLocales = fs.readdirSync(firefoxDir)
    .filter((name) => name.endsWith(".md")).map((name) => name.slice(0, -3));
  for (const locale of listingLocales) {
    assert.ok(
      firefoxLocales.includes(locale),
      `store/firefox/descriptions/${locale}.md is missing; store/listings/${locale}.md has no AMO version`
    );
  }
  for (const locale of firefoxLocales) {
    const text = fs.readFileSync(path.join(firefoxDir, `${locale}.md`), "utf8");
    const prefix = locale === "en" ? "" : `${locale.replace("_", "-")}/`;
    for (const page of ["privacy", "guide"]) {
      assert.ok(
        text.includes(`https://twinprice.com/${prefix}${page}/`),
        `store/firefox/descriptions/${locale}.md must link https://twinprice.com/${prefix}${page}/`
      );
    }
    assert.ok(!/^#/m.test(text), `store/firefox/descriptions/${locale}.md must not use headings; AMO does not render them`);
  }
}

// release/<version>/ holds the notes and the two store ZIPs, nothing else. Folders
// before 2.1.0 keep their original Currency Converter file names.
for (const entry of fs.readdirSync(path.join(root, "release"), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const version = entry.name;
  assert.match(version, /^\d+\.\d+\.\d+$/, `release/${version} must be named after a version`);
  const contents = fs.readdirSync(path.join(root, "release", version), { withFileTypes: true });
  assert.ok(
    contents.some((item) => item.isFile() && item.name === "README.md"),
    `release/${version} must include README.md release notes`
  );
  assert.ok(
    !contents.some((item) => item.isDirectory()),
    `release/${version} must not contain folders; unpacked builds belong in dist/`
  );
  if (compareVersions(version, "2.1.0") >= 0) {
    for (const browser of ["chrome", "firefox"]) {
      assert.ok(
        contents.some((item) => item.name === `twinprice-${version}-${browser}.zip`),
        `release/${version} is missing twinprice-${version}-${browser}.zip`
      );
    }
  }
}

// Every store description says how many currencies are detected from the page.
// The number must be the catalog's.
{
  const vm = require("node:vm");
  const catalogContext = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, "src/shared/currencies.js"), "utf8"), catalogContext);
  const count = catalogContext.CurrencyCatalog.CURRENCY_CODES.length;
  for (const folder of ["store/listings", "store/firefox/descriptions"]) {
    for (const file of fs.readdirSync(path.join(root, folder)).filter((name) => name.endsWith(".md"))) {
      const text = fs.readFileSync(path.join(root, folder, file), "utf8");
      const counts = [...text.matchAll(/^- .*?(?<![0-9])([0-9]{2,3})(?![0-9])/gm)].map((match) => Number(match[1]));
      assert.ok(counts.includes(count), `${folder}/${file} must say ${count} currencies are detected`);
    }
  }
}

console.log("project checks passed");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function compareVersions(left, right) {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return 0;
}

function walkJavaScript(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkJavaScript(target);
    return entry.name.endsWith(".js") ? [target] : [];
  });
}
