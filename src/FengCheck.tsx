import { useState } from 'react'
import { CheckPreview, FengMaterials } from './FengMaterials'
import { quickIds } from './fengshui-review'
import { statuses, type checkReport } from './fengshui-check-report'
import { downloadReport } from './FengReports'
import { BlobPicture, type Sheet } from './FengPlan'
import { Mark } from './FengArtwork'

export function CheckStart({ sheet, onStart, onCancel, onReplace, onEdit, onLibrary }: {
  onEdit:(next:Sheet)=>void, onLibrary:()=>void, sheet: Sheet, onStart?: () => void, onCancel: () => void, onReplace: () => void
}) {
  const [loading,setLoading] = useState(false)
  const ids = sheet.review?.ids ?? quickIds
  const running = sheet.scanState === 'running'
  const problem = sheet.scanError
  const progress = sheet.checkStage === 'sending' ? '正在把户型图发送到对话…'
    : sheet.checkStage === 'queued' ? '已发送，等待风水大师接收…'
    : sheet.checkStage === 'running' ? '风水大师正在对话中检测…' : '全屋看图正在识别…'
  return <section className="fs-check-start">
    <div className="fs-row">
      <h2>{sheet.name}</h2>
      {!running && !loading && <button className="fs-link" onClick={onReplace}>换图</button>}
    </div>
    <div className="fs-check-image"><BlobPicture blob={sheet.image.blob} alt="待检测户型图"/></div>
    {running ? <>
      <div className="fs-row fs-progress" role="status">
        <b>{progress}</b>
        <button className="fs-link" disabled={sheet.checkStage === 'sending'} onClick={onCancel}>{sheet.checkStage ? '取消检测' : '取消识别'}</button>
      </div>
      <small>{sheet.checkStage ? '检测完成后，工作台会自动显示报告。你可以在当前对话中查看进展。' : '识图完成后，可将这张图发送给风水大师做逐项检测。'}</small>
    </> : <>
      {problem && <p role="alert" className="fs-error">{problem}</p>}
      <FengMaterials sheet={sheet} onEdit={onEdit} busy={loading} setBusy={setLoading} onLibrary={onLibrary}/>
      {onStart && <>
        <button className="fs-action" disabled={loading} onClick={onStart}><Mark name="checklist"/>{problem ? '重新发送并检测' : '发送到对话并检测'}</button>
        <small>将在当前对话发送 {1+(sheet.supplements?.length??0)} 张图及补充信息，检查 {ids.length} 项。保留草稿，使用视觉模型可能产生费用。</small>
      </>}
    </>}
    <CheckPreview ids={ids}/>
  </section>
}

export function FengCheck({ report, sheet, onSave, onPlan, onReplace, onRetry, onRemedy, onRecheck, busy }: {
  sheet: Sheet
  onRemedy:(id?:string)=>void
  onRecheck:()=>void
  report: NonNullable<ReturnType<typeof checkReport>>
  onRetry?: () => void
  onSave: () => void
  onPlan: (finding?: string) => void
  onReplace: () => void
  busy: boolean
}) {
  const [filter, setFilter] = useState<keyof typeof statuses>()
  const [expanded, setExpanded] = useState<string | undefined>(() => report.rows.find(r => r.status === 'check')?.id)
  const groups = [...new Set(report.changes.map(c=>c.change))]
  const [room,setRoom] = useState('')
  const visible = report.rows.filter(r=>(!filter || r.status===filter) && (!room || r.room===room))
  return <section className="fs-audit">
    <header>
      <div className="fs-row"><h2>{report.heading}</h2><Mark name="checklist" size={27}/></div>
      <div className="fs-row"><span>{report.source}</span>
        <button onClick={() => onPlan()}>查看原图 <Mark name="next" size={15}/></button>
      </div>
      <div className="fs-counts">
        {report.counts.map(c => <button key={c.status} aria-pressed={filter === c.status} disabled={!c.count} onClick={() => {
          setFilter(filter === c.status ? undefined : c.status)
          setRoom(''); setExpanded(report.rows.find(r => r.status === c.status)?.id)
        }}><strong>{c.count}</strong>{c.label}</button>)}
      </div>
    </header>
    {sheet.baseline && <details open className="fs-diff"><summary>对照 · {sheet.baseline.name}</summary>
      <small>同一检查项按前后结果比较，已解决仍需现场确认。</small>
      {groups.map(name=>{
        const changes=report.changes.filter(c=>c.change===name)
        return <details key={name} open={changes.length<=4 && name!=='保持不变'}>
          <summary>{name} · {changes.length} 项</summary>
          {changes.map(c=><p key={c.id}>{c.title}</p>)}
        </details>
      })}
    </details>}
    {!!sheet.supplements?.length && <details className="fs-diff"><summary>查看联查材料 · {sheet.supplements.length+1} 张</summary>
      {[sheet.image,...sheet.supplements].map((image,i)=><div key={i}><b>图 {i+1} · {sheet.review?.kinds[i]}</b><BlobPicture blob={image.blob} alt={'联查资料 '+(i+1)}/></div>)}
    </details>}
    <div className="fs-actions">
      <button className="fs-secondary" onClick={onRecheck}>换图复检</button>
      <button className="fs-action" onClick={()=>onRemedy()}>查看化解方案 <Mark name="next" size={16}/></button>
    </div>
    <div className="fs-row"><small>{report.note}</small>
      {onRetry && <button className="fs-link" onClick={onRetry}>重新发送检测</button>}
    </div>
    <div className="fs-actions">
      <button className="fs-secondary" onClick={() => downloadReport({ ...report, createdAt: new Date().toISOString() })}>导出文字</button>
      <button className="fs-action" onClick={onSave}>{busy ? '正在保存…' : '保存到评审档案'}</button>
    </div>
    {report.rows.length>15 && <select aria-label="按空间查看结果" value={room} onChange={e=>setRoom(e.currentTarget.value)}>
      <option value="">全部空间</option>
      {[...new Set(report.rows.map(r=>r.room))].map(name=><option key={name}>{name}</option>)}
    </select>}
    <div className="fs-row"><h2>{filter ? statuses[filter] : '检查清单'} · {visible.length} 项</h2>
      {filter || room ? <button className="fs-link" onClick={() => {setFilter(undefined);setRoom('')}}>显示全部</button> : <button className="fs-link" onClick={onReplace}>换图检查</button>}
    </div>
    {!visible.length && <p className="fs-empty">这个空间没有对应状态的项目。</p>}
    <div className="fs-check-rows">{visible.map(r =>
      <div key={r.id} className={'fs-item fs-' + r.status}>
        <button aria-expanded={expanded === r.id} onClick={() => setExpanded(expanded === r.id ? undefined : r.id)}>
          <span>{r.number}</span><b>{r.title}</b><small>{statuses[r.status]}</small><Mark name="down" size={15}/>
        </button>
        {expanded === r.id && <div>
          <p>{r.observation}</p><p>{r.advice}</p>
          {r.status!=='keep' && <button className="fs-link" onClick={()=>onRemedy(r.id)}>查看调整办法 <Mark name="next" size={14}/></button>}
          {r.badges.map(b => <button key={b} className="fs-link" onClick={() => onPlan(b)}>查看图中 {b} <Mark name="next" size={14}/></button>)}
        </div>}
      </div>)}</div>
    <small>传统风水不能替代现场复尺、结构安全及燃气等专业核验。</small>
  </section>
}
