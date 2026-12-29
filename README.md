# Loose Ends

A Chrome extension for forms you started but never finished.

**Status: in progress.** It notices forms you start, lists them in the side panel and takes you back to them. It marks a form done when you send it and that seems to have worked. You can mark a form done, dismiss it or mute its site, and undo that. Muted sites are listed so you can unmute them.

## Setup
Needs Node 24 or newer and Chrome 140 or newer.

1. Run `npm install`, then `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.

`npm run check` runs the typecheck, lint, tests and build. `npm run dev` rebuilds on change (macOS and Linux). Stop it before running `check`, because both write to `dist`.

`npm run demo` serves a page of test forms at `http://localhost:5173`. The words beside each form and field show how they are classified, and the links at the top show what would be saved.

## How it works
A content script (`src/content`) runs on each page and listens for typing. When the number of filled fields changes, it tells the service worker, which checks the message and saves the form. A form counts as left when you go to another page, close the tab or restart Chrome.

A service worker (`src/background`) makes the toolbar icon open the side panel (`src/panel`). It also locks the extension's storage, so scripts running in web pages can't read it.

`src/content/fields.ts` sorts form fields into ordinary ones and ones to skip: passwords, payments, one-time codes, search boxes, and fields you can't fill in. It uses the field's type, autofill hints, name and label, never its value.

`src/content/forms.ts` then decides whether the whole form may be tracked. It skips logins, payments, one-time codes, searches and forms with fewer than two ordinary fields. It uses the fields, the buttons and the form's own name and address.

Some sites don't put a `<form>` around their fields. `src/content/groups.ts` then groups the fields by the part of the page they are in: a dialog, the main part or the whole page. They are tracked only if a button there says something like "Send", "Save" or "Next", so most filters and toggles stay off the list. Fields in the page's header, menu, sidebar or footer are left out.

`src/content/tracker.ts` counts the fields you filled in. A form may load late or grow while you type, and what you typed before still counts. It looks at a value only to see whether it is empty, and it ignores typing faked by scripts. If a tracked form turns out to be a login, payment or code form, it is forgotten.

When a form is about to load its answer in the same tab, Chrome tells the page's scripts which form it was, even if the site sent it with `form.submit()`. The form is then marked as submitted, but it stays on the list, because that may still fail.

The next page in that tab settles it. `src/content/outcome.ts` decides whether a page looks like the end: it loaded without an error and shows no error message or other form to fill in. It must look that way for three seconds, with no spinner, in case a form is still loading (`src/content/settle.ts`). The page then tells the service worker, along with which site led to it. If the form's own page or site led there within a minute, the form is marked done, and you can undo that. If anything is unclear, the form stays listed.

If the next page shows a form, it is either the next step or yours sent back to be fixed. Either way it is still the same item, and it counts as open in that tab again. A page with only a "Continue" or "Submit" button, such as a last check of your answers, counts as a step too.

Once you fill something in on the next step, the item's link and title move there, and it counts the fields from every step. Going back to an earlier step moves it back. If the page came straight from a posted form, with no redirect, it may not open again, so the item keeps its old link.

Many sites swap one step for the next without loading a page. If you pressed a button in a step and it then goes, what takes its place counts as the same form, and `src/content/tracker.ts` adds the answers together. Going back to a step doesn't count its answers twice. A button such as "Continue" never finishes a form on its own page, only one such as "Submit" does.

Many sites send a form with their own JavaScript instead, so no new page loads. It may start with a submit, or only with a click on a button that says something like "Send". `src/content/watch.ts` then checks the form every second for up to a minute. The form is marked done once it has gone or been emptied, with no error, spinner or new form in its place. If you click or type something else first, it stops watching, because closing a dialog would look the same. If the page moves on by itself, the next page settles it as above.

Some apps change the address without loading a page. If your form is still on screen, nothing changes. If it goes after you pressed one of its buttons, the new address is treated like a page that has loaded: a form there is the next step, and after a button that sends or continues, a page that looks like the end finishes it. If it goes for any other reason, such as a link or the Back button, you have left it.

