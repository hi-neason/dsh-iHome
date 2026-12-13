import type { DesignFloor, DesignItem, DesignOpening } from './design-model.ts'
import { rectangleCorners } from './design-geometry.ts'

export interface SpatialFinding {
  id: string
  checkId?: string
  topic: 'entry' | 'bed' | 'kitchen' | 'door' | 'wealth' | 'layout'
  title: string
  observation: string
  advice: string
  points: { x: number, z: number }[]
  status: 'check' | 'keep' | 'unknown'
}
type Point = { x: number, z: number }
type Segment = [Point, Point]
const epsilon = 1e-7
const cross = (a: Point, b: Point) => a.x * b.z - a.z * b.x
const subtract = (a: Point, b: Point): Point => ({ x: a.x - b.x, z: a.z - b.z })
const dot = (a: Point, b: Point) => a.x * b.x + a.z * b.z
const midpoint = ([a, b]: Segment): Point => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 })
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const format = (value: number) => value.toFixed(2)

/** The model measures offset from the wall start to the opening start, in metres. */
export function openingSegment(floor: DesignFloor, opening: DesignOpening): Segment | undefined {
  const wall = floor.walls.find(item => item.id === opening.wallId)
  if (!wall) return undefined
  const length = Math.hypot(wall.x2 - wall.x1, wall.z2 - wall.z1)
  if (![length, opening.offset, opening.width].every(Number.isFinite) || length <= epsilon
    || opening.offset < 0 || opening.width <= 0 || opening.offset + opening.width > length + epsilon) return undefined
  const at = (offset: number): Point => ({ x: wall.x1 + offset * (wall.x2 - wall.x1) / length,
    z: wall.z1 + offset * (wall.z2 - wall.z1) / length })
  return [at(opening.offset), at(opening.offset + opening.width)]
}

function intersection(a: Segment, b: Segment): { t: number, u: number } | undefined {
  const r = subtract(a[1], a[0]), s = subtract(b[1], b[0]), denominator = cross(r, s)
  if (Math.abs(denominator) < epsilon) return undefined
  const delta = subtract(b[0], a[0])
  return { t: cross(delta, s) / denominator, u: cross(delta, r) / denominator }
}

/** Conservative plan-section check. Door leaves, eye height and furniture are unknown. */
function blocked(floor: DesignFloor, line: Segment): boolean {
  return floor.walls.some(wall => {
    const segment: Segment = [{ x: wall.x1, z: wall.z1 }, { x: wall.x2, z: wall.z2 }]
    const hit = intersection(line, segment)
    if (!hit) {
      // A ray along a wall cannot establish an unobstructed indoor view.
      if (Math.abs(cross(subtract(segment[0], line[0]), subtract(line[1], line[0]))) > epsilon) return false
      const delta = subtract(line[1], line[0]), length2 = dot(delta, delta)
      if (length2 <= epsilon) return false
      const ts = segment.map(point => dot(subtract(point, line[0]), delta) / length2).sort((a, b) => a - b)
      return Math.min(ts[1], 1) - Math.max(ts[0], 0) > epsilon
    }
    if (hit.t <= epsilon || hit.t >= 1 - epsilon || hit.u < -epsilon || hit.u > 1 + epsilon) return false
    const offset = hit.u * distance(segment[0], segment[1])
    return !floor.openings.some(opening => opening.wallId === wall.id && openingSegment(floor, opening)
      && offset > opening.offset + epsilon && offset < opening.offset + opening.width - epsilon)
  })
}

function alignedSegment(a: Segment, b: Segment): Segment | undefined {
  const delta = subtract(a[1], a[0]), length = distance(a[0], a[1])
  const other = subtract(b[1], b[0]), otherLength = distance(b[0], b[1])
  if (length <= epsilon || otherLength <= epsilon || Math.abs(cross(delta, other) / (length * otherLength)) > epsilon) return undefined
  const direction = { x: delta.x / length, z: delta.z / length }
  const projections = b.map(point => dot(subtract(point, a[0]), direction)).sort((x, y) => x - y)
  const low = Math.max(0, projections[0]), high = Math.min(length, projections[1])
  if (high - low <= epsilon) return undefined
  const along = (low + high) / 2
  const start = { x: a[0].x + direction.x * along, z: a[0].z + direction.z * along }
  const t = (along - dot(subtract(b[0], a[0]), direction)) / dot(other, direction)
  const end = { x: b[0].x + other.x * t, z: b[0].z + other.z * t }
  return distance(start, end) > epsilon ? [start, end] : undefined
}

function inside(point: Point, item: DesignItem, tolerance = epsilon): boolean {
  const angle = item.rotation * Math.PI / 180, dx = point.x - item.x, dz = point.z - item.z
  return Math.abs(dx * Math.cos(angle) + dz * Math.sin(angle)) <= item.width / 2 + tolerance
    && Math.abs(-dx * Math.sin(angle) + dz * Math.cos(angle)) <= item.depth / 2 + tolerance
}

