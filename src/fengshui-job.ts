import type { DesignImageRef } from './design-reference-tool'
import type { SpatialFinding } from './fengshui-spatial.ts'
import { fengImageId, fengObject, fengText } from './fengshui-store.ts'
import { readReview, readBaseline, type Baseline, type ReviewInput } from './fengshui-review.ts'
import { validateFengVision } from './fengshui-vision.ts'

export const checkTask = '请对这张户型图做一次全屋风水检测，逐项检查布局，把结果更新到工作台，并在对话里总结优先建议。'
export function checkMessage(id: string, review?: ReviewInput, recheck = false) {
  const task = review ? '请按本次清单' + (recheck ? '复检' : '检查') + review.kinds.length + ' 张装修图（' + review.ids.length + ' 项），把结果更新到工作台，并总结优先建议。' : checkTask
  return '/风水大师 ' + task + '\n检测单号 ' + id
}
export function checkTaskId(task: string) {
  const id = task.slice(-12)
  if (!/^[a-f0-9]{12}$/.test(id)) return
  if (checkMessage(id) === '/风水大师 ' + task || /^请按本次清单(?:复检|检查)[1-8] 张装修图（(?:[1-9]\d?|100) 项），把结果更新到工作台，并总结优先建议。\n检测单号 [a-f0-9]{12}$/.test(task)) return id
}
export interface FengJob {
  id: string
  name: string
  started: number
  status: 'queued' | 'running' | 'done' | 'failed' | 'cancelled'
  image?: DesignImageRef
  extras?: DesignImageRef[]
  review?: ReviewInput
  baseline?: Baseline
  findings?: SpatialFinding[]
  error?: string
}

function imageRef(raw: unknown): DesignImageRef {
  const image = fengObject(raw)
  if (image.mediaType !== 'image/jpeg' || ![image.bytes,image.width,image.height].every(n => Number.isSafeInteger(n) && Number(n)>0))
    throw new Error('检测图纸无效。')
  return { attachmentId:fengImageId(image.attachmentId), mediaType:'image/jpeg', bytes:Number(image.bytes),
    width:Number(image.width), height:Number(image.height) }
}

export function validateJob(raw: unknown): FengJob {
  const r = fengObject(raw)
  if (typeof r.id !== 'string' || !/^[a-f0-9]{12}$/.test(r.id) || typeof r.started !== 'number' || !Number.isSafeInteger(r.started)
    || typeof r.status !== 'string' || !['queued','running','done','failed','cancelled'].includes(r.status)) throw new Error('检测任务无效。')
  const job: FengJob = { id:r.id, name:fengText(r.name,'图纸名称',240), started:r.started, status:r.status as FengJob['status'] }
  if (r.review !== undefined) job.review = readReview(r.review)
  if (r.baseline !== undefined) job.baseline = readBaseline(r.baseline)
  if (r.image) job.image = imageRef(r.image)
  if (r.extras !== undefined) {
    if (!Array.isArray(r.extras) || r.extras.length > 7) throw new Error('补充图片无效。')
    job.extras = r.extras.map(imageRef)
  }
  if (job.status === 'done' || job.status === 'running') {
    if (!job.image || (job.extras?.length ?? 0) + 1 !== (job.review?.kinds.length ?? 1)) throw new Error('缺少检测图纸。')
  }
  if (job.status === 'done') {
    job.findings = validateFengVision(r.findings,job.review)
    if (!job.findings.some(f => f.checkId)) throw new Error('未取得清单结果，请确认户型图清晰。')
  }
  if (job.status === 'failed') job.error = fengText(r.error, '错误说明', 500)
  return job
}
