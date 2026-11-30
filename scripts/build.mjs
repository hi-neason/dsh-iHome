import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { threePreviewPlugin } from './three-preview-build.mjs'
import { buildThreeAddonLibrary } from './three-addon-library.mjs'

const manifest = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
await buildThreeAddonLibrary()

// The local JS parser loads on first use. Ship the compiler with the plugin so
// an installed DSH profile never needs npm or a platform-specific executable.
await build({
  entryPoints: ['src/three-project-compiler.ts'], outfile: 'dist/three-project-compiler.cjs',
  bundle: true, platform: 'node', format: 'cjs', minify: true, define: { 'import.meta.url': 'undefined' },
})

await build({
  entryPoints: ['src/index.ts', 'src/expert-team-preset.ts'],
  outdir: 'dist',
  plugins: [{ name: 'local-project-compiler', setup(builder) {
    builder.onResolve({ filter: /\/three-project-compiler(?:\.ts)?$/ },
      () => ({ path: './three-project-compiler.cjs', external: true }))
  } }],
  bundle: true,
  platform: 'node',
  format: 'esm',
  loader: { '.md': 'text' },
})

// DSH loads a factory per browser plugin and supplies React through its require.
await build({
  entryPoints: ['src/client.tsx'],
  plugins: [threePreviewPlugin()],
  outfile: 'dist/client.js',
  bundle: true,
  platform: 'browser',
  format: 'cjs',
  // The desktop loader serves a single client module, without a public asset path.
  loader: { '.css': 'text', '.webp': 'dataurl' },
  external: ['react', 'react-dom'],
  banner: {
    js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(manifest.name)}, factory(require) {
var module = { exports: {} };
var exports = module.exports;`,
  },
  footer: { js: 'return module.exports; } });' },
})
