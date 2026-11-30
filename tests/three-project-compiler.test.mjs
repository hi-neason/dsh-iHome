import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareProjectModules } from '../src/three-project-compiler.ts'

test('rewrites only actual local ESM references, including cycles and literal dynamic imports', async () => {
  const files = {
    'src/main.js': "export { mesh } from '../lib/mesh.mjs'; const note = \"import('./unrelated.js')\"; export const load = () => import('../lib/mesh.mjs');",
    'lib/mesh.mjs': "import * as THREE from 'three'; import '../src/main.js'; export const mesh = new THREE.Mesh();",
  }
  const result = await prepareProjectModules({entry:'src/main.js',files})
  assert.match(result.files['src/main.js'], /from "@ihome\/project\/lib\/mesh.mjs"/)
  assert.match(result.files['lib/mesh.mjs'], /from 'three'/)
  assert.match(result.files['src/main.js'], /import\("@ihome\/project\/lib\/mesh.mjs"\)/)
  assert.ok(result.files['src/main.js'].includes("import('./unrelated.js')"))
  assert.ok(files['src/main.js'].includes("from '../lib/mesh.mjs'"))
})
test('unsupported imports and invalid syntax identify the actual file and line before execution', async () => {
  for (const code of ["import './missing.js'", "import '../other.js'", "import 'https://example.com/example.js'", "export const broken = ;"]) {
    await assert.rejects(prepareProjectModules({entry:'main.js', files:{'main.js':'// header\n'+code}}), /main\.js:2:/)
  }
})
test('local image imports and module-relative asset URLs resolve to isolated preview resources', async () => {
  const files = {
    'src/main.js': "import tex from '../textures/grain.png'; export const img = new URL('../textures/grain.png', import.meta.url).href;",
  }
  const assets = {'textures/grain.png':'sha256:'+'a'.repeat(64)}
  const result = await prepareProjectModules({entry:'src/main.js',files,assets})
  assert.ok(result.files['src/main.js'].includes('"@ihome/asset/textures/grain.png"'))
  assert.ok(result.files['src/main.js'].includes('new URL(globalThis.__ihomeProjectAssets["textures/grain.png"])'))
  assert.deepEqual(result.assets, assets)
})

test('Unicode and space-containing paths preserve exact bare import-map keys and asset URL lookup',async()=>{
 const files={'户型 方案/入口.js':"import { value } from '../家具 模块/沙发.js'; import wood from '../本地 素材/木纹 地板.jpg'; export const image = new URL('../本地 素材/木纹 地板.jpg', import.meta.url);",'家具 模块/沙发.js':'export const value=1;'}
 const result=await prepareProjectModules({entry:'户型 方案/入口.js',files,assets:{'本地 素材/木纹 地板.jpg':'sha256:'+'a'.repeat(64)}})
 assert.ok(result.files['户型 方案/入口.js'].includes('"@ihome/project/家具 模块/沙发.js"'))
 assert.ok(result.files['户型 方案/入口.js'].includes('"@ihome/asset/本地 素材/木纹 地板.jpg"'))
 assert.ok(result.files['户型 方案/入口.js'].includes('globalThis.__ihomeProjectAssets["本地 素材/木纹 地板.jpg"]'))
 assert.equal(result.entry,'户型 方案/入口.js')
})
