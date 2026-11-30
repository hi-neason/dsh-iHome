import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { threePreviewPlugin } from '../scripts/three-preview-build.mjs'
import { threePreviewDocument } from '../src/three-preview-document.ts'

const payload = { project: { entry: 'main.js', files: { 'main.js': 'export const text="</script><img src=https://example.com>"' } }, floors: [], floorId: '', allFloors: true, mode: 'space' }
test('srcdoc keeps project source inert and restricts network, frames, forms and workers', () => {
  const doc = threePreviewDocument(payload, 'console.log("runtime")')
  assert.match(doc, /connect-src data: blob:/)
  assert.match(doc, /frame-src 'none'/)
  assert.match(doc, /worker-src 'none'/)
  assert.match(doc, /form-action 'none'/)
  assert.match(doc, /base-uri 'none'/)
  assert.ok(!doc.includes('<img src=https:'))
  const data = doc.match(/id="project-data" type="application\/json">([\s\S]*?)<\/script>/)[1]
  assert.deepEqual(JSON.parse(data), payload)
})
test('standalone iframe runtime bundles Three and addons without external imports', async () => {
  const output = await build({ stdin: { contents: 'import runtime from "./three-preview-runtime.ts?sandbox"; export default runtime', resolveDir: new URL('../src/', import.meta.url).pathname }, plugins: [threePreviewPlugin()], bundle: true, write: false, platform: 'browser', format: 'esm' })
  const text = output.outputFiles[0].text
  assert.ok(text.length > 100000)
  assert.ok(!text.includes('from "three"'))
  assert.ok(!text.includes('https://cdn.'))
})
