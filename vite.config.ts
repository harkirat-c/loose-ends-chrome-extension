import { defineConfig } from 'vitest/config'

export default defineConfig({
  root: 'src',
  publicDir: '../public',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    target: 'chrome140',
    // The manifest needs fixed file names, so hashes stay off.
    rolldownOptions: {
      input: { panel: 'src/panel/index.html', background: 'src/background/index.ts' },
      output: { entryFileNames: '[name].js', assetFileNames: '[name][extname]' },
    },
  },
  test: { environment: 'jsdom', css: true, restoreMocks: true, unstubGlobals: true },
})
