export interface ReportPin { imageId: string, x: number, y: number, label: string }
export interface FengReport { id: string, title: string, body: string, createdAt: string, imageIds: string[], markers?: ReportPin[] }
export interface FengBoard { revision: number, reports: FengReport[] }
export const fengImageLimit = 12 * 1024 * 1024
export class FengConflict extends Error {}
export function fengObject(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('风水记录格式无效。')
  return raw as Record<string, unknown>
}
export function fengText(raw: unknown, label: string, max: number): string {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > max) throw new Error(`${label}须为 1–${max} 字。`)
  return raw.trim()
}
export function fengImageId(raw: unknown): string {
  if (typeof raw !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(raw)) throw new Error('图片编号无效。')
  return raw
}
export function validateFengReport(raw: unknown): FengReport {
  const r = fengObject(raw)
  if (Object.keys(r).some(k => !['id', 'title', 'body', 'createdAt', 'imageIds', 'markers'].includes(k))) throw new Error('报告含未知字段。')
  const createdAt = fengText(r.createdAt, '记录时间', 40)
  if (!/^\d{4}-\d\d-\d\dT/.test(createdAt) || !Number.isFinite(Date.parse(createdAt))) throw new Error('记录时间无效。')
  if (!Array.isArray(r.imageIds) || r.imageIds.length > 8) throw new Error('每份报告最多关联 8 张图片。')
  const imageIds = r.imageIds.map(fengImageId)
  if (new Set(imageIds).size !== imageIds.length) throw new Error('报告图片编号重复。')
  if (r.markers !== undefined && (!Array.isArray(r.markers) || r.markers.length > 24)) throw new Error('每份报告最多标记 24 个位置。')
  const markers = r.markers?.map((raw: unknown) => {
    const { imageId, x, y, label } = fengObject(raw)
    if (typeof imageId !== 'string' || !imageIds.includes(imageId)) throw new Error('标注必须关联本报告中的图片。')
    if (typeof x !== 'number' || typeof y !== 'number' || !(x >= 0 && x <= 1 && y >= 0 && y <= 1))
      throw new Error('标注坐标必须在图中，范围为 0 至 1。')
    return { imageId, x, y, label: fengText(label, '标注', 200) }
  })
  return { ...(markers && { markers }), id: fengText(r.id, '报告编号', 160), title: fengText(r.title, '报告名称', 160), body: fengText(r.body, '报告正文', 60000), createdAt, imageIds }
}
export function validateFengBoard(raw: unknown): FengBoard {
  const b = fengObject(raw)
  if (!Number.isSafeInteger(b.revision) || (b.revision as number) < 0 || !Array.isArray(b.reports) || b.reports.length > 500) throw new Error('风水报告档案格式无效，最多保存 500 份报告。')
  const reports = b.reports.map(validateFengReport)
  if (new Set(reports.map(r => r.id)).size !== reports.length) throw new Error('报告编号重复。')
  return { revision: b.revision as number, reports }
}
export function changeFengBoard(current: FengBoard, revision: unknown, change: { report: FengReport } | { deleteId: string }): FengBoard {
  if (!Number.isSafeInteger(revision) || revision !== current.revision) throw new FengConflict('风水报告已有更新，请重新载入后再保存。')
  let reports: FengReport[]
  if ('report' in change) {
    const report = validateFengReport(change.report)
    const old = current.reports.find(r => r.id === report.id)
    if (old && old.createdAt !== report.createdAt) throw new Error('修改报告时请保留原记录时间。')
    reports = old ? current.reports.map(r => r.id === report.id ? report : r) : [report, ...current.reports]
  } else {
    if (!current.reports.some(r => r.id === change.deleteId)) throw new Error('报告不存在，请重新载入。')
    reports = current.reports.filter(r => r.id !== change.deleteId)
  }
  return validateFengBoard({ revision: current.revision + 1, reports })
}
