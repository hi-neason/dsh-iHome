/** Portable source files. Execution belongs to the isolated browser project runtime. */
export interface ThreeProject {
  entry: string
  files: Record<string, string>
  assets?: Record<string, string>
}
export const threeProjectLimits = { files: 64, assets: 32, fileBytes: 256 * 1024, totalBytes: 2 * 1024 * 1024 } as const

/** Preserve native Unicode spelling and internal spaces; never URL-decode paths. */
function validRelativePath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 200 &&
    !/[\\:?#%\p{Cc}\p{Cf}\uD800-\uDFFF]/u.test(value) &&
    value.split('/').every(part => part.length > 0 && part === part.trim() && part !== '.' && part !== '..')
}
export function validateThreeProjectPath(value: unknown): string {
  if (!validRelativePath(value) || !/\.(?:js|mjs)$/.test(value)) {
    throw new Error('工程文件名须为相对 POSIX .js 或 .mjs 路径，可含中文和内部空格，不含绝对路径、控制符、URI 或上级目录。')
  }
  return value
}

export function validateThreeProjectAssetPath(value: unknown): string {
  if (!validRelativePath(value) || !/\.(?:png|jpe?g|webp|glb)$/i.test(value)) {
    throw new Error('工程素材须为相对 POSIX PNG/JPG/JPEG/WebP/GLB 路径，可含中文和内部空格，不含绝对路径、控制符、URI 或上级目录。')
  }
  return value
}

export function validateThreeProject(raw: unknown): ThreeProject {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !['entry', 'files', 'assets'].includes(key))) {
    throw new Error('Three.js 工程须包含 entry 和 files。')
  }
  const value = raw as Record<string, unknown>
  const entry = validateThreeProjectPath(value.entry)
  if (!value.files || typeof value.files !== 'object' || Array.isArray(value.files)) throw new Error('工程文件目录无效。')
  const entries = Object.entries(value.files)
  if (!entries.length || entries.length > threeProjectLimits.files) throw new Error('工程须有 1 至 64 个 JavaScript 文件。')
  let total = 0
  const files: Record<string, string> = {}
  for (const [name, source] of entries) {
    validateThreeProjectPath(name)
    if (typeof source !== 'string') throw new Error(`工程文件 ${name} 必须为源码文字。`)
    const bytes = new TextEncoder().encode(source).byteLength
    if (bytes > threeProjectLimits.fileBytes) throw new Error(`工程文件 ${name} 超过 256 KiB。`)
    total += bytes
    if (total > threeProjectLimits.totalBytes) throw new Error('工程源码总大小超过 2 MiB。')
    files[name] = source
  }
  if (!Object.hasOwn(files, entry)) throw new Error('工程入口文件不存在。')
  const assets: Record<string, string> = {}
  if (value.assets !== undefined) {
    if (!value.assets || typeof value.assets !== 'object' || Array.isArray(value.assets)) throw new Error('工程素材映射无效。')
    const entries = Object.entries(value.assets)
    if (entries.length > threeProjectLimits.assets) throw new Error('工程素材不能超过 32 项。')
    const paths = new Set(Object.keys(files).map(path => path.toLowerCase()))
    for (const [path, id] of entries) {
      validateThreeProjectAssetPath(path)
      if (paths.has(path.toLowerCase())) throw new Error('工程素材路径重复或与源码冲突。')
      if (typeof id !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(id)) throw new Error('工程素材必须引用本地 sha256 编号。')
      paths.add(path.toLowerCase())
      assets[path] = id
    }
  }
  return { entry, files, ...(Object.keys(assets).length ? { assets } : {}) }
}
