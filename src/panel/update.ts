/**
 * Makes an element's children match new ones. Elements already on screen are changed rather than
 * replaced, so keyboard focus stays where it is.
 */
export function updateChildren(parent: Element, wanted: Element[]) {
  let unused = [...parent.children]
  let children = wanted.map((child) => {
    let old = unused.find((old) => isSame(old, child))
    if (!old) return child
    unused.splice(unused.indexOf(old), 1)
    update(old, child)
    return old
  })
  for (let old of unused) old.remove()
  for (let [index, child] of children.entries()) {
    let current = parent.children[index] ?? null
    if (child === current) continue
    // Unlike inserting it again, moving an element keeps its focus.
    if (child.parentNode === parent) parent.moveBefore(child, current)
    else parent.insertBefore(child, current)
  }
}

/** Elements with a key only match the same key, so a button never keeps another one's action. */
function isSame(old: Element, wanted: Element): boolean {
  return old.tagName === wanted.tagName && keyOf(old) === keyOf(wanted)
}

function keyOf(element: Element): string | null {
  return element.getAttribute('data-key')
}

function update(old: Element, wanted: Element) {
  if (old.isEqualNode(wanted)) return
  for (let name of old.getAttributeNames()) {
    if (!wanted.hasAttribute(name)) old.removeAttribute(name)
  }
  for (let { name, value } of wanted.attributes) {
    if (old.getAttribute(name) !== value) old.setAttribute(name, value)
  }
  if (wanted.children.length > 0) updateChildren(old, [...wanted.children])
  else if (old.textContent !== wanted.textContent) old.textContent = wanted.textContent
}
