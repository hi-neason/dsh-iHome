import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash } from 'node:crypto'
import { build } from 'esbuild'
import { validateFengReport, validateFengBoard, changeFengBoard } from '../src/fengshui-store.ts'
import { iHomeWorkspacePath } from '../src/ihome-workspace-path.ts'
const bundle = await build({ entryPoints: ['src/fengshui-host.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
const { mountFengshui } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const report = { id: 'entrance-1', title: '入户方案复核', body: '保留采光，先核实门窗关系。', createdAt: '2026-12-13T03:00:00.000Z', imageIds: [] }
const accept = async ({ questions: [q] }) => ({ answers: [{ id: q.id, selected: ['接受'] }] })
function context(provider, cwd = iHomeWorkspacePath(), signal = new AbortController().signal) {
  const header = { cwd }, events = []
  if (provider) { Object.assign(header, { parentSession: 'parent', delegationDepth: 1, origin: 'subagent' }); events.push({ type: 'subagent/descriptor', data: { version: 3, mode: 'continuable', provider } }) }
  return { signal, agent: { session: { header, snapshotEvents: () => events } } }
}
async function fixture(ask = accept) {
  const routes = new Map(), tools = new Map(), values = { boards: new Map(), images: new Map() }, contents = new Map()
  let cleanup, closed = false, decodes = 0
  const ctx = {
    storageDomain: { async open(spec) { assert.equal(spec.name, 'ihome_fengshui'); return { table(name) { const data = values[name]; return { get: k => data.get(k), async put(k, v) { data.set(k, spec.tables[name].valueSchema.parse(v)) }, async update(k, transform) { const v = spec.tables[name].valueSchema.parse(transform(data.get(k))); data.set(k, v); return v } } }, async close() { closed = true } } } },
    async effect(setup) { cleanup = await setup() }, userQuestions: { ask },
    tools: { register(tool, options) { tools.set(tool.name, { tool, options }); return () => tools.delete(tool.name) } },
    connection: { fetch: { register(r) { routes.set(r.path, r); return () => routes.delete(r.path) } } },
    attachments: {
      async saveImage({ data, mediaType, name }) { decodes++; if (data.length < 20) throw new Error('图片解码失败'); return { attachmentId: 'sha256:' + createHash('sha256').update(data).digest('hex'), mediaType, bytes: data.length, name, width: 100, height: 80 } },
      async saveFile({ data, name }) { const attachmentId = 'sha256:' + createHash('sha256').update(data).digest('hex'); contents.set(attachmentId, data); return { attachmentId, name, bytes: data.length } },
      async *readFileStream({ attachmentId }) { yield contents.get(attachmentId) },
    },
  }
  await mountFengshui(ctx)
  return { tools, values, contents, decodes: () => decodes, cleanup: () => cleanup(), closed: () => closed,
    run(name, args, execution = context()) { return tools.get(name).tool.execute(args, execution) },
    http(path, init) { return routes.get('/api/ihome/' + path.split('?')[0]).fetch(new Request('http://local/api/ihome/' + path, init)) },
    save(body) { return this.http('fengshui-reports', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) },
  }
}
const png = Uint8Array.from([137,80,78,71,13,10,26,10, ...Array(32).fill(0)])

test('reports validate limits, identities and immutable creation time', () => {
  for (const invalid of [{ title: '' }, { body: 'x'.repeat(60001) }, { createdAt: 'bad' }, { imageIds: ['../../file'] }, { extra: true }]) assert.throws(() => validateFengReport({ ...report, ...invalid }))
  assert.throws(() => validateFengBoard({ revision: 0, reports: [report, report] }), /重复/)
  const board = changeFengBoard({ revision: 0, reports: [] }, 0, { report })
  assert.throws(() => changeFengBoard(board, 0, { report }), /已有更新/)
  assert.throws(() => changeFengBoard(board, 1, { report: { ...report, createdAt: '2026-12-14T03:00:00.000Z' } }), /保留/)
  assert.equal(changeFengBoard(board, 1, { deleteId: report.id }).reports.length, 0)
})

test('manual save and delete use atomic revision checking without AI confirmation', async () => {
  const f = await fixture(() => { throw new Error('manual changes must not open agent questions') })
  assert.equal((await f.save({ expectedRevision: 0, report })).status, 200)
  assert.equal((await f.save({ expectedRevision: 0, report: { ...report, title: 'stale' } })).status, 409)
  assert.equal((await (await f.http('fengshui-reports')).json()).reports[0].title, report.title)
  assert.equal((await f.save({ expectedRevision: 1, deleteId: report.id, report })).status, 400)
  assert.equal((await f.save({ expectedRevision: 1, deleteId: report.id })).status, 200)
  assert.equal((await (await f.http('fengshui-reports')).json()).reports.length, 0)
  await f.cleanup(); assert.equal(f.closed(), true); assert.equal(f.tools.size, 0)
})

test('AI proposal saves only after exact acceptance and shows previous body on update', async () => {
  const questions = []
  const f = await fixture(async r => { questions.push(r.questions[0]); return accept(r) })
  assert.equal((await f.run('ihome_propose_fengshui_report', { expectedRevision: 0, report })).status, 'applied')
  assert.equal((await f.run('ihome_propose_fengshui_report', { expectedRevision: 1, report: { ...report, body: '改用半透屏风。' } })).status, 'applied')
  assert.match(questions[1].detail, /保留采光[\s\S]*改用半透/)
  const list = await f.run('ihome_read_fengshui_reports', {})
  assert.equal(list.revision, 2); assert.equal('body' in list.reports[0], false)
  assert.equal((await f.run('ihome_read_fengshui_reports', { reportId: report.id })).report.body, '改用半透屏风。')
})

test('rejected, custom, cancelled and concurrently outdated proposals never overwrite storage', async () => {
  for (const answers of [[], [{ id: 'apply-fengshui-report', selected: ['不接受'] }], [{ id: 'apply-fengshui-report', selected: ['接受'], custom: '再改改' }]]) {
    const f = await fixture(async () => ({ answers }))
    assert.equal((await f.run('ihome_propose_fengshui_report', { expectedRevision: 0, report })).status, 'not_applied')
    assert.equal(f.values.boards.get('home').revision, 0)
  }
  const controller = new AbortController()
  const cancelled = await fixture(async r => { controller.abort(); return accept(r) })
  await assert.rejects(cancelled.run('ihome_propose_fengshui_report', { expectedRevision: 0, report }, context(undefined, undefined, controller.signal)), /abort/i)
  assert.equal(cancelled.values.boards.get('home').revision, 0)
  const race = await fixture(async r => { race.values.boards.set('home', { revision: 1, reports: [] }); return accept(r) })
  assert.equal((await race.run('ihome_propose_fengshui_report', { expectedRevision: 0, report })).status, 'conflict')
  assert.deepEqual(race.values.boards.get('home').reports, [])
})

test('only owner coordinator and the fengshui expert read this domain; children cannot write', async () => {
  const f = await fixture()
  for (const provider of ['ihome-needs-expert', 'ihome-task-expert', 'ihome-floorplan-expert', 'ihome-quotes-expert', 'ihome-finance-expert', 'unknown']) {
    assert.equal(f.tools.get('ihome_read_fengshui_reports').options.when(context(provider)), false)
    await assert.rejects(f.run('ihome_read_fengshui_reports', {}, context(provider)), /权限/)
  }
  assert.equal(f.tools.get('ihome_read_fengshui_reports').options.when(context('ihome-fengshui-expert')), true)
  await assert.rejects(f.run('ihome_propose_fengshui_report', { expectedRevision: 0, report }, context('ihome-fengshui-expert')), /权限/)
  await assert.rejects(f.run('ihome_read_fengshui_reports', {}, context(undefined, '/another-workspace')), /权限/)
})

test('images preserve local originals, require registration and produce actual visual tool output', async () => {
  const f = await fixture()
  const response = await f.http('fengshui-image?name=plan.png', { method: 'POST', body: png })
  assert.equal(response.status, 200)
  const { id } = await response.json()
  assert.equal(f.decodes(), 1)
  assert.deepEqual(new Uint8Array(await (await f.http('fengshui-image?id=' + id)).arrayBuffer()), png)
  const image = await f.run('ihome_read_fengshui_image', { imageId: id }, context('ihome-fengshui-expert'))
  assert.equal(image.image.width, 100)
  const rendered = f.tools.get('ihome_read_fengshui_image').tool.output.render({}, image)
  assert.equal(rendered[1].type, 'image'); assert.equal(rendered[1].attachment.mediaType, 'image/png')
  assert.equal((await f.save({ expectedRevision: 0, report: { ...report, imageIds: [id] } })).status, 200)
  const unknown = 'sha256:' + 'a'.repeat(64)
  assert.equal((await f.http('fengshui-image?id=' + unknown)).status, 404)
  await assert.rejects(f.run('ihome_read_fengshui_image', { imageId: unknown }), /找不到/)
  assert.equal((await f.save({ expectedRevision: 1, report: { ...report, imageIds: [unknown] } })).status, 400)
})

test('image uploads reject oversized, forged and undecodable content before registration', async () => {
  const f = await fixture()
  for (const body of ['<svg></svg>', png.slice(0,8)]) assert.equal((await f.http('fengshui-image', { method: 'POST', body })).status, 400)
  assert.equal((await f.http('fengshui-image', { method: 'POST', body: png, headers: { 'content-length': String(13 * 1024 * 1024) } })).status, 413)
  assert.equal(f.values.images.size, 0)
})

test('report locations use normalised coordinates on referenced images only', () => {
  const imageId = 'sha256:' + 'a'.repeat(64)
  const pin = { imageId, label: '客厅东北角', x: .2, y: .3 }
  const candidate = { ...report, imageIds: [imageId], markers: [pin] }
  assert.deepEqual(validateFengReport(candidate), candidate)
  for (const invalid of [{ x: -.001 }, { y: 1.01 }, { y: NaN }, { label: ' ' }, { imageId: 'x' }]) {
    assert.throws(() => validateFengReport({ ...candidate, markers: [{ ...pin, ...invalid }] }))
  }
  assert.throws(() => validateFengReport({ ...candidate, markers: Array(25).fill(pin) }))
})

test('renovation calendar is read-only, scoped, and never takes personal birth data', async () => {
  const f = await fixture()
  const tool = 'ihome_read_renovation_calendar'
  const result = await f.run(tool, { month:'2024-02' }, context('ihome-fengshui-expert'))
  assert.equal(result.days.length, 29)
  assert.equal(result.days[9].festival, '春节')
  assert.equal(result.days[9].dayGanzhi, '甲辰')
  assert.equal(result.days[9].weekday, 6)
  const current = await f.run(tool, {})
  assert.equal(current.month, current.today.slice(0,7))
  assert.ok(current.days.some(day => day.date === current.today))
  await assert.rejects(f.run(tool, { month:'2024-13' }), /日期/)
  await assert.rejects(f.run(tool, { birth:'1990-01-01' }), /仅接受/)
  await assert.rejects(f.run(tool, {}, context('ihome-task-expert')), /权限/)
  await assert.rejects(f.run(tool, {}, context(undefined, '/another-workspace')), /权限/)
  assert.deepEqual(f.values.boards.get('home'), { revision:0, reports:[] })
})
