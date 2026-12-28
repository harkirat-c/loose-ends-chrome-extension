import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import tseslint from 'typescript-eslint'

let noHtml = 'Page titles and URLs are untrusted. Use textContent.'
let noNetwork = 'Loose Ends makes no network requests.'
let noAnswers = 'Loose Ends never reads what is sent.'

export default defineConfig(globalIgnores(['dist']), js.configs.recommended, {
  files: ['**/*.ts'],
  extends: [tseslint.configs.strictTypeChecked],
  languageOptions: { parserOptions: { projectService: true } },
  rules: {
    'prefer-const': 'off',
    '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    'no-console': ['error', { allow: ['error'] }],
    'no-restricted-syntax': [
      'error',
      { selector: "VariableDeclaration[kind='const']", message: 'This project uses let.' },
    ],
    'no-restricted-globals': [
      'error',
      ...['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => ({
        name,
        message: noNetwork,
      })),
      { name: 'FormData', message: noAnswers },
    ],
    'no-restricted-properties': [
      'error',
      ...['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'setHTMLUnsafe'].map((property) => ({
        property,
        message: noHtml,
      })),
      { property: 'sendBeacon', message: noNetwork },
      { property: 'formData', message: noAnswers },
    ],
  },
})
