import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DesignState } from './design-model'
import { loadDesigns } from './design-client'
import { Landscape, Luopan, Mark } from './FengArtwork'
import { PlanEditor, PlanSelect, type Sheet } from './FengPlan'
import { consultDraft, consultModes, evidenceText, subjects, type ConsultMode, type Subject } from './fengshui-assessment'
import { findingBounds, findingIndex, mapFindings, reportMarkers } from './fengshui-overview'
import { annotatedImage, visionPreview } from './fengshui-plan'
import { loadFengReports, saveFengReport, scanFengPlan, uploadFengImage } from './fengshui-client'
import type { FengReport } from './fengshui-store'
import { FengReports } from './FengReports'
import { FengDates } from './FengDates'
import { CalendarLink } from './FengCalendar'
import { FengCheck, CheckStart } from './FengCheck'
import { CheckPreview } from './FengMaterials'
import { FengCompass } from './FengCompass'
import { FengLibrary } from './FengLibrary'
import { FengFamily } from './FengFamily'
import { FengRemedies } from './FengRemedies'
import { quickIds } from './fengshui-review'
import renovation from './fengshui-renovation.css'
import { useFengCheck } from './useFengCheck'
import { checkReport } from './fengshui-check-report'

import toolsCss from './fengshui-tools.css'
import theme from './workbench-paper.css'
import css from './fengshui.css'

const tools = [
  ['compass','compass','看风水罗盘','定北向，找财位'],
  ['remedies','layout','找化解方案','改布局，跟进复检'],
  ['library','book','查装修讲究','按工序查百项清单'],
  ['photo','photo','拍照看风水','现场照片与图纸联查'],
  ['dates','calendar','挑装修吉日','排日期，备仪式'],
  ['family','family','看家庭命理','看五行，分房间'],
] as const
type Tool = typeof tools[number][0]
const topics = Object.keys(subjects) as Subject[]
const hints = {
  home: '例如，打开入户门就能看见阳台，客厅很窄，需要做屏风吗？',
  compare: '例如，A 床头邻卫生间，B 的过道较窄。家人睡眠浅，选哪种更合适？',
  review: '粘贴师傅的原话，或上传建议截图。例如，长辈希望用高柜挡住飘窗，怎样兼顾采光？',
}
interface Consultation {
  subject: Subject
  sheets: (Sheet | undefined)[]
  question: string
  preference: string
}
const empty = (): Consultation => ({ subject: 'layout', sheets: [], question: '', preference: '' })

async function materialize(sheet: Sheet) {
  const { image, pins, north } = sheet
  const blob = pins.length || north != null ? await annotatedImage(image, pins, north) : image.blob
  const imageId = await uploadFengImage(new File([blob], '住宅评审.' + blob.type.split('/')[1], { type: blob.type }))
  return { ...sheet, imageId, locationIndex: findingIndex(sheet.findings, findingBounds(sheet)) }
}

