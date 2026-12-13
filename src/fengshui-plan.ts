import type { DesignFloor, DesignScheme } from './design-model'
import { rectangleCorners } from './design-geometry.ts'
import { openingSegment } from './fengshui-spatial.ts'
import { prepareThreeProject } from './three-project-client.ts'
import { threePreviewDocument } from './three-preview-document.ts'
import runtime from './three-preview-runtime.ts?sandbox'
import { readDesignAsset } from './design-media-client.ts'
import type { Pin } from './fengshui-assessment'

export interface PlanImage {
  blob: Blob
  width: number
  height: number
  bounds?: { x: number, z: number, width: number, depth: number }
}

export async function planImage(blob: Blob): Promise<PlanImage> {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type) || blob.size > 12 * 1024 * 1024)
    throw new Error('请选择 12 MiB 内的 PNG、JPG 或 WebP 图片。')
  const bitmap = await createImageBitmap(blob)
  const { width, height } = bitmap
  bitmap.close()
  if (width * height > 40000000) throw new Error('图片分辨率过高，请缩小后重试。')
  return { blob, width, height }
}

async function projectImage(design: DesignScheme, floor: DesignFloor, signal: AbortSignal) {
  const project = await prepareThreeProject(design.model.project!, signal)
  signal.throwIfAborted()
  const error = '未能提取标准俯视图。自启动工程或无 WebGL 的设备请上传截图。'
  const blob = await new Promise<Blob>((resolve, reject) => {
    const frame = document.createElement('iframe')
    frame.sandbox.add('allow-scripts')
    frame.setAttribute('aria-hidden', 'true')
    frame.tabIndex = -1
    frame.style.cssText = 'position:fixed;left:-2000px;top:0;width:960px;height:720px;pointer-events:none;opacity:0'
    const timeout = setTimeout(fail, 18000)
    function clean() {
      clearTimeout(timeout)
      window.removeEventListener('message', receive)
      signal.removeEventListener('abort', fail)
      frame.remove()
    }
    function fail() { clean(); reject(new Error(error)) }
    function receive(event: MessageEvent) {
      if (event.source !== frame.contentWindow) return
      if (event.data?.type === 'ihome-plan-failed') return fail()
      if (event.data?.type !== 'ihome-plan-image') return
      const blob = event.data.blob
      if (!(blob instanceof Blob) || blob.type !== 'image/png' || blob.size > 12 * 1024 * 1024) return fail()
      clean()
      resolve(blob)
    }
    signal.addEventListener('abort', fail, { once: true })
    window.addEventListener('message', receive)
    frame.srcdoc = threePreviewDocument({ project, mode: 'plan', capturePlan: true, floorId: floor.id,
      allFloors: false, floors: design.model.floors.map(({ id, name, elevation, height }) => ({ id, name, elevation, height })) }, runtime)
    document.body.append(frame)
  })
  return planImage(blob)
}

export function renderPng(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('无法生成平面图。')), 'image/png'))
}

