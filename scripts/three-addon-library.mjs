import { readdir, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { build } from 'esbuild'
const require = createRequire(import.meta.url)
const addonRoot = join(dirname(require.resolve('three')), '../examples/jsm')
const unsupported = /(?:^|\/)(?:DRACOLoader|KTX2Loader|BasisTextureLoader|KTXLoader|3DMLoader|WorkerPool)\.js$|^(?:tsl|renderers|transpiler|inspector|physics)\/|(?:^|\/)(?:draco|basis|rhino3dm)\/|^libs\/(?:ammo\.wasm|meshopt_decoder\.module)\.js$/
const moduleId = path => 'three/addons/' + path

/** Build once for distribution; never bundle the entire addon library into a preview. */
export async function buildThreeAddonLibrary({ outdir = 'dist/three-addons' } = {}) {
  const paths = []
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name)
      if (entry.isDirectory()) await walk(full)
      else if (entry.name.endsWith('.js')) paths.push(relative(addonRoot, full).split(sep).join('/'))
    }
  }
  await walk(addonRoot)
  paths.sort()
  const manifest = { version: 1, modules: {}, unsupported: {} }
  await mkdir(outdir, { recursive: true })
  // Only the generated module subtree is replaced; unrelated distribution files stay intact.
  await rm(join(outdir, 'modules'), { recursive: true, force: true })
  await writeFile(join(outdir, 'LICENSE.txt'), await readFile(join(addonRoot, '../../LICENSE')))
  const notices = new Map()
  let next = 0
  async function worker() {
    while (next < paths.length) {
      const path = paths[next++], id = moduleId(path)
      if (unsupported.test(path)) {
        manifest.unsupported[id] = '需要未打包的解码器、Worker或WebGPU运行时。'
        continue
      }
      const dependencies = new Set()
      try {
        const original = await readFile(join(addonRoot, path), 'utf8')
        const comments = original.match(/\/\*[\s\S]*?\*\/|(?:^[ \t]*\/\/.*(?:\n|$))+/gm) ?? []
        const notice = comments.filter(comment => /copyright|licen[cs]e|permission|spdx|@preserve|^\/\*!/i.test(comment)).join('\n')
        if (notice) notices.set(id, notice)
        const result = await build({
          entryPoints: [join(addonRoot, path)], bundle: true, write: false,
          format: 'esm', platform: 'browser', minify: true, logLevel: 'silent', legalComments: 'inline',
          ...(notice ? { banner: { js: notice } } : {}),
          plugins: [{ name: 'offline-three-imports', setup(builder) {
            builder.onResolve({ filter: /.*/ }, args => {
              if (args.kind === 'entry-point') return
              if (args.path === 'three') return { path: 'three', external: true }
              let local
              if (args.path.startsWith('.')) local = relative(addonRoot, resolve(dirname(args.importer), args.path)).split(sep).join('/')
              else if (args.path.startsWith('three/addons/')) local = args.path.slice('three/addons/'.length)
              else if (args.path.startsWith('three/examples/jsm/')) local = args.path.slice('three/examples/jsm/'.length)
              else throw new Error('需要额外包或运行时：' + args.path)
              if (local.startsWith('../') || !local.endsWith('.js')) throw new Error('需要库外资源：' + args.path)
              const target = moduleId(local)
              dependencies.add(target)
              return { path: target, external: true }
            })
          } }],
        })
        const file = 'modules/' + path
        await mkdir(dirname(join(outdir, file)), { recursive: true })
        await writeFile(join(outdir, file), result.outputFiles[0].text)
        manifest.modules[id] = { file, imports: [...dependencies].sort() }
      } catch (error) {
        manifest.unsupported[id] = (error.errors?.[0]?.text ?? error.message).split(addonRoot).join('three/addons').split(process.cwd()).join('<build-root>')
      }
    }
  }
  await Promise.all(Array.from({ length: 6 }, () => worker()))
  // Dependencies must also be distributable; do not silently leave broken imports.
  let changed
  do {
    changed = false
    for (const [id, entry] of Object.entries(manifest.modules)) {
      const missing = entry.imports.find(dependency => !manifest.modules[dependency])
      if (!missing) continue
      manifest.unsupported[id] = '依赖不受支持：' + missing
      await rm(join(outdir, entry.file), { force: true })
      delete manifest.modules[id]
      changed = true
    }
  } while (changed)
  manifest.modules = Object.fromEntries(Object.entries(manifest.modules).sort(([a], [b]) => a.localeCompare(b)))
  manifest.unsupported = Object.fromEntries(Object.entries(manifest.unsupported).sort(([a], [b]) => a.localeCompare(b)))
  await writeFile(join(outdir, 'THIRD_PARTY_NOTICES.txt'), [...notices].filter(([id]) => manifest.modules[id]).sort(([a], [b]) => a.localeCompare(b)).map(([id, notice]) => id + '\n' + notice).join('\n\n'))
  await writeFile(join(outdir, 'index.json'), JSON.stringify(manifest))
  return { modules: Object.keys(manifest.modules).length, unsupported: Object.keys(manifest.unsupported).length }
}
