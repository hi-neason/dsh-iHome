import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { createHash } from 'node:crypto'
import { zipSync, unzipSync } from 'three/addons/libs/fflate.module.js'
const bundle=await build({entryPoints:['src/three-project-files.ts'],bundle:true,platform:'node',format:'esm',write:false})
const {inspectSourceFiles,readSourceZip,importSourceProject,exportSourceProject}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'))
const file=(path,text)=>({path,blob:new Blob([text])})
const hash=async blob=>'sha256:'+createHash('sha256').update(Buffer.from(await blob.arrayBuffer())).digest('hex')
const encoder=new TextEncoder()
test('single source, directory modules and ambiguous custom entry discovery',async()=>{
 assert.equal((await inspectSourceFiles([file('demo.mjs','export function createScene(){}')])).suggestedEntry,'demo.mjs')
 const directory=await inspectSourceFiles([file('src/main.js',"import './model.js'"),file('src/model.js',''),file('node_modules/huge.js','ignored'),file('.git/internal.js','ignored')])
 assert.equal(directory.suggestedEntry,'src/main.js');assert.equal(directory.entries.length,2)
 const ambiguous=await inspectSourceFiles([file('a.js',''),file('b.js','')])
 assert.equal(ambiguous.suggestedEntry,undefined)
 const named=await importSourceProject(ambiguous,'b.js',async()=>assert.fail('no assets'))
 assert.equal(named.model.project.entry,'b.js');assert.equal(named.versions.length,0)
 await assert.rejects(importSourceProject(ambiguous,'missing.js',async()=>assert.fail('no assets')),/入口/)
})
test('source ZIP is directly readable and round-trips custom entry, floors and actual asset bytes',async()=>{
 const image=new Blob(['local jpg bytes']),id=await hash(image)
 const floors=[{id:'ground',name:'一层',elevation:0,height:2.8,walls:[],openings:[],items:[]},{id:'upper',name:'二层',elevation:3,height:3,walls:[],openings:[],items:[]}]
 const scheme={id:'scheme',name:'复式',versions:[],model:{floors,project:{entry:'custom/start.mjs',files:{'custom/start.mjs':"import img from '../textures/a.jpg';",'helpers.js':'export const value=1;'},assets:{'textures/a.jpg':id,'textures/alias.jpg':id}}}}
 let reads=0
 const archive=await exportSourceProject(scheme,async key=>{assert.equal(key,id);reads++;return image})
 assert.equal(reads,1)
 const raw=unzipSync(new Uint8Array(await archive.arrayBuffer()))
 assert.equal(new TextDecoder().decode(raw['custom/start.mjs']),scheme.model.project.files['custom/start.mjs'])
 assert.equal(new TextDecoder().decode(raw['textures/a.jpg']),'local jpg bytes')
 const prepared=await inspectSourceFiles(await readSourceZip(archive))
 assert.equal(prepared.suggestedEntry,'custom/start.mjs');assert.equal(prepared.name,'复式')
 let writes=0
 const restored=await importSourceProject(prepared,prepared.suggestedEntry,async blob=>{writes++;return hash(blob)})
 assert.equal(writes,1);assert.deepEqual(restored.model,scheme.model)
 await assert.rejects(exportSourceProject(scheme,async()=>new Blob(['wrong'])),/校验/)
})
test('ZIP and directory validation reject traversal, duplicates, oversized sources and malformed metadata',async()=>{
 for(const entries of [[file('../a.js','')],[file('A.js',''),file('a.js','')],[file('big.js','x'.repeat(256*1024+1))],[file('main.js',''),file('ihome.project.json','{"entry":"missing.js"}')]]) await assert.rejects(inspectSourceFiles(entries))
 const traversal=new Blob([zipSync({'../a.js':encoder.encode('')})])
 await assert.rejects(readSourceZip(traversal),/不安全/)
 const oversized=new Blob([zipSync({'big.js':encoder.encode('x'.repeat(256*1024+1))})])
 await assert.rejects(readSourceZip(oversized),/大小/)
 const duplicate=new Blob([zipSync({'A.js':encoder.encode(''),'a.js':encoder.encode('')})])
 await assert.rejects(readSourceZip(duplicate),/重复/)
 await assert.rejects(readSourceZip(new Blob(['not a zip'])))
})
test('metadata can identify a wrapped ZIP root and is validated before saving media',async()=>{
 const prepared=await inspectSourceFiles([file('project/src/main.js',''),file('project/ihome.project.json',JSON.stringify({entry:'src/main.js',name:'包内工程'}))])
 assert.equal(prepared.suggestedEntry,'src/main.js')
 assert.equal(prepared.name,'包内工程')
 await assert.rejects(inspectSourceFiles([file('main.js',''),file('ihome.project.json',JSON.stringify({entry:'main.js',floors:[]}))]),/至少/)
})

test('Chinese directory and ZIP files with internal spaces round-trip without URI encoding',async()=>{
 const texture=new Blob(['texture']),id=await hash(texture)
 const prepared=await inspectSourceFiles([file('入口 模块.js',"import './家具 模块/沙发.js';"),file('家具 模块/沙发.js','export const chair=1;'),{path:'本地 贴图/木纹 地板.jpg',blob:texture}])
 assert.ok(prepared.entries.includes('入口 模块.js'))
 const design=await importSourceProject(prepared,'入口 模块.js',hash)
 assert.equal(design.model.project.assets['本地 贴图/木纹 地板.jpg'],id)
 const zip=await exportSourceProject(design,async()=>texture)
 const restored=await inspectSourceFiles(await readSourceZip(zip))
 assert.equal(restored.suggestedEntry,'入口 模块.js')
 assert.deepEqual(Object.keys(restored.files),Object.keys(prepared.files))
 assert.equal(restored.assets[0].path,'本地 贴图/木纹 地板.jpg')
})
