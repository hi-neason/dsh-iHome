import test from 'node:test'
import assert from 'node:assert/strict'
import { assessDesign, consultDraft, evidenceText } from '../src/fengshui-assessment.ts'
import { demoPlan } from '../src/fengshui-sample.ts'
import { validateDesignModel } from '../src/design-model.ts'
import { parseExpertRequest } from '../src/expert-request.ts'
import { allowedExpertTools } from '../src/expert-dispatch.ts'
import { iHomeWorkspacePath } from '../src/ihome-workspace-path.ts'

test('the standalone example is valid and produces actionable references without changing any design', () => {
  const sample = demoPlan()
  validateDesignModel(sample.model)
  const state = { activeId: sample.id, designs: [sample], revision: 42 }
  const snapshot = structuredClone(state)
  const assessment = assessDesign(state, {})
  assert.equal(assessment.revision, 42)
  for (const topic of ['entry','wealth','bed','kitchen']) assert.ok(assessment.findings.some(f => f.topic === topic && f.points.length))
  assert.deepEqual(state, snapshot)
  assert.throws(() => assessDesign(state, { floorId: 'unknown' }))
  assert.throws(() => assessDesign(state, { designId: 'deleted' }))
  assert.throws(() => assessDesign(state, { model: sample.model }))
  sample.model.project = { entry:'entry.js', files:{} }
  assert.deepEqual(assessDesign(state, {}).findings, [])
})

test('draft labels sources, orientation and preserved conditions, and routes through the real slash matcher', () => {
  const a = { name: '卧室', pins:[{ x: .65, y: .4, label: '床头' }], measures:[], center:{x:.2,y:.6}, north:0, imageId:'ref1' }
  const b = { name: '次卧', pins:[], measures:[], designId:'house2', revision:2, floor:{id:'floor2'}, imageId:'ref2' }
  const prompt = consultDraft('compare', 'bed', [a,b], '如何选', '不拆墙')
  assert.equal(parseExpertRequest(prompt).expert, 'ihome-fengshui-master')
  for (const term of ['A｜卧室', 'B｜次卧', 'ref1', 'ref2', '65%', '0°', '20%', '未确认指北', '不拆墙', 'floor2', 'house2']) assert.ok(prompt.includes(term))
  assert.ok(!evidenceText(b).includes('0°'))
  assert.match(consultDraft('review','family',[], '取消收纳？', ''), /原建议[\s\S]*沟通[\s\S]*取消收纳/)
  assert.match(consultDraft('home','entry', [{ ...a, name: '演示户型' }], '', ''), /不读取家庭档案/)
})

test('spatial tool restricted to iHome main and fengshui child', () => {
  const ctx = provider => ({ agent:{ session:{header:{cwd:iHomeWorkspacePath(), ...(provider && { parentSession:'p', delegationDepth:1 })},
    snapshotEvents:()=>provider ? [{type:'subagent/descriptor',data:{provider,version:3,mode:'continuable'}}]:[] } } })
  const has = c=>allowedExpertTools(c).has('ihome_analyze_fengshui')
  assert.equal(has(ctx()),true)
  assert.equal(has(ctx('ihome-fengshui-expert')),true)
  assert.equal(has(ctx('ihome-task-expert')),false)
  assert.equal(has({agent:{session:{header:{cwd:'/elsewhere'}}}}),false)
})
