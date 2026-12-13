import { useEffect, useRef, useState } from 'react'
import type { ReviewInput, Baseline } from './fengshui-review'
import type { DesignState } from './design-model'
import { Mark } from './FengArtwork'
import { analyzeFloor } from './fengshui-spatial'
import { drawPlan, planImage, type PlanImage } from './fengshui-plan'
import { demoPlan } from './fengshui-sample'
import { findingBounds, mapFindings, type FindingSource } from './fengshui-overview'
import { subjects, type Evidence, type Pin, type Subject } from './fengshui-assessment'

type Point = Pick<Pin, 'x' | 'y'>
export interface Sheet extends Evidence, FindingSource {
  image: PlanImage
  calibration?: number
  demo?: boolean
  scanError?: string
  review?: ReviewInput
  baseId?: string
  baseline?: Baseline
  supplements?: PlanImage[]
  checkId?: string
  checkStage?: 'sending' | 'queued' | 'running'
}

export function BlobPicture({ blob, alt }: { blob: Blob, alt: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const link = URL.createObjectURL(blob)
    setUrl(link)
    return () => URL.revokeObjectURL(link)
  }, [blob])
  return url ? <img alt={alt} src={url} /> : null
}

interface SelectProps {
  state?: DesignState
  onChange: (next: Sheet | undefined) => void
  onReload: () => void
  label: string
  allowDemo: boolean
}
export function PlanSelect({ state, onChange, onReload, label, allowDemo }: SelectProps) {
  const file = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [show, setShow] = useState(false)
  const controller = useRef<AbortController>()
  useEffect(() => () => controller.current?.abort(), [])
  async function load(input: File | { designId: string, floorId: string } | 'demo') {
    controller.current?.abort()
    const request = new AbortController()
    controller.current = request
    const signal = request.signal
    setBusy(true); setError('')
    try {
      const base = { pins: [], measures: [] }
      if (input instanceof File) {
        const image = await planImage(input)
        if (!signal.aborted) onChange({ ...base, name: input.name, image, findings: [] })
      } else {
        const demo = input === 'demo'
        const design = demo ? demoPlan() : state?.designs.find(d => d.id === input.designId)
        const floor = demo ? design?.model.floors[0] : design?.model.floors.find(f => f.id === input.floorId)
        if (!design || !floor) throw new Error('请重新选择户型。')
        const image = await drawPlan(design, floor, signal)
        const findings = image.bounds ? analyzeFloor(floor) : []
        if (!signal.aborted) onChange({ ...base, demo, floor, image, findings, name: design.name + ' · ' + floor.name,
          ...(!demo && { designId: design.id, revision: state?.revision }) })
      }
    } catch (cause) { if (!signal.aborted) setError(cause instanceof Error ? cause.message : '图片未能读取，请重试。') }
    finally { if (!signal.aborted) setBusy(false) }
  }
  return <div className="fs-pick" onDragOver={e => e.preventDefault()} onDrop={e => {
    e.preventDefault()
    if (!busy && e.dataTransfer.files[0]) void load(e.dataTransfer.files[0])
  }}>
    <input hidden type="file" accept="image/png,image/webp,image/jpeg" ref={file} onChange={e => {
      const image = e.currentTarget.files?.[0]
      e.currentTarget.value = ''
      if (image) void load(image)
    }} />
    {busy ? <p role="status">正在准备图纸… <button onClick={() => { controller.current?.abort(); setBusy(false) }}>取消</button></p> : <>
      <button className="fs-drop" onClick={() => file.current?.click()}><Mark name="upload" size={26} />
        <b>{label}</b><small>点击或拖入图片 · PNG、JPG、WebP · 12 MB 内</small>
      </button>
      <div className="fs-options">
        <button onClick={() => { if (!show) onReload(); setShow(!show) }} aria-expanded={show}>从户型方案选择 <Mark name="down" size={15}/></button>
        {allowDemo && <button onClick={() => void load('demo')}>体验示例 <Mark name="next" size={15}/></button>}
      </div>
      {show && <div className="fs-choices">
        {!state && <small>暂未取得方案，可上传图片或重试。</small>}
        {state?.designs.map(d => d.model.floors.map(f =>
          <button key={d.id + ':' + f.id} onClick={() => void load({ designId: d.id, floorId: f.id })}>
            {d.name} · {f.name} {d.model.project ? '（提取俯视图）' : ''}<Mark name="next" size={15}/>
          </button>))}
        <button onClick={onReload}>刷新方案</button>
      </div>}
    </>}
    {error && <p className="fs-error" role="alert">{error}</p>}
  </div>
}

