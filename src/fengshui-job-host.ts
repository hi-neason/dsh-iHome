import type { DesignImageRef } from './design-reference-tool'
import type { ArchiveHostContext } from './archive-host'
import type { FengScanHost } from './fengshui-scan-host'
import { consultExpert, isIHomeRoot, type ExpertContentBlock, type ExpertDispatchContext } from './expert-dispatch.ts'
import { validateJob, type FengJob } from './fengshui-job.ts'
import { fengObject, fengText } from './fengshui-store.ts'
import { reviewRows, statuses, statusOrder } from './fengshui-check-report.ts'
import { reviewPrompt, parseFengVision } from './fengshui-vision.ts'

interface JobTable {
  get(key: string): FengJob | undefined
  put(key: string, value: FengJob): Promise<void>
  update(key: string, fn: (current: FengJob) => FengJob): Promise<FengJob>
}
export interface FengJobHost extends Pick<ArchiveHostContext, 'connection' | 'effect'>,
  Pick<FengScanHost, 'agents' | 'workspaceRegistry'>, Pick<ExpertDispatchContext, 'subagents'> {
  attachments: { readImage(image: DesignImageRef, signal?: AbortSignal): Promise<{ data: Uint8Array }> }
  storageDomain: { open(spec: { name: string, version: number, tables: { jobs: { valueSchema: { parse(value: unknown): FengJob } } } }):
    Promise<{ table(name: 'jobs'): JobTable, close(): Promise<void> }> }
}
type Agent = NonNullable<Parameters<typeof isIHomeRoot>[0]['agent']>
export type RunFengJob = (agent: Agent, id: string, attachments: ExpertContentBlock[], signal: AbortSignal) => Promise<unknown>
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'cache-control':'no-store' } })
const pending = (j: FengJob) => j.status === 'running' || j.status === 'queued'
const maxAge = 30 * 60 * 1000
const lastKey = (key: string) => 'ihome-last-completed:' + key
function baselineOf(job: FengJob) {
  const rows = reviewRows(job.findings!,job.review).map(({id,status})=>({id,status}))
  return {id:job.id,started:job.started,name:job.name,rows}
}

