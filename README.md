# Loose Ends

A Chrome extension for forms you started but never finished.

**Status: early setup.** The toolbar icon opens a placeholder side panel. Form tracking isn't built yet.

## Setup
Needs Node 24 or newer and Chrome 114 or newer.

1. Run `npm install`, then `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

`npm run check` runs the typecheck, lint, tests and build. `npm run dev` rebuilds on change.

`npm run demo` serves a page of test forms at `http://localhost:5173`. The word beside each field shows how it is classified.

## How it works
A service worker (`src/background`) makes the toolbar icon open the side panel (`src/panel`).

`src/content/fields.ts` sorts form fields into ordinary ones and ones to skip: passwords, payments, one-time codes, search boxes, and fields you can't fill in. It uses the field's type, autofill hints, name and label, never its value. Only the demo page uses it so far.

## Privacy
The extension reads no pages, saves nothing and makes no network requests. Chrome cannot enable it in incognito.

| Permission | Why |
|---|---|
| `sidePanel` | Show the panel |

## Known limits
- It does not track forms yet.
- Sensitive fields with no type or autofill hint are recognised by English names and labels only.
