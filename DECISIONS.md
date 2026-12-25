# Decisions

**TypeScript 6, not 7.** `typescript-eslint` only supports versions below 6.1, and its type-aware rules catch unhandled promises. Revisit when it supports 7.

**Vitest 4 and jsdom 29, not the latest.** Vitest 5 and jsdom 30 don't support Node 25, which is used for local development.

**Plain Vite, no extension plugin.** The build is a few entry points and a static manifest. A plugin such as CRXJS would add a dependency to save very little setup.

**Lint rules back up the privacy rules.** ESLint rejects inserting HTML, common network calls and `console.log`. Review alone was rejected because it is easy to miss one. Lint can't catch every route, so review still matters.

**Permissions arrive with the code that uses them.** Asking for storage and site access during setup was rejected, so each request can be checked against working code. A test fails if the manifest asks for more.

**Read names and labels, not just field types.** Many sites use plain text boxes for card numbers and codes, so relying on `type` and `autocomplete` was rejected. When a name is ambiguous, the field is treated as sensitive, because missing a form is better than tracking a sensitive one.

**Skip the whole form, not just its sensitive fields.** Saving a login or checkout page as unfinished would still reveal something private and rarely help. Sign-ups are the exception: they are worth finishing, so only their password fields are left out. If a form could be either a login or a sign-up, it is treated as a login.
