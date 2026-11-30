import { useEffect, useRef, useState } from 'react'
import type { ThreeProject } from './three-project'
import type { DesignFloor } from './design-model'
import { prepareThreeProject } from './three-project-client'
import { threePreviewDocument } from './three-preview-document'
import runtime from './three-preview-runtime.ts?sandbox'

export interface ThreeProjectPreviewProps {
  project: ThreeProject
  floors: DesignFloor[]
  mode: 'plan' | 'space'
  floorId: string
  allFloors: boolean
  onRuntimeMode?(mode: 'managed' | 'self'): void
}

export function ThreeProjectPreview({ project, floors, mode, floorId, allFloors, onRuntimeMode }: ThreeProjectPreviewProps) {
  const [prepared, setPrepared] = useState<{ input: ThreeProject, project: Awaited<ReturnType<typeof prepareThreeProject>> }>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const wrapper = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const callback = useRef(onRuntimeMode)
  callback.current = onRuntimeMode
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== 'null') return
      if (event.data?.type === 'ihome-preview-mode' && (event.data.mode === 'managed' || event.data.mode === 'self')) callback.current?.(event.data.mode)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  useEffect(() => {
    const element = wrapper.current
    const restore = () => { if (!element?.matches(':popover-open')) element?.removeAttribute('popover') }
    element?.addEventListener('toggle', restore)
    return () => element?.removeEventListener('toggle', restore)
  }, [prepared])
  async function fullscreen() {
    const element = wrapper.current
    if (!element) return
    if (element.hasAttribute('popover')) { element.hidePopover(); return }
    if (document.fullscreenElement === element) { await document.exitFullscreen(); return }
    if (document.fullscreenEnabled) {
      try { await element.requestFullscreen(); return }
      catch { /* Match the legacy viewer's in-window fallback without replacing the iframe. */ }
    }
    if (element.isConnected && element.showPopover) { element.popover = 'auto'; element.showPopover() }
  }

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    setPrepared(undefined)
    void prepareThreeProject(project, controller.signal).then(result => {
      if (!controller.signal.aborted) setPrepared({ input: project, project: result })
    }).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '工程预览准备失败。') })
    return () => controller.abort()
  }, [project, attempt])
  if (error) return <div role="alert"><p>{error}</p><button type="button" onClick={() => setAttempt(value => value + 1)}>重新加载模型</button></div>
  if (!prepared || prepared.input !== project) return <p role="status">正在准备本地模型…</p>
  return <div ref={wrapper} className="ih-three-preview">
    <style>{`.ih-three-preview{min-width:0}.ih-three-preview iframe{width:100%;height:clamp(360px,62vh,760px);display:block;border:1px solid var(--ih-line,#cbd0c9);border-radius:10px;box-sizing:border-box}.ih-three-preview-bar{display:flex;justify-content:flex-end;margin-bottom:6px}.ih-three-preview:popover-open{position:fixed;inset:0;margin:0;width:100%;height:100%;border:0}.ih-three-preview:fullscreen,.ih-three-preview:popover-open{display:flex;flex-direction:column;background:var(--ih-bg,Canvas);padding:10px;box-sizing:border-box}.ih-three-preview:fullscreen iframe,.ih-three-preview:popover-open iframe{flex:1;min-height:0;height:100%}`}</style>
    <div className="ih-three-preview-bar"><button type="button" onClick={fullscreen}>切换全屏预览</button></div>
    <iframe ref={frame} title="Three.js 户型预览" sandbox="allow-scripts allow-downloads" referrerPolicy="no-referrer" allowFullScreen
      srcDoc={threePreviewDocument({ project: prepared.project, floors: floors.map(({ id, name, elevation, height }) => ({ id, name, elevation, height })), mode, floorId, allFloors }, runtime)} />
  </div>
}
