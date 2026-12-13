import { useEffect, useMemo, useState } from 'react'
import { Mark } from './FengArtwork'
import { chinaDate } from './fengshui-dates'
import { createTaskService } from './task-client'
import { prepareTaskChange } from './task-model'
import { furnishingScenes, libraryProgress, reviewLibrary, reviewRooms, reviewStages, selectReviewRules, stageReminder, traditionQuestions } from './fengshui-library'
import css from './fengshui-library.css'

const tasks = createTaskService()
type Tab = 'rules' | 'stages' | 'furnishing' | 'traditions'
const tabs: {id:Tab, label:string}[] = [{id:'rules',label:'逐项核对'},{id:'stages',label:'跟着工序查'},{id:'furnishing',label:'摆好家具'},{id:'traditions',label:'问清讲究'}]

export function FengLibrary({ sessionId, onDraft, onCheck, onAsk }: {
  sessionId?: string, onDraft: (text:string) => Promise<void>, onCheck: (ids:string[]) => void, onAsk: (question:string) => void
}) {
  const [tab,setTab] = useState<Tab>('rules')
  const [query,setQuery] = useState('')
  const [room,setRoom] = useState('')
  const [stage,setStage] = useState<string>(reviewStages[0])
  const [pendingOnly,setPendingOnly] = useState(false)
  const [completed,setCompleted] = useState<string[]>([])
  const [loaded,setLoaded] = useState('')
  const [storageError,setStorageError] = useState('')
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const [date,setDate] = useState(chinaDate(7))
  const [lead,setLead] = useState(3)
  const storageKey = sessionId ? 'ihome.fengshui.review-progress.v1.'+sessionId : ''
  useEffect(() => {
    setLoaded(''); setCompleted([]); setStorageError('')
    if (!storageKey) return
    try {
      const raw = localStorage.getItem(storageKey)
      setCompleted(libraryProgress(raw ? JSON.parse(raw) : [])); setLoaded(storageKey)
    } catch { setStorageError('未能读取本机核对记录。可以继续浏览，暂不能保存勾选。') }
  },[storageKey])
  const done = useMemo(() => new Set(completed),[completed])
  const rules = useMemo(() => selectReviewRules(query,room,tab === 'stages' ? stage : '').filter(rule => !pendingOnly || !done.has(rule.id)),[query,room,tab,stage,pendingOnly,done])
  const stageRules = useMemo(() => selectReviewRules('','',stage),[stage])
  const stageDone = stageRules.filter(rule => done.has(rule.id)).length
  function toggle(id:string) {
    if (!storageKey || loaded !== storageKey) return
    const next = completed.includes(id) ? completed.filter(value=>value!==id) : [...completed,id]
    try { localStorage.setItem(storageKey,JSON.stringify(next)); setCompleted(next); setStorageError('') }
    catch { setStorageError('本机保存失败，本次勾选未保存，请检查存储空间后重试。') }
  }
  function changeTab(next:Tab) { setTab(next); setQuery(''); setRoom(''); setPendingOnly(false); setNotice(''); setError('') }
  async function saveReminder() {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      const item = stageReminder(stage,date,lead,sessionId)
      if (item.dueDate < chinaDate()) throw new Error('核对日期已经过去，请调整计划日期或缩短提前量。')
      const board = await tasks.load()
      const change = prepareTaskChange(board,{action:'create',expectedRevision:board.revision,...item})
      if (change.changed) await tasks.save(change.next)
      setNotice(change.changed ? '已加入 iHome 待办，日期为 '+item.dueDate+'。可在装修万年历查看。' : '这条阶段提醒已在 iHome 待办中。')
    } catch (e) { setError(e instanceof Error ? e.message : '未能加入待办，请重试。') }
    finally { setBusy(false) }
  }
  async function askStage() {
    if (busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      const text = '请作为风水大师，帮我准备'+stage+'阶段的装修交底。计划日期 '+date+'。\n'
        +'请沿用当前住宅资料，核对下列项目及证据，对未知项明确列出需要补充的图纸、照片或实测。\n'
        +stageRules.map(rule=>rule.title+'；所需材料 '+rule.evidence).join('\n')
        +'\n传统习俗单独说明。施工安全交由专业人员核验。请给业主和施工方一份简明交底清单。'
      await onDraft(text)
      setNotice('阶段交底已带到对话，核对后发送。')
    } catch (e) { setError(e instanceof Error ? e.message : '未能带到对话，请重试。') }
    finally { setBusy(false) }
  }
  let reminderDay = ''
  try { reminderDay = stageReminder(stage,date,lead).dueDate } catch { /* Date still being entered */ }
  const visibleTraditions = traditionQuestions.filter(item => !query.trim() || [item.title,item.tradition,item.reality].join('').includes(query.trim()))
  return <section className="fs-library">
    <style>{css}</style>
    <header className="fs-library-head">
      <div><small>装修随手查</small><h2>每一步，都心中有数</h2><p>从图纸到入住，按空间与工序核对。</p></div>
      <div className="fs-library-seal"><b>{reviewLibrary.length}</b><span>项检查</span></div>
    </header>
    <div className="fs-library-tabs" role="tablist" aria-label="装修检查内容">
      {tabs.map(item=><button role="tab" aria-selected={tab===item.id} key={item.id} onClick={()=>changeTab(item.id)}>{item.label}</button>)}
    </div>
    {(tab==='rules'||tab==='stages') && <>
      {tab==='stages' && <>
        <div className="fs-stage-rail" aria-label="装修阶段">{reviewStages.map((name,i)=><button key={name} aria-pressed={name===stage} onClick={()=>{setStage(name);setNotice('');setError('')}}><span>{String(i+1).padStart(2,'0')}</span>{name}</button>)}</div>
        <div className="fs-stage-summary"><div className="fs-row"><h3>{stage}</h3><span>{stageDone} / {stageRules.length} 已手动核对</span></div><p>先备齐本阶段的图纸与现场材料，再发起 AI 检查。勾选只记录自己已经看过。</p>
          <div className="fs-stage-date"><label>计划开始日期<input type="date" min={chinaDate()} value={date} onChange={e=>setDate(e.target.value)} /></label><label>提前核对<select value={lead} onChange={e=>setLead(Number(e.target.value))}>{[0,1,3,7,14,30].map(n=><option value={n} key={n}>{n===0?'当天':n+'天'}</option>)}</select></label></div>
          {reminderDay && <small>计划核对日期 · {reminderDay}</small>}
          <div className="fs-actions"><button className="fs-secondary" onClick={()=>void askStage()} disabled={busy}>准备交底说明</button><button className="fs-action" onClick={()=>void saveReminder()} disabled={busy||!date}>{busy?'正在处理…':'加入待办提醒'}</button></div>
          <small>提醒以 iHome 待办日期呈现，不发送系统推送。实际施工日期请与物业、施工方确认。</small>
        </div>
      </>}
      <div className="fs-library-search"><label className="fs-library-query"><span>搜索检查项</span><input type="search" placeholder="搜床头、镜面、采光、门窗…" value={query} onChange={e=>setQuery(e.target.value)}/></label><label><span>按空间筛选</span><select value={room} onChange={e=>setRoom(e.target.value)}><option value="">全部空间</option>{reviewRooms.map(name=><option value={name} key={name}>{name}</option>)}</select></label></div>
      <div className="fs-library-count"><span>{rules.length} 项 · 已手动核对 {completed.length} 项</span><label><input type="checkbox" checked={pendingOnly} onChange={e=>setPendingOnly(e.target.checked)}/>只看未核对</label></div>
      {(!sessionId||storageError) && <p className="fs-error" role="alert">{storageError||'请在 iHome 主对话中打开，以保存本机核对记录。'}</p>}
      {rules.length>0 && <button className="fs-action" onClick={()=>onCheck(rules.map(rule=>rule.id))}><Mark name="checklist" size={18}/>用当前图纸检查这 {rules.length} 项</button>}
      <small>需要补照片、尺寸或其他图纸的项目会标为待确认。手动勾选与 AI 结论分别记录。</small>
      <div className="fs-library-rules">{rules.map((rule,i)=><article key={rule.id} className={done.has(rule.id)?'is-checked':''}>
        <div className="fs-library-rule-top"><label title="记录手动核对"><input type="checkbox" aria-label={'标记已手动核对 '+rule.title} checked={done.has(rule.id)} disabled={!storageKey||loaded!==storageKey} onChange={()=>toggle(rule.id)}/><span>{String(i+1).padStart(2,'0')}</span></label><details><summary>{rule.title}<small>{rule.room} · {rule.stage}</small></summary><div><p><b>准备这些材料</b>{rule.evidence}</p><p><b>怎样核对</b>{rule.advice}</p><button className="fs-link" onClick={()=>onAsk('请结合当前住宅资料，帮我'+rule.title+'。需要核对的材料为'+rule.evidence+'。参考要求为'+rule.advice+'。缺少证据时请说明，不要猜测。')}>结合我家问一问 <Mark name="next" size={14}/></button></div></details></div>
      </article>)}</div>
      {!rules.length && <p className="fs-empty">没有匹配的检查项。可更换关键词或取消筛选。</p>}
    </>}
    {tab==='furnishing' && <><p className="fs-intro">沿用当前户型，按家具和软装逐个讨论。进入问询后可补充现场照片和尺寸。</p><div className="fs-furnishing-scenes">{furnishingScenes.map((item,i)=><button key={item.title} onClick={()=>onAsk(item.query)}><span>{String(i+1).padStart(2,'0')}</span><div><h3>{item.title}</h3><small>{item.needs}</small></div><Mark name="next" size={15}/></button>)}</div></>}
    {tab==='traditions' && <><label>搜索装修讲究<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="例如，朝西、财位、五行、开工"/></label><div className="fs-tradition-list">{visibleTraditions.map(item=><details key={item.title}><summary>{item.title}</summary><div><p><b>传统说法</b>{item.tradition}</p><p><b>实际怎么做</b>{item.reality}</p><button className="fs-link" onClick={()=>onAsk(item.ask)}>结合我家讨论 <Mark name="next" size={14}/></button></div></details>)}</div>{!visibleTraditions.length&&<p className="fs-empty">暂未收录这个说法。可以把原话带到当前户型问询。</p>}{query.trim()&&<button className="fs-secondary" onClick={()=>onAsk('请核对这条装修说法并说明出处、适用条件与现实影响，也给家人一段沟通说明。原话为「'+query.trim()+'」。')}>请大师解释这句话</button>}</>}
    {error && <p className="fs-error" role="alert">{error}</p>}
    {notice && <p className="fs-note" role="status">{notice}</p>}
    <footer className="fs-library-footer">传统寓意可以保留，家人的生活需求也要照顾。图纸检查不能替代现场专业验收。</footer>
  </section>
}
