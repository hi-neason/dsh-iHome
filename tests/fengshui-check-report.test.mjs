import assert from 'node:assert/strict'
import test from 'node:test'
import { checkReport } from '../src/fengshui-check-report.ts'
import { checklist } from '../src/fengshui-checklist.ts'
import { analyzeFloor } from '../src/fengshui-spatial.ts'
import { reportMarkers } from '../src/fengshui-overview.ts'
import { demoPlan } from '../src/fengshui-sample.ts'

const finding = (id, checkId, status, points = [{x:.2,z:.4}]) => ({id,checkId,status,points,
  topic:checklist.find(c => c.id === checkId).topic,title:id,observation:id+' 可见事实',advice:id+' 核对建议'})
const source = findings => ({name:'回归户型',image:{},scanState:'checked',findings,pins:[],measures:[]})

test('a checklist report includes all ten rows, counts and stable badges across repeated rooms', () => {
  const report = checkReport(source([
    finding('主卧','door-bed','check'),
    finding('次卧','door-bed','keep'),
    finding('灶水','kitchen-water','keep'),
    finding('北向','orientation','unknown',[]),
  ]))
  assert.equal(report.rows.length,10)
  assert.deepEqual(report.counts.map(c => c.count),[1,1,8])
  assert.deepEqual(report.rows.find(r => r.id === 'door-bed').badges,['A','B'])
  assert.deepEqual(report.rows.find(r => r.id === 'kitchen-water').badges,['C'])
  assert.deepEqual(report.rows.find(r => r.id === 'orientation').badges,[])
  assert.match(report.body,/建议复核 1 项 · 可以保留 1 项 · 待确认 8 项/)
  assert.match(report.body,/图中 A、B/)
  assert.match(report.body,/主卧 可见事实\n次卧 可见事实/)
  for (const item of checklist) assert.ok(report.body.includes(item.title))
  assert.match(report.body,/10　核对北向与住宅方位/)
})

test('a source-based floor without bounds uses its image findings instead of stale geometry', () => {
  const floor = demoPlan().model.floors[0]
  floor.source = 'export function buildFloor() {}'
  const report = checkReport({...source([finding('图上入户','entry-sightline','keep')]),floor})
  assert.match(report.note,/AI 识图/)
  assert.equal(report.rows[0].status,'keep')
  assert.match(report.rows[0].observation,/图上入户/)
  assert.equal(report.rows.find(r => r.id === 'door-bed').status,'unknown')
  assert.deepEqual(report.counts.map(c => c.count),[0,1,9])
})

test('unlocated observations and missing findings do not acquire fabricated badges or passes', () => {
  const report = checkReport(source([finding('未定位','overhead-beam','unknown',[])]))
  assert.ok(report.rows.every(r => r.status === 'unknown' && r.badges.length === 0))
  assert.deepEqual(report.counts.map(c => c.count),[0,0,10])
  assert.doesNotMatch(report.body,/图中/)
})

test('selecting a structured plan, waiting, cancelling or failing never produces a checklist report', () => {
  const floor = demoPlan().model.floors[0]
  const plan = {...source(analyzeFloor(floor)),floor,image:{bounds:{x:-1,z:-1,width:12,depth:9}}}
  assert.ok(plan.findings.some(f => f.checkId))
  for (const scanState of [undefined,'running','complete']) assert.equal(checkReport({...plan,scanState}),undefined)
  assert.equal(checkReport({...plan,scanState:undefined,scanError:'模型不可用'}),undefined)
  assert.equal(checkReport(source([])),undefined)
  assert.equal(checkReport(source([{...plan.findings[0],checkId:undefined}])),undefined)
})

test('completed AI evidence takes precedence over local geometry and keeps image positions in the archive', () => {
  const floor = demoPlan().model.floors[0]
  const ai = finding('视觉检查','door-bed','keep')
  const plan = {...source([ai]),floor,imageId:'demo',image:{bounds:{x:-1,z:-1,width:12,depth:9}}}
  const result = checkReport(plan)
  assert.equal(result.rows[2].status,'keep')
  assert.match(result.rows[2].observation,/视觉检查/)
  assert.equal(result.rows[0].status,'unknown')
  assert.match(result.note,/AI 识图/)
  assert.deepEqual(reportMarkers([plan]),[{imageId:'demo',x:.2,y:.4,label:'视觉检查'}])
})
