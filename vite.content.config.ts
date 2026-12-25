import { defineConfig } from 'vite'

// Chrome loads content scripts as plain scripts, so this one is packed into a single file.
export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'chrome140',
    lib: {
      entry: 'src/content/index.ts',
      formats: ['iife'],
      name: 'looseEnds',
      fileName: () => 'content.js',
    },
  },
})
