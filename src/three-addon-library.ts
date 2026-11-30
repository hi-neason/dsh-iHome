import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

declare const __dirname: string
declare const process: { cwd(): string }

interface Manifest {
  version: number
  modules: Record<string, { file: string, imports: string[] }>
  unsupported: Record<string, string>
}
const existing = new Set(['three/addons/controls/OrbitControls.js', 'three/addons/geometries/RoundedBoxGeometry.js', 'three/addons/loaders/GLTFLoader.js'])
export function canonicalThreeAddon(value: string): string | undefined {
  const path = value.startsWith('three/addons/') ? value.slice(13)
    : value.startsWith('three/examples/jsm/') ? value.slice(19) : undefined
  if (path === undefined) return undefined
  if (!path.endsWith('.js') || path.split('/').some(part => !/^[A-Za-z0-9_.-]+$/.test(part) || part === '.' || part === '..')) throw new Error('Three addon 路径无效。')
  return 'three/addons/' + path
}
function defaultDirectory(): string {
  // Bundled CJS runs beside the distributed library; source execution uses repo/dist.
  if (typeof __dirname !== 'undefined') return join(__dirname, 'three-addons')
  if (import.meta.url?.startsWith('file:')) return join(dirname(fileURLToPath(import.meta.url)), '../dist/three-addons')
  return join(process.cwd(), 'dist/three-addons')
}
let cachedDirectory = '', cachedManifest: Promise<Manifest> | undefined
const codeCache = new Map<string, string>()

export async function loadThreeAddonLibraries(requested: Iterable<string>, directory = defaultDirectory()): Promise<Record<string, string>> {
  const roots = [...new Set(requested)].filter(id => !existing.has(id))
  if (!roots.length) return {}
  if (cachedDirectory !== directory) {
    cachedDirectory = directory
    cachedManifest = undefined
    codeCache.clear()
  }
  if (!cachedManifest) cachedManifest = readFile(join(directory, 'index.json'), 'utf8').then(text => {
    const data = JSON.parse(text) as Manifest
    if (data.version !== 1 || !data.modules || !data.unsupported) throw new Error('离线 Three 扩展目录格式无效。')
    return data
  }).catch(error => { cachedManifest = undefined; throw new Error('离线 Three 扩展库不可用，请重新构建或安装完整插件。' + String(error)) })
  const manifest = await cachedManifest
  const libraries: Record<string,string> = {}
  let total = 0
  async function visit(id: string): Promise<void> {
    if (existing.has(id) || Object.hasOwn(libraries, id)) return
    const entry = manifest.modules[id]
    if (!entry) throw new Error(`不支持离线 Three 扩展 ${id}：${manifest.unsupported[id] ?? '未收录，请核对当前 Three 版本与路径。'}`)
    const expected = 'modules/' + canonicalThreeAddon(id)!.slice('three/addons/'.length)
    if (entry.file !== expected) throw new Error('离线 Three 扩展文件路径无效。')
    const cacheKey = directory + '\0' + id
    let code = codeCache.get(cacheKey)
    if (code === undefined) {
      code = await readFile(join(directory, entry.file), 'utf8')
      if (code.length <= 512 * 1024) {
        if (codeCache.size >= 32) codeCache.delete(codeCache.keys().next().value!)
        codeCache.set(cacheKey, code)
      }
    }
    total += code.length
    if (total > 8 * 1024 * 1024 || Object.keys(libraries).length >= 192) throw new Error('本次 Three 扩展依赖超过预览大小限制。')
    libraries[id] = code
    for (const dependency of entry.imports) await visit(dependency)
  }
  for (const root of roots) await visit(root)
  return libraries
}
