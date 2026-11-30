import { unzipSync, zipSync } from 'three/addons/libs/fflate.module.js'
import { createEmptyModel, validateDesignModel, type DesignFloor, type DesignScheme } from './design-model'
import { validateThreeProject, validateThreeProjectAssetPath, validateThreeProjectPath } from './three-project'

const totalLimit = 128 * 1024 * 1024
const assetLimit = 64 * 1024 * 1024
const ignored = new Set(['node_modules', '.git', '__MACOSX', '.DS_Store'])
export interface SourceFile { path: string, blob: Blob }
export interface SourceImport {
  name: string
  floors: DesignFloor[]
  files: Record<string, string>
  assets: SourceFile[]
  entries: string[]
  suggestedEntry?: string
}
function relevant(path: string): boolean {
  return !path.split('/').some(part => ignored.has(part)) && (/\.(?:js|mjs|png|jpe?g|webp|glb)$/i.test(path) || path.split('/').at(-1) === 'ihome.project.json')
}
function safeContainerPath(path: string): void {
  if (path.startsWith('/') || path.includes('\\') || path.split('/').some(part => part === '..' || part === '.' || !part) || /[\x00-\x1f]/.test(path)) throw new Error('工程包含不安全路径：' + path)
}
export async function readSourceZip(file: Blob): Promise<SourceFile[]> {
  if (file.size > totalLimit) throw new Error('ZIP 文件超过 128 MiB。')
  let total = 0, count = 0
  const names = new Set<string>()
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter(entry) {
    if (entry.name.endsWith('/') || !relevant(entry.name)) return false
    safeContainerPath(entry.name)
    const key = entry.name.toLowerCase()
    if (names.has(key)) throw new Error('ZIP 包含重复文件：' + entry.name)
    names.add(key)
    if (++count > 97) throw new Error('工程文件数量超过限制。')
    const limit = /\.(?:js|mjs)$/i.test(entry.name) ? 256 * 1024 : entry.name.endsWith('ihome.project.json') ? 256 * 1024 : assetLimit
    if (entry.originalSize > limit) throw new Error('ZIP 内文件超过大小限制：' + entry.name)
    total += entry.originalSize
    if (total > totalLimit) throw new Error('ZIP 解压后超过 128 MiB。')
    return true
  } })
  return Object.entries(files).map(([path, bytes]) => ({ path, blob: new Blob([new Uint8Array(bytes)]) }))
}

