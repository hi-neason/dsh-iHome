/** Runs only inside the opaque-origin, network-blocked preview iframe. */
import * as THREE from 'three'
import { previewVisibleBounds, framePreviewCamera } from './three-preview-framing'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import type { ThreePreviewPayload } from './three-preview-document'

interface ProjectLifecycle { update?(time: number, delta: number): void, dispose?(): void }
const payload = JSON.parse(document.querySelector('#project-data')!.textContent!) as ThreePreviewPayload
const status = document.querySelector<HTMLDivElement>('#status')!
const canvas = document.querySelector<HTMLCanvasElement>('canvas')!
const exportButton = document.querySelector<HTMLButtonElement>('#export')!
const urls: string[] = []
let renderer: THREE.WebGLRenderer | undefined
let controls: OrbitControls | undefined
let observer: ResizeObserver | undefined
let scene: THREE.Scene | undefined
let lifecycle: ProjectLifecycle | undefined
let frame = 0, disposed = false, failed = false
const objectURLs = URL
const createURL = objectURLs.createObjectURL.bind(objectURLs)
const revokeURL = objectURLs.revokeObjectURL.bind(objectURLs)

function error(cause: unknown) {
  if (payload.capturePlan) parent.postMessage({ type: 'ihome-plan-failed' }, '*')
  failed = true
  cancelAnimationFrame(frame)
  status.hidden = false
  status.setAttribute('role', 'alert')
  const message = document.createElement('p')
  message.textContent = cause instanceof Error ? cause.message : String(cause)
  const retry = document.createElement('button')
  retry.textContent = '重新加载模型'
  retry.onclick = () => location.reload()
  status.replaceChildren(message, retry)
}
function release(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>(), textures = new Set<THREE.Texture>()
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points)) return
    geometries.add(node.geometry)
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material)
      for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value)
    }
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
  for (const texture of textures) {
    ;(texture.source?.data as { close?: () => void } | undefined)?.close?.()
    texture.dispose()
  }
}
function dispose() {
  if (disposed) return
  disposed = true
  cancelAnimationFrame(frame)
  observer?.disconnect()
  controls?.dispose()
  try { lifecycle?.dispose?.() } catch { /* The iframe must still release runtime-owned resources. */ }
  if (scene) release(scene)
  renderer?.dispose()
  renderer?.forceContextLoss()
  for (const url of urls) revokeURL(url)
}
addEventListener('pagehide', dispose)
addEventListener('beforeunload', dispose)
addEventListener('error', event => error(event.error ?? event.message))
addEventListener('unhandledrejection', event => { event.preventDefault(); error(event.reason) })

function moduleURL(source: string) {
  const url = createURL(new Blob([source], { type: 'text/javascript' }))
  urls.push(url)
  return url
}

