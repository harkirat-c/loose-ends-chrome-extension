# Decisions

**TypeScript 6, not 7.** `typescript-eslint` only supports versions below 6.1, and its type-aware rules catch unhandled promises. Revisit when it supports 7.

**Vitest 4 and jsdom 29, not the latest.** Vitest 5 and jsdom 30 don't support Node 25, which is used for local development.

**Plain Vite, no extension plugin.** The build is a few entry points and a static manifest. A plugin such as CRXJS would add a dependency to save very little setup.

**Lint rules back up the privacy rules.** ESLint rejects inserting HTML, common network calls and `console.log`. Review alone was rejected because it is easy to miss one. Lint can't catch every route, so review still matters.

**Permissions arrive with the code that uses them.** Asking for storage and site access during setup was rejected, so each request can be checked against working code. A test fails if the manifest asks for more.

**Read names and labels, not just field types.** Many sites use plain text boxes for card numbers and codes, so relying on `type` and `autocomplete` was rejected. When a name is ambiguous, the field is treated as sensitive, because missing a form is better than tracking a sensitive one.

**Skip the whole form, not just its sensitive fields.** Saving a login or checkout page as unfinished would still reveal something private and rarely help. Sign-ups are the exception: they are worth finishing, so only their password fields are left out. If a form could be either a login or a sign-up, it is treated as a login.

**Keep a short safe list from the query string.** Stripping everything breaks pages such as `/apply?jobId=42`, and removing only known-bad names would let new ones through. So a value is kept only if both its name and its shape look safe. An ID made only of letters is dropped because it could be a name.

**The cleaned link identifies an entry.** A random ID was rejected because it would need a separate check for duplicate pages. The cost is that two forms on one page share one entry.

**One queue in the service worker does all the writing.** Letting the panel and pages write directly was rejected, because two quick writes could overwrite each other. The list itself always lives in storage, since Chrome can stop the worker at any time.

**Chrome 140 or newer.** Older versions can't lock `storage.local` away from content scripts. Supporting them would have meant leaving the list readable there.

**The service worker doesn't trust messages from pages.** Trusting our own content script was rejected, because it runs inside pages we don't control. The worker takes the tab and site from Chrome, uses its own clock, and never logs a refused message's contents.

**Access to all sites from the start.** Asking per site was rejected because you would have to approve a site before starting its form, and the forgotten ones are those you didn't plan for. The content script needs no extra host permission, so the worker still can't read pages or tabs.

**Count fields, and send only when the count changes.** Sending every key press was rejected as wasteful. A repeat goes out at most every 30 seconds while you type, to keep the time right.

**Once sensitive, always sensitive.** "Show password" buttons turn a password into a plain text box. Checking each field afresh would then count it, so a sensitive field or form stays skipped until the page reloads.

**Notice leaving in three ways.** The page says when it goes away, Chrome says when a tab closes, and a browser restart clears every tab. Relying on the page alone was rejected because a crash or a quick close can cut it off. None of these need the `tabs` permission.

**A bundled font and a cloth and thread look.** Loading a font from the web was rejected because it is a network request, and system fonts because they make the panel look like any other. The font covers Latin letters only (19 KB), so other scripts fall back to the system font.

**Contrast is a test, not a promise.** The text colours are read from the stylesheet and checked against WCAG AA in light and dark mode, so changing a colour can't quietly make text hard to read.

**Say "1 day ago", not "yesterday".** The panel counts time passed, so 25 hours can span two calendar days and "yesterday" could be wrong.

**A thread colour for each site instead of its icon.** Showing site icons was rejected because it needs the `favicon` permission, which adds a warning. A colour worked out from the site's name costs nothing and is never the only clue, since the name is always shown.

**You decide when a damaged list is deleted.** Replacing it automatically was rejected because it would lose your forms without telling you. The panel asks first, and the service worker checks again that the list really is damaged before deleting it.

**A failed save is noted in session storage.** Local storage was rejected because it may be the thing that is full. The note stays until a change is really saved, so closing the tab doesn't hide it.

**Change the list in place when it updates.** Redrawing it each time was simpler, but it drops keyboard focus. A library such as lit-html was rejected because about 40 lines cover what the panel needs.

**Know the panel by its origin.** Commands such as taking a form off the list must not work from a web page. Checking that a message comes from no tab was rejected, because the panel can also be opened in one. Chrome fills in the origin itself, so a page can't fake it.

**The panel opens tabs itself.** Sending this through the service worker was rejected, because a new tab would open in whichever window was used last instead of the one the panel is in. It changes nothing in the list, so it doesn't need the save queue.