export async function inspectSourceFiles(input: SourceFile[], name = '导入源码'): Promise<SourceImport> {
  let entries = input.filter(file => relevant(file.path))
  if (!entries.length || entries.length > 97) throw new Error('没有可导入源码，或文件数量超过限制。')
  // ZIPs often wrap the complete project in one directory. Only metadata proves that root.
  const metadataPaths = entries.filter(file => file.path.split('/').at(-1) === 'ihome.project.json').map(file => file.path)
  if (metadataPaths.length > 1) throw new Error('存在多个工程元数据文件，请选择单个工程目录。')
  const metadataPath = metadataPaths[0]
  if (metadataPath && metadataPath !== 'ihome.project.json') {
    const prefix = metadataPath.slice(0, -'ihome.project.json'.length)
    if (!entries.every(file => file.path.startsWith(prefix))) throw new Error('工程元数据与源码不在同一根目录。')
    entries = entries.map(file => ({ ...file, path: file.path.slice(prefix.length) }))
  }
  const names = new Set<string>(), files: Record<string, string> = {}, assets: SourceFile[] = []
  let total = 0, metadata: Record<string, unknown> | undefined
  for (const file of entries) {
    safeContainerPath(file.path)
    const key = file.path.toLowerCase()
    if (names.has(key)) throw new Error('文件路径重复：' + file.path)
    names.add(key)
    total += file.blob.size
    if (total > totalLimit) throw new Error('工程文件总大小超过 128 MiB。')
    if (file.path === 'ihome.project.json') {
      if (file.blob.size > 256 * 1024) throw new Error('工程元数据过大。')
      const value = JSON.parse(await file.blob.text())
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['entry','name','floors'].includes(key))) throw new Error('工程元数据格式无效。')
      metadata = value
    } else if (/\.(?:js|mjs)$/i.test(file.path)) {
      validateThreeProjectPath(file.path)
      if (file.blob.size > 256 * 1024) throw new Error('源码文件超过 256 KiB：' + file.path)
      files[file.path] = new TextDecoder('utf-8', { fatal: true }).decode(await file.blob.arrayBuffer())
    } else {
      validateThreeProjectAssetPath(file.path)
      if (file.blob.size > assetLimit) throw new Error('素材超过 64 MiB：' + file.path)
      assets.push(file)
    }
  }
  const candidates = Object.keys(files).sort()
  if (!candidates.length) throw new Error('工程没有 .js/.mjs 源码。')
  if (assets.length > 32) throw new Error('工程素材不能超过 32 项。')
  let suggestedEntry: string | undefined
  if (metadata?.entry !== undefined) {
    suggestedEntry = validateThreeProjectPath(metadata.entry)
    if (!Object.hasOwn(files, suggestedEntry)) throw new Error('元数据指定的入口文件不存在。')
  } else {
    const conventional = candidates.filter(path => /^(?:src\/)?(?:main|index)\.(?:js|mjs)$/.test(path))
    if (conventional.length === 1) suggestedEntry = conventional[0]
    else if (candidates.length === 1) suggestedEntry = candidates[0]
  }
  validateThreeProject({ entry: suggestedEntry ?? candidates[0], files })
  if (metadata?.name !== undefined && (typeof metadata.name !== 'string' || !metadata.name.trim() || metadata.name.length > 160)) throw new Error('工程名称无效。')
  const floors = metadata?.floors === undefined ? createEmptyModel().floors : validateDesignModel({ floors: metadata.floors, project: {entry:candidates[0],files} }).floors
  return { name: typeof metadata?.name === 'string' ? metadata.name : name.slice(0,160) || '导入源码', floors, files, assets, entries:candidates, ...(suggestedEntry ? {suggestedEntry} : {}) }
}

async function digest(blob: Blob): Promise<string> {
  const value = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))
  return 'sha256:' + Array.from(value, byte => byte.toString(16).padStart(2,'0')).join('')
}
export async function importSourceProject(prepared: SourceImport, entry: string, store: (blob: Blob, name: string) => Promise<string>): Promise<DesignScheme> {
  validateThreeProject({entry,files:prepared.files})
  const assets: Record<string,string> = {}, stored = new Set<string>()
  for (const file of prepared.assets) {
    const id = await digest(file.blob)
    if (!stored.has(id)) {
      if (await store(file.blob, file.path.split('/').at(-1)!) !== id) throw new Error('保存的素材与原始文件不一致。')
      stored.add(id)
    }
    assets[file.path] = id
  }
  const model = validateDesignModel({floors:prepared.floors,project:{entry,files:prepared.files,assets}})
  return {id:crypto.randomUUID(),name:prepared.name,model,versions:[]}
}
export async function exportSourceProject(scheme: DesignScheme, load: (id: string) => Promise<Blob>): Promise<Blob> {
  if (!scheme.model.project) throw new Error('旧模型没有 JavaScript 工程源码，请使用 iHome 工程或 GLB 导出。')
  const project = validateThreeProject(scheme.model.project)
  const files: Record<string,Uint8Array> = {}
  const encoder = new TextEncoder()
  let total = 0
  for (const [path, source] of Object.entries(project.files)) files[path] = encoder.encode(source)
  files['ihome.project.json'] = encoder.encode(JSON.stringify({entry:project.entry,name:scheme.name,floors:scheme.model.floors},null,2))
  for (const bytes of Object.values(files)) total += bytes.byteLength
  const loaded = new Map<string, Uint8Array>()
  for (const [path,id] of Object.entries(project.assets ?? {})) {
    let bytes = loaded.get(id)
    if (!bytes) {
      const blob = await load(id)
      if (blob.size > assetLimit || await digest(blob) !== id) throw new Error('本地素材缺失、过大或内容校验失败：' + path)
      bytes = new Uint8Array(await blob.arrayBuffer()); loaded.set(id,bytes)
    }
    total += bytes.byteLength
    if (total > totalLimit) throw new Error('源码工程超过 128 MiB。')
    files[path] = bytes
  }
  return new Blob([new Uint8Array(zipSync(files, {level:6}))],{type:'application/zip'})
}