export async function drawPlan(design: DesignScheme, floor: DesignFloor, signal: AbortSignal): Promise<PlanImage> {
  if (design.model.project) return projectImage(design, floor, signal)
  if (floor.source || (!floor.walls.length && !floor.items.length)) {
    if (floor.reference) return planImage(await readDesignAsset(floor.reference.assetId, signal))
    throw new Error('所选楼层暂无可解析的平面，请先上传图片或改选方案。')
  }
  const points = floor.items.flatMap(i => rectangleCorners(i))
  floor.walls.forEach(w => points.push({ x: w.x1, z: w.z1 }, { x: w.x2, z: w.z2 }))
  const left = Math.min(...points.map(p => p.x)), top = Math.min(...points.map(p => p.z))
  const w = Math.max(...points.map(p => p.x)) - left, d = Math.max(...points.map(p => p.z)) - top
  const pad = Math.max(.4, Math.max(w, d) * .05)
  const width = Math.max(w + pad * 2, d * .7), depth = Math.max(d + pad * 2, w * .55)
  const x = left - (width - w) / 2, z = top - (depth - d) / 2
  const canvas = document.createElement('canvas')
  const scale = 1440 / Math.max(width, depth)
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(depth * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fcfaf4'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.scale(scale, scale)
  ctx.translate(-x, -z)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  for (const room of [true, false]) {
    for (const item of floor.items.filter(i => (i.kind === 'room') === room)) {
      ctx.save()
      ctx.translate(item.x, item.z)
      ctx.rotate(item.rotation * Math.PI / 180)
      ctx.fillStyle = room ? '#eae8de' : '#c9d9ce'
      ctx.lineWidth = .018
      ctx.strokeStyle = room ? '#d3cdbc' : '#608378'
      ctx.fillRect(-item.width / 2, -item.depth / 2, item.width, item.depth)
      ctx.strokeRect(-item.width / 2, -item.depth / 2, item.width, item.depth)
      ctx.font = (room ? .28 : Math.min(.2, item.depth * .5)) + 'px sans-serif'
      ctx.fillStyle = room ? '#7e7765' : '#1e4a42'
      ctx.fillText(item.name, 0, 0, item.width * .92)
      ctx.restore()
    }
  }
  function line(x: number, z: number, x2: number, z2: number, size: number, color: string) {
    ctx.beginPath(); ctx.moveTo(x, z); ctx.lineTo(x2, z2)
    ctx.lineWidth = size; ctx.strokeStyle = color; ctx.stroke()
  }
  for (const wall of floor.walls) line(wall.x1, wall.z1, wall.x2, wall.z2, wall.thickness, '#31483e')
  for (const o of floor.openings) {
    const segment = openingSegment(floor, o)
    if (!segment) continue
    const [a, b] = segment
    const thickness = floor.walls.find(w => w.id === o.wallId)!.thickness
    line(a.x, a.z, b.x, b.z, thickness + .03, '#fcfaf4')
    line(a.x, a.z, b.x, b.z, .035, o.kind === 'door' ? '#bb7848' : '#6fa4aa')
    ctx.fillStyle = '#29423e'
    ctx.font = '.16px sans-serif'
    ctx.fillText(o.name, (a.x + b.x) / 2, (a.z + b.z) / 2 - .16, o.width)
  }
  ctx.fillStyle = '#687569'
  ctx.font = Math.min(.24, width * .025) + 'px sans-serif'
  ctx.fillText('模型示意 · 未绘制门扇及外部素材', x + width / 2, z + depth - pad / 2, width * .95)
  return { blob: await renderPng(canvas), width: canvas.width, height: canvas.height, bounds: { x, z, width, depth } }
}

export async function annotatedImage(plan: PlanImage, pins: Pin[], north?: number) {
  const image = await createImageBitmap(plan.blob)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 2048 / Math.max(plan.width, plan.height))
  canvas.width = Math.round(plan.width * scale); canvas.height = Math.round(plan.height * scale)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#faf9f1'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height); image.close()
  const r = Math.max(5, canvas.width * .024)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = '600 ' + r * 1.15 + 'px sans-serif'
  function badge(x: number, y: number, label: string, color: string) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fillStyle = color; ctx.fill()
    ctx.strokeStyle = 'white'; ctx.lineWidth = r * .1; ctx.stroke()
    ctx.fillStyle = 'white'; ctx.fillText(label, x, y)
  }
  pins.forEach((p, i) => badge(p.x * canvas.width, p.y * canvas.height, String(i + 1), '#ad482e'))
  if (north != null) {
    ctx.translate(canvas.width - r * 2, r * 2)
    ctx.rotate(north * Math.PI / 180)
    badge(0, 0, '↑', '#134737')
  }
  return renderPng(canvas)
}

// Only send the visible pixels to the selected model, without filenames or EXIF.
export async function visionPreview(plan: PlanImage): Promise<Blob> {
  const image = await createImageBitmap(plan.blob)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) :
    reject(new Error('无法生成识图预览，请重新选择图片。')), 'image/jpeg', .94))
}
