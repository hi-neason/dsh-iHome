import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewLibrary} from '../src/fengshui-library.ts'
import {emptyRemedy,readRemedy,remedyOptions,remedyStorageKey,remedyTask,remedyDraft} from '../src/fengshui-remedies.ts'
import {validateTaskBoard} from '../src/task-model.ts'
const row={id:'door-bed',title:'检查开门是否直对床位',status:'check',observation:'卧室入口可以看见床位',advice:'现场确认隐私与床边通道'}
const job='abcdef123456'

test('every library issue has specific evidenced remedies and unknowns ask for evidence before alterations',()=>{
  for(const rule of reviewLibrary){
    const problem={...row,id:rule.id,title:rule.title}
    const options=remedyOptions(problem)
    assert.equal(options.length,3)
    assert.match(options[1].action,/卧室入口可以看见床位/)
    assert.ok(options[0].action.includes(rule.advice))
    assert.ok(options[2].action.includes(rule.evidence))
    assert.equal(remedyOptions({...problem,status:'unknown'})[0].id,'evidence')
    assert.equal(remedyOptions({...problem,status:'keep'})[0].id,'retain')
  }
  assert.notEqual(remedyOptions(row)[0].action,remedyOptions({...row,id:'kitchen-water'})[0].action)
  assert.throws(()=>remedyOptions({...row,id:'invented'}))
})
test('progress is isolated by conversation, check and issue, and validates stored positions and values',()=>{
  const key=remedyStorageKey('session:one',job,row.id)
  assert.notEqual(key,remedyStorageKey('session',job,row.id))
  assert.notEqual(key,remedyStorageKey('session:one','123456abcdef',row.id))
  assert.notEqual(key,remedyStorageKey('session:one',job,'bed-head'))
  const value={...emptyRemedy(),option:'trial',position:{x:.3,y:.6,angle:90},taskId:'saved'}
  assert.deepEqual(readRemedy(JSON.parse(JSON.stringify(value))),value)
  for(const bad of [{...value,state:'已通过'},{...value,option:'invented'},{...value,position:{x:2,y:.2,angle:1}},{...value,position:{x:.5,y:.2,angle:NaN}},{...value,position:{x:.5,y:.2,angle:360}},{...value,taskId:5}])assert.throws(()=>readRemedy(bad))
  assert.throws(()=>remedyStorageKey('',job,row.id))
  assert.throws(()=>remedyStorageKey('home','invalid',row.id))
  assert.throws(()=>remedyStorageKey('home',job,'invalid'))
})
test('real owner tasks have stable IDs, valid dates and source evidence without automatically marking completion',()=>{
  const option=remedyOptions(row)[0]
  const progress={...emptyRemedy(),state:'已调整待复检',option:option.id}
  const task=remedyTask(job,row,option,progress,'2026-12-25','现代风 · 一层')
  assert.equal(validateTaskBoard({revision:1,tasks:[task]}).tasks[0].completed,false)
  assert.equal(task.id,remedyTask(job,row,option,progress,'','现代风 · 一层').id)
  assert.match(task.notes,/abcdef123456/)
  assert.match(task.notes,/卧室入口可以看见床位/)
  assert.match(task.notes,/完成调整后.*复检/)
  assert.throws(()=>remedyTask(job,row,option,progress,'2026-02-30','图纸'))
})
test('expert drafts route to requested specialists and include user-selected schematic positions',()=>{
  const option=remedyOptions(row)[0]
  for(const expert of ['户型设计师','选商核价分析师','财务经费专员']){
    const text=remedyDraft(expert,job,row,option,{...emptyRemedy(),position:{x:.25,y:.6,angle:30}},'方案编号 design-1 · 版本 2','现代风 · 一层')
    assert.ok(text.startsWith('/'+expert+' '))
    assert.match(text,/左 25%，上 60%，旋转 30°/)
    assert.match(text,/方案编号 design-1/)
    assert.match(text,/未经尺寸与施工核验/)
    assert.ok(text.length<12000)
  }
})