**Animate the knot and the snip with CSS.** An animation library was rejected because every tail and the knot are drawn with the same number of curves, so CSS can turn one into the other. With reduced motion on, the form simply goes.

**Mark a removed form instead of moving it.** Keeping a separate copy for undo was rejected, because it would miss tabs that close in the meantime and need two writes that could half fail. Deleting it exactly on time would need the `alarms` permission, so it goes with the first change after ten minutes instead.

**Skip muted sites in the service worker, not on the page.** Telling the content script would mean letting it read the muted sites, and it runs inside pages that shouldn't see them. The cost is a few messages that are thrown away.

**Always show muted sites, at the bottom of the panel.** A settings page was rejected because one short list doesn't need its own page. Hiding it behind a toggle was rejected because a site muted by mistake would be easy to forget. It only appears once a site is muted.

**A submit is a clue, not proof.** Marking a form done as soon as it is submitted was rejected, because the server can still turn it down and you would lose track of it. So it is only marked as submitted, and stays listed. The page's own code runs first, since it may stop the submit and handle it itself.

**The next page decides if a submit worked.** Looking for words such as "thank you" was rejected, because it would need every language. Instead the page must load without an error, show no other form, and be reached from the form's own page or site within a minute. A false "done" is worse than a form that stays too long, so anything unclear stays listed.

**Every page reports that it has loaded.** Letting pages ask whether a submit is waiting was rejected, because they would learn about your list. The `webNavigation` permission was rejected because it adds a warning. The cost is one small message per page.

**Look for errors, not for success.** Error styling is recognised by class names, which sites write in English in any language. `role="alert"` was rejected as a sign, because many sites use it for "sent" messages too.

**Match a submit by Chrome's visit ID.** Trusting that the last page was on the same site was rejected after testing: Chrome's own "can't connect" page counts as that site, so opening any page afterwards marked the form done.

**A form that is sent back stays one item.** Listing it under its new address was rejected, because that page often exists only as an answer, so jumping back to it would fail.

**Watch the form, not the network.** Seeing whether a site's own request worked would need the `webRequest` permission or code inside the page. Both were rejected as too intrusive. What happens to the form says nearly as much, and anything unclear stays listed.

**Stop watching once you do something else.** Counting any form that disappears was rejected, because closing a pop-up form after an error looks the same as sending it.

**Let Chrome say which form was sent.** Working it out from the form's target, method and address was built first, then dropped. Chrome's `navigate` event covers all of that, and `form.submit()` too, which gives no submit event. Replacing `form.submit()` with our own version was rejected, because it means running code inside the page.

**Group loose fields by the part of the page they are in.** Guessing the smallest box around them was rejected, because it could split a card number from the address beside it and track half a checkout. A large group is more likely to be skipped than to hide something sensitive.

**Loose fields need a button that sends them.** Tracking any two fields was rejected, because filters, settings and editors would fill the list. The cost is that the button's words must be in English.

**A form with several steps is one item.** Listing each step was rejected, because one application would fill the list. The item links to the step you last filled in, since that is where you stopped.

**Only link to a step that will open again.** The answer to a posted form often shows an error when reopened. So the link moves only if the site redirected to the step or the form wasn't posted. This also tells a next step from a form sent back to be fixed, which sites rarely redirect to.

**A press on a button links two steps on one page.** Adding up every form that appears would mix a step with an unrelated pop-up. Recognising "Next" and "Back" by their words was rejected, because it would only work in English. So any button in the form counts, except ones such as "Cancel".

**Give a page three seconds before calling it the end.** One second was too short for forms that load late, and waiting for the page to stop changing was rejected because adverts and clocks never do. A page that shows a form settles at once, and leaving a thank-you page early still counts.

**In an app, a form is left when it goes, not when the address changes.** Trusting the address alone was rejected, because apps also change it to save a draft or open a pop-up over the form.

**Treat an app's new address like a page load.** Separate rules for apps were rejected, because the same questions apply: is there another form, an error or nothing left to do? Only the press just before counts, so clicking a link never finishes a form.

**List a form in a frame under the page around it.** Listing the frame's own address was rejected, because you would see a site you never chose to visit, and the form may not work outside its page.

**The page speaks for its frames.** The service worker can't see a page's address without the `tabs` permission, and `postMessage` was rejected because the page could read or fake it. So the worker checks what a frame says and hands it to our script in the page around it.

**A card in a frame makes the whole page a checkout.** Checkouts often put only the card in a frame, so the page looks like an ordinary address form. Working out which form the card belongs to was rejected, because a wrong guess would list a payment.
