import { fieldKind, isField } from '../src/content/fields'
import { formKind } from '../src/content/forms'
import { cleanUrl } from '../src/shared/url'

// Shown with CSS rather than text, so the extension doesn't read it as part of the label.
for (let label of document.querySelectorAll('label')) {
  if (isField(label.control)) label.dataset['kind'] = fieldKind(label.control)
}

for (let form of document.forms) {
  let heading = form.querySelector('h2')
  if (heading) heading.dataset['kind'] = formKind(form)
}

function showLinks() {
  document.querySelector('#address')?.replaceChildren(location.href)
  document.querySelector('#saved')?.replaceChildren(cleanUrl(location.href) ?? 'Not saved')
}

showLinks()
addEventListener('hashchange', showLinks)