export function FengModule({ sessionId, onSwitch, onDraft, onSendCheck }: { onSendCheck: (text: string, image: Blob | Blob[]) => Promise<void>, sessionId?: string, onSwitch: () => void, onDraft: (text: string) => Promise<void> }) {
  const root = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<ConsultMode>()
  const [page, setPage] = useState<Tool | 'check' | 'calendar'>()
  const [scope,setScope] = useState(quickIds)
  const [original,setOriginal] = useState<Sheet>()
  const [priorReport,setPriorReport] = useState<Sheet>()
  const [issue,setIssue] = useState<string>()
  const [focusBadge, setFocusBadge] = useState<string>()
  const [reports, setReports] = useState<{ initial?: FengReport }>()
  const [cases, setCases] = useState<Record<ConsultMode, Consultation>>({ home: empty(), compare: empty(), review: empty() })
  const [designs, setDesigns] = useState<DesignState>()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [automatic, setAutomatic] = useState(true)
  const scans = useRef(new Map<string, AbortController>())
  useEffect(() => () => {
    scans.current.forEach(c => c.abort())
    scans.current.clear()
  }, [])
  const current = cases[mode ?? 'home']
  const { subject, sheets, question, preference } = current
  const homeSheet = cases.home.sheets[0]
  const checking = page === 'check' || page === 'photo'
  const result = useMemo(() => homeSheet && checkReport(homeSheet), [homeSheet])
  const materials = sheets.filter((s): s is Sheet => !!s)
  const canProceed = mode === 'compare' ? !!sheets[0] && !!sheets[1]
    : mode === 'review' ? !!sheets[0] || !!question.trim()
      : !!materials.length || !!question.trim() || subject !== 'layout'
  function update(patch: Partial<Consultation>) {
    if (!mode) return
    setCases(old => ({ ...old, [mode]: { ...old[mode], ...patch } })); setNotice(''); setError('')
  }
  const changeSheet = useCallback((view: ConsultMode, i: number, edit: (sheet?: Sheet) => Sheet | undefined) => {
    setCases(old => {
      const sheets = [...old[view].sheets]
      sheets[i] = edit(sheets[i])
      return { ...old, [view]: { ...old[view], sheets } }
    })
  }, [])
  const editHome = useCallback((edit: (current?: Sheet) => Sheet | undefined) => changeSheet('home',0,edit), [changeSheet])
  const check = useFengCheck(sessionId, homeSheet, editHome, onSendCheck, checking || page === 'remedies' || (!mode && !homeSheet))
  function stopScan(view: ConsultMode, i: number) {
    if (view === 'home' && homeSheet?.checkStage) { void check.cancel(); return }
    const key = view + i
    scans.current.get(key)?.abort()
    scans.current.delete(key)
    changeSheet(view, i, sheet => sheet && { ...sheet, scanState: undefined })
  }
  async function scan(view: ConsultMode, i: number, sheet: Sheet) {
    const key = view + i
    if (scans.current.has(key)) return
    const controller = new AbortController()
    scans.current.set(key, controller)
    const finish = (patch: Partial<Sheet>) => {
      if (controller.signal.aborted) return
      // Merge into the latest sheet so edits made during recognition survive.
      changeSheet(view, i, current => current?.image === sheet.image ? { ...current, ...patch } : current)
    }
    finish({ scanState: 'running', scanError: undefined, findings: [] })
    try {
      const findings = await scanFengPlan(sessionId ?? '', await visionPreview(sheet.image), controller.signal)
      finish({ findings, scanState: 'complete' })
    } catch (e) {
      finish({ scanState: undefined, scanError: e instanceof Error ? e.message : '未能识图，请重试。' })
    } finally {
      if (scans.current.get(key) === controller) scans.current.delete(key)
    }
  }
  function resetPage() {
    root.current?.scrollTo(0,0); setError(''); setNotice('')
  }
  function start(next?: ConsultMode, focus?: Subject) {
    if (!homeSheet && original) {
      editHome(()=>original)
      setOriginal(undefined)
    }
    if (next && focus) setCases(old => ({ ...old, [next]: { ...old[next], subject: focus } }))
    setMode(next); setPage(undefined); setFocusBadge(undefined); resetPage()
  }
  function openTool(tool:Tool, item?:string) {
    if (tool === 'photo' && homeSheet?.scanState === 'running') { inspect(); return }
    if (tool === 'remedies') setIssue(item)
    if (tool === 'photo') {
      setScope(quickIds)
      if (result) {
        setPriorReport(homeSheet)
        editHome(s=>s && {...s,scanState:undefined,findings:[],checkId:undefined,baseId:undefined,baseline:undefined})
      }
    }
    setMode('home'); setPage(tool); resetPage()
  }
  function checkScope(ids:string[]) {
    if (homeSheet?.scanState === 'running') { inspect(); return }
    if (result) setPriorReport(homeSheet)
    setScope(ids)
    editHome(s=>s && {...s,review:{...s.review,kinds:s.review?.kinds??['平面布置图'],ids},
      scanState:undefined,findings:[],checkId:undefined,baseline:undefined,scanError:undefined})
    inspect()
  }
  function recheck() {
    if (!homeSheet?.checkId || !result) return
    setPriorReport(undefined)
    setOriginal(homeSheet)
    setScope(result.rows.map(r=>r.id))
    editHome(()=>undefined)
    inspect()
  }
  function inspect() {
    setMode('home'); setPage('check'); resetPage()
  }
  function viewPlan(badge?: string) {
    setPage(undefined); setFocusBadge(badge); resetPage()
  }
  function runCheck() {
    if (!homeSheet) return
    resetPage()
    setOriginal(undefined)
    setPriorReport(undefined)
    void check.start()
  }
  function replaceCheck() {
    if (homeSheet?.scanState === 'running') return
    setScope(homeSheet?.review?.ids ?? quickIds)
    changeSheet('home', 0, () => undefined)
    setFocusBadge(undefined)
    resetPage()
  }
  async function reload() {
    try { setDesigns(await loadDesigns()); setError('') }
    catch (e) { setError(e instanceof Error ? e.message : '未能读取设计。可改用图片。') }
  }
  async function proceed(save: boolean) {
    if (!mode || busy || (checking && !result)) return
    setBusy(true); setError(''); setNotice('')
    try {
      const sources = await Promise.all(materials.map(materialize))
      if (mode === 'compare' && sources[0].imageId === sources[1].imageId && sources[0].north === sources[1].north)
        throw new Error('两张图相同，请更换其中一张，或在各自图上标出不同的摆法。')
      if (!root.current) return
      if (!save) {
        const draft = consultDraft(mode, subject, sources, question, preference)
        if (draft.length > 12000) throw new Error('本次材料超过专家任务的 12000 字上限，请精简文字或标注。')
        await onDraft(draft)
        setNotice('已带到当前对话。请核对后发送，专家回复将出现在对话中。')
      } else {
        const board = await loadFengReports()
        const title = checking && result ? result.title : [consultModes[mode].title, subject !== 'layout' && subjects[subject][0], sources[0]?.name].filter(Boolean).join(' · ').slice(0,155)
        const body = checking && result ? result.body : [
          '评审底稿 · 自动识别结果供核对，尚未包含对话中的专家回复。',
          question && '业主原话\n' + question, preference && '希望保留\n' + preference,
          subject !== 'layout' && '补充问询 · ' + subjects[subject][0],
          ...sources.map((s,i) => [(mode === 'compare' ? (i ? 'B ' : 'A ') : '') + evidenceText({ ...s, imageId: undefined, locationIndex: undefined }),
            s.findings.length ? !findingBounds(s) ? 'AI 识图' : '平面初检' : '',
            ...mapFindings(s.findings, findingBounds(s)).map(({ finding: f, badge }) =>
              (badge ? badge + ' · ' : '') + f.title + '\n' + f.observation + '\n' + f.advice)].filter(Boolean).join('\n\n')),
        ].filter(Boolean).join('\n\n')
        const markers = reportMarkers(sources)
        const extraIds = []
        if (checking) for (const page of homeSheet?.supplements ?? []) {
          const jpg = await visionPreview(page)
          extraIds.push(await uploadFengImage(new File([jpg],'联查资料.jpg',{type:jpg.type})))
        }
        const report = { id: crypto.randomUUID(), title, body, markers, createdAt: new Date().toISOString(), imageIds: [...new Set([...sources.map(s => s.imageId),...extraIds])] }
        await saveFengReport(board.revision, report)
        setReports({ initial: report }); resetPage()
      }
    } catch (e) { setError(e instanceof Error ? e.message : '未能完成操作，请重试。') }
    finally { setBusy(false) }
  }
  function viewReports() { setReports({}); resetPage() }
  const previous = check.last ?? check.previous
  const ongoing = previous?.status === 'running' || previous?.status === 'queued'
  const restoreLink = !homeSheet && previous?.image && (previous.status === 'running' || previous.status === 'done') &&
    <button className="fs-current" onClick={() => {
      if (page !== 'remedies' || ongoing) inspect()
      setOriginal(undefined)
      setPriorReport(undefined)
      void check.restore(previous)
    }}><span><b>{ongoing ? '查看进行中的检测' : '查看上次检测'} · {previous.name}</b>
      <small>{ongoing ? '对话正在检查，点击继续查看进展' : '读取已完成的报告，无需再次发送'}</small></span><Mark name="next" size={16}/></button>
  return <div className="ih-paper fs-root" ref={root} lang="zh-CN" aria-label="风水大师">
    <style>{theme + css + toolsCss + renovation}</style>
    {page === 'family' ? <FengFamily sheet={homeSheet} sessionId={sessionId} onBack={()=>start()} onDates={()=>openTool('dates')} onDraft={onDraft}/> :
      page === 'dates' || page === 'calendar' ? <FengDates sessionId={sessionId} onFamily={()=>openTool('family')} openCalendar={page === 'calendar'} onBack={() => start()} onDraft={onDraft}/> : reports ? <FengReports {...reports} onBack={() => { setReports(undefined); resetPage() }} onDraft={onDraft}/> : <>
      <div className="fs-nav">
        {mode ? <button disabled={busy} onClick={() => start()}><Mark name="back"/>风水大师</button> :
          <button onClick={onSwitch}><Mark name="swap" size={16}/>切换专家</button>}
        {mode && <b>{tools.find(t=>t[0]===page)?.[2] ?? (checking ? '一键测风水' : consultModes[mode].title)}</b>}
        <button disabled={busy} onClick={viewReports}><Mark name="book" size={17}/>评审档案</button>
      </div>
      {!mode ? <>
        <Landscape />
        <div className="fs-landing">
          <button className="fs-main" onClick={inspect}>
            <span><b>一键测风水</b><small>10 项快检 · 100 项详检</small>
            <em>{result ? '查看 AI 检测报告' : homeSheet?.scanState === 'running' ? '查看检测进度' : homeSheet ? '确认户型图' : '选择户型图'} <Mark name="next" size={17}/></em></span><Luopan />
          </button>
          {restoreLink}
          <nav className="fs-launch" aria-label="装修工具">
            {tools.map(([tool,icon,title,caption])=><button key={tool} onClick={()=>openTool(tool)}>
              <Mark name={icon} size={25}/><span><b>{title}</b><small>{caption}</small></span>
            </button>)}
          </nav>
          <div className="fs-shortcuts">
            <button onClick={()=>start('home','layout')}><Mark name="layout" size={16}/>全屋看图</button>
            <button onClick={()=>start('compare')}><Mark name="compare" size={16}/>方案对比</button>
            <button onClick={()=>start('review')}><Mark name="review" size={16}/>复核建议</button>
          </div>
          <CalendarLink onOpen={() => { setPage('calendar'); resetPage() }}/>
          <h2>想重点了解的事</h2>
          <div className="fs-topics">{topics.slice(1).map(t => <button key={t} onClick={() => start('home',t)}><Mark name={t} size={26}/>{subjects[t][0]}</button>)}</div>
          <div className="fs-foot">传统说法供文化参考，布局以实际起居为先。</div>
        </div>
      </> : <div className="fs-body">
        {page === 'compass' ? <>
          {homeSheet ? <>
            <div className="fs-row"><b>{homeSheet.name}</b><button className="fs-link" disabled={homeSheet.scanState==='running'} onClick={replaceCheck}>换图</button></div>
            <FengCompass sheet={homeSheet} onChange={next=>editHome(s=>s?.image===next.image?{...s,north:next.north,center:next.center,pins:next.pins}:s)} onCheck={inspect} onPlan={()=>viewPlan()}/>
          </> : <>
            <h2>为住宅校准方位</h2><p className="fs-intro">选用完整平面图，在同一张图上确认北向与参照中心。没有可靠指北时，先保留为未知。</p>
            <PlanSelect state={designs} onReload={reload} label="选择住宅平面图" allowDemo onChange={s=>editHome(()=>s)}/>
            {error && <p className="fs-error">{error}</p>}
          </>}
        </> : page === 'library' ? <FengLibrary sessionId={sessionId} onDraft={text=>onDraft('/风水大师 '+text)} onCheck={checkScope} onAsk={q=>{
          setCases(old=>({...old,home:{...old.home,question:[old.home.question,q].filter(Boolean).join('\n')}})); start('home','layout')
        }}/> : page === 'remedies' ? (
          result && homeSheet ? <FengRemedies key={homeSheet.checkId} sheet={homeSheet} report={result} sessionId={sessionId} initialId={issue}
            onDraft={onDraft} onRecheck={recheck} onPlan={viewPlan}/> : <>
            <h2>先找到需要调整的位置</h2>
            <p>根据检测报告逐项比较改法、成本和对原设计的影响。已有报告可直接打开。</p>
            {restoreLink}
            {(check.error || check.connectionError) && <p className="fs-error">{check.error || check.connectionError}</p>}
            <button className="fs-action" onClick={inspect}>{homeSheet?.scanState==='running'?'查看当前进度':'去一键测风水'}</button>
            <button className="fs-secondary" onClick={()=>openTool('library')}>先查装修讲究</button>
          </>
        ) : <fieldset disabled={busy}>
          {checking && <div aria-live="polite">
            {error && <p role="alert" className="fs-error">{error}</p>}
            {check.error && <p role="alert" className="fs-error">{check.error}</p>}
            {check.connectionError && <div role="alert" className="fs-error">
              <p>{check.connectionError}</p>
              {sessionId && <button className="fs-link" onClick={check.reconnect}>重新检查连接</button>}
            </div>}
            {!check.ready && !check.connectionError && !homeSheet?.checkStage && <p role="status">正在连接对话检测…</p>}
            {priorReport && !result && !original && homeSheet && !homeSheet.checkStage &&
              <button className="fs-link" onClick={()=>{editHome(()=>priorReport);setPriorReport(undefined);inspect()}}>返回原报告 · {priorReport.name}</button>}
            {original && !result && <div className="fs-recover">
              <b>复检基准 · {original.name}</b>
              <small>请选同一住宅修改后的图纸或现场照片。确认发送后自动比对相同检查项。</small>
              <button className="fs-link" onClick={()=>{editHome(()=>original);setOriginal(undefined);inspect()}}>返回原报告</button>
            </div>}
            {result && homeSheet ? <FengCheck report={result} sheet={homeSheet} onPlan={viewPlan} busy={busy} onSave={() => void proceed(true)}
              onRemedy={id=>openTool('remedies',id)} onRecheck={recheck} onReplace={replaceCheck} onRetry={check.ready ? runCheck : undefined}/> :
              homeSheet ? <>
                {page==='photo' && !homeSheet.checkStage && <p className="fs-note">可以直接补充现场照，与主图一起检查。拍摄前请遮挡人脸和个人信息。</p>}
                <CheckStart sheet={homeSheet} onEdit={next=>editHome(s=>s?.image===next.image&&!s.checkStage?next:s)} onLibrary={()=>openTool('library')}
                  onStart={check.ready && !ongoing ? runCheck : undefined} onReplace={replaceCheck} onCancel={() => stopScan('home', 0)}/>
                {ongoing && !homeSheet.checkStage && <p className="fs-note">当前会话已有任务。<button className="fs-link" onClick={replaceCheck}>返回选图页查看进度</button></p>}
              </> :
              <div className="fs-check-intro">
                <h2>{page==='photo'?'从现场照片看布局':original?'选择修改后的材料':'一张平面图，逐项查布局'}</h2>
                <p>{page==='photo'?'拍下家具与门窗的位置，遮挡人脸和隐私信息。':'可选已有方案，也可上传图纸。'}选图后可补充材料，点击发送才会启动检测。</p>
                <CheckPreview ids={scope}/>
                {check.previous?.status === 'queued' && <div className="fs-row fs-note">上次检测正在等待对话处理<button className="fs-link" onClick={() => void check.cancel()}>取消检测</button></div>}
                {check.previous?.status === 'failed' && <p className="fs-error">{check.previous.error}</p>}
                {!original && restoreLink}
              </div>}
          </div>}
          {!checking && (mode !== 'home' || !sheets[0]) && <>
            <h2>{mode === 'compare' ? '比较两套布局' : mode === 'review' ? '这条建议，值得改吗？' : '一张图，看全屋'}</h2>
            <p className="fs-intro">{mode === 'home' ? '上传完整户型图，入户、卧室、厨房、卫浴和明财位候选会一起检查。点图上的标记查看具体建议。' : consultModes[mode].task}</p>
          </>}
          {!checking && mode !== 'review' && (!sheets[0] || (mode === 'compare' && !sheets[1])) &&
            <label className="fs-auto"><input type="checkbox" checked={automatic} onChange={e => setAutomatic(e.target.checked)}/>
              <span>自动识别全屋要点<small>{automatic ? '选图后将图片预览发给当前会话的视觉模型。结构化户型在本机分析。' : '仅在本机查看。普通图片可稍后手动识别。'}</small></span>
            </label>}
          {mode === 'home' && !checking && homeSheet &&
            <button className="fs-action" onClick={inspect}><Mark name="checklist"/>{result ? '查看 AI 检测报告' : homeSheet.scanState === 'running' ? '查看检测进度' : '一键测风水 · 确认户型图'}</button>}
          {(!checking || !homeSheet) && <div className={'fs-sources ' + (mode === 'compare' ? 'fs-duo' : '')}>
            {Array.from({ length: mode === 'compare' || mode === 'review' ? 2 : 1 }, (_, i) => {
              const sheet = sheets[i]
              const replace = (next?: Sheet) => {
                if (!next) { stopScan(mode, i); setFocusBadge(undefined) }
                if (checking && next) next = {...next,baseId:original?.checkId,review:{ids:scope,kinds:[page==='photo' && !next.floor ? '现场照片':'平面布置图']}}
                changeSheet(mode, i, () => mode === 'review' && next ? {
                  ...next, name: (i ? '原户型 · ' : '待复核建议 · ') + next.name.replace(/^(原户型|待复核建议) · /, '')
                } : next)
                if (!checking && next && !sheet && mode !== 'review' && automatic && !next.image.bounds && !next.findings.length)
                  void scan(mode, i, next)
                setNotice(''); setError('')
              }
              return <div key={i}>
                {mode === 'compare' && <b className="fs-name">方案 {i ? 'B' : 'A'}</b>}
                {!sheet && mode !== 'home' && (mode === 'compare' || i === 1) && cases.home.sheets[0] &&
                  <button className="fs-link" disabled={cases.home.sheets[0].scanState === 'running'} onClick={() => replace(cases.home.sheets[0])}>使用全屋看图的户型 <Mark name="next" size={14}/></button>}
                {sheet ? <PlanEditor sheet={sheet} focusBadge={focusBadge} subject={subject} onChange={replace}
                  onScan={mode === 'review' ? undefined : () => void scan(mode, i, sheet)}
                  onCancel={() => stopScan(mode, i)} /> :
                  <PlanSelect allowDemo={mode === 'home'} state={designs} onReload={reload} onChange={replace}
                    label={page==='photo' ? '上传现场照片' : mode === 'review' ? i ? '补充原户型（选填）' : '导入建议截图（选填）' : mode === 'compare' ? '添加方案图' : '上传完整户型图'}/>}
              </div>
            })}
          </div>}
          {!checking && <>
          {mode === 'compare' && materials.length === 2 && <div className="fs-findings">
            <b>全屋要点对照</b>
            {topics.filter(t => materials.some(s => s.findings.some(f => f.topic === t))).map(t => <div key={t}>
              <h3>{subjects[t][0]}</h3>{materials.map((s,i) => <p key={i}>{i ? 'B' : 'A'} · {s.findings.filter(f => f.topic === t).map(f => f.observation).join(' ') || '暂无同项数据，需看图核实。'}</p>)}
            </div>)}
            <small>可带到对话，请专家进一步比较取舍。</small>
          </div>}
          {subject !== 'layout' && <div className="fs-row fs-note">
            <span>补充问询 · {subjects[subject][0]}</span>
            <button className="fs-link" onClick={() => update({ subject: 'layout' })}>移除</button>
          </div>}
          <label>{mode === 'review' ? '师傅的建议或家人的顾虑' : '想请教的问题'}
            <textarea value={question} rows={3} maxLength={5000} onChange={e => update({ question: e.target.value })} placeholder={hints[mode]}/>
          </label>
          <label>希望保留的条件 <small>选填</small>
            <input value={preference} maxLength={500} onChange={e => update({ preference: e.target.value })} placeholder="例如，保留采光、不拆墙、少花钱" />
          </label>
          <small>保存或带到对话时，评审图会存入本机附件。发送对话后专家可按需读图。</small>
          {materials.some(s => s.demo) && <p className="fs-note">正在体验示例。演示图仅供试用，不会更改家庭档案。</p>}
          {error && <p role="alert" className="fs-error">{error}</p>}
          <div className="fs-actions">
            <button className="fs-secondary" disabled={!canProceed || materials.some(s => s.scanState === 'running')} onClick={() => void proceed(true)}>保存底稿</button>
            <button className="fs-action" disabled={!canProceed || materials.some(s => s.scanState === 'running')} onClick={() => void proceed(false)}>{busy ? '正在准备…' : '带到对话'}<Mark name="next" /></button>
          </div>
          {notice && <p role="status" className="fs-note">{notice}</p>}
          </>}
        </fieldset>}
      </div>}
    </>}
  </div>
}
