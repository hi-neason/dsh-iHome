import { build } from 'esbuild'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

/** Bundle the offline iframe runtime as a string inside the single DSH client artifact. */
export function threePreviewPlugin() {
  let bundled
  return {
    name: 'ihome-three-preview',
    setup(plugin) {
      // Preserve the example as ordinary editable files in the exported project.
      plugin.onLoad({ filter: /[\\/]design-example[\\/].*\.js$/ }, async ({ path, suffix }) => {
        if (suffix === '?source') return { contents: await readFile(path, 'utf8'), loader: 'text' }
      })
      plugin.onResolve({ filter: /three-preview-runtime\.ts\?sandbox$/ }, () => ({ path: 'runtime', namespace: 'ihome-sandbox' }))
      plugin.onLoad({ filter: /.*/, namespace: 'ihome-sandbox' }, async () => {
        bundled ??= build({ entryPoints: [fileURLToPath(new URL('../src/three-preview-runtime.ts', import.meta.url))],
          bundle: true, write: false, platform: 'browser', format: 'iife', target: 'es2022', minify: true })
        const result = await bundled
        return { contents: `export default ${JSON.stringify(result.outputFiles[0].text)}`, loader: 'js' }
      })
    },
  }
}