Many sites show a form from another site in a frame, such as a job application. The script runs in frames too, and the service worker passes what they say to the page around them. `src/content/frames.ts` follows those forms there, and the page lists them under its own title and address. If a frame asks for a card, the whole page is skipped as a checkout.

`src/shared/url.ts` cleans a page's address before it is saved. It keeps the site and path, plus short IDs under known names such as `jobId`, and hashes that look like app routes such as `#/apply/step-2`. Everything else in the query string and hash is dropped.

`src/shared/entries.ts` holds the rules for the list. A form is added once two fields are filled, and the same page is listed once even if it is open in several tabs. Clearing the form removes it.

`src/panel/view.ts` decides what the panel lists. A form you left is listed at once, and one still open in a tab after ten minutes without edits. The one you edited last comes first. `src/panel/render.ts` puts the list on screen, using page titles only as plain text.

The panel updates while it is open, whenever saved data changes and every 30 seconds so the ages stay right. `src/panel/update.ts` changes what is already on screen instead of redrawing it, so keyboard focus stays where it was.

**Jump back** (`src/panel/jump.ts`) switches to the tab a form is still open in, with what you typed still there. If you closed it, the page opens in a new tab, and you start again because what you type is never saved.

**Done** and **Dismiss** both take a form off the list. Done is for one you finished, and pulls its loose thread into a knot. Dismiss is for one you don't want to finish, and snips the thread off (`src/panel/motion.ts`). The change is saved straight away, so closing the panel early doesn't lose it. Typing in the form again lists it again.

**Mute site** takes every form from that site off the list and stops tracking new ones. The site is the name shown under the title, so `jobs.example.com` and `example.com` are muted separately. Muted sites are listed at the bottom of the panel, each with an **Unmute** button. Unmuting tracks new forms again. Forms that muting took off the list come back too, but only while undo is still offered.

**Undo** brings back whatever you took off last, for ten minutes, even if you close the panel in between. Until then it stays in the saved list, marked as removed. `src/shared/saved.ts` holds the rules for muting and undoing.

Each form is drawn as a line of stitching (`src/panel/thread.ts`), with one stitch per filled field up to 12, then a loose end. A site always gets the same thread colour.

`src/background/store.ts` saves the list. Changes run one at a time, so two quick ones can't overwrite each other, and saved data it can't read is never overwritten.

When something goes wrong, the panel says so. If the saved list is damaged, it offers to delete it and start a new one. If the list doesn't load, it offers to try again. If the last change couldn't be saved, it warns that the list may be out of date. If a button doesn't work, it says which action failed.

`src/shared/messages.ts` checks every message a page sends to the service worker. The site must match the one Chrome says the message came from, the link is cleaned, and only the known parts are kept. Commands that change the list, such as taking a form off it, are accepted only from the extension's own pages.

## Privacy
For each unfinished form it saves the cleaned link, the page title, the number of fields filled, when you started and last edited it, and which tabs it is open in. If you submit it, it also saves when, in which tab, and Chrome's random ID for that visit. It saves the cleaned link of the page that answers it until you leave that page. For a form with several steps, it saves each step's cleaned link and number of fields filled. This stays in Chrome's local storage on your device. It also notes whether the last save failed, which Chrome forgets when it closes.

Muted sites are saved by name, so they can be skipped. The content script still runs on them, but nothing it sends is saved.

A form you mark done, dismiss or mute can be brought back for ten minutes. After that it is deleted the next time you edit a form, close a tab, take off another form or start Chrome.

Every page also tells the service worker that it has loaded, so a submit can be settled. That message holds its link, the site and visit before it, and whether it looks finished or shows a form. None of it is saved unless a submit was waiting. A frame does this only if it shows a form, asks for a card or had another page before. Its address is never saved, only kept in memory by the page around it.

While a site is sending a form, it also notices that you clicked or pressed a key, but never looks at which key.

When a form is sent, Chrome offers its contents to every script on the page. They are never read, and a lint rule forbids it.

