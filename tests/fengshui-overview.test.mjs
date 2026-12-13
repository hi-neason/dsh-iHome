import test from 'node:test'
import assert from 'node:assert/strict'
import { findingIndex, mapFindings, markerName, reportMarkers } from '../src/fengshui-overview.ts'
import { demoPlan } from '../src/fengshui-sample.ts'
import { analyzeFloor } from '../src/fengshui-spatial.ts'
import { consultDraft } from '../src/fengshui-assessment.ts'
import { scanFengPlan } from '../src/fengshui-client.ts'

const multi = [
  { id: 'a', title: '主卧床位', topic: 'bed', observation: '床在门侧', advice: '保留通道', status: 'keep', points: [{ x: .35, z: .36 }] },
  { id: 'b', title: '北向待确认', topic: 'layout', observation: '未见指北', advice: '补充指北', status: 'unknown', points: [] },
  { id: 'c', title: '次卧床位', topic: 'bed', observation: '床在窗下', advice: '核对开窗', status: 'check', points: [{ x: .6, z: .7 }, { x: .8, z: .9 }] },
]

test('one geometric plan maps all located topics, including both candidate corners, onto the same image', () => {
  const results = analyzeFloor(demoPlan().model.floors[0])
  const entries = mapFindings(results, { x: -.5, z: -.5, width: 11, depth: 8 })
  assert.deepEqual(entries.map(e => e.finding.topic), ['entry','bed','kitchen','wealth','layout'])
  assert.deepEqual(entries.map(e => e.badge), ['A','B','C','D',''])
  assert.equal(entries[3].points.length, 3)
  assert.ok(entries[0].points.every(p => p.x > .2 && p.x < .25))
  assert.equal(entries[4].anchor, undefined)
  assert.equal(markerName(26), 'AA')
})

test('vision preserves separate bedroom observations and skips unlocated points consistently in reports and chat', () => {
  const input = { imageId:'room', image:{}, findings:multi }
  const entries = mapFindings(multi)
  assert.deepEqual(entries.map(e => e.badge), ['A','','B'])
  assert.deepEqual(reportMarkers([input]), [
    { imageId:'room', x:.35, y:.36, label:'主卧床位' }, { imageId:'room', x:.8, y:.9, label:'次卧床位' }
  ])
  const draft = consultDraft('home','bed',[{ name:'平面', pins:[], measures:[], locationIndex:findingIndex(multi) }], 'B 在哪里？', '')
  assert.match(draft,/A 主卧床位.*B 次卧床位/)
  assert.match(draft,/入户玄关.*厨房灶水.*卫浴.*明财位/)
  assert.equal(reportMarkers([{ ...input, findings: Array(20).fill(multi[0]) }]).length,20)
})

test('a single session-bound preview request returns all topics and rejects invalid or cancelled responses', async () => {
  const previous = globalThis.__DSH_TRANSPORT__
  const signal = new AbortController()
  const blob = new Blob(['preview'], { type:'image/jpeg' })
  let count = 0
  globalThis.__DSH_TRANSPORT__ = { async fetch(path, init) {
    assert.equal(path, 'api/ihome/fengshui-scan?sessionId=home%20A')
    assert.equal(init.signal,signal.signal)
    assert.equal(init.body,blob)
    assert.equal(init.method,'POST')
    count++
    return Response.json({findings: count === 1 ? multi : [{ ...multi[0], points:[{ x:1.4,z:0 }] }]})
  }}
  try {
    assert.deepEqual(await scanFengPlan('home A',blob,signal.signal), multi)
    assert.equal(count,1)
    await assert.rejects(scanFengPlan('home A',blob,signal.signal),/格式/)
    signal.abort()
    await assert.rejects(scanFengPlan('home A',blob,signal.signal),{ name:'AbortError' })
    assert.equal(count,2)
  } finally { globalThis.__DSH_TRANSPORT__ = previous }
})
