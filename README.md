# Loose Ends

A Chrome extension for forms you started but never finished.

**Status: early setup.** The toolbar icon opens a placeholder side panel. Form tracking isn't built yet.

## Setup
Needs Node 24 or newer and Chrome 114 or newer.

1. Run `npm install`, then `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

`npm run check` runs the typecheck, lint, tests and build. `npm run dev` rebuilds on change.

`npm run demo` serves a page of test forms at `http://localhost:5173`. The words beside each form and field show how they are classified.

## How it works
A service worker (`src/background`) makes the toolbar icon open the side panel (`src/panel`).

`src/content/fields.ts` sorts form fields into ordinary ones and ones to skip: passwords, payments, one-time codes, search boxes, and fields you can't fill in. It uses the field's type, autofill hints, name and label, never its value.

`src/content/forms.ts` then decides whether the whole form may be tracked. It skips logins, payments, one-time codes, searches and forms with fewer than two ordinary fields. It uses the fields, the buttons and the form's own name and address.

Only the demo page uses these so far.

## Privacy
The extension reads no pages, saves nothing and makes no network requests. Chrome cannot enable it in incognito.

| Permission | Why |
|---|---|
| `sidePanel` | Show the panel |

## Known limits
- It does not track forms yet.
- Sensitive fields with no type or autofill hint are recognised by English names and labels only. The same goes for form buttons.
- Some short sign-up forms look the same as logins, so they are skipped.
- Address forms with a button such as "Continue to payment" are skipped as payments.
