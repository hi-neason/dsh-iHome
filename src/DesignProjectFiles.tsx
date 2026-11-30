import { ArchiveDialog } from './ArchiveDialog'
import { exportSourceProject, importSourceProject, inspectSourceFiles, readSourceZip, type SourceImport } from './three-project-files'
import { useRef, useState } from 'react'
import { createEmptyModel, type DesignScheme } from './design-model'
import { disposeGLB, exportDesignGLB, loadGLB } from './design-glb'
import { exportDesignProject, importDesignProject } from './design-project'
import { readDesignAsset, storeDesignAsset } from './design-media-client'

type ProjectFileProps = { disabled: boolean } & (
  { scheme: DesignScheme, onImport?: never } | { scheme?: never, onImport: (scheme: DesignScheme) => Promise<boolean> }
)

async function importGLB(file: File): Promise<DesignScheme> {
  if (file.size > 64 * 1024 * 1024) throw new Error('GLB 文件不得超过 64 MiB。')
  const scene = await loadGLB(await file.arrayBuffer())
  disposeGLB(scene)
  const assetId = await storeDesignAsset(file, file.name)
  const model = createEmptyModel()
  model.floors[0].assets = [{ id: crypto.randomUUID(), name: file.name.slice(0, 160), assetId,
    x: 0, y: 0, z: 0, scale: 1, rotation: 0 }]
  return { id: crypto.randomUUID(), name: file.name.replace(/\.glb$/i, '').trim().slice(0, 160) || '导入模型', model, versions: [] }
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function DesignProjectFiles({ scheme, disabled, onImport }: ProjectFileProps) {
  const input = useRef<HTMLInputElement>(null)
  const folder = useRef<HTMLInputElement | null>(null)
  const [pending, setPending] = useState<SourceImport | null>(null)
  const [entry, setEntry] = useState('')
  const working = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function transfer(operation: () => Promise<void>) {
    if (working.current) return
    working.current = true
    setBusy(true)
    setError('')
    try { await operation() }
    catch (cause) { setError(cause instanceof Error ? cause.message : String(cause)) }
    finally { working.current = false; setBusy(false) }
  }
  function choose(prepared: SourceImport) {
    setPending(prepared)
    setEntry(prepared.suggestedEntry ?? '')
  }
  const filename = scheme?.name.replace(/[^\p{L}\p{N}._ -]/gu, '_')
  return <div className="ih-design-files">
    {onImport && <>
      <button type="button" disabled={busy || disabled} onClick={() => input.current?.click()}>导入方案</button>
      <input ref={input} aria-label="选择 JavaScript、ZIP、iHome 工程或 GLB 模型" type="file" hidden accept=".js,.mjs,.zip,.ihome.json,.json,.glb" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void transfer(async () => {
          if (/\.(?:js|mjs|zip)$/i.test(file.name)) {
            const files = /\.zip$/i.test(file.name) ? await readSourceZip(file) : [{path:file.name,blob:file}]
            choose(await inspectSourceFiles(files,file.name.replace(/\.(?:zip|m?js)$/i,'')))
            return
          }
          const design = /\.glb$/i.test(file.name) ? await importGLB(file) : await importDesignProject(file, storeDesignAsset)
          if (!await onImport(design)) throw new Error('方案导入失败。')
        })
      }} />
      <button type="button" disabled={busy || disabled} onClick={() => folder.current?.click()}>导入源码目录</button>
      <input ref={element => { folder.current = element; element?.setAttribute('webkitdirectory','') }} aria-label="选择源码目录" type="file" hidden multiple onChange={event => {
        const files = Array.from(event.target.files ?? [])
        event.target.value = ''
        if (files.length) void transfer(async () => {
          const root = files[0].webkitRelativePath.split('/')[0]
          choose(await inspectSourceFiles(files.map(file => ({path:file.webkitRelativePath.split('/').slice(1).join('/'),blob:file})),root))
        })
      }} />
      {pending && <ArchiveDialog title="导入源码工程" busy={busy} onDismiss={() => setPending(null)}>
        <form onSubmit={event => { event.preventDefault(); void transfer(async () => {
          const design = await importSourceProject(pending,entry,storeDesignAsset)
          if (!await onImport(design)) throw new Error('方案导入失败，请检查入口和源码。')
          setPending(null)
        }) }}><fieldset disabled={busy || disabled}>
          <label>工程名称<input value={pending.name} required maxLength={160} onChange={event => setPending({...pending,name:event.target.value})} /></label>
          <label>入口文件<select required value={entry} onChange={event => setEntry(event.target.value)}>
            <option value="" disabled>请选择启动入口</option>
            {pending.entries.map(path => <option key={path} value={path}>{path}</option>)}
          </select></label>
          <p>{pending.entries.length} 个源码文件，{pending.assets.length} 个本地素材，{pending.floors.length} 个楼层。</p>
          {!pending.suggestedEntry && <p>无法唯一确定入口，请选择实际启动文件。</p>}
          {error && <p role="alert">{error}</p>}
          <button type="submit" disabled={!entry}>导入为独立方案</button>
        </fieldset></form>
      </ArchiveDialog>}
    </>}
    {scheme && <>
      <button type="button" disabled={busy || disabled} onClick={() => void transfer(async () =>
        download(await exportDesignProject(scheme, readDesignAsset), filename + '.ihome.json'))}>导出 iHome 工程</button>
      {scheme.model.project ? <>
        <button type="button" disabled={busy || disabled} onClick={() => void transfer(async () =>
          download(await exportSourceProject(scheme,readDesignAsset), filename + '.zip'))}>导出源码 ZIP</button>
      </> : <button type="button" disabled={busy || disabled} onClick={() => void transfer(async () =>
        download(await exportDesignGLB(scheme.model), filename + '.glb'))}>导出 GLB</button>}
    </>}
    {busy && <p role="status">正在处理文件…</p>}
    {error && !pending && <p role="alert">{error}</p>}
  </div>
}
