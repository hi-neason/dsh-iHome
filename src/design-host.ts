import type { ArchiveHostContext } from './archive-host'
import { applyDesignCommand, createDesignState, DesignConflict, parseDesignCommand, hasUnmigratedDesignVersions, migrateDesignVersions, validateDesignState, type DesignState, type DesignCommand } from './design-model.ts'

interface DesignTable {
  get(id: string): DesignState | undefined
  put(id: string, value: DesignState): Promise<void>
  update(id: string, transform: (current: DesignState) => DesignState): Promise<DesignState>
}
export interface IHomeDesignsService {
  read(): DesignState
  change(command: DesignCommand, signal?: AbortSignal): Promise<DesignState>
}
export interface DesignHostContext extends Pick<ArchiveHostContext, 'connection' | 'effect'> {
  provide(name: 'ihomeDesigns', service: IHomeDesignsService): () => void
  storageDomain: {
    open(spec: { name: string, version: number, tables: { projects: { valueSchema: { parse(value: unknown): DesignState } } } }): Promise<{
      table(name: 'projects'): DesignTable
      close(): Promise<void>
    }>
  }
}
function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}

class DesignUnavailable extends Error {}

export async function mountDesigns(ctx: DesignHostContext): Promise<void> {
  await ctx.effect(async () => {
    const disposers: (() => void | Promise<void>)[] = []
    let active = true
    let domain: Awaited<ReturnType<DesignHostContext['storageDomain']['open']>> | undefined
    let table: DesignTable | undefined
    let opening: Promise<void> | undefined
    let unavailable: DesignUnavailable | undefined

    function assertActive(): void {
      if (!active) throw new Error('户型设计服务已关闭。')
    }
    function readyTable(): DesignTable {
      assertActive()
      if (!table) throw unavailable ?? new Error('户型设计尚未初始化。')
      return table
    }
    async function openDomain(): Promise<void> {
      let candidate: typeof domain
      try {
        // DSH releases a rejected invalid-record domain and its storage unit.
        // Reopening therefore reads the repaired file instead of its old snapshot.
        try {
          candidate = await ctx.storageDomain.open({ name: 'ihome_designs', version: 1,
            tables: { projects: { valueSchema: { parse: validateDesignState } } } })
        } catch (error) {
          if (!(error instanceof Error) || !('code' in error) || error.code !== 'invalid-record') throw error
          const detail = error.cause instanceof Error ? error.cause.message : '方案记录格式与当前版本不匹配。'
          unavailable = new DesignUnavailable('设计存档未通过校验。' + detail + ' 修复存档后点击「重新载入」重试。', { cause: error })
          return
        }
        assertActive()
        const nextTable = candidate.table('projects')
        const prior = nextTable.get('home')
        if (!prior) await nextTable.put('home', createDesignState())
        else if (hasUnmigratedDesignVersions(prior)) {
          await nextTable.update('home', current => {
            assertActive()
            const migrated = migrateDesignVersions(current)
            if (migrated.designs.length !== current.designs.length) migrated.revision++
            return migrated
          })
        }
        assertActive()
        domain = candidate
        table = nextTable
        unavailable = undefined
      } finally {
        if (candidate && candidate !== domain) await candidate.close()
      }
    }
    async function ensureOpen(): Promise<void> {
      assertActive()
      if (domain) return
      opening ??= openDomain().finally(() => { opening = undefined })
      await opening
      assertActive()
    }
    async function dispose(): Promise<void> {
      active = false
      for (const dispose of disposers.reverse()) await dispose()
      // A retry owns its candidate until it either installs or closes the handle.
      try { await opening } catch { /* The retry caller receives its own failure. */ }
      await domain?.close()
    }
    try {
      await ensureOpen()
      const service: IHomeDesignsService = {
        read() {
          const state = readyTable().get('home')
          if (!state) throw new Error('户型设计尚未初始化。')
          return validateDesignState(state)
        },
        async change(raw, signal) {
          assertActive()
          signal?.throwIfAborted()
          const table = readyTable()
          const command = parseDesignCommand(raw)
          const model = command.model ?? command.design?.model
          if (model?.project) {
            const { prepareProjectModules } = await import('./three-project-compiler.ts')
            await prepareProjectModules(model.project)
          }
          const saved = await table.update('home', current => {
            assertActive()
            signal?.throwIfAborted()
            return applyDesignCommand(current, command)
          })
          return validateDesignState(saved)
        },
      }
      disposers.push(ctx.provide('ihomeDesigns', service))
      disposers.push(ctx.connection.fetch.register({ path: '/api/ihome/design-project-preview', methods: ['POST'], requestBody: 'buffered',
        async fetch(request) {
          try {
            assertActive()
            request.signal.throwIfAborted()
            const { prepareProjectModules } = await import('./three-project-compiler.ts')
            return json(await prepareProjectModules(await request.json()))
          } catch (error) {
            return json({ error: error instanceof Error ? error.message : '无法准备工程源码。' }, 400)
          }
        },
      }))
      disposers.push(ctx.connection.fetch.register({ path: '/api/ihome/designs', methods: ['GET', 'POST'], requestBody: 'buffered',
        async fetch(request) {
          try {
            request.signal.throwIfAborted()
            if (request.method === 'GET') {
              assertActive()
              const query = new URL(request.url).searchParams
              if (query.get('retry') === '1') await ensureOpen()
              request.signal.throwIfAborted()
              const table = readyTable()
              const since = query.get('since')
              if (since !== null && since === String(table.get('home')?.revision)) {
                return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } })
              }
              return json(service.read())
            }
            if (request.method !== 'POST') return json({ error: '请求方法无效。' }, 405)
            const command = parseDesignCommand(await request.json())
            return json(await service.change(command, request.signal))
          } catch (error) {
            return json({ error: error instanceof Error ? error.message : '户型设计保存失败。' }, error instanceof DesignUnavailable ? 503 : error instanceof DesignConflict ? 409 : 400)
          }
        },
      }))
      return dispose
    } catch (error) {
      await dispose()
      throw error
    }
  })
}
