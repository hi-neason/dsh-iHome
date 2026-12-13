import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { iHomeWorkspacePath } from '../src/ihome-workspace-path.ts'
const bundle = await build({ entryPoints: ['src/fengshui-scan-host.ts'], bundle: true, platform: 'node', format: 'esm', write: false })
const { mountFengScan } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const jpeg = Uint8Array.from([255, 216, 255, 224, 0, 16])
const result = { findings: [{ topic: 'entry', title: '入户与阳台', observation: '两处开口可见。', advice: '先核对隐私。', status: 'check', points: [{ x: .25, z: .8 }, { x: .25, z: .2 }] }] }
function fixture(options = {}) {
  let route, cleanup, requestOptions, saved = 0, prepared = 0
  const agent = { session: { header: { cwd: iHomeWorkspacePath(), ...options.header }, snapshotEvents: () => options.events ?? [] }, model: { current: () => options.noModel ? undefined : { provider: 'test', model: 'vision-test' } } }
  const image = { attachmentId: 'sha256:' + 'a'.repeat(64), mediaType: 'image/jpeg', bytes: 6, width: 800, height: 600 }
  mountFengScan({
    agents: { get: id => id === 'main' ? agent : undefined }, workspaceRegistry: { archivedSessionIds: options.archived ? ['main'] : [] },
    effect: fn => { cleanup = fn() }, connection: { fetch: { register: r => { route = r; return () => { route = undefined } } } },
    attachments: { async saveImage(data) { assert.deepEqual(data.data, jpeg); if (options.badImage) throw new Error('decoder secret'); saved++; return image } },
    llm: { async prepareCall(config, signal) {
      prepared++
      if (options.prepareError) throw new Error('provider API key: secret-do-not-show')
      assert.equal(config.provider, 'test'); assert.equal(config.model, 'vision-test'); assert.equal(config.maxTokens, 8192)
      return { config: { ...config, reasoningEffort: 'none' }, inputModalities: options.undeclared ? undefined : options.modalities ?? ['text','image'], async *stream(value) {
        requestOptions = value
        if (options.wait) await new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), {once: true}))
        yield { type: 'reasoning-delta', text: 'private reasoning must be ignored' }
        yield { type: 'text-delta', text: options.output ?? JSON.stringify(result) }
        if (options.tool) yield { type: 'tool-call-delta', id: 'tool', name: 'unsafe', argumentsDelta: '{}' }
        if (!options.noFinish) yield { type: 'finish', reason: { kind: options.finish ?? 'stop' } }
      } }
    } },
  })
  return {
    run(init = {}, session = 'main') { return route.fetch(new Request('http://local/api/ihome/fengshui-scan?sessionId=' + session, { method: 'POST', body: jpeg, ...init })) },
    cleanup: () => cleanup(), get request() { return requestOptions }, get saved() { return saved }, get prepared() { return prepared },
  }
}

test('scans the full image with current pending model selection and keeps all points', async () => {
  const f = fixture()
  const response = await f.run()
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).findings, [{ ...result.findings[0], id: 'vision-1' }])
  assert.equal(f.saved, 1)
  assert.equal(f.request.sessionId, 'main')
  assert.equal(f.request.reasoningEffort, 'none')
  assert.equal(f.request.messages.length, 1)
  assert.equal(f.request.messages[0].content[1].type, 'image')
  assert.match(f.request.system, /完整查看/)
  assert.equal('tools' in f.request, false)
  await f.cleanup()
})

test('rejects missing, archived, cross-workspace and delegated sessions before model access', async () => {
  const configs = [{ archived:true }, { header:{cwd:'/another'} }, { header:{parentSession:'parent'} }, { events:[{type:'subagent/descriptor',data:{}}] }]
  for (const options of configs) {
    const f = fixture(options)
    assert.equal((await f.run()).status, 403)
    assert.equal(f.prepared, 0)
  }
  assert.equal((await fixture().run({}, 'missing')).status, 403)
})

test('missing model and non-visual routes fail without image dispatch', async () => {
  const missing = fixture({noModel:true})
  assert.equal((await missing.run()).status, 409)
  assert.equal(missing.prepared, 0)
  const text = fixture({modalities:['text']})
  assert.equal((await text.run()).status, 422)
  assert.equal(text.saved, 0)
  assert.equal(text.request, undefined)
  assert.equal((await fixture({undeclared:true}).run()).status, 422)
})

test('input bounds and decode failures stop before dispatch', async () => {
  const f = fixture()
  assert.equal((await f.run({headers:{'content-length': String(12*1024*1024+1)}})).status, 413)
  assert.equal((await f.run({body:'not an image'})).status, 400)
  assert.equal((await f.run({body:new Uint8Array(12*1024*1024+1)})).status, 413)
  assert.equal(f.prepared, 0)
  const bad = fixture({badImage:true})
  const response = await bad.run()
  assert.equal(response.status, 400)
  assert.doesNotMatch(await response.text(), /secret/)
  assert.equal(bad.request, undefined)
})

test('only a successful finished JSON response is accepted and provider details stay private', async () => {
  for (const options of [{finish:'max-tokens'}, {finish:'error'}, {noFinish:true}, {tool:true}, {output:'{}'}, {output:'x'.repeat(80001)}, {prepareError:true}]) {
    const response = await fixture(options).run()
    assert.equal(response.status, 502)
    assert.doesNotMatch(await response.text(), /secret-do-not-show|private reasoning/)
  }
})

test('two comparison images run together, excess work is rejected, and cancellation reaches each request', async () => {
  const f = fixture({wait:true})
  const a = new AbortController(), b = new AbortController()
  const first = f.run({signal:a.signal}), second = f.run({signal:b.signal})
  assert.equal((await f.run()).status, 409)
  a.abort()
  assert.equal((await first).status, 499)
  b.abort()
  assert.equal((await second).status, 499)
  const stopped = new AbortController(); stopped.abort()
  assert.equal((await f.run({signal:stopped.signal})).status, 499)
})

test('unmount aborts pending scans and disposes the route', async () => {
  const f = fixture({wait:true})
  const pending = f.run()
  await f.cleanup()
  assert.equal((await pending).status, 503)
})


test('a stalled model times out and releases the comparison slot', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = fixture({wait:true})
  const pending = f.run()
  t.mock.timers.tick(90000)
  assert.equal((await pending).status, 504)
  const controller = new AbortController()
  const retry = f.run({signal:controller.signal})
  controller.abort()
  assert.equal((await retry).status, 499)
  await f.cleanup()
})