async function start() {
  // Export the *same* Three namespace used by renderer/exporter, including constructor identity.
  const namespace = { THREE, OrbitControls, RoundedBoxGeometry, GLTFLoader }
  Object.defineProperty(globalThis, '__ihomePreviewLibraries', { value: namespace, writable: false, configurable: false })
  const imports: Record<string, string> = {
    three: moduleURL(Object.keys(THREE).filter(key => /^[A-Za-z_$][\w$]*$/.test(key)).map(key =>
      `export const ${key}=globalThis.__ihomePreviewLibraries.THREE.${key};`).join('\n')),
    'three/addons/loaders/GLTFLoader.js': moduleURL('export const GLTFLoader=globalThis.__ihomePreviewLibraries.GLTFLoader;'),
    'three/addons/controls/OrbitControls.js': moduleURL('export const OrbitControls=globalThis.__ihomePreviewLibraries.OrbitControls;'),
    'three/addons/geometries/RoundedBoxGeometry.js': moduleURL('export const RoundedBoxGeometry=globalThis.__ihomePreviewLibraries.RoundedBoxGeometry;'),
  }
  const assets = Object.freeze({ ...(payload.project.assetUrls ?? {}) })
  for (const [name, url] of Object.entries(assets)) {
    if (!/^(data:|blob:)/.test(url)) throw new Error('工程素材必须来自本地内嵌数据。')
    imports['@ihome/asset/' + name] = moduleURL('export default ' + JSON.stringify(url))
  }
  Object.defineProperty(globalThis, '__ihomeProjectAssets', { value: assets, writable: false, configurable: false })
  THREE.DefaultLoadingManager.setURLModifier(url => {
    url = String(url)
    if (/^(data:|blob:)/.test(url)) return url
    const parts: string[] = []
    for (const part of url.replace(/^\//, '').split('/')) {
      if (part === '.' || !part) continue
      if (part === '..') { if (!parts.length) return url; parts.pop() } else parts.push(part)
    }
    return assets[parts.join('/')] ?? url
  })
  for (const [name, source] of Object.entries(payload.project.files)) imports['@ihome/project/' + name] = moduleURL(source)
  for (const [name, source] of Object.entries(payload.project.libraries ?? {})) imports[name] = moduleURL(source)
  const importMap = document.createElement('script')
  importMap.type = 'importmap'
  importMap.textContent = JSON.stringify({ imports })
  document.head.append(importMap)

  // A normal self-starting entry owns its renderer; do not allocate ours before evaluating it.
  canvas.remove()
  const entry = await import(/* @vite-ignore */ '@ihome/project/' + payload.project.entry)
  if (disposed) return
  if (typeof entry.createScene !== 'function') {
    if (payload.capturePlan) throw new Error('自启动工程不提供标准俯视图。')
    const mounted = () => document.querySelector('canvas') !== null
    if (!mounted()) await new Promise<void>(resolve => {
      const timer = setTimeout(() => { watching.disconnect(); resolve() }, 3000)
      const watching = new MutationObserver(() => { if (mounted()) { clearTimeout(timer); watching.disconnect(); resolve() } })
      watching.observe(document.body, { childList: true, subtree: true })
    })
    if (disposed) return
    if (!mounted()) throw new Error('入口执行后没有挂载画布。请在 #app、#root 或 document.body 挂载 renderer.domElement，或导出 createScene。')
    document.querySelector('.controls')?.remove()
    document.querySelector('#hint')?.remove()
    if (!failed) { status.hidden = true; parent.postMessage({ type: 'ihome-preview-mode', mode: 'self' }, '*') }
    return
  }
  document.body.prepend(canvas)
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.1
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const activeRenderer = renderer
  scene = new THREE.Scene()
  const activeScene = scene
  const camera = payload.mode === 'plan'
    ? new THREE.OrthographicCamera(-10, 10, 10, -10, .01, 5000)
    : new THREE.PerspectiveCamera(40, 1, .05, 5000)
  camera.position.set(12, 12, 15)
  if (payload.mode === 'plan') camera.up.set(0, 0, -1)
  controls = new OrbitControls(camera, canvas)
  const orbit = controls
  orbit.enableDamping = true
  orbit.enableRotate = payload.mode === 'space'
  orbit.screenSpacePanning = true
  orbit.maxPolarAngle = payload.mode === 'plan' ? Math.PI : Math.PI * .49
  orbit.minDistance = .2
  orbit.maxDistance = 100000
  orbit.minZoom = .01
  orbit.maxZoom = 100
  orbit.mouseButtons.LEFT = payload.mode === 'plan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE
  orbit.touches.ONE = payload.mode === 'plan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE
  document.querySelector('#hint')!.textContent = payload.mode === 'plan' ? '拖动平移 · 滚轮缩放' : '拖动旋转 · 右键平移 · 滚轮缩放'
  let viewportWidth = 0, viewportHeight = 0, viewportDpr = 0
  const resize = () => {
    if (disposed) return
    const width = Math.max(1, innerWidth), height = Math.max(1, innerHeight)
    const dpr = Math.min(devicePixelRatio || 1, 2)
    if (width === viewportWidth && height === viewportHeight && dpr === viewportDpr) return
    viewportWidth = width; viewportHeight = height; viewportDpr = dpr
    activeRenderer.setPixelRatio(dpr)
    activeRenderer.setSize(width, height, false)
    fit()
  }
  observer = new ResizeObserver(resize)
  observer.observe(document.documentElement)
  const filtered: { node: THREE.Object3D, original: boolean }[] = []
  const filterFloors = () => {
    for (const { node, original } of filtered) node.visible = original
    filtered.length = 0
    for (const node of activeScene.children) {
      if (typeof node.userData.floorId === 'string' && !payload.allFloors && node.userData.floorId !== payload.floorId) {
        filtered.push({ node, original: node.visible }); node.visible = false
      }
    }
  }
  function visibleBounds() { return previewVisibleBounds(activeScene) }
  function fit() {
    framePreviewCamera(camera, orbit.target, visibleBounds(), innerWidth, innerHeight)
    orbit.update()
  }
  resize()
  function zoom(factor: number) {
    if (camera instanceof THREE.OrthographicCamera) { camera.zoom = Math.max(.01, Math.min(100, camera.zoom * factor)); camera.updateProjectionMatrix() }
    else {
      const direction = camera.position.clone().sub(orbit.target)
      camera.position.copy(orbit.target).add(direction.setLength(Math.max(.2, Math.min(100000, direction.length() / factor))))
    }
    orbit.update()
  }
  document.querySelector<HTMLButtonElement>('#zoom-in')!.onclick = () => zoom(1.25)
  document.querySelector<HTMLButtonElement>('#zoom-out')!.onclick = () => zoom(.8)
  document.querySelector<HTMLButtonElement>('#fit')!.onclick = fit
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); if (!disposed) error(new Error('显卡上下文已中断，请重新加载模型。')) })

  const result = await entry.createScene({ scene: activeScene, renderer: activeRenderer, camera, floors: structuredClone(payload.floors),
    THREE, controls: orbit, mode: payload.mode, floorId: payload.floorId, allFloors: payload.allFloors })
  if (result != null && (typeof result !== 'object' || (result.update !== undefined && typeof result.update !== 'function') || (result.dispose !== undefined && typeof result.dispose !== 'function'))) {
    throw new Error('createScene 的返回值须为 { update?, dispose? } 或空值。')
  }
  lifecycle = result ?? undefined
  if (disposed) { try { lifecycle?.dispose?.() } finally { release(activeScene) }; return }
  filterFloors()
  // Provide neutral lighting only when the project did not add any lights.
  let hasLight = false
  activeScene.traverse(node => { if (node instanceof THREE.Light) hasLight = true })
  if (!hasLight) {
    activeScene.add(new THREE.HemisphereLight(0xfffaf0, 0x6c7b73, 2.5))
    const sun = new THREE.DirectionalLight(0xffffff, 3)
    const bounds = visibleBounds()
    const center = bounds.isEmpty() ? new THREE.Vector3() : bounds.getCenter(new THREE.Vector3())
    const span = bounds.isEmpty() ? 10 : Math.max(bounds.getSize(new THREE.Vector3()).length(), 5)
    sun.position.copy(center).add(new THREE.Vector3(-span, span * 2, span))
    sun.target.position.copy(center)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: .1, far: span * 5 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -.0002
    activeScene.add(sun, sun.target)
  }
  filterFloors(); fit()
  if (failed) return
  if (payload.capturePlan && payload.mode === 'plan') {
    lifecycle?.update?.(0, 0)
    filterFloors()
    fit()
    activeRenderer.render(activeScene, camera)
    canvas.toBlob(blob => parent.postMessage({ type: 'ihome-plan-image', blob }, '*'), 'image/png')
    return
  }
  status.hidden = true
  exportButton.disabled = false
  parent.postMessage({ type: 'ihome-preview-mode', mode: 'managed' }, '*')
  exportButton.onclick = async () => {
    if (exportButton.disabled || disposed) return
    exportButton.disabled = true
    try {
      const data = await new GLTFExporter().parseAsync(activeScene, { binary: true, onlyVisible: true })
      if (disposed) return
      const url = createURL(new Blob([data as ArrayBuffer], { type: 'model/gltf-binary' }))
      urls.push(url)
      const link = document.createElement('a'); link.href = url; link.download = 'iHome-模型.glb'; link.click()
    } catch (cause) { error(cause) }
    finally { if (!disposed) exportButton.disabled = false }
  }
  let previous = performance.now(), start = previous
  function render(now: number) {
    if (disposed || failed) return
    try {
      const delta = Math.min((now - previous) / 1000, .1); previous = now
      if (Math.min(devicePixelRatio || 1, 2) !== viewportDpr) resize()
      lifecycle?.update?.((now - start) / 1000, delta)
      filterFloors()
      orbit.update()
      activeRenderer.render(activeScene, camera)
      frame = requestAnimationFrame(render)
    } catch (cause) { error(cause) }
  }
  frame = requestAnimationFrame(render)
}
void start().catch(error)
