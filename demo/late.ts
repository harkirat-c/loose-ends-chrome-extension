// Long enough that a page judged after a second or two would seem to have no form.
let loadTime = 4000

let form = document.createElement('form')
form.method = 'post'
form.action = '/thanks.html'
form.append(field('Job title'), button())

/** Many sites only show the next question once you have answered the one before it. */
form.addEventListener(
  'input',
  () => {
    form.lastElementChild?.before(field('Employer'), field('Years there'))
  },
  { once: true },
)

setTimeout(() => {
  document.querySelector('.spinner')?.replaceWith(form)
}, loadTime)

function field(name: string) {
  let label = document.createElement('label')
  let input = document.createElement('input')
  input.name = name
  label.append(name, input)
  return label
}

function button() {
  let button = document.createElement('button')
  button.textContent = 'Send'
  return button
}
