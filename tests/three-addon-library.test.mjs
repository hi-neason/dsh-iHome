import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, stat, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { buildThreeAddonLibrary } from '../scripts/three-addon-library.mjs'
import { prepareProjectModules } from '../src/three-project-compiler.ts'
import { canonicalThreeAddon, loadThreeAddonLibraries } from '../src/three-addon-library.ts'
const require=createRequire(import.meta.url)
let directory,library
before(async()=>{directory=await mkdtemp(join(tmpdir(),'ihome-addons-'));library=join(directory,'three-addons');await buildThreeAddonLibrary({outdir:library})})
after(async()=>{await rm(directory,{recursive:true,force:true})})
const entry=`import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
export {EffectComposer,RenderPass,UnrealBloomPass,RoomEnvironment,ConvexGeometry};`
const project={entry:'main.js',files:{'main.js':entry}}
test('source compiler localizes official WebGL imports and sends only their complete dependency closure',async()=>{
 const prepared=await prepareProjectModules(project,{libraryDirectory:library})
 assert.ok(prepared.files['main.js'].includes('three/addons/postprocessing/RenderPass.js'))
 const manifest=JSON.parse(await readFile(join(library,'index.json'),'utf8'))
 assert.ok(Object.keys(prepared.libraries).length < Object.keys(manifest.modules).length)
 for(const name of ['postprocessing/EffectComposer.js','postprocessing/RenderPass.js','postprocessing/UnrealBloomPass.js','environments/RoomEnvironment.js','geometries/ConvexGeometry.js']) assert.ok(prepared.libraries['three/addons/'+name])
 for(const id of Object.keys(prepared.libraries)) for(const dependency of manifest.modules[id].imports) assert.ok(prepared.libraries[dependency] || ['three/addons/controls/OrbitControls.js','three/addons/geometries/RoundedBoxGeometry.js','three/addons/loaders/GLTFLoader.js'].includes(dependency),dependency)
 assert.deepEqual(project.files,{'main.js':entry})
 assert.equal((await prepareProjectModules({entry:'main.js',files:{'main.js':"import * as THREE from 'three';"}})).libraries,undefined)
})
test('old builtins and examples aliases work without opening the offline library',async()=>{
 const prepared=await prepareProjectModules({entry:'main.js',files:{'main.js':"import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';"}},{libraryDirectory:'/nonexistent'})
 assert.equal(prepared.libraries,undefined)
 assert.ok(prepared.files['main.js'].includes('three/addons/controls/OrbitControls.js'))
 assert.equal(canonicalThreeAddon('three/examples/jsm/geometries/ConvexGeometry.js'),'three/addons/geometries/ConvexGeometry.js')
 assert.throws(()=>canonicalThreeAddon('three/addons/../escape.js'),/路径/)
})
test('unsupported decoder and external packages fail explicitly',async()=>{
 for(const id of ['three/addons/loaders/DRACOLoader.js','three/addons/loaders/KTX2Loader.js','three/addons/loaders/3DMLoader.js']) await assert.rejects(loadThreeAddonLibraries([id],library),/不支持/)
 await assert.rejects(prepareProjectModules({entry:'main.js',files:{'main.js':"import thing from 'external-package';"}},{libraryDirectory:library}),/未提供/)
})
test('installed standalone CJS compiler resolves its adjacent library with no npm dependencies',async()=>{
 const destination=join(directory,'three-project-compiler.cjs')
 await build({entryPoints:['src/three-project-compiler.ts'],outfile:destination,bundle:true,platform:'node',format:'cjs',minify:true,logLevel:'silent'})
 assert.ok((await stat(destination)).size>0)
 const compiler=require(destination)
 const prepared=await compiler.prepareProjectModules(project)
 assert.ok(prepared.libraries['three/addons/postprocessing/EffectComposer.js'])
 assert.ok(prepared.libraries['three/addons/environments/RoomEnvironment.js'])
})

test('repeat builds remove stale modules and preserve license notices and deterministic manifests',async()=>{
 const original=await readFile(join(library,'index.json'),'utf8')
 await writeFile(join(library,'modules/obsolete.js'),'stale')
 await buildThreeAddonLibrary({outdir:library})
 await assert.rejects(stat(join(library,'modules/obsolete.js')))
 assert.equal(await readFile(join(library,'index.json'),'utf8'),original)
 assert.ok(!original.includes(directory))
 assert.match(await readFile(join(library,'LICENSE.txt'),'utf8'),/MIT License/)
 assert.match(await readFile(join(library,'THIRD_PARTY_NOTICES.txt'),'utf8'),/fflate/)
 assert.match(await readFile(join(library,'modules/libs/fflate.module.js'),'utf8'),/Licensed under MIT/)
})
test('unused project modules do not inject their addon dependencies',async()=>{
 const result=await prepareProjectModules({entry:'main.js',files:{'main.js':'export const value=1;','unused.js':entry}},{libraryDirectory:library})
 assert.equal(result.libraries,undefined)
})
