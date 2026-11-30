import test from 'node:test'
import assert from 'node:assert/strict'
import { compareDesignModels } from '../src/design-diff.ts'
test('snapshot comparison follows renamed and resized objects and counts additions and removals', () => {
  const floor = {id:'f',name:'一楼',walls:[],items:[],openings:[]}
  const model = items => ({ floors:[{...floor,items}] })
  const a = model([{id:'a',name:'沙发',width:2},{id:'b',name:'椅子'}])
  const b = model([{id:'a',name:'长沙发',width:3},{id:'c',name:'书桌'}])
  assert.deepEqual(compareDesignModels(a,b), {added:['一楼 · 书桌'],removed:['一楼 · 椅子'],changed:['一楼 · 长沙发']})
})

test('project comparison names modified, added and removed files and changed entry',()=>{
 const floors=[{id:'f',name:'一楼',walls:[],items:[],openings:[]}]
 const before={floors,project:{entry:'a.js',files:{'a.js':'old','remove.js':'old'}}}
 const after={floors,project:{entry:'new.js',files:{'a.js':'new','new.js':'new'}}}
 assert.deepEqual(compareDesignModels(before,after),{added:['工程文件 · new.js'],removed:['工程文件 · remove.js'],changed:['工程入口','工程文件 · a.js']})
})

test('changing a mapped material identity is visible even when JavaScript is unchanged',()=>{
 const before={floors:[],project:{entry:'a.js',files:{'a.js':'same'},assets:{'wood.jpg':'sha256:'+'a'.repeat(64)}}}
 const after=structuredClone(before);after.project.assets['wood.jpg']='sha256:'+'b'.repeat(64)
 assert.deepEqual(compareDesignModels(before,after),{added:[],removed:[],changed:['工程素材 · wood.jpg']})
})
