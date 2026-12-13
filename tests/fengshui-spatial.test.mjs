import assert from 'node:assert/strict'
import test from 'node:test'
import { analyzeFloor, openingSegment } from '../src/fengshui-spatial.ts'

const wall = (id, x1, z1, x2, z2) => ({ id, name: id, x1, z1, x2, z2, thickness: .2 })
const opening = (id, wallId, offset = 1, width = 1, kind = 'door', name = id) =>
  ({ id, wallId, offset, width, kind, name, sill: kind === 'window' ? .8 : 0, height: 2 })
const item = (id, name, x, z, width = 1, depth = 1, rotation = 0, kind = 'furniture') =>
  ({ id, name, x, z, width, depth, rotation, kind, height: 1 })
function floor() {
  return { id: 'f', name: '一楼', elevation: 0, height: 3,
    walls: [wall('south', 0, 0, 6, 0), wall('north', 0, 6, 6, 6)],
    openings: [opening('entry', 'south', 1, 1, 'door', '入户门'), opening('window', 'north', 1, 2, 'window', '阳台窗')],
    items: [] }
}
const find = (f, topic) => analyzeFloor(f).filter(value => value.topic === topic)

test('opening positions follow wall direction and offset to opening start', () => {
  const f = floor()
  f.walls = [wall('diagonal', 0, 0, 3, 4)]
  assert.deepEqual(openingSegment(f, opening('d', 'diagonal', 1, 2)), [{ x: .6, z: .8 }, { x: 1.8, z: 2.4 }])
  assert.equal(openingSegment(f, opening('d', 'missing')), undefined)
  assert.equal(openingSegment(f, opening('d', 'diagonal', 4, 2)), undefined)
  assert.equal(openingSegment(f, opening('d', 'diagonal', -1, 1)), undefined)
  f.walls = [wall('zero', 0, 0, 0, 0)]
  assert.equal(openingSegment(f, opening('d', 'zero')), undefined)
})

test('aligned entrance and window produce a measured plan observation without claiming wind or fortune', () => {
  const findings = find(floor(), 'entry')
  assert.equal(findings.length, 1)
  assert.equal(findings[0].status, 'check')
  assert.match(findings[0].observation, /6\.00 米/)
  assert.match(findings[0].advice, /不证明穿堂风或财运/)
  assert.deepEqual(findings[0].points, [{ x: 1.5, z: 0 }, { x: 1.5, z: 6 }])
})

test('a solid partition blocks the sampled line, while an actual opening lets it through', () => {
  const f = floor()
  f.walls.push(wall('divider', 0, 3, 6, 3))
  assert.equal(find(f, 'entry')[0].status, 'keep')
  f.openings.push(opening('passage', 'divider', 1, 1))
  assert.equal(find(f, 'entry').find(v => v.id.endsWith(':entry:window')).status, 'check')
  // Touching the edge of a wall opening is not a clear ray.
  f.openings[2].offset = 1.5
  assert.equal(find(f, 'entry').find(v => v.id.endsWith(':entry:window')).status, 'keep')
})

test('offset, touching and nonparallel openings are not labelled directly facing', () => {
  const f = floor()
  f.openings[1].offset = 2
  assert.equal(find(f, 'entry').length, 0)
  f.walls[1] = wall('north', 6, 0, 6, 6)
  assert.equal(find(f, 'entry').length, 0)
})

test('door pairs have independent findings and stable IDs without duplicate entry pairs', () => {
  const f = floor()
  f.openings = [opening('bedroom', 'south'), opening('bathroom', 'north')]
  const a = find(f, 'door')
  assert.equal(a.length, 1)
  assert.equal(a[0].id, 'f:opening:bedroom:bathroom')
  assert.deepEqual(analyzeFloor(f), analyzeFloor(f))
})

test('a bed in the doorway projection is reported but bedside cabinets and partitioned beds are excluded', () => {
  const f = floor()
  f.items = [item('bed', '双人床', 1.5, 4, 1.8, 2), item('cabinet', '床头柜', 1.5, 2)]
  assert.equal(find(f, 'bed').length, 1)
  assert.match(find(f, 'bed')[0].observation, /4\.00 米/)
  assert.match(find(f, 'bed')[0].advice, /不是通道净宽/)
  f.items[0].x = 4
  assert.equal(find(f, 'bed').length, 0)
  f.items[0].x = 1.5
  f.walls.push(wall('divider', 0, 3, 6, 3))
  assert.equal(find(f, 'bed').length, 0)
})

test('kitchen distance uses object edges, supports rotations and never declares compliance', () => {
  const f = floor()
  f.items = [item('stove', '灶台', 1, 2, 2, 1, 90), item('sink', '水槽', 4, 2, 1, 1)]
  const [finding] = find(f, 'kitchen')
  assert.match(finding.observation, /2\.00 米/)
  assert.match(finding.advice, /不能当作安全合格/)
  assert.ok(finding.points.every(point => Object.keys(point).length === 2))
  f.walls.push(wall('divider', 2.5, 0, 2.5, 6))
  assert.equal(find(f, 'kitchen').length, 0)
})

test('overlapping kitchen rectangles are reported even when no corner is contained', () => {
  const f = floor()
  f.items = [item('stove', '灶台', 3, 3, 4, .5), item('sink', '水槽', 3, 3, 4, .5, 90)]
  assert.match(find(f, 'kitchen')[0].title, /重叠/)
})

test('wealth candidates require an explicit entrance and one adjoining living room', () => {
  const f = floor()
  assert.equal(find(f, 'wealth')[0].points.length, 1)
  f.items.push(item('living', '客厅', 3, 3, 6, 6, 0, 'room'))
  const [finding] = find(f, 'wealth')
  assert.equal(finding.status, 'unknown')
  assert.deepEqual(finding.points, [{ x: 1.5, z: 0 }, { x: 6, z: 6 }, { x: 0, z: 6 }])
  assert.match(finding.advice, /无需因此购置摆件/)
  f.items.push(item('other', '客餐厅', 3, 3, 6, 6, 0, 'room'))
  assert.equal(find(f, 'wealth')[0].points.length, 1)
  f.openings[0].name = '房门'
  assert.equal(find(f, 'wealth').length, 0)
})

test('source floors do not analyse stale geometry, empty floors remain honest, inputs are unchanged', () => {
  const f = floor(), snapshot = structuredClone(f)
  analyzeFloor(f)
  assert.deepEqual(f, snapshot)
  f.source = 'export function buildFloor() {}'
  assert.equal(analyzeFloor(f).length, 1)
  assert.equal(analyzeFloor(f)[0].status, 'unknown')
  assert.deepEqual(analyzeFloor(f)[0].points, [])
  assert.match(analyzeFloor({ ...floor(), walls: [], openings: [], items: [] })[0].observation, /还没有/)
})
