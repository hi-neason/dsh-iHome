import { useEffect, useRef, useState } from 'react'
import type { Sheet } from './FengPlan'
import { checkMessage, type FengJob } from './fengshui-job'
import { changeCheck, loadCheck, loadCheckPreview, requireReviewHost } from './fengshui-client'
import { quickIds } from './fengshui-review'
import { planImage, visionPreview } from './fengshui-plan'

type Edit = (edit: (current?: Sheet) => Sheet | undefined) => void

function applyJob(sheet: Sheet, job: FengJob): Sheet {
  const running = job.status === 'queued' || job.status === 'running'
  return { ...sheet, baseId:job.status==='done' ? undefined : job.baseline?.id, review:job.review, baseline:job.baseline, checkId:job.id, findings:job.findings ?? [], scanError:job.error,
    checkStage:job.status === 'queued' || job.status === 'running' ? job.status : undefined,
    scanState:running ? 'running' : job.status === 'done' ? 'checked' : undefined }
}

export function useFengCheck(sessionId: string | undefined, sheet: Sheet | undefined, edit: Edit,
  send: (text: string, image: Blob | Blob[]) => Promise<void>, checking: boolean) {
  const [previous,setPrevious] = useState<FengJob>()
  const [last,setLast] = useState<FengJob>()
  const [error,setError] = useState('')
  const [connected,setConnected] = useState<string>()
  const [connectionError,setConnectionError] = useState('')
  const [attempt,setAttempt] = useState(0)
  const sending = useRef(false)
  const id = sheet?.checkStage && sheet.checkId
  const review = sheet?.review
  const advanced = !!(sheet?.baseId || sheet?.north != null || (review && (review.question || review.kinds.length > 1 ||
    review.kinds[0] !== '平面布置图' || review.ids.join() !== quickIds.join())))
  const connectionKey = sessionId + (advanced ? '/v2' : '/v1')
  const ready = !!sessionId && connected === connectionKey && !connectionError
  useEffect(() => {
    setConnected(undefined)
    setConnectionError('')
    setPrevious(undefined)
    setLast(undefined)
    setError('')
    if (!sessionId || (!id && !checking)) return
    const controller = new AbortController()
    const {signal} = controller
    let timer: number
    async function poll() {
      try {
        if (!id && advanced) await requireReviewHost(sessionId!)
        const job = await loadCheck(sessionId!,signal)
        const fallback = !id && (job?.status === 'failed' || job?.status === 'cancelled')
          ? await loadCheck(sessionId!,signal,true) : undefined
        if (signal.aborted) return
        setConnected(connectionKey)
        setLast(fallback?.status === 'done' ? fallback : undefined)
        setError('')
        if (id) {
          edit(current => !current || current.checkId !== id ? current : job?.id === id ? applyJob(current,job)
            : {...current,checkStage:undefined,scanState:undefined,scanError:'检测任务已被替换，请重新检测。'})
          if (job?.id !== id) return
        } else setPrevious(job)
        if (job?.status !== 'running' && job?.status !== 'queued') return
      } catch (e) {
        if (signal.aborted) return
        if (!id) {
          setConnectionError(e instanceof Error && ('status' in e || e.message.includes('DeepSeek Harness')) ? e.message : '暂时无法连接对话检测，请重新检查连接。')
          return
        }
        setError('暂时无法读取检测进度，正在重新连接…')
      }
      timer = window.setTimeout(poll, 1200)
    }
    void poll()
    return () => { controller.abort(); window.clearTimeout(timer) }
  },[sessionId,id,checking,edit,attempt,advanced,connectionKey])

  async function start() {
    if (!ready || !sessionId || !sheet || sending.current || sheet.scanState === 'running') return
    sending.current = true
    setError(''); setPrevious(undefined)
    const patch = (changes: Partial<Sheet>) => edit(s => s?.image === sheet.image ? {...s,...changes} : s)
    patch({scanState:'running', checkStage:'sending', checkId:undefined, findings:[], scanError:undefined})
    let job: FengJob | undefined
    try {
      const request = advanced ? {ids:review?.ids ?? quickIds,kinds:review?.kinds ?? ['平面布置图' as const],
        question:review?.question?.trim() || undefined,north:sheet.north} : undefined
      const images = []
      for (const page of [sheet.image,...(sheet.supplements ?? [])]) images.push(await visionPreview(page))
      job = await changeCheck(sessionId,{action:'create',name:sheet.name.slice(0,240),review:request,baseId:sheet.baseId})
      if (advanced && !job.review) throw new Error('宿主未加载新版检查范围，请重启 DeepSeek Harness。')
      await send(checkMessage(job.id,job.review,!!job.baseline),images)
      patch({checkStage:'queued',checkId:job.id})
    } catch (e) {
      if (job) await changeCheck(sessionId,{action:'cancel',id:job.id}).catch(() => {})
      if (!job && e instanceof Error && 'status' in e && e.status === 404) {
        setConnectionError(e.message)
        patch({scanState:undefined,checkStage:undefined})
      } else patch({scanState:undefined,checkStage:undefined,scanError:e instanceof Error ? e.message : '未能发送检测任务，请重试。'})
    } finally { sending.current = false; setAttempt(n=>n+1) }
  }

  async function cancel() {
    const target = id || previous?.id
    if (!target || !sessionId) return
    try {
      const job = await changeCheck(sessionId,{action:'cancel',id:target})
      setError(''); setPrevious(job)
      if (job.id === target) edit(s => s?.checkId === target ? applyJob(s,job) : s)
    } catch { setError('未能取消检测，请查看当前对话。') }
  }

  async function restore(target = previous) {
    if (!target?.image || !sessionId) return
    try {
      const pages = []
      for (let i=0;i<1+(target.extras?.length ?? 0);i++)
        pages.push(await planImage(await loadCheckPreview(sessionId,target.id,undefined,i,target === last)))
      const [image,...supplements] = pages
      edit(s => s ?? applyJob({name:target.name,image,supplements,north:target.review?.north,findings:[],pins:[],measures:[]},target))
      setError('')
    } catch { setError('未能载入上次检测的图片，请重新选择。') }
  }
  return {start,cancel,restore,previous,last,error,ready,
    connectionError:sessionId ? connectionError : '请在 iHome 主对话中检测。',
    reconnect:() => setAttempt(n => n + 1)}
}
