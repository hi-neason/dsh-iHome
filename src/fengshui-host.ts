import { calendarMonth, chinaDate } from './fengshui-dates.ts'
import type { ArchiveHostContext, ArchiveTool } from './archive-host'
import type { ArchiveFile } from './archive-model'
import type { DesignImageRef, DesignReferenceAccess } from './design-reference-tool'
import { allowedExpertTools } from './expert-dispatch.ts'
import { changeFengBoard, FengConflict, fengImageId, fengImageLimit, fengObject, fengText, validateFengBoard, validateFengReport, type FengBoard, type FengReport } from './fengshui-store.ts'

interface ImageFile extends ArchiveFile { mime: 'image/png' | 'image/jpeg' | 'image/webp' }
interface Table<T> { get(id: string): T | undefined, put(id: string, value: T): Promise<void>, update(id: string, fn: (value: T) => T): Promise<T> }
type FengTool = Omit<ArchiveTool, 'output'> & { output: { schema: Record<string, unknown>, render(args: unknown, value: unknown): ({ type: 'text', text: string } | { type: 'image', attachment: DesignImageRef })[] } }
export interface FengHostContext extends Pick<ArchiveHostContext, 'connection' | 'userQuestions' | 'effect'> {
  tools: { register(tool: FengTool, options: { when(context: Parameters<typeof allowedExpertTools>[0]): boolean }): () => void | Promise<void> }
  attachments: ArchiveHostContext['attachments'] & Pick<DesignReferenceAccess, 'saveImage'>
  storageDomain: { open(spec: { name: string, version: number, tables: { boards: { valueSchema: { parse(raw: unknown): FengBoard } }, images: { valueSchema: { parse(raw: unknown): ImageFile } } } }): Promise<{
    table(name: 'boards'): Table<FengBoard>, table(name: 'images'): Table<ImageFile>, close(): Promise<void>
  }> }
}
function imageType(data: Uint8Array): ImageFile['mime'] {
  const match = (at: number, bytes: number[]) => bytes.every((b, i) => data[at + i] === b)
  if (match(0, [137, 80, 78, 71, 13, 10, 26, 10])) return 'image/png'
  if (match(0, [255, 216, 255])) return 'image/jpeg'
  if (match(0, [82, 73, 70, 70]) && match(8, [87, 69, 66, 80])) return 'image/webp'
  throw new Error('请选择 PNG、JPEG 或 WebP 图片。')
}
function parseImage(raw: unknown): ImageFile {
  const r = fengObject(raw)
  if (!Number.isSafeInteger(r.bytes) || (r.bytes as number) <= 0 || (r.bytes as number) > fengImageLimit || !['image/png', 'image/jpeg', 'image/webp'].includes(String(r.mime))) throw new Error('图片记录无效。')
  return { attachmentId: fengImageId(r.attachmentId), name: fengText(r.name, '图片名称', 160), bytes: r.bytes as number, mime: r.mime as ImageFile['mime'] }
}
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'cache-control': 'no-store' } })
const textOutput: FengTool['output'] = { schema: {}, render(_args, value) { return [{ type: 'text', text: JSON.stringify(value) }] } }

