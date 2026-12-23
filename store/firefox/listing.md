# Firefox Add-ons (AMO) listing

Where: https://addons.mozilla.org/developers/ > Twinprice > Edit Product Page.
None of these fields need a new version.

Follows Mozilla's guide, "Create an appealing listing":
https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/

## Describe Add-on

| Field | Set to |
| --- | --- |
| Name | Comes from the package (`extNameFirefox` in `src/_locales/<locale>/messages.json`, 45 characters at most). |
| Summary | Comes from the package (`extDescription`, 132 characters at most; AMO allows 250). Keep it the same as the package so both stores say the same thing. |
| Description | Paste `descriptions/<locale>.md` (all of it). It uses only the Markdown AMO supports. |
| Categories | **Shopping** only. AMO allows two, but Appearance is for themes and page restyling. |
| Tags | `shopping` and `privacy`, if AMO offers them in its tag list. |
| Homepage | `https://twinprice.com/` |
| Support email | None yet. Mozilla asks for at least an email. Add one when there is a project address. |
| Support website | `https://github.com/somewordshere/twinprice/issues` |

### Description Markdown

AMO accepts only this Markdown: `**bold**`, `*italic*`, `[text](url)`, `> quote`,
`-` and `1.` lists, and fenced code. Headings and images are not supported, so
section titles are bold lines. Don't paste `../listings/<locale>.md` into AMO.
Those files are plain text written for Chrome, which has no formatting.

What the Firefox description adds compared with the Chrome text:

- It names Firefox for Android near the top. AMO's Android catalogue is small, and few converters work there.
- It marks the right-click menu and keyboard shortcut as desktop only, because Firefox for Android has neither.
- It explains Firefox's own install prompt: website access plus the `websiteContent` data-collection permission declared in `manifests/firefox.json`. Since 2.4.0 the manifest also lists `browsingActivity` as optional. Firefox does not ask for it on install, only the first time someone presses **Report this website**, and the description names that one exception.
- It links the rate provider, source code, privacy policy and user guide.

## Screenshots

1280x800, uploaded in this order from `screenshots/` (rebuild with
`npm run build:firefox-screenshots`). Firefox shows the same images in every
language; only the captions can be translated.

| File | Caption |
| --- | --- |
| `01-no-conversion.png` | A shop in another currency, before Twinprice |
| `02-convert-offer.png` | Twinprice offers to convert the page and shows the rate first |
| `03-converted.png` | Every price on the page, with your currency right beside it |
| `04-popup.png` | The popup shows the rate, how fresh it is, and the last seven days |
| `05-highlight-price.png` | Highlight a single price to convert just that one |

Mozilla advises against text on screenshots, because it can't be translated.
These images carry English headlines and a step number, so the captions repeat
what each one shows. A text-free set would suit AMO better the next time the
screenshots are rebuilt.

## Technical details

| Field | Set to |
| --- | --- |
| Privacy policy | Paste `privacy-policy.md` from the repository root. Mozilla asks for the text in the listing, not only a link. Update it whenever the policy version changes. |
| License | MIT |

These notes are written to match Twinprice version 2.10.3 and the privacy policy
dated December 23, 2026. 2.10.1, 2.10.2 and 2.10.3 changed only its version line and date. 2.10.0 changed what the policy says a website report sends:
currency details, and the page's path if the user ticks its box. Paste the whole current text
into the Privacy policy field with that upload. If
the permissions, data collection, stored data, or network requests change, update
this file and the policy together.

## Version details (per upload)

Paste the bullets under that version in `WHATS-NEW.md` (the user changelog).
Leave out the `##` version line, because AMO does not show headings.

## Translations

The name and summary switch language by themselves (they come from
`src/_locales`). For each language, switch the language at the top of the Edit
Product Page, then paste `descriptions/<locale>.md` and the translated
screenshot captions. Every interface language has an AMO description. They
follow `descriptions/en.md` and reuse the wording of `../listings/<locale>.md`;
native speakers have not reviewed them. Each links to that language's privacy
policy and guide on twinprice.com. The interface languages are listed by the
names the Language menu shows, so that line is the same in every file.

Paste `es.md` into Spanish (Spain). The extension no longer ships Latin
American Spanish, Indonesian, Romanian, Thai, Uzbek, Vietnamese or Traditional
Chinese, so delete any AMO translations in those languages, including Spanish
(Mexico), Spanish (Argentina) and Spanish (Chile).

`scripts/check-project.js` fails if a `../listings/<locale>.md` has no
description here, so a new language needs both files.
