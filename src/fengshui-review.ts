import { checklist } from './fengshui-checklist.ts'
import { reviewLibrary } from './fengshui-library.ts'
import { fengObject, fengText } from './fengshui-store.ts'
import type { SpatialFinding } from './fengshui-spatial.ts'

export const materialTypes = ['平面布置图','现场照片','拆改图','天花吊顶图','灯具布置图','定制设计图','柜体立面图','室内效果图'] as const
export type MaterialKind = typeof materialTypes[number]
export const quickIds = checklist.map(item => item.id)
export interface ReviewInput {
  ids: string[]
  kinds: MaterialKind[]
  question?: string
  north?: number
}
export interface Baseline {
  name: string
  id: string
  started: number
  rows: {id:string, status:SpatialFinding['status']}[]
}
export function reviewRules(ids: string[]) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 || new Set(ids).size !== ids.length)
    throw new Error('检查范围无效。')
  return ids.map(id => {
    const rule = reviewLibrary.find(item => item.id === id)
    if (!rule) throw new Error('检查项不存在。')
    return rule
  })
}

export function readReview(raw: unknown): ReviewInput {
  const r = fengObject(raw)
  if (!Array.isArray(r.ids) || !Array.isArray(r.kinds) || !r.kinds.length || r.kinds.length > 8 ||
    !r.kinds.every(kind => materialTypes.includes(kind))) throw new Error('请核对检测范围与图片类型。')
  const review: ReviewInput = { ids:reviewRules(r.ids).map(c=>c.id), kinds:[...r.kinds] }
  if (r.question !== undefined) review.question = fengText(r.question,'补充问题',600)
  if (r.north !== undefined) {
    if (typeof r.north !== 'number' || !Number.isFinite(r.north) || r.north < 0 || r.north >= 360)
      throw new Error('请重新校准图纸北向。')
    review.north = r.north
  }
  return review
}

export function readBaseline(raw: unknown): Baseline {
  const b = fengObject(raw)
  if (!Array.isArray(b.rows) || typeof b.id !== 'string' || !/^[a-f0-9]{12}$/.test(b.id)
    || typeof b.started !== 'number' || !Number.isSafeInteger(b.started)) throw new Error('复检基准无效。')
  const rules = reviewRules(b.rows.map(row => row.id))
  const rows = b.rows.map((r,i) => {
    if (!['keep','check','unknown'].includes(r.status)) throw new Error('旧报告状态无效。')
    return {id:rules[i].id,status:r.status}
  })
  return {id:b.id,name:fengText(b.name,'基准图',240),started:b.started,rows}
}

export function compareReviews(before: Baseline, after: Baseline['rows']) {
  const old = new Map(before.rows.map(r=>[r.id,r.status]))
  const current = new Map(after.map(r=>[r.id,r.status]))
  return [...new Set([...old.keys(), ...current.keys()])].map(id=>{
    const a = old.get(id), b = current.get(id)
    const change = !a || !b ? '未对照' : b === 'unknown' ? '待补证'
      : a === 'check' ? b === 'keep' ? '已解决' : '仍需复核'
      : b === 'check' ? a === 'unknown' ? '新确认问题' : '新增问题'
      : a === 'unknown' ? '补证后可保留' : '保持不变'
    return {id,change,title:reviewLibrary.find(r=>r.id===id)!.title}
  })
}
