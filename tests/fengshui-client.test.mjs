import assert from 'node:assert/strict'
import test from 'node:test'
import { loadCheck, loadCheckPreview, loadFengReports, saveFengReport, deleteFengReport, uploadFengImage, loadFengImage } from '../src/fengshui-client.ts'
const imageId = 'sha256:' + 'a'.repeat(64)
const board = { revision: 2, reports: [] }
const report = { id: 'r1', title: '卧室摆法', body: '先保留过道。', createdAt: '2026-12-13T04:00:00.000Z', imageIds: [] }

test('checking the conversation connection only reads the session and accepts only null as an empty job', async () => {
  const old = globalThis.__DSH_TRANSPORT__, calls = []
  const replies = [new Response('Not Found', {status:404}), Response.json(false), Response.json(null)]
  globalThis.__DSH_TRANSPORT__ = { async fetch(path, init) {
    calls.push([path, init.method ?? 'GET', init.body])
    return replies.shift()
  } }
  try {
    await assert.rejects(loadCheck('home#1'), e => e.status === 404 && /对话检测.*完整退出/.test(e.message))
    await assert.rejects(loadCheck('home#1'))
    assert.equal(await loadCheck('home#1'), undefined)
    assert.deepEqual(calls, Array(3).fill(['api/ihome/fengshui-check?sessionId=home%231', 'GET', undefined]))
  } finally { globalThis.__DSH_TRANSPORT__ = old }
})

test('client uses authenticated desktop transport for durable report mutations and original image retrieval', async () => {
  const old = globalThis.__DSH_TRANSPORT__, calls = []
  globalThis.__DSH_TRANSPORT__ = { async fetch(path, init) {
    calls.push({ path, init })
    if (path.startsWith('api/ihome/fengshui-image?name=')) return Response.json({ id: imageId })
    if (path.startsWith('api/ihome/fengshui-image?id=')) return new Response('bytes', { headers: { 'content-type': 'image/png' } })
    return Response.json(board)
  } }
  try {
    assert.deepEqual(await loadFengReports(), board)
    await saveFengReport(2, report)
    assert.deepEqual(JSON.parse(calls[1].init.body), { expectedRevision: 2, report })
    await deleteFengReport(2, 'r1')
    assert.deepEqual(JSON.parse(calls[2].init.body), { expectedRevision: 2, deleteId: 'r1' })
    const file = new File(['image'], '门口 #1.png', { type: 'image/png' })
    assert.equal(await uploadFengImage(file), imageId)
    assert.match(calls[3].path, /%23/)
    assert.equal(calls[3].init.body, file)
    assert.equal((await loadFengImage(imageId)).type, 'image/png')
    assert.ok(calls.every(c => c.init.credentials === 'same-origin'))
  } finally { globalThis.__DSH_TRANSPORT__ = old }
})

test('invalid and failed uploads never become usable image IDs', async () => {
  const old = globalThis.__DSH_TRANSPORT__
  let called = false
  globalThis.__DSH_TRANSPORT__ = { async fetch() { called = true; return Response.json({ id: '../../private' }) } }
  try {
    await assert.rejects(uploadFengImage(new File([], 'empty.png')), /12 MiB/)
    assert.equal(called, false)
    await assert.rejects(uploadFengImage(new File(['x'], 'invalid.png')), /编号/)
    await assert.rejects(loadFengImage('../private'), /编号/)
    globalThis.__DSH_TRANSPORT__.fetch = async () => Response.json({ error: '档案版本冲突' }, { status: 409 })
    await assert.rejects(saveFengReport(0, report), error => error.status === 409 && error.message === '档案版本冲突')
  } finally { globalThis.__DSH_TRANSPORT__ = old }
})

test('missing desktop routes explain how to reload the host while a missing original keeps its own error', async () => {
  const previous = globalThis.__DSH_TRANSPORT__
  const { scanFengPlan } = await import('../src/fengshui-client.ts')
  globalThis.__DSH_TRANSPORT__ = { async fetch(path) {
    return path.includes('fengshui-image?id=') || path.includes('&preview=')
      ? Response.json({ error: '未找到这张图片。' }, { status: 404 })
      : new Response('Not Found', { status: 404 })
  } }
  try {
    const restart = e => e.status === 404 && /完整退出.*DeepSeek Harness/.test(e.message)
    await assert.rejects(loadFengReports(), e => restart(e) && /评审档案/.test(e.message))
    await assert.rejects(saveFengReport(0, report), restart)
    await assert.rejects(uploadFengImage(new File(['x'], 'a.png')), restart)
    await assert.rejects(scanFengPlan('sample', new Blob(['x']), new AbortController().signal), restart)
    await assert.rejects(loadFengImage(imageId), { status: 404, message: '未找到这张图片。' })
    await assert.rejects(loadCheckPreview('home','old'), { status: 404, message: '未找到这张图片。' })
  } finally { globalThis.__DSH_TRANSPORT__ = previous }
})