It never saves or logs what you type, and it makes no network requests. Chrome cannot enable it in incognito.

| Permission | Why |
|---|---|
| `sidePanel` | Show the panel |
| `storage` | Save the list on this device |
| Runs on all `http` and `https` pages | Forms can be anywhere, so it has to be able to notice one on any site, including in frames. Chrome words this as "Read and change all your data on all websites" |

## Credits
The panel uses [Familjen Grotesk](https://github.com/Familjen-Sthlm/Familjen-Grotesk) under the SIL Open Font License. It is bundled in `public/fonts`, so nothing loads from the web.

## Known limits
- A form that a site sends with JavaScript stays listed if the form is still there with your answers in it, or if you had to confirm in a dialog first.
- If such a form disappears for a few seconds with no spinner and then comes back with an error, it is marked done too early. Undo brings it back, and so does editing it.
- If a site copies your answers into another form and sends that one, the form stays listed.
- Fields with no `<form>` need a button with English words such as "Send" or "Next" to be tracked. Links that look like buttons don't count.
- Without a submit event, a form is only marked done if you click a button with words such as "Send" or, if that opens a new page, "Next". Pressing Enter leaves it listed.
- A step with one field isn't counted, and the link stays on the step before it.
- If a form ends with a login, payment or code step, it stays listed, because those pages aren't followed.
- Steps reached by a plain link become separate items. Steps that share one address count as one step.
- A step with fewer than two fields is recognised by English button words such as "Continue" or "Submit". In other languages it is taken as the end, and the form is marked done too early. Undo brings it back.
- A thank-you page with its own "Send" or "Submit" button, such as one asking for feedback, keeps the form listed.
- A page with loose fields and such a button may be listed even if it isn't a form, such as a settings page. You can dismiss it or mute the site.
- If an app only gives your form a new address, such as one for a saved draft, the item keeps its first link. Coming back at the new address makes a second item.
- When you leave a form inside an app, it can take about two seconds to be listed.
- If a button in a form opens an unrelated form in the same app, that counts as its next step.
- Steps that change without a click on a real button, such as a link or pressing Enter with no submit, aren't added together. The form may leave the list until you fill in two more fields.
- A form that a site sends itself from a "Continue" button stays listed if no new page loads.
- If you go back a step and pick a different radio button, that question may be counted twice.
- All loose fields in one part of a page count as one form, so a login or payment among them means none are tracked.
- A form your browser sends stays listed if its answer opens in a new tab, takes over a minute, shows any other form to fill in, or is closed within a second.
- A next step that takes over three seconds to appear, with no spinner, is missed, and the form is marked done too early. So is one behind a spinner for over 15 seconds. Undo brings it back.
- Problem pages are recognised by their status, their error styling, or English words in the title or main heading. One with none of these is taken as success. Undo brings the form back.
- A page about errors, or one that shows an unrelated error, keeps a sent form listed.
- Tabs that were open before you installed the extension aren't tracked until you reload them.
- If you leave a form and come back, only the fields you edit after coming back are counted.
- Jumping back to a form in a frame opens the page around it, so a form with several steps may start from the first.
- If sending a form in a frame moves the whole page on, instead of just the frame, the form stays listed.
- Forms in sandboxed frames that hide their site, or in frames with no address of their own, aren't tracked.
- If a frame on a page asks for a card, no form on that page is tracked, even one that has nothing to do with paying.
- Page titles are saved as they are, so a title that contains personal info would be too.
- Sensitive fields with no type or autofill hint are recognised by English names and labels only. The same goes for form buttons.
- Some short sign-up forms look the same as logins, so they are skipped.
- Address forms with a button such as "Continue to payment" are skipped as payments.
- A page that needs a query the cleaner doesn't recognise will reopen without it, which may be the wrong place.
- The path is kept whole, so personal info a site puts there, such as `/users/jane`, would be saved.
- Two forms on the same page share one entry.
- If Chrome reopens your tabs after a restart, jumping back opens another tab until you edit the form again.
