import test from 'node:test'
import assert from 'node:assert/strict'
import { validateThreeProject, validateThreeProjectPath, threeProjectLimits } from '../src/three-project.ts'
import { createDesignState, applyDesignCommand, validateDesignState, validateDesignModel } from '../src/design-model.ts'
import { exportDesignProject, importDesignProject } from '../src/design-project.ts'
const project = () => ({entry:'main.js',files:{'main.js':"import * as THREE from 'three'; import { sofa } from './furniture/sofa.mjs'; export async function createScene({scene,floors}) { scene.add(sofa()); return { update(time,delta){}, dispose(){} }; }",'furniture/sofa.mjs':"import * as THREE from 'three'; export const sofa=()=>new THREE.Group();"}})
test('project validates and clones canonical files with explicit size/count limits',()=>{
 const input=project(), parsed=validateThreeProject(input)
 assert.deepEqual(parsed,input);parsed.files['main.js']='changed';assert.notEqual(parsed.files['main.js'],input.files['main.js'])
 for(const path of ['/a.js','../a.js','a/../b.js','./a.js','a//b.js','a\\b.js','https://a.js','a.js?x','a.js#x','a.ts','a/%2e.js','a/./b.js']) assert.throws(()=>validateThreeProjectPath(path),path)
 assert.throws(()=>validateThreeProject({...input,entry:'missing.js'}),/入口/)
 assert.throws(()=>validateThreeProject({...input,extra:true}))
 assert.throws(()=>validateThreeProject({entry:'a.js',files:{'a.js':'中'.repeat(threeProjectLimits.fileBytes/3+1)}}),/256/)
 assert.throws(()=>validateThreeProject({entry:'a0.js',files:Object.fromEntries(Array.from({length:65},(_,i)=>['a'+i+'.js','']))}),/64/)
 assert.throws(()=>validateThreeProject({entry:'a0.js',files:Object.fromEntries(Array.from({length:9},(_,i)=>['a'+i+'.js','a'.repeat(threeProjectLimits.fileBytes)]))}),/2 MiB/)
})
test('project copy/reload/undo and portable JSON exchange preserve source without undo leakage',async()=>{
 let state=createDesignState(),id=state.activeId
 const model=structuredClone(state.designs[0].model);model.project=project()
 state=applyDesignCommand(state,{action:'replace',designId:id,expectedRevision:0,model})
 const original=structuredClone(state.designs[0].model), edit=structuredClone(original)
 edit.project.files['furniture/sofa.mjs']+='\n// revised furniture'
 state=applyDesignCommand(state,{action:'replace',designId:id,expectedRevision:1,model:edit})
 state=validateDesignState(JSON.parse(JSON.stringify(state)))
 state=applyDesignCommand(state,{action:'copy',designId:id,expectedRevision:2})
 const copy=state.designs.find(d=>d.id===state.activeId)
 assert.deepEqual(copy.model,edit);assert.equal(copy.previousModel,undefined)
 const file=await exportDesignProject(copy,async()=>assert.fail('project has no assets'))
 const imported=await importDesignProject(file,async()=>assert.fail('project has no assets'))
 assert.deepEqual(imported.model,edit)
 state=applyDesignCommand(state,{action:'undo',designId:id,expectedRevision:3})
 assert.deepEqual(state.designs[0].model,original)
 assert.deepEqual(state.designs.find(d=>d.id===copy.id).model,edit)
 assert.throws(()=>applyDesignCommand(state,{action:'undo',designId:id,expectedRevision:3}),/更新/)
})
test('project cannot silently hide legacy geometry, source or local media',()=>{
 for(const apply of [
  floor=>floor.source='export function buildFloor(THREE) {const g=new THREE.Group();return g;}',
  floor=>floor.walls.push({id:'wall',name:'wall',x1:0,z1:0,x2:1,z2:0,thickness:0.1}),
  floor=>floor.reference={assetId:'sha256:'+'a'.repeat(64),name:'plan',x:0,z:0,width:10,depth:10},
  floor=>floor.assets=[{id:'asset',name:'chair',assetId:'sha256:'+'b'.repeat(64),x:0,y:0,z:0,scale:1,rotation:0}],
 ]) {
  const model=createDesignState().designs[0].model;model.project=project();apply(model.floors[0])
  assert.throws(()=>validateDesignModel(model),/不能|旧/)
 }
})

test('local asset mappings validate paths, identities and bounds without changing empty-project shape',()=>{
 const input=project(),id='sha256:'+'a'.repeat(64)
 assert.deepEqual(validateThreeProject({...input,assets:{}}),input)
 const withAssets={...input,assets:{'textures/wood.jpg':id,'models/chair.GLB':id}}
 const parsed=validateThreeProject(withAssets)
 assert.deepEqual(parsed,withAssets);parsed.assets['textures/wood.jpg']='sha256:'+'b'.repeat(64)
 assert.equal(withAssets.assets['textures/wood.jpg'],id)
 for(const path of ['../wood.jpg','/wood.jpg','a//b.png','a/./b.glb','a\\b.jpg','a.png?x','wood.svg','chair.gltf','a/%20.png']) assert.throws(()=>validateThreeProject({...input,assets:{[path]:id}}),path)
 assert.throws(()=>validateThreeProject({...input,assets:{'a.png':'https://example.com/a.png'}}),/sha256/)
 assert.throws(()=>validateThreeProject({...input,assets:{'a.png':id,'A.PNG':id}}),/重复/)
 assert.throws(()=>validateThreeProject({...input,assets:Object.fromEntries(Array.from({length:33},(_,i)=>[i+'.png',id]))}),/32/)
})

test('Chinese and internal spaces are native project paths while URI/path ambiguity stays rejected',()=>{
 const id='sha256:'+'a'.repeat(64)
 const project={entry:'户型 方案/主场景.js',files:{'户型 方案/主场景.js':'export const value=1'},assets:{'本地 素材/木纹 地板.jpg':id}}
 assert.deepEqual(validateThreeProject(project),project)
 for(const path of [' /a.js','a /b.js','a/ b.js','a\u0000.js','a\u007f.js','a\u200b.js','https://例子/a.js','file:a.js','a.js?参数','a.js#区域','a%20b.js','a\uD800.js']) assert.throws(()=>validateThreeProjectPath(path),path)
})
