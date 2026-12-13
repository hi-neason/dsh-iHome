import assert from 'node:assert/strict'
import test from 'node:test'
import { checklist, evaluateChecklist } from '../src/fengshui-checklist.ts'
import { analyzeFloor } from '../src/fengshui-spatial.ts'
import { demoPlan } from '../src/fengshui-sample.ts'

const lookup = rows => Object.fromEntries(rows.map(row => [row.id, row]))
const observation = (id, checkId, status = 'keep') => ({ id, checkId, status, topic:'bed', title:id,
  observation:id+' 可见事实', advice:id+' 具体建议', points:[{x:.4,z:.6}] })

test('the full checklist reports missing data without approving unobserved spaces', () => {
  const rows = evaluateChecklist({ findings:[] })
  assert.equal(rows.length,10)
  assert.equal(new Set(checklist.map(c=>c.id)).size,10)
  assert.ok(rows.every(r => r.status === 'unknown' && r.findingIds.length === 0 && r.observation && r.advice))
  const old = observation('old', undefined)
  assert.ok(evaluateChecklist({findings:[old]}).every(r=>r.status === 'unknown'))
})

test('structured floor evaluation uses complete geometry and keeps unmodelled mirror and headboard data unknown', () => {
  const floor = demoPlan().model.floors[0], original = structuredClone(floor)
  const findings = analyzeFloor(floor)
  assert.equal(findings.find(f => f.topic === 'entry').checkId, 'entry-sightline')
  const rows = lookup(evaluateChecklist({floor,findings:[]}))
  assert.equal(rows['entry-sightline'].status,'check')
  assert.equal(rows['door-bed'].status,'check')
  assert.equal(rows['kitchen-water'].status,'check')
  for (const id of ['bed-head','mirror-facing','overhead-beam','circulation','wealth-corner','orientation'])
    assert.equal(rows[id].status,'unknown')
  assert.ok(rows['entry-sightline'].findingIds.length)
  assert.deepEqual(floor,original)
})

test('mixed bedroom results keep individual evidence and the highest outstanding severity', () => {
  const findings = [observation('主卧','door-bed'), observation('次卧','door-bed','unknown')]
  let row = lookup(evaluateChecklist({findings}))['door-bed']
  assert.equal(row.status,'unknown')
  assert.deepEqual(row.findingIds,['主卧','次卧'])
  assert.match(row.observation,/主卧.*\n次卧/)
  findings.push(observation('儿童房','door-bed','check'))
  row = lookup(evaluateChecklist({findings}))['door-bed']
  assert.equal(row.status,'check')
  assert.deepEqual(row.findingIds,['主卧','次卧','儿童房'])
  assert.equal(lookup(evaluateChecklist({findings}))['mirror-facing'].status,'unknown')
})

test('north notation does not fabricate sitting direction or a complete orientation check', () => {
  const unknown = lookup(evaluateChecklist({findings:[],north:90}))['orientation']
  assert.equal(unknown.status,'unknown')
  assert.match(unknown.observation,/90°.*核实/)
  for (const north of [NaN,Infinity,-1,360])
    assert.equal(lookup(evaluateChecklist({findings:[],north}))['orientation'].observation, checklist.at(-1).observation)
})

test('source, empty and oversized floors cannot reuse stale geometry as a pass', () => {
  const floor = demoPlan().model.floors[0]
  const findings = analyzeFloor(floor)
  floor.source = 'export function buildFloor() {}'
  assert.ok(evaluateChecklist({floor,findings}).every(r=>r.status==='unknown'))
  delete floor.source
  floor.openings = Array.from({length:101},(_,i)=>({...floor.openings[0],id:'door'+i}))
  assert.ok(evaluateChecklist({floor,findings}).every(r=>r.status==='unknown'))
  assert.ok(evaluateChecklist({floor:{...floor,walls:[],items:[],openings:[]},findings}).every(r=>r.status==='unknown'))
})

test('negative results are limited to valid represented geometry and invalid openings stay unknown', () => {
  const floor = demoPlan().model.floors[0]
  const window = floor.openings.find(o=>o.name==='阳台窗')
  window.offset = 3
  window.width = 1
  // The other windows do not align with the entrance either.
  const rows = lookup(evaluateChecklist({floor,findings:[]}))
  assert.equal(rows['entry-sightline'].status,'keep')
  assert.match(rows['entry-sightline'].observation,/仅覆盖模型中的开口/)
  floor.openings.push({...window,id:'invalid',wallId:'missing'})
  assert.equal(lookup(evaluateChecklist({floor,findings:[]}))['entry-sightline'].status,'unknown')
})

test('unnamed internal doors and an entrance alone cannot approve bedroom relationships', () => {
  const floor = demoPlan().model.floors[0]
  floor.openings = floor.openings.filter(o => o.name === '入户门' || o.name === '厨房门')
  floor.openings.forEach((o,i) => { o.name = '门' + i })
  let rows = lookup(evaluateChecklist({floor,findings:[]}))
  assert.equal(rows['door-facing'].status,'unknown')
  assert.equal(rows['door-bed'].status,'unknown')
  floor.openings = floor.openings.slice(0,1)
  floor.openings[0].name = '入户门'
  rows = lookup(evaluateChecklist({floor,findings:[]}))
  assert.equal(rows['door-bed'].status,'unknown')
})

test('a negative door relationship requires named room and bathroom doors', () => {
  const floor = demoPlan().model.floors[0]
  floor.items = []
  const rows = lookup(evaluateChecklist({floor,findings:[]}))
  assert.equal(rows['door-facing'].status,'keep')
  assert.match(rows['door-facing'].observation,/仅覆盖已录入的门/)
  floor.openings.find(o => o.name === '卫浴门').name = '门2'
  assert.equal(lookup(evaluateChecklist({floor,findings:[]}))['door-facing'].status,'unknown')
})