function edges(points: Point[]): Segment[] { return points.map((point, i) => [point, points[(i + 1) % points.length]]) }
function closest(point: Point, segment: Segment): Point {
  const delta = subtract(segment[1], segment[0]), length2 = dot(delta, delta)
  const t = length2 > epsilon ? Math.max(0, Math.min(1, dot(subtract(point, segment[0]), delta) / length2)) : 0
  return { x: segment[0].x + delta.x * t, z: segment[0].z + delta.z * t }
}

function itemGap(a: DesignItem, b: DesignItem): { value: number, points: Segment } {
  const first = rectangleCorners(a), second = rectangleCorners(b)
  if (first.some(point => inside(point, b)) || second.some(point => inside(point, a))) return { value: 0, points: [a, b] }
  for (const left of edges(first)) for (const right of edges(second)) {
    const hit = intersection(left, right)
    if (hit && hit.t >= 0 && hit.t <= 1 && hit.u >= 0 && hit.u <= 1) return { value: 0, points: [a, b] }
  }
  let best: Segment = [first[0], second[0]]
  for (const point of first) for (const edge of edges(second)) {
    const candidate: Segment = [point, closest(point, edge)]
    if (distance(...candidate) < distance(...best)) best = candidate
  }
  for (const point of second) for (const edge of edges(first)) {
    const candidate: Segment = [closest(point, edge), point]
    if (distance(...candidate) < distance(...best)) best = candidate
  }
  return { value: distance(...best), points: best }
}

