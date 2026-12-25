import { fieldKind, isField } from '../src/content/fields'

// Shown with CSS rather than text, so the extension doesn't read it as part of the label.
for (let label of document.querySelectorAll('label')) {
  if (isField(label.control)) label.dataset['kind'] = fieldKind(label.control)
}
