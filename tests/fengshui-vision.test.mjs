import test from 'node:test'
import assert from 'node:assert/strict'
import { parseFengVision, validateFengVision } from '../src/fengshui-vision.ts'

const finding = () => ({ topic: 'entry', title: '入户视线', observation: '入户门与阳台门在同侧可见。',
  advice: '请结合实际开门位置核对隐私。', status: 'check', points: [{ x: .25, z: .8 }, { x: .3, z: .2 }] })
const encode = findings => JSON.stringify({ findings })

test('full-house vision preserves distinct rooms, positive findings, unknowns and precise coordinates', () => {
  const bedroom = { ...finding(), topic: 'bed', title: '主卧床头', status: 'keep', points: [{ x: .72, z: .41 }] }
  const unknown = { ...finding(), topic: 'layout', title: '北向待确认', status: 'unknown', points: [] }
  const parsed = parseFengVision(encode([finding(), bedroom, unknown]))
  assert.deepEqual(parsed.map(f => f.id), ['vision-1', 'vision-2', 'vision-3'])
  assert.deepEqual(parsed[0].points, finding().points)
  assert.equal(parsed[1].status, 'keep')
  assert.deepEqual(parsed[2].points, [])
  assert.deepEqual(validateFengVision(parsed), parsed)
  const copy = validateFengVision(parsed)
  copy[0].points[0].x = .9
  assert.equal(parsed[0].points[0].x, .25)
})

test('accepts a complete JSON fence and rejects prose, malformed envelopes, and model-supplied ids', () => {
  const raw = encode([finding()])
  assert.deepEqual(parseFengVision('```json\n' + raw + '\n```'), parseFengVision(raw))
  assert.deepEqual(parseFengVision('```\n' + raw + '\n```'), parseFengVision(raw))
  for (const input of ['', 'Here is the result ' + raw, '{"findings":', 'null', '[]', '{"findings":[]}',
    JSON.stringify({ findings: [finding()], tool: 'execute' }), encode([{ ...finding(), id: 'injected' }]),
    encode([{ ...finding(), tool: 'execute' }]), 'x'.repeat(80001)]) assert.throws(() => parseFengVision(input))
})

test('rejects invalid coordinates instead of silently clamping or relocating markers', () => {
  for (const point of [{ x: -.01, z: .2 }, { x: 1.01, z: .2 }, { x: 500, z: 300 }, { x: '.5', z: .2 },
    { x: .5, y: .2 }, { x: NaN, z: .2 }, { x: Infinity, z: .2 }, { x: .5, z: .2, label: 'extra' }, null]) {
    assert.throws(() => validateFengVision([{ ...finding(), id: 'v1', points: [point] }]))
  }
  const edges = [{ x: 0, z: 1 }, { x: 1, z: 0 }]
  assert.deepEqual(parseFengVision(encode([{ ...finding(), points: edges }]))[0].points, edges)
  assert.throws(() => parseFengVision(encode([{ ...finding(), points: [...edges, edges[0]] }])))
})

test('limits findings and text and rejects unknown categories, missing fields and duplicate ids', () => {
  assert.equal(parseFengVision(encode(Array.from({ length: 20 }, finding))).length, 20)
  assert.throws(() => parseFengVision(encode(Array.from({ length: 21 }, finding))))
  for (const patch of [{ topic: 'career' }, { status: 'safe' }, { title: ' ' }, { title: '字'.repeat(101) },
    { observation: '字'.repeat(1201) }, { advice: null }, { points: undefined }]) {
    assert.throws(() => parseFengVision(encode([{ ...finding(), ...patch }])))
  }
  assert.throws(() => validateFengVision([{ ...finding(), id: 'a' }, { ...finding(), id: 'a' }]))
})

test('the vision contract covers all ten checks and preserves valid check identifiers', async () => {
  const { checklist } = await import('../src/fengshui-checklist.ts')
  const { fengVisionPrompt } = await import('../src/fengshui-vision.ts')
  const findings = checklist.map(c => ({...finding(),checkId:c.id,topic:c.topic}))
  for (const item of checklist) assert.ok(fengVisionPrompt.includes(item.id + ' / ' + item.topic))
  const parsed = parseFengVision(encode(findings))
  assert.deepEqual(parsed.map(f => f.checkId),checklist.map(c => c.id))
  assert.deepEqual(validateFengVision(parsed),parsed)
  for (const checkId of ['missing','',null,7])
    assert.throws(() => parseFengVision(encode([{...finding(),checkId}])))
  assert.throws(() => parseFengVision(encode([{...finding(),checkId:'door-bed'}])))
  assert.throws(() => validateFengVision([{...finding(),id:'v1',checkId:'door-bed'}]))
})
