import { markerName } from './fengshui-overview'
import { useEffect, useState } from 'react'
import { Mark } from './FengArtwork'
import { BlobPicture } from './FengPlan'
import { deleteFengReport, loadFengImage, loadFengReports, saveFengReport } from './fengshui-client'
import type { FengBoard, FengReport, ReportPin } from './fengshui-store'

function ReportPicture({ id, markers }: { id: string, markers: ReportPin[] }) {
  const [active, setActive] = useState(0)
  const [blob, setBlob] = useState<Blob>()
  const [error, setError] = useState(false)
  useEffect(() => {
    let alive = true
    loadFengImage(id).then(b => { if (alive) setBlob(b) }, () => { if (alive) setError(true) })
    return () => { alive = false }
  }, [id])
  if (!blob) return <small>{error ? '关联图纸暂不可用' : '读取图纸中…'}</small>
  return <div>
    <div className="fs-map">
      <BlobPicture alt="报告关联图" blob={blob}/>
      {markers.map((m, i) => <button key={i} aria-label={m.label} className="fs-marker fs-report-marker" onClick={() => setActive(i)}
        aria-pressed={i === active} style={{ left: m.x*100+'%', top: m.y*100+'%' }}>{markerName(i)}</button>)}
    </div>
    {markers.map((m, i) => <button key={i} className="fs-label" aria-pressed={active === i}
      onClick={() => setActive(i)}>{markerName(i)} · {m.label}</button>)}
  </div>
}

export function downloadText(name: string, text: string, mime = 'text/markdown') {
  const link = document.createElement('a')
  const url = URL.createObjectURL(new Blob([text], { type: mime + ';charset=utf-8' }))
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function downloadReport(report: Pick<FengReport, 'title' | 'createdAt' | 'body'>) {
  downloadText(report.title.replace(/[^\w一-龥-]/g, '_') + '.md', ['# ' + report.title, report.createdAt, report.body].join('\n\n'))
}

export function FengReports({ initial, onBack, onDraft }: {
  initial?: FengReport, onBack: () => void, onDraft: (text: string) => Promise<void>
}) {
  const [board, setBoard] = useState<FengBoard>()
  const [item, setItem] = useState(initial)
  const [editing, setEditing] = useState(false)
  const [remove, setRemove] = useState(false)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState<number>()
  const [query, setQuery] = useState('')
  const [run, setRun] = useState(0)
  useEffect(() => {
    let live = true
    setBusy(true)
    loadFengReports().then(b => {
      if (!live) return
      setBoard(b)
      setItem(current => b.reports.find(r => r.id === current?.id))
      setRevision(b.revision)
    }, e => { if (live) setNotice(e.message) }).finally(() => { if (live) setBusy(false) })
    return () => { live = false }
  }, [run])
  useEffect(() => {
    if (!board || busy || editing || remove) return
    let active = true
    async function refresh() {
      if (document.hidden) return
      try {
        const fresh = await loadFengReports()
        if (active && fresh.revision > board!.revision) {
          setBoard(fresh)
          setItem(current => fresh.reports.find(r => r.id === current?.id))
          setRevision(fresh.revision)
        }
      } catch { /* Preserve the last loaded report until an explicit retry. */ }
    }
    const timer = window.setInterval(refresh, 6000)
    window.addEventListener('focus', refresh)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [board, busy, editing, remove])
  async function act(fn: () => Promise<void>) {
    setBusy(true); setNotice('')
    try { await fn() } catch (e) { setNotice(e instanceof Error ? e.message : '操作失败，请重试。') }
    finally { setBusy(false) }
  }
  function open(next?: FengReport) {
    setItem(next); setRemove(false); setEditing(false); setNotice(''); setRevision(board?.revision)
  }
  const reports = board?.reports.filter(r => (r.title + r.body).includes(query.trim())) ?? []
  return <>
    <div className="fs-nav"><button disabled={busy || editing} onClick={() => item ? open() : onBack()}><Mark name="back"/>{item ? '全部报告' : '返回'}</button>
      <b>评审档案</b><button disabled={busy || editing} onClick={() => { setEditing(false); setRemove(false); setNotice(''); setRun(n => n+1) }}>重新载入</button></div>
    <div className="fs-body">
      {notice && <p role="status" className="fs-note">{notice}</p>}
      {!item ? <>
        {!!board?.reports.length && <input type="search" aria-label="搜索报告" value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索报告标题和内容"/>}
        {board && !reports.length && <p className="fs-empty">{query ? '没有匹配的报告' : '还没有评审记录。可以先看一张户型图，或在对话中请专家整理报告并确认保存。'}</p>}
        {reports.map(r => <button className="fs-listing" key={r.id} onClick={() => open(r)}>
          <Mark name="book" size={23}/><span><b>{r.title}</b><small>{new Date(r.createdAt).toLocaleDateString()} · {r.imageIds.length} 张图</small></span><Mark name="next"/>
        </button>)}
      </> : <>
        {editing ? <>
          <input aria-label="报告标题" value={item.title} maxLength={160} onChange={e => setItem({ ...item, title: e.target.value })} />
          <textarea aria-label="报告正文" rows={15} value={item.body} maxLength={60000} onChange={e => setItem({ ...item, body: e.target.value })}/>
          <div className="fs-options"><button disabled={busy} onClick={() => open(board?.reports.find(r => r.id === item.id))}>取消</button>
            <button className="fs-action" disabled={busy || revision === undefined} onClick={() => void act(async () => {
              const next = await saveFengReport(revision!, item)
              setBoard(next); setRevision(next.revision); setEditing(false); setNotice('已保存修改。')
            })}>保存修改</button></div>
        </> : <>
          <h2>{item.title}</h2><small>{new Date(item.createdAt).toLocaleString()}</small>
          {item.imageIds.map(id => <ReportPicture key={id} id={id} markers={item.markers?.filter(m => m.imageId === id) ?? []}/>)}
          <p className="fs-copy">{item.body}</p>
          <div className="fs-options">
            <button disabled={busy} onClick={() => { setRemove(false); setEditing(true) }}>编辑</button>
            <button onClick={() => downloadReport(item)}>导出文字</button>
            <button disabled={busy} onClick={() => setRemove(!remove)}>{remove ? '取消删除' : '删除'}</button>
          </div>
          {remove && <div className="fs-note">删除后无法恢复，附件原件仍由宿主保管。
            <button className="fs-link" disabled={busy || revision === undefined} onClick={() => void act(async () => {
              const next = await deleteFengReport(revision!, item.id)
              setBoard(next); open()
            })}>确认删除</button></div>}
          <div className="fs-options">{['复核这份报告，核对当前方案是否已解决所列问题。','根据这份报告整理待量尺寸，请主会话发起待办提案。','请主会话请户型设计师根据这份报告评估改图，保留原方案，确认选择后再提案。'].map((task,i) =>
            <button key={task} disabled={busy} onClick={() => void act(async () => {
              await onDraft('/风水大师 请用 ihome_read_fengshui_reports 读取报告 ' + item.id + '。' + task)
              setNotice('已带到对话，请核对草稿后发送。')
            })}>{['再次复核','整理待办','交给设计师'][i]} <Mark name="next" size={14}/></button>)}</div>
        </>}
      </>}
      {busy && <small role="status">正在处理…</small>}
    </div>
  </>
}