const statusName = { check: '值得核对', keep: '可以保留', unknown: '待确认' }
interface EditorProps {
  focusBadge?: string
  sheet: Sheet
  subject: Subject
  onChange: SelectProps['onChange']
  onScan?: () => void
  onCancel: () => void
}

export function PlanEditor({ sheet, subject, onChange, onScan, onCancel, focusBadge }: EditorProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const [tool, setTool] = useState<'overview'|'pin'|'measure'|'north'>(onScan || sheet.findings.length ? 'overview' : 'pin')
  const [points, setPoints] = useState<Point[]>([])
  const [scale, setScale] = useState('')
  const [selected, setSelected] = useState<number>()
  const [zoom, setZoom] = useState(1)
  const [moving, setMoving] = useState<number>()
  const { image, pins, findings, measures, north } = sheet
  const bounds = image.bounds
  const entries = mapFindings(findings, findingBounds(sheet))
  const selectedIndex = selected ?? Math.max(0, entries.findIndex(e => focusBadge ? e.badge === focusBadge : subject !== 'layout' && e.finding.topic === subject))
  const active = entries[selectedIndex]
  const overlay = tool === 'overview' ? active?.points ?? [] : []
  function locate(index: number) {
    setSelected(index)
    const box = viewport.current
    const point = entries[index].anchor
    if (box && point) {
      box.scrollTo({ left: point.x * box.scrollWidth - box.clientWidth / 2, top: point.y * box.scrollHeight - box.clientHeight / 2 })
    }
  }
  const update = (patch: Partial<Sheet>) => onChange({ ...sheet, ...patch })
  const length = points.length === 2 ? Math.hypot((points[0].x - points[1].x) * image.width, (points[0].y - points[1].y) * image.height) : 0
  const ratio = bounds ? bounds.width / image.width : sheet.calibration
  const measure = length && ratio ? '图上估算约 ' + (length * ratio).toFixed(2) + ' 米' : ''
  function place(point: Point) {
    if (tool === 'measure') setPoints(points.length === 1 ? [...points, point] : [point])
    if (tool === 'north' && north != null) update({ center: point })
    if (tool !== 'pin') return
    if (moving !== undefined) {
      update({ pins: pins.map((p, i) => i === moving ? { ...p, ...point } : p) })
      setMoving(undefined)
    } else if (pins.length < 12) update({ pins: [...pins, { ...point, label: '' }] })
  }
  return <div className="fs-editor">
    <div className="fs-row"><strong>{sheet.name}</strong><button className="fs-link" disabled={!!sheet.checkStage} onClick={() => onChange(undefined)}>换图</button></div>
    <div className="fs-tools">
      {(['overview','pin','north','measure'] as const).map((t, i) => t === 'overview' && !onScan && !findings.length ? null : <button key={t} aria-pressed={tool === t} onClick={() => {
        setTool(t); setMoving(undefined); setPoints([])
      }}>{['全屋','标注','北向','测距'][i]}</button>)}
      <button aria-label="缩小" disabled={zoom <= 1} onClick={() => setZoom(zoom - .5)}>−</button>
      <button aria-label="放大" disabled={zoom >= 3} onClick={() => setZoom(zoom + .5)}>＋</button>
    </div>
    {sheet.scanState === 'running' && <div className="fs-row fs-progress" role="status"><span>{sheet.checkStage ? '正在等待对话中的检测结果…' : '正在识别房间、门窗和家具位置…'}</span><button className="fs-link" disabled={sheet.checkStage === 'sending'} onClick={onCancel}>取消</button></div>}
    {onScan && !bounds && sheet.scanState !== 'running' && !findings.length && <div className="fs-retry">
      <span role="status">{sheet.scanError || '识别时会将图片预览发给当前会话的视觉模型。'}</span>
      <button className="fs-link" onClick={() => { setTool('overview'); onScan() }}>{sheet.scanError ? '重新识别' : '识别全屋'}</button>
    </div>}
    <div ref={viewport} className="fs-viewport">
      <div className="fs-map" style={{ width: zoom * 100 + '%' }}>
        <button className="fs-canvas" aria-label={tool === 'overview' ? sheet.name : '在图中点选位置，键盘确认选择中心点'} disabled={tool === 'overview' || (tool === 'north' && north == null)}
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect()
            place(e.detail ? { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } : { x: .5, y: .5 })
          }}>
          <BlobPicture blob={image.blob} alt={sheet.name}/>
        </button>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="fs-overlay" aria-hidden="true">
          {(tool === 'measure' ? points : overlay).map((p, i, arr) => i > 0 &&
            <line key={i} x1={arr[0].x * 100} y1={arr[0].y * 100} x2={p.x * 100} y2={p.y * 100}
              stroke="#bc4422" strokeDasharray="5 3" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
        </svg>
        {(tool === 'measure' ? points : overlay).map((p, i) => <span className="fs-point" key={i} style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}/>)}
        {tool === 'overview' && entries.map(({ finding, anchor, badge }, i) => anchor &&
          <button key={finding.id} className="fs-marker fs-report-marker" aria-pressed={i === selectedIndex}
            aria-label={badge + ' · ' + finding.title} title={finding.title}
            style={{ left: 'clamp(14px, ' + anchor.x * 100 + '%, 100% - 14px)', top: 'clamp(14px, ' + anchor.y * 100 + '%, 100% - 14px)' }} onClick={() => locate(i)}>{badge}</button>)}
        {pins.map((p, i) => <button className="fs-marker" key={i} title={p.label || '移动标注'} style={{ left: p.x * 100 + '%', top: p.y * 100 + '%' }}
          onClick={() => { setTool('pin'); setMoving(i) }}>{i+1}</button>)}
        {tool === 'north' && north != null && sheet.center && <DirectionRose north={north} center={sheet.center}/>}
        {north != null && <span className="fs-north" title={"北向 " + north + "°"} style={{ transform: 'rotate(' + north + 'deg)' }}>↑</span>}
      </div>
    </div>
    {tool === 'pin' && <>
      <small>{moving != null ? '点击新位置，移动标注 ' + (moving+1) : pins.length === 12 ? '每张图最多标注 12 处' : '点图标出想问的位置，点编号可移动。'}</small>
      {pins.map((pin, i) => <div className="fs-row" key={i}>
        <span>{i+1}</span><input aria-label={'标注 ' + (i+1)} value={pin.label} maxLength={120} placeholder="例如，入户门、床头或镜子"
          onChange={e => update({ pins: pins.map((p,j) => j === i ? { ...p, label: e.target.value } : p) })}/>
        <button aria-label={'删除标注 ' + (i+1)} onClick={() => { setMoving(undefined); update({ pins: pins.filter((_,j) => j !== i) }) }}><Mark name="close"/></button>
      </div>)}
    </>}
    {tool === 'north' && <div>
      <small>以图纸正上方为 0°，顺时针指定北向。没把握时请留空。</small>
      <div className="fs-row"><input type="range"  min="0" max="359" aria-label="北向角度" value={north ?? 0} onChange={e => update({ north: Number(e.target.value) })} />
        <button className="fs-link" onClick={() => update({ north: north == null ? 0 : undefined, center: undefined })}>{north == null ? '正上为北' : north + '° · 清除'}</button></div>
    </div>}
    {tool === 'north' && north != null && <div>
      <small>点图指定参照中心，查看八方。按图纸平面指向示意，未自动推断宅心。</small>
      {sheet.center && <button className="fs-link" onClick={() => update({ center: undefined })}>移除方位盘</button>}
    </div>}
    {tool === 'measure' && <div>
      <small>{ratio ? '点选两个端点测距，按图估算，施工前请复尺。' : '仅适合等比例平面图。先点一段已知长度的两端校准比例，照片不能用于测量。'}</small>
      {!!length && (!ratio ? <div className="fs-row"><input type="number" aria-label="实际长度（米）" min="0" placeholder="这段实际长几米？" value={scale} onChange={e => setScale(e.target.value)}/>
        <button disabled={!(Number(scale) > 0 && Number(scale) < 10000)} onClick={() => { update({ calibration: Number(scale) / length }); setPoints([]) }}>校准</button></div> :
        <div className="fs-row"><b>{measure}</b><button onClick={() => { update({ measures: [...measures, measure + '（' + points.map(p => Math.round(p.x*100)+'%, '+Math.round(p.y*100)+'%').join(' 到 ') + '）'] }); setPoints([]) }}>记录</button></div>)}
      {!bounds && ratio && <button className="fs-link" onClick={() => { update({ calibration: undefined }); setPoints([]) }}>重新校准</button>}
    </div>}
    {measures.map((m,i) => <div className="fs-row" key={i}><small>{m}</small><button aria-label="移除测量" onClick={() => update({ measures: measures.filter((_,j) => j !== i) })}><Mark name="close" size={14}/></button></div>)}
    {tool === 'overview' && active && <section className="fs-overview">
      <div className="fs-row"><h2>全屋要点 <span>{entries.length}</span></h2>
        <small>{!findingBounds(sheet) ? 'AI 识图 · 位置供核对' : '平面初检'}</small></div>
      <div className="fs-index">
        {entries.map(({ finding, badge }, i) => <button key={finding.id} aria-pressed={selectedIndex === i}
          onClick={() => locate(i)} title={finding.title}>
          {badge ? <b>{badge}</b> : <Mark name={finding.topic} size={16}/>}
          {findings.some(f => f !== finding && f.topic === finding.topic)
            ? <span>{finding.title}</span> : subjects[finding.topic][0]}
        </button>)}
      </div>
      <div className="fs-reading" aria-live="polite">
        <div className="fs-row"><strong>{active.finding.title}</strong><small>{statusName[active.finding.status]}</small></div>
        <p>{active.finding.observation}</p>
        <p>{active.finding.advice}</p>
      </div>
    </section>}
  </div>
}

function DirectionRose({ north, center }: { north: number, center: Point }) {
  return <svg className="fs-rose" viewBox="-100 -100 200 200" style={{ left: center.x * 100 + '%', top: center.y * 100 + '%' }}
    aria-label="以选中点为中心的八方指示">
    <circle r="95" fill="#fffbeeaa" stroke="#1c5143"/>
    {['北','东北','东','东南','南','西南','西','西北'].map((label,i) => {
      const a = north + 45 * i
      return <g key={label} transform={'rotate(' + a + ')'}>
        <path d="M0 0V-95" transform="rotate(22.5)" stroke="#1c5143" opacity=".6" strokeDasharray="2 2"/>
        <text y="-75" textAnchor="middle" dominantBaseline="central" transform={'rotate(' + (-a) + ' 0 -75)'} fill={i ? '#164837' : '#af4028'} fontSize="14" fontWeight="600">{label}</text>
      </g>
    })}
    <path d="M0-55l-6 55h12Z" fill="#af4028" transform={'rotate(' + north + ')'}/>
    <circle r="4" fill="#1c5143"/>
  </svg>
}
