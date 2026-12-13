import type { DesignImageRef, DesignReferenceAccess } from './design-reference-tool'
import { isIHomeRoot } from './expert-dispatch.ts'
import { fengImageLimit } from './fengshui-store.ts'
import { fengVisionPrompt, parseFengVision } from './fengshui-vision.ts'

interface Selection { provider: string, model: string, reasoningEffort?: string }
interface ScanAgent {
  session: { header: { cwd?: string, parentSession?: string, origin?: string, delegationDepth?: number }, snapshotEvents?(): readonly { type: string, data: unknown }[] }
  model: { current(): Readonly<Selection> | undefined }
}
interface CallConfig extends Selection { maxTokens?: number }
interface Chunk { type: string, text?: string, reason?: { kind: string }, block?: { type: string } }
interface ScanOptions extends CallConfig {
  system: string, sessionId: string, signal: AbortSignal,
  messages: { role: 'user', content: ({ type: 'text', text: string } | { type: 'image', attachment: DesignImageRef })[] }[]
}
export interface FengScanHost {
  agents: { get(sessionId: string): ScanAgent | undefined }
  workspaceRegistry: { readonly archivedSessionIds: readonly string[] }
  llm: { prepareCall(config: CallConfig, signal: AbortSignal): Promise<{
    config: Readonly<CallConfig>, inputModalities?: readonly string[], stream(options: ScanOptions): AsyncIterable<Chunk>
  }> }
  attachments: Pick<DesignReferenceAccess, 'saveImage'>
  connection: { fetch: { register(route: {
    path: string, methods: string[], requestBody: 'buffered', fetch(request: Request): Promise<Response>
  }): () => void | Promise<void> } }
  effect(setup: () => () => void | Promise<void>): unknown
}
class ScanError extends Error {
  constructor(message: string, readonly status: number) { super(message) }
}
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })

/** One-shot visual review using the model selected in this iHome conversation. */
export function mountFengScan(ctx: FengScanHost): void {
  ctx.effect(() => {
    const pending = new Map<string, Set<AbortController>>()
    const dispose = ctx.connection.fetch.register({ path: '/api/ihome/fengshui-scan', methods: ['POST'], requestBody: 'buffered', async fetch(request) {
      const sessionId = new URL(request.url).searchParams.get('sessionId') ?? ''
      let controller: AbortController | undefined
      let timer: ReturnType<typeof setTimeout> | undefined
      let unsubscribe = () => {}
      try {
        if (request.method !== 'POST') throw new ScanError('请求方法无效。', 405)
        const agent = ctx.agents.get(sessionId)
        if (!sessionId || !agent || !isIHomeRoot({ agent }) || ctx.workspaceRegistry.archivedSessionIds.includes(sessionId))
          throw new ScanError('请在 iHome 主会话中打开风水大师后重试。', 403)
        const selection = agent.model.current()
        if (!selection?.provider || !selection.model) throw new ScanError('请先在当前对话中选择支持图片的模型，再重新识别。', 409)
        if ((pending.get(sessionId)?.size ?? 0) >= 2) throw new ScanError('已有两张图正在识别，请等待完成或取消后重试。', 409)
        controller = new AbortController()
        const signal = controller.signal
        const cancel = () => controller!.abort(new ScanError('已取消识图。', 499))
        request.signal.addEventListener('abort', cancel, { once: true })
        unsubscribe = () => request.signal.removeEventListener('abort', cancel)
        const active = pending.get(sessionId) ?? new Set<AbortController>()
        active.add(controller)
        pending.set(sessionId, active)
        if (request.signal.aborted) cancel()
        timer = setTimeout(() => controller!.abort(new ScanError('识图超时，请稍后重试。', 504)), 90000)
        const cancelled = new Promise<never>((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
          if (signal.aborted) reject(signal.reason)
        })
        const scan = async () => {
          signal.throwIfAborted()
          const length = Number(request.headers.get('content-length'))
          if (length > fengImageLimit) throw new ScanError('图片超过 12 MiB，请缩小后重试。', 413)
          const data = new Uint8Array(await request.arrayBuffer())
          signal.throwIfAborted()
          if (!data.length || data.length > fengImageLimit) throw new ScanError('请选择 12 MiB 以内的图片。', 413)
          if (data[0] !== 255 || data[1] !== 216 || data[2] !== 255) throw new ScanError('图片格式无效，请重新选择户型图。', 400)
          const call = await ctx.llm.prepareCall({ ...selection, maxTokens: 8192 }, signal)
          signal.throwIfAborted()
          if (!call.inputModalities?.includes('image')) throw new ScanError('当前模型未声明图片识别能力，请切换支持图片的模型后重试。', 422)
          let attachment: DesignImageRef
          try { attachment = await ctx.attachments.saveImage({ data, name: '全屋户型.jpg', mediaType: 'image/jpeg' }) }
          catch { throw new ScanError('图片无法读取，请重新选择清晰的户型图。', 400) }
          signal.throwIfAborted()
          if (attachment.width * attachment.height > 40000000) throw new ScanError('图片分辨率过高，请缩小后重试。', 413)
          let text = '', finish: string | undefined
          for await (const chunk of call.stream({ ...call.config, system: fengVisionPrompt, sessionId, signal,
            messages: [{ role: 'user', content: [{ type: 'text', text: '请完整查看这张户型图，一次输出各处可核对的要点和位置。' }, { type: 'image', attachment }] }] })) {
            signal.throwIfAborted()
            if (chunk.type === 'text-delta') text += chunk.text ?? ''
            if (text.length > 80000) throw new ScanError('识图结果过长，请重新识别。', 502)
            if (chunk.type === 'tool-call-delta' || chunk.block?.type === 'tool-call') throw new ScanError('模型未返回完整的图纸分析，请重新识别。', 502)
            if (chunk.type === 'finish') finish = chunk.reason?.kind
          }
          signal.throwIfAborted()
          if (finish !== 'stop') throw new ScanError('模型未完成图纸分析，请重新识别或切换模型。', 502)
          let findings
          try { findings = parseFengVision(text) }
          catch { throw new ScanError('识图结果格式不完整，请重新识别或切换模型。', 502) }
          return json({ findings })
        }
        return await Promise.race([scan(), cancelled])
      } catch (error) {
        controller?.abort()
        return error instanceof ScanError ? json({ error: error.message }, error.status)
          : json({ error: '暂时无法完成识图，请检查当前模型连接后重试。' }, 502)
      } finally {
        if (timer) clearTimeout(timer)
        unsubscribe()
        if (controller) {
          const active = pending.get(sessionId)
          active?.delete(controller)
          if (!active?.size) pending.delete(sessionId)
        }
      }
    } })
    return () => {
      for (const active of pending.values()) for (const controller of active) controller.abort(new ScanError('服务正在更新，请稍后重新识别。', 503))
      pending.clear()
      return dispose()
    }
  })
}