// Each conversation owns a single current check. Only the native expert activation
// may populate its findings. Replaced and cancelled activations cannot publish.
export async function mountFengJobs(ctx: FengJobHost): Promise<RunFengJob> {
  let jobs: JobTable
  const active = new Map<string, AbortController>()
  const creating = new Set<string>()
  const archived = (key: string) => ctx.workspaceRegistry.archivedSessionIds.includes(key)
  async function current(key: string) {
    const job = jobs.get(key)
    if (!job || !pending(job) || Date.now() - job.started < maxAge) return job
    active.get(job.id)?.abort()
    return jobs.update(key, j => j.id === job.id && pending(j) ? { ...j,status:'failed',error:'等待检测结果超时，请重试。' } : j)
  }
  await ctx.effect(async () => {
    const domain = await ctx.storageDomain.open({ name:'ihome_fengshui_checks', version:1,
      tables:{ jobs:{ valueSchema:{ parse:validateJob } } } })
    jobs = domain.table('jobs')
    const dispose = ctx.connection.fetch.register({ path:'/api/ihome/fengshui-check', methods:['GET','POST'], requestBody:'buffered',
      async fetch(request) {
        try {
          const query = new URL(request.url).searchParams
          const key = query.get('sessionId') ?? ''
          if (!key || archived(key) || !isIHomeRoot({ agent:ctx.agents.get(key) })) return json({error:'请在 iHome 主对话中检测。'},403)
          request.signal.throwIfAborted()
          if (request.method === 'GET') {
            if (query.has('capabilities')) return json({ reviewVersion:2 })
            const job = query.has('last') ? jobs.get(lastKey(key)) : await current(key)
            if (!query.has('preview')) return json(job ?? null)
            const index = Number(query.get('index') ?? '0')
            const ref = job && Number.isInteger(index) && index >= 0 ? [job.image,...(job.extras ?? [])][index] : undefined
            if (!ref || job?.id !== query.get('preview')) return json({error:'找不到本次检测的户型图。'},404)
            const {data} = await ctx.attachments.readImage(ref, request.signal)
            return new Response(new Uint8Array(data), {headers:{'content-type':ref.mediaType,'cache-control':'no-store'}})
          }
          const body = fengObject(await request.json())
          if (body.action === 'cancel') {
            const job = await jobs.update(key, j => j.id === body.id && pending(j) ? {...j,status:'cancelled'} : j)
            if (job.status === 'cancelled') active.get(job.id)?.abort()
            return json(job)
          }
          if (body.action !== 'create') return json({error:'未知的检测操作。'},400)
          if (creating.has(key)) return json({error:'正在创建检测任务，请勿重复提交。'},409)
          creating.add(key)
          try {
            const previous = await current(key)
            if (previous && pending(previous)) return json({error:'当前对话还有检测任务。请返回选图页查看进度或取消。'},409)
            // Only the host may derive a baseline, from this conversation's latest completed result.
            const last = previous?.status === 'done' ? previous : jobs.get(lastKey(key))
            if (body.baseId !== undefined && (!last || last.id !== body.baseId))
              return json({error:'基准报告已变更，请重新选择复检。'},409)
            const job = validateJob({review:body.review,baseline:body.baseId && last ? baselineOf(last) : undefined,id:crypto.randomUUID().replaceAll('-','').slice(0,12),status:'queued',
              started:Date.now(),name:fengText(body.name,'图纸名称',240)})
            request.signal.throwIfAborted()
            if (previous?.status === 'done') await jobs.put(lastKey(key),previous)
            await jobs.put(key,job)
            return json(job)
          } finally { creating.delete(key) }
        } catch { return json({error:'检测任务读写失败，请重试。'},400) }
      } })
    return async () => {
      active.forEach(c => c.abort())
      try { await dispose() } finally { await domain.close() }
    }
  })
  return async (agent, id, attachments, signal) => {
    const key = (agent.session as {id?:string}).id
    if (!key || archived(key) || !isIHomeRoot({agent})) throw new Error('无权执行该检测。')
    const job = await current(key)
    if (!job || job.id !== id || job.status !== 'queued' || active.has(id)) return { status:'skipped', message:'检测已取消或已处理，请勿再次执行。' }
    const controller = new AbortController()
    active.set(id,controller)
    const checkSignal = AbortSignal.any([signal,controller.signal,AbortSignal.timeout(maxAge)])
    const [image,...extras] = attachments.map(a=>a.type==='image' ? a.attachment : undefined)
    const outcome = { expert:'ihome-fengshui-master', id }
    try {
      if (!image || extras.some(ref=>!ref) || attachments.length !== (job.review?.kinds.length ?? 1)) throw new Error('未取得对话中的户型图。')
      await jobs.update(key, j => {
        if (j.id !== id || j.status !== 'queued') throw new Error('检测已取消。')
        return validateJob({...j,status:'running',image,extras})
      })
      checkSignal.throwIfAborted()
      const result = await consultExpert(ctx, { expert:outcome.expert, task:reviewPrompt(job.review) },
        {agent,signal:checkSignal}, { explicit:true, attachments, checklist:true })
      checkSignal.throwIfAborted()
      if (result.status !== 'completed') throw new Error('专家未完成检测。')
      const text = result.output.flatMap(block => {
        const part = block as {type?:string,text?:string}
        return part?.type === 'text' && typeof part.text === 'string' ? [part.text] : []
      }).join('')
      const findings = parseFengVision(text,job.review)
      const saved = await jobs.update(key, j => {
        checkSignal.throwIfAborted()
        if (j.id !== id || j.status !== 'running' || archived(key)) throw new Error('检测已失效。')
        return validateJob({...j,status:'done',findings})
      })
      const rows = reviewRows(saved.findings!,saved.review)
      const counts = statusOrder.map(s=>statuses[s]+' '+rows.filter(row=>row.status===s).length+' 项').join('、')
      return {...outcome, status:'completed', message:`检测结果已写回工作台。报告共 ${rows.length} 项，${counts}。请按此口径汇报，勿将同项的多条观察重复计数。概括优先建议，无需再次检测或重复保存。正式归档仍需业主选择。`, findings:saved.findings}
    } catch {
      const error = checkSignal.aborted ? '检测已停止。' : '风水大师未能返回有效的检测清单，请确认当前模型支持图片后重试。'
      await jobs.update(key, j => j.id === id && pending(j) ? {...j,status:'failed',error} : j)
      signal.throwIfAborted()
      return {...outcome,status:'error',message:error}
    } finally { active.delete(id) }
  }
}