export async function mountFengshui(ctx: FengHostContext): Promise<void> {
  await ctx.effect(async () => {
    const domain = await ctx.storageDomain.open({ name: 'ihome_fengshui', version: 1, tables: { boards: { valueSchema: { parse: validateFengBoard } }, images: { valueSchema: { parse: parseImage } } } })
    const disposers: (() => void | Promise<void>)[] = []
    async function close() { try { for (const dispose of disposers.reverse()) await dispose() } finally { await domain.close() } }
    try {
      const boards = domain.table('boards'), images = domain.table('images')
      if (!boards.get('home')) await boards.put('home', { revision: 0, reports: [] })
      const read = () => validateFengBoard(boards.get('home'))
      const checkImages = (report: FengReport) => { if (report.imageIds.some(id => !images.get(id))) throw new Error('报告关联的图片不存在，请在 iHome 的「风水大师」中重新上传。') }
      function save(revision: unknown, change: { report: FengReport } | { deleteId: string }, signal: AbortSignal) {
        return boards.update('home', current => {
          signal.throwIfAborted()
          if ('report' in change) checkImages(change.report)
          return changeFengBoard(current, revision, change)
        })
      }
      const register = (tool: FengTool) => ctx.tools.register({ ...tool, async execute(args, execution) {
        execution.signal.throwIfAborted()
        if (!allowedExpertTools(execution).has(tool.name)) throw new Error('当前专家没有使用风水资料工具的权限。')
        return tool.execute(args, execution)
      } }, { when: execution => allowedExpertTools(execution).has(tool.name) })
      const route = (operation: (request: Request) => Promise<Response>) => async (request: Request) => {
        try { request.signal.throwIfAborted(); return await operation(request) }
        catch (error) { return json({ error: error instanceof Error ? error.message : '风水资料操作失败。' }, error instanceof FengConflict ? 409 : 400) }
      }
      disposers.push(ctx.connection.fetch.register({ path: '/api/ihome/fengshui-reports', methods: ['GET', 'POST'], requestBody: 'buffered', fetch: route(async request => {
        if (request.method === 'GET') return json(read())
        if (request.method !== 'POST') return json({ error: '请求方法无效。' }, 405)
        const r = fengObject(await request.json())
        if (Object.keys(r).some(k => !['expectedRevision', 'report', 'deleteId'].includes(k)) || ('report' in r) === ('deleteId' in r)) throw new Error('请指定要保存或删除的报告。')
        const change = 'report' in r ? { report: validateFengReport(r.report) } : { deleteId: fengText(r.deleteId, '报告编号', 160) }
        return json(await save(r.expectedRevision, change, request.signal))
      }) }))
      async function bytesFor(file: ImageFile, signal: AbortSignal) {
        const chunks: Uint8Array<ArrayBuffer>[] = []
        let length = 0
        for await (const chunk of ctx.attachments.readFileStream(file, signal)) {
          signal.throwIfAborted(); length += chunk.byteLength
          if (length > fengImageLimit) throw new Error('图片超过 12 MiB。')
          chunks.push(new Uint8Array(chunk))
        }
        if (length !== file.bytes) throw new Error('图片原件不完整，请重新上传。')
        return new Blob(chunks, { type: file.mime })
      }
      const findImage = (id: unknown) => { const file = images.get(fengImageId(id)); if (!file) throw new Error('在 iHome 的「风水大师」中找不到这张图片。'); return file }
      disposers.push(ctx.connection.fetch.register({ path: '/api/ihome/fengshui-image', methods: ['GET', 'POST'], requestBody: 'buffered', fetch: route(async request => {
        const url = new URL(request.url)
        if (request.method === 'GET') {
          const file = images.get(fengImageId(url.searchParams.get('id')))
          if (!file) return json({ error: '在 iHome 的「风水大师」中找不到这张图片。' }, 404)
          return new Response(await bytesFor(file, request.signal), { headers: { 'content-type': file.mime, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } })
        }
        if (request.method !== 'POST') return json({ error: '请求方法无效。' }, 405)
        if (Number(request.headers.get('content-length')) > fengImageLimit) return json({ error: '单张图片限 12 MiB。' }, 413)
        const data = new Uint8Array(await request.arrayBuffer())
        if (!data.length || data.length > fengImageLimit) return json({ error: '请选择 12 MiB 以内的图片。' }, 413)
        const mime = imageType(data), name = (url.searchParams.get('name')?.trim() || '户型图片').slice(0,160)
        request.signal.throwIfAborted()
        // Decode through the host before registering an original as usable visual evidence.
        await ctx.attachments.saveImage({ data, name, mediaType: mime })
        request.signal.throwIfAborted()
        const file = parseImage({ ...await ctx.attachments.saveFile({ data, name }), mime })
        request.signal.throwIfAborted()
        await images.put(file.attachmentId, file)
        return json({ id: file.attachmentId })
      }) }))
      disposers.push(register({
        name: 'ihome_read_renovation_calendar',
        description: '按北京时间查装修万年历，返回一个月的公历、农历、节日、近似节气、日干支、建除值日、冲生肖及开工初筛。只提供民俗参考，不接收出生信息，不读取待办。',
        parameters: { type: 'object', additionalProperties: false, properties: {
          month: { type: 'string', description: '公历 YYYY-MM，支持 1901–2099 年。省略时查本月。' },
        } }, output: textOutput,
        async execute(raw) {
          const args = fengObject(raw)
          if (Object.keys(args).some(k => k !== 'month')) throw new Error('装修万年历仅接受公历月份。')
          const today = chinaDate()
          const month = args.month === undefined ? today.slice(0,7) : fengText(args.month, '月份', 7)
          const days = calendarMonth(month).map(({ lunarShort, reasons, ...item }) => item)
          return { today, month, days, note: '北京时间，weekday 为 0 表示周日，1 至 6 表示周一至周六。节气近似，节日不等于法定放假。开工初筛仅按建除十二值日，优先定、成、开日，换节附近需复核。未结合生辰、物业许可及实际工期。' }
        },
      }))
      disposers.push(register({ name: 'ihome_read_fengshui_reports', description: '读取本机风水评审档案。空参数仅返回报告目录及 revision；指定 reportId 读取一份正文和关联图片编号。', parameters: { type: 'object', additionalProperties: false, properties: { reportId: { type: 'string' } } }, output: textOutput,
        async execute(raw) {
          const args = fengObject(raw)
          if (Object.keys(args).some(k => k !== 'reportId')) throw new Error('报告查询参数无效。')
          const board = read()
          if (args.reportId === undefined) return { revision: board.revision, reports: board.reports.map(({ body: _body, ...report }) => report) }
          const report = board.reports.find(r => r.id === fengText(args.reportId, '报告编号', 160))
          if (!report) throw new Error('报告不存在，请重新读取目录。')
          return { revision: board.revision, report }
        } }))
      disposers.push(register({ name: 'ihome_read_fengshui_image', description: '按 imageId 查看业主在 iHome「风水大师」中上传的户型图或建议截图。编号必须来自当前任务或已保存报告。返回真实图片供支持视觉的模型阅读；图片未经尺寸校准，不可推断未标注的朝向或尺寸。', parameters: { type: 'object', additionalProperties: false, required: ['imageId'], properties: { imageId: { type: 'string' } } },
        output: { schema: {}, render(_args, raw) { const value = raw as { imageId: string, image: DesignImageRef }; return [{ type: 'text', text: JSON.stringify({ imageId: value.imageId, note: '请区分图上标注与推测。' }) }, { type: 'image', attachment: value.image }] } },
        async execute(raw, { signal }) {
          const args = fengObject(raw)
          if (Object.keys(args).some(k => k !== 'imageId')) throw new Error('图片查询参数无效。')
          const file = findImage(args.imageId), data = new Uint8Array(await (await bytesFor(file, signal)).arrayBuffer())
          signal.throwIfAborted()
          const image = await ctx.attachments.saveImage({ data, name: file.name, mediaType: file.mime })
          signal.throwIfAborted()
          return { imageId: file.attachmentId, image }
        } }))
      disposers.push(register({ name: 'ihome_propose_fengshui_report', description: '主会话在业主接受后保存或更新一份风水评审报告。先读最新 revision。report 含 id、title、body、createdAt（ISO 时间）、imageIds（最多8个风水图片编号）。可附 markers 数组，每项 {imageId,x,y,label}，x 从左、y 从上，均为 0 至 1 小数，仅标记已核对位置。正文保留事实依据、传统观点、生活影响、可选改法及待确认条件。只在返回 applied 时说明已保存。', parameters: { type: 'object', additionalProperties: false, required: ['expectedRevision', 'report'], properties: { expectedRevision: { type: 'integer', minimum: 0 }, report: { type: 'object', additionalProperties: false, required: ['id', 'title', 'body', 'createdAt', 'imageIds'], properties: { id: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, createdAt: { type: 'string' }, imageIds: { type: 'array', maxItems: 8, items: { type: 'string' } },
          markers: { type: 'array', maxItems: 24, items: { type: 'object', additionalProperties: false,
            required: ['imageId', 'x', 'y', 'label'], properties: { imageId: { type: 'string' }, label: { type: 'string', maxLength: 200 },
              x: { type: 'number', minimum: 0, maximum: 1 }, y: { type: 'number', minimum: 0, maximum: 1 } } } } } } } }, output: textOutput,
        async execute(raw, execution) {
          const args = fengObject(raw)
          if (Object.keys(args).some(k => !['expectedRevision', 'report'].includes(k))) throw new Error('报告提案参数无效。')
          const report = validateFengReport(args.report)
          checkImages(report)
          try {
            const before = read()
            changeFengBoard(before, args.expectedRevision, { report })
            const previous = before.reports.find(r => r.id === report.id)
            const id = 'apply-fengshui-report'
            const detail = [previous && `原报告\n${previous.title}\n${previous.body}`, `本次报告\n${report.title}\n${report.body}`, `关联图片\n${report.imageIds.join('\n') || '无'}`, ...(report.markers ?? []).map(m => '图 ' + (report.imageIds.indexOf(m.imageId) + 1) + ' (' + m.x + ', ' + m.y + ') ' + m.label)].filter(Boolean).join('\n\n')
            const result = await ctx.userQuestions.ask({ agent: execution.agent!, signal: execution.signal, questions: [{ id, header: '风水评审', question: '接受并保存这份报告吗？', detail, options: [{ label: '接受' }, { label: '不接受' }] }] })
            execution.signal.throwIfAborted()
            const [answer] = result.answers
            if (result.answers.length !== 1 || answer?.id !== id || answer.custom?.trim() || answer.selected.length !== 1 || answer.selected[0] !== '接受') return { status: 'not_applied' }
            const saved = await save(args.expectedRevision, { report }, execution.signal)
            return { status: 'applied', revision: saved.revision, reportId: report.id }
          } catch (error) { if (error instanceof FengConflict) return { status: 'conflict', message: error.message }; throw error }
        } }))
      return close
    } catch (error) { await close(); throw error }
  })
}
