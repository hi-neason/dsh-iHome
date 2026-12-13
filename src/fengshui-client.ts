import type { ReviewInput } from './fengshui-review.ts'
import { validateJob } from './fengshui-job.ts'
import { validateFengVision } from './fengshui-vision.ts'
import { requestIHome } from './ihome-http.ts'
import { fengImageId, fengImageLimit, validateFengBoard, validateFengReport, type FengBoard, type FengReport } from './fengshui-store.ts'
export async function loadFengReports(): Promise<FengBoard> {
  return validateFengBoard(await (await requestIHome('fengshui-reports')).json())
}
async function change(body: unknown): Promise<FengBoard> {
  return validateFengBoard(await (await requestIHome('fengshui-reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json())
}
export function saveFengReport(revision: number, report: FengReport): Promise<FengBoard> { return change({ expectedRevision: revision, report: validateFengReport(report) }) }
export function deleteFengReport(revision: number, id: string): Promise<FengBoard> { return change({ expectedRevision: revision, deleteId: id }) }
export async function uploadFengImage(file: File): Promise<string> {
  if (!file.size || file.size > fengImageLimit) throw new Error('请选择 12 MiB 以内的 PNG、JPEG 或 WebP 图片。')
  const response = await requestIHome('fengshui-image?name=' + encodeURIComponent(file.name), { method: 'POST', body: file })
  return fengImageId((await response.json()).id)
}
export async function loadFengImage(id: string): Promise<Blob> {
  return (await requestIHome('fengshui-image?id=' + encodeURIComponent(fengImageId(id)))).blob()
}

export async function scanFengPlan(sessionId: string, preview: Blob, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!sessionId) throw new Error('请在 iHome 会话中打开风水大师。')
  const response = await requestIHome('fengshui-scan?sessionId=' + encodeURIComponent(sessionId), {
    method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: preview, signal,
  })
  const responseBody = await response.json()
  signal.throwIfAborted()
  return validateFengVision(responseBody.findings)
}

function jobPath(sessionId: string) {
  return 'fengshui-check?sessionId=' + encodeURIComponent(sessionId)
}
export async function requireReviewHost(sessionId: string) {
  const info = await (await requestIHome(jobPath(sessionId)+'&capabilities=1')).json()
  if (info?.reviewVersion !== 2)
    throw new Error('新版图纸联查需要重新加载插件。请保存工作后完整退出并重开 DeepSeek Harness。')
}
export async function loadCheck(sessionId: string, signal?: AbortSignal, last = false) {
  const value = await (await requestIHome(jobPath(sessionId) + (last ? '&last=1' : ''), { signal })).json()
  return value === null ? undefined : validateJob(value)
}
export async function changeCheck(sessionId: string, action: {action:'create', name:string, review?:ReviewInput, baseId?:string} | {action:'cancel', id:string}) {
  const response = await requestIHome(jobPath(sessionId), { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(action) })
  return validateJob(await response.json())
}
export async function loadCheckPreview(sessionId: string, id: string, signal?: AbortSignal, index=0, last=false) {
  return (await requestIHome(jobPath(sessionId) + '&preview=' + encodeURIComponent(id) + '&index='+index+(last ? '&last=1':''), { signal })).blob()
}
