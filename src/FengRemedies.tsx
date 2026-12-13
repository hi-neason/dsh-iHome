import { useEffect, useMemo, useState } from 'react'
import { BlobPicture, type Sheet } from './FengPlan'
import { type checkReport } from './fengshui-check-report'
import { findingBounds, mapFindings } from './fengshui-overview'
import { reviewLibrary } from './fengshui-library'
import { createTaskService } from './task-client'
import { emptyRemedy, readRemedy, remedyDraft, remedyOptions, remedyPriorities, remedyStates, remedyStorageKey, remedyTask, type RemedyProgress } from './fengshui-remedies'
import css from './fengshui-remedies.css'

type Report=NonNullable<ReturnType<typeof checkReport>>
export function FengRemedies({sheet,report,sessionId,initialId,onDraft,onRecheck,onPlan}:{sheet:Sheet,report:Report,sessionId?:string,initialId?:string,onDraft:(text:string)=>Promise<void>,onRecheck:()=>void,onPlan:(badge?:string)=>void}) {
  const [selected,setSelected]=useState(initialId??report.rows.find(r=>r.status==='check')?.id??report.rows[0].id)
  const [filter,setFilter]=useState('全部')
  const matching=report.rows.filter(r=>filter==='全部'||r.status===({'建议复核':'check','待确认':'unknown','可以保留':'keep'} as Record<string,string>)[filter])
  const row=matching.find(r=>r.id===selected)??matching[0]??report.rows[0]
  const [progress,setProgress]=useState<RemedyProgress>(emptyRemedy)
  const [loaded,setLoaded]=useState('')
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  const [due,setDue]=useState('')
  const [placing,setPlacing]=useState(false)
  const [draftExpert,setDraftExpert]=useState<'户型设计师'|'选商核价分析师'|'财务经费专员'>()
  const taskService=useMemo(()=>createTaskService(),[])
  const scope=sessionId&&sheet.checkId?remedyStorageKey(sessionId,sheet.checkId,row.id):''
  const options=remedyOptions(row)
  const option=options.find(o=>o.id===progress.option)
  const rule=reviewLibrary.find(r=>r.id===row.id)!
  const location=mapFindings(sheet.findings,findingBounds(sheet)).find(f=>row.findingIds.includes(f.finding.id)&&f.anchor)?.anchor
  const ready=loaded===scope&&!!scope
  useEffect(()=>{if(initialId&&report.rows.some(r=>r.id===initialId))setSelected(initialId)},[initialId,report.rows])
  useEffect(()=>{
    setLoaded('');setProgress(emptyRemedy());setError('');setNotice('');setDue('');setPlacing(false);setDraftExpert(undefined)
    if(!scope)return
    try{const value=localStorage.getItem(scope);setProgress(value?readRemedy(JSON.parse(value)):emptyRemedy());setLoaded(scope)}
    catch{setError('未能读取本机整改记录，请检查浏览器存储权限后重新打开。')}
  },[scope])
  function save(changes:Partial<RemedyProgress>) {
    if(!ready)return false
    try{const next=readRemedy({...progress,...changes});localStorage.setItem(scope,JSON.stringify(next));setProgress(next);setError('');return true}
    catch{setError('未能保存本机整改记录，当前更改尚未保存。');return false}
  }
  async function addTask(){
    if(!option||!sheet.checkId||busy||!ready)return
    setBusy(true);setError('');setNotice('')
    try{
      const task=remedyTask(sheet.checkId,row,option,progress,due,sheet.name)
      const board=await taskService.load()
      const existing=board.tasks.find(t=>t.id===task.id)
      if(!existing)await taskService.save({...board,tasks:[...board.tasks,task]})
      save({taskId:task.id})
      setNotice(existing?'待办中已有这条整改任务，未重复添加。请到待办助理调整日期或内容。':'已添加到待办助理。完成调整后，请回来上传新图复检。')
    }catch(e){setError(e instanceof Error?e.message:'未能保存待办，请重试。')}finally{setBusy(false)}
  }
  async function sendDraft(){
    if(!draftExpert||!option||!sheet.checkId||busy||!ready)return
    setBusy(true);setError('');setNotice('')
    try{
      const reference=[sheet.designId?'方案编号 '+sheet.designId:'未关联已保存方案，请先与业主确认图纸',sheet.floor&&'楼层 '+sheet.floor.name,sheet.revision!=null&&'版本 '+sheet.revision].filter(Boolean).join(' · ')
      await onDraft(remedyDraft(draftExpert,sheet.checkId,row,option,progress,reference,sheet.name))
      setNotice('已准备'+draftExpert+'的对话草稿，请核对后发送。');setDraftExpert(undefined)
    }catch(e){setError(e instanceof Error?e.message:'未能准备对话草稿，请重试。')}finally{setBusy(false)}
  }
  return <section className="fs-remedies">
    <style>{css}</style>
    <header className="fr-heading"><span>整改手册 · 02</span><h2>把建议落到家里</h2><p>{report.source} · {report.rows.filter(r=>r.status==='check').length} 项建议复核</p></header>
    {sheet.baseline&&<div className="fr-baseline"><b>本次复检的变化</b><small>对照 {sheet.baseline.name} · {sheet.baseline.id}</small><div className="fr-change-list">{report.changes.filter(c=>c.change!=='保持不变').map(c=><button key={c.id} disabled={busy||!report.rows.some(r=>r.id===c.id)} onClick={()=>{setFilter('全部');setSelected(c.id)}}><span>{c.change}</span>{c.title}</button>)}</div></div>}
    <div className="fr-filter" role="group" aria-label="筛选整改问题">{['全部','建议复核','待确认','可以保留'].map(f=><button key={f} disabled={busy || (f!=='全部' && !report.counts.some(c=>c.label===f && c.count))} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</div>
    <div className="fr-issue-list" role="group" aria-label="选择检查问题">{matching.map(r=><button key={r.id} disabled={busy} aria-pressed={r.id===row.id} onClick={()=>setSelected(r.id)}><span>{r.number}</span><b>{r.title}</b><small>{r.status==='check'?'复核':r.status==='keep'?'保留':'补证'}</small></button>)}</div>
    <article className="fr-observation"><small>{rule.room} · 建议在{rule.stage}核对</small><h3>{row.title}</h3><p>{row.observation}</p><p>{row.advice}</p><small>需要的材料 · {rule.evidence}</small>{!!row.badges.length&&<button className="fs-link" onClick={()=>onPlan(row.badges[0])}>查看原图位置 {row.badges.join('、')}</button>}</article>
    {!scope&&<p role="alert" className="fs-error">请从当前 iHome 对话的有效检测报告进入，才能保存整改记录。</p>}
    <fieldset disabled={!ready||busy}>
      <div className="fr-options">{options.map(o=><button key={o.id} aria-pressed={progress.option===o.id} onClick={()=>save({option:o.id})}><div className="fr-option-top"><b>{o.title}</b><span>{progress.option===o.id?'已选择':'选择'}</span></div><p>{o.action}</p><dl><dt>投入</dt><dd>{o.cost}</dd><dt>影响</dt><dd>{o.impact}</dd><dt>代价</dt><dd>{o.tradeoff}</dd></dl></button>)}</div>
      <section className="fr-sketch"><div className="fs-row"><h3>比较调整位置</h3><small>手动示意</small></div><p>原图保持不变。点击右图摆放拟调整标记，再用滑块微调；示意不表示家具真实尺寸或施工效果。</p><div className="fr-before-after">
        <figure><figcaption>调整前 · 原图观察</figcaption><div className="fr-picture"><BlobPicture blob={sheet.image.blob} alt="整改前原始户型图"/>{location&&<span className="fr-old-marker" style={{left:location.x*100+'%',top:location.y*100+'%'}}>关注点</span>}</div>{!location&&<small>本项没有可靠点位，请先查看原图核对。</small>}</figure>
        <figure><figcaption>调整后 · 拟议位置</figcaption><div className="fr-picture"><BlobPicture blob={sheet.image.blob} alt="拟调整位置示意图"/>{progress.position&&<span className="fr-new-marker" style={{left:progress.position.x*100+'%',top:progress.position.y*100+'%',transform:'translate(-50%,-50%) rotate('+progress.position.angle+'deg)'}}>拟调整</span>}{placing&&<button className="fr-place" aria-label="点选拟调整位置，键盘确认选择图纸中心" onClick={e=>{const box=e.currentTarget.getBoundingClientRect();save({position:{x:e.detail?Math.max(0,Math.min(1,(e.clientX-box.left)/box.width)):.5,y:e.detail?Math.max(0,Math.min(1,(e.clientY-box.top)/box.height)):.5,angle:progress.position?.angle??0}});setPlacing(false)}}/>}</div></figure>
      </div><div className="fr-buttons"><button className="fs-secondary" onClick={()=>setPlacing(!placing)}>{placing?'取消点选':'点选拟调整位置'}</button>{progress.position&&<button className="fs-link" onClick={()=>save({position:undefined})}>清除示意</button>}</div>
      {progress.position&&<div className="fr-position">{(['x','y','angle'] as const).map(axis=><label key={axis}>{axis==='x'?'左右位置':axis==='y'?'上下位置':'旋转角度'}<input type="range" min="0" max={axis==='angle'?359:100} value={axis==='angle'?progress.position!.angle:Math.round(progress.position![axis]*100)} onChange={e=>save({position:{...progress.position!,[axis]:Number(e.target.value)/(axis==='angle'?1:100)}})}/><small>{axis==='angle'?progress.position!.angle+'°':Math.round(progress.position![axis]*100)+'%'}</small></label>)}</div>}
      </section>
      <div className="fr-tracking"><h3>记录整改安排</h3><label>处理状态<select value={progress.state} onChange={e=>save({state:e.target.value as RemedyProgress['state']})}>{remedyStates.map(s=><option key={s}>{s}</option>)}</select></label><label>优先安排<select value={progress.priority} onChange={e=>save({priority:e.target.value as RemedyProgress['priority']})}>{remedyPriorities.map(s=><option key={s}>{s}</option>)}</select></label><small>记录保存在当前设备，按对话、检测单与检查项分别保存。“已调整”不会自动变成检测通过。</small></div>
      <section className="fr-next"><h3>让方案继续推进</h3>{!option&&<small>先选择上方一种方案，再加入待办或交给专家。</small>}<label>计划完成日期 · 选填<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><button className="fs-action" disabled={!option} onClick={()=>void addTask()}>{busy?'正在处理…':progress.taskId?'检查关联待办':'加入装修待办'}</button>
      <div className="fr-experts">{(['户型设计师','选商核价分析师','财务经费专员'] as const).map((e,i)=><button className="fs-secondary" disabled={!option} key={e} onClick={()=>setDraftExpert(e)}>{['交给设计师改布局','请专家选材比价','请财务估算费用'][i]}</button>)}</div>
      {draftExpert&&option&&<div className="fr-draft" role="region" aria-label="确认专家任务草稿"><b>请{draftExpert}继续处理</b><p>将准备“{row.title}”的{option.title}草稿，附方案编号、图上观察、所选改法和示意坐标。请在对话中核对后发送。</p><div className="fr-buttons"><button className="fs-action" onClick={()=>void sendDraft()}>准备对话草稿</button><button className="fs-link" onClick={()=>setDraftExpert(undefined)}>取消</button></div></div>}
      </section>
    </fieldset>
    {error&&<p role="alert" className="fs-error">{error}</p>}{notice&&<p role="status" className="fs-note">{notice}</p>}
    <button className="fs-action" disabled={busy} onClick={onRecheck}>上传调整后的图纸，发起复检</button>
    <small>复检会保留本次报告作为对照，由 Agent 完成检测后显示已解决、仍需复核和新增问题。</small>
  </section>
}
