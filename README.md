# Loose Ends

A Chrome extension for forms you started but never finished.

**Status: early setup.** The toolbar icon opens a placeholder side panel. Form tracking isn't built yet.

## Setup
Needs Node 24 or newer and Chrome 140 or newer.

1. Run `npm install`, then `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

`npm run check` runs the typecheck, lint, tests and build. `npm run dev` rebuilds on change.

`npm run demo` serves a page of test forms at `http://localhost:5173`. The words beside each form and field show how they are classified, and the links at the top show what would be saved.

## How it works
A service worker (`src/background`) makes the toolbar icon open the side panel (`src/panel`). It also locks the extension's storage, so scripts running in web pages can't read it.

`src/content/fields.ts` sorts form fields into ordinary ones and ones to skip: passwords, payments, one-time codes, search boxes, and fields you can't fill in. It uses the field's type, autofill hints, name and label, never its value.

`src/content/forms.ts` then decides whether the whole form may be tracked. It skips logins, payments, one-time codes, searches and forms with fewer than two ordinary fields. It uses the fields, the buttons and the form's own name and address.

`src/shared/url.ts` cleans a page's address before it is saved. It keeps the site and path, plus short IDs under known names such as `jobId`, and hashes that look like app routes such as `#/apply/step-2`. Everything else in the query string and hash is dropped.

`src/shared/entries.ts` holds the rules for the list. A form is added once two fields are filled, and the same page is listed once even if it is open in several tabs. Clearing the form removes it.

`src/background/store.ts` saves the list. Changes run one at a time, so two quick ones can't overwrite each other, and saved data it can't read is reported rather than replaced.

`src/shared/messages.ts` checks every message a page sends to the service worker. The site must match the one Chrome says the message came from, the link is cleaned, and only the known parts are kept.

The service worker is ready to receive and save edits, but no page sends them yet.

## Privacy
The extension reads no pages, saves nothing and makes no network requests. Chrome cannot enable it in incognito.

| Permission | Why |
|---|---|
| `sidePanel` | Show the panel |
| `storage` | Save the list on this device |

## Known limits
- It does not track forms yet.
- Sensitive fields with no type or autofill hint are recognised by English names and labels only. The same goes for form buttons.
- Some short sign-up forms look the same as logins, so they are skipped.
- Address forms with a button such as "Continue to payment" are skipped as payments.
- A page that needs a query the cleaner doesn't recognise will reopen without it, which may be the wrong place.
- The path is kept whole, so personal info a site puts there, such as `/users/jane`, would be saved.
- Two forms on the same page share one entry.