/** Only structured geometry is analysed. Project-mode callers must skip this function. */
export function analyzeFloor(floor: DesignFloor): SpatialFinding[] {
  const findings: SpatialFinding[] = []
  const add = (finding: SpatialFinding) => {
    if (findings.length < 60) findings.push({ ...finding, points: finding.points.map(({ x, z }) => ({ x, z })) })
    else if (findings.length === 60) findings.push({ id: floor.id + ':truncated', topic: 'layout', title: '局部结果',
      observation: '仅列出前 60 处空间关系。', advice: '请分区核对其余位置。', points: [], status: 'unknown' })
  }
  if (floor.source || (!floor.walls.length && !floor.items.length)) return [{ id: `${floor.id}:source`, topic: 'layout',
    title: '需要可核对的平面图', observation: floor.source ? '这一层由源码生成，旧几何数据不能代表当前画面。' : '这一层还没有可分析的墙体和家具。',
    advice: '提供当前方案的俯视图、房间用途和实测尺寸，再逐项讨论。', points: [], status: 'unknown' }]
  // Bound the pairwise ray tests for unusually large imported plans.
  if (floor.openings.length > 100 || floor.walls.length > 500 || floor.items.length > 500) {
    return [{ id: floor.id + ':complex', topic: 'layout', title: '需要分区复核',
      observation: '图中对象较多，已跳过整层自动计算。', advice: '请圈出想核对的房间或门窗，结合现场尺寸分区讨论。', points: [], status: 'unknown' }]
  }
  const openings = floor.openings.flatMap(opening => {
    const segment = openingSegment(floor, opening)
    return segment ? [{ opening, segment }] : []
  })
  const doors = openings.filter(item => item.opening.kind === 'door')
  const entries = doors.filter(({ opening }) => /入户|进户|大门|entrance|entry/i.test(opening.name))
  for (let i = 0; i < openings.length; i++) for (let j = i + 1; j < openings.length; j++) {
    if (findings.length > 60) return findings
    const first = openings[i], second = openings[j]
    if (first.opening.kind !== 'door' && second.opening.kind !== 'door') continue
    if (first.opening.wallId === second.opening.wallId) continue
    const entry = entries.some(item => item === first || item === second)
    if (!entry && (first.opening.kind !== 'door' || second.opening.kind !== 'door')) continue
    const line = alignedSegment(first.segment, second.segment)
    if (!line) continue
    const obstruction = blocked(floor, line)
    add({ id: `${floor.id}:opening:${first.opening.id}:${second.opening.id}`, topic: entry ? 'entry' : 'door', checkId: entry ? 'entry-sightline' : 'door-facing',
      title: obstruction ? '开口之间有墙体分隔' : entry ? '入户方向的开口投影重合' : '两扇门的开口投影重合',
      observation: `${first.opening.name}与${second.opening.name}在平面上存在正对范围，墙轴线间距约 ${format(distance(...line))} 米。${obstruction ? '图上的墙体挡住了所测连线。' : '所测连线未穿过模型中的实墙。'}`,
      advice: obstruction ? '不能仅凭两扇开口位置相对就判为直通，核对现场墙高和其他开口后可以保留现状。'
        : '先看门扇开启、站立视线和家人隐私是否受影响。平面投影不证明穿堂风或财运影响，必要时先试可移动遮挡。',
      points: line, status: obstruction ? 'keep' : 'check' })
  }
  for (const bed of floor.items.filter(item => item.kind === 'furniture' && /床|\bbed\b/i.test(item.name) && !/床头柜|床边柜/.test(item.name))) {
    for (const { opening, segment } of doors) {
      if (findings.length > 60) return findings
      const start = midpoint(segment), line: Segment = [start, { x: bed.x, z: bed.z }]
      if (blocked(floor, line)) continue
      const direction = subtract(segment[1], segment[0]), length = distance(...segment)
      const projections = rectangleCorners(bed).map(point => dot(subtract(point, segment[0]), direction) / length)
      if (Math.min(...projections) >= length - epsilon || Math.max(...projections) <= epsilon) continue
      add({ id: `${floor.id}:bed:${bed.id}:${opening.id}`, topic: 'bed', checkId: 'door-bed', title: '床位进入门口正对范围',
        observation: `${bed.name}的占地与${opening.name}开口投影重合，门口中心到床中心约 ${format(distance(...line))} 米，所测连线未被模型实墙阻断。`,
        advice: '核对开门后是否直接看见休息的人。中心距离不是通道净宽，当前模型也没有明确标识床头；比较摆法时补充床头、门扇和衣柜开启方向。',
        points: line, status: 'check' })
    }
  }
  const stoves = floor.items.filter(item => item.kind === 'furniture' && /灶|炉|\bstove\b|\bhob\b/i.test(item.name))
  const sinks = floor.items.filter(item => item.kind === 'furniture' && /水槽|洗菜|洗涤池|\bsink\b/i.test(item.name))
  for (const stove of stoves) for (const sink of sinks) {
    if (findings.length > 60) return findings
    if (blocked(floor, [stove, sink])) continue
    const gap = itemGap(stove, sink)
    add({ id: `${floor.id}:kitchen:${stove.id}:${sink.id}`, topic: 'kitchen', checkId: 'kitchen-water', title: gap.value <= epsilon ? '灶与水槽占地重叠' : '核对灶与水槽的操作距离',
      observation: gap.value <= epsilon ? `${stove.name}与${sink.name}的模型平面占地存在重叠或接触。`
        : `${stove.name}与${sink.name}矩形占地之间的最短距离约 ${format(gap.value)} 米，未计台面外沿、把手及管线。`,
      advice: '传统“水火”说法可作为陈设偏好。实际布置需核对洗、切、炒顺序、设备说明和燃气要求；这段距离不能当作安全合格判定或真实行走距离。',
      points: gap.points, status: 'check' })
  }
  for (const { opening, segment } of entries) {
    const entrance = midpoint(segment)
    const rooms = floor.items.filter(item => item.kind === 'room' && /客厅|客餐厅|起居|\bliving\b/i.test(item.name)
      && inside(entrance, item, epsilon) && edges(rectangleCorners(item)).some(edge => distance(entrance, closest(entrance, edge)) < epsilon))
    if (rooms.length !== 1) {
      add({ id: `${floor.id}:wealth:${opening.id}`, topic: 'wealth', checkId: 'wealth-corner', title: '先确认明财位的参照空间',
        observation: '已识别入户门，但不能唯一确定与门相接的客厅边界。',
        advice: '请确认以客厅还是整套住宅为参照，再按选定传统取法标注。不要直接把户型包围框的角落认作财位。', points: [entrance], status: 'unknown' })
      continue
    }
    const room = rooms[0], corners = rectangleCorners(room)
    const wallDirection = subtract(segment[1], segment[0]), length = distance(...segment)
    const ranked = corners.map(point => ({ point, depth: Math.abs(cross(subtract(point, entrance), wallDirection)) / length }))
      .sort((a, b) => b.depth - a.depth)
    const candidates = ranked.slice(0, 2).map(value => value.point)
    add({ id: `${floor.id}:wealth:${opening.id}`, topic: 'wealth', checkId: 'wealth-corner', title: '客厅远侧角落可供取位讨论',
      observation: `按“入门斜对角”的常见说法，标出${room.name}远侧的两个角落作为候选，尚未选择哪一处。`,
      advice: '先确认使用这一传统取法，再结合入户偏左或偏右、窗和通道位置筛选。候选位置不代表财运判断，也无需因此购置摆件。',
      points: [entrance, ...candidates], status: 'unknown' })
  }
  add({ id: `${floor.id}:orientation`, topic: 'layout', checkId: 'orientation', title: '方位与现场条件待确认',
    observation: '模型使用米制 x/z 坐标，没有真实指北、床头、门扇和承重资料。当前结果只覆盖已命名的结构化对象。',
    advice: '需要讨论坐向时补充可靠指北。图上尺寸仍需复尺，结构、燃气和防水调整由现场专业人员确认。', points: [], status: 'unknown' })
  return findings
}
