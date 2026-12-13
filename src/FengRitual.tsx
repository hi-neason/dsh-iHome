import { useMemo, useState } from 'react'
import { Mark } from './FengArtwork'
import { downloadText } from './FengReports'
import { createTaskService } from './task-client'
import { prepareTaskChange } from './task-model'
import { chinaDate, type RenovationActivity } from './fengshui-dates'
import { renovationCalendarEntry, ritualBudget, ritualPlan, ritualStyles, ritualText, type RitualStyle, type RitualItem } from './fengshui-ritual'
import css from './fengshui-ritual.css'

export function FengRitual({activity,date:initialDate,onBack,onCalendar,onDraft}:{activity:RenovationActivity,date?:string,onBack:()=>void,onCalendar:(date:string)=>void,onDraft:(text:string)=>Promise<void>}) {
  const [style,setStyle]=useState<RitualStyle>('simple')
  const [date,setDate]=useState(initialDate??chinaDate(1))
  const plan=useMemo(()=>ritualPlan(activity,style),[activity,style])
  const [items,setItems]=useState<RitualItem[]>(()=>plan.items)
  const [completed,setCompleted]=useState<string[]>([])
  const [omitted,setOmitted]=useState<string[]>([])
  const [custom,setCustom]=useState('')
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('')
  const [saved,setSaved]=useState(false)
  const [taskId,setTaskId]=useState<string>()
  let budget:ReturnType<typeof ritualBudget>|undefined
  try{budget=ritualBudget(items)}catch{ /* Explain invalid prices on save or export, without erasing typed values. */ }
  function editItems(next:RitualItem[]){setItems(next);setNotice('');setSaved(false)}
  const content=()=>ritualText(activity,style,date,items,custom,completed,omitted)
  async function act(action:()=>void|Promise<void>){setBusy(true);setError('');setNotice('');try{await action()}catch(e){setError(e instanceof Error?e.message:'未能完成操作，请重试。')}finally{setBusy(false)}}
  async function save(){
    const notes=content(),service=createTaskService(),board=await service.load()
    const change=prepareTaskChange(board,{action:taskId?'update':'create',taskId,expectedRevision:board.revision,title:plan.activity.label+'准备清单',dueDate:date,notes})
    if(change.changed)await service.save(change.next)
    setTaskId(change.taskId);setSaved(true);setNotice(change.changed?(taskId?'已更新 iHome 待办中的这份清单。':'已加入 iHome 待办，装修万年历会显示当天安排。'):'同一份清单已经在待办中。')
  }
  return <><style>{css}</style><div className="fs-nav"><button disabled={busy} onClick={onBack}><Mark name="back"/>挑装修吉日</button><b>准备{plan.activity.verb}仪式</b></div>
    <div className="fs-body fs-ritual"><fieldset disabled={busy}>
      <header><small>把家里的讲究，准备得从容一些</small><h2>{plan.activity.label}<span>仪式与准备</span></h2><p>挑一种适合家人的方式，每个步骤都可以删减。</p></header>
      <div className="fs-ritual-styles">{ritualStyles.map(s=><button key={s.id} aria-pressed={s.id===style} onClick={()=>{
        setStyle(s.id);const next=ritualPlan(activity,s.id).items
        setItems(next.map(i=>items.find(old=>old.id===i.id)??i));setCompleted([]);setOmitted([]);setNotice('');setSaved(false)
      }}><b>{s.label}</b><small>{s.note}</small></button>)}</div>
      <label>计划日期<input type="date" min={chinaDate()} max="2099-12-31" value={date} onChange={e=>{setDate(e.target.value);setSaved(false)}}/></label>
      <div className="fs-row"><h2>当天怎么安排</h2><small>约 {plan.steps.filter(s=>!omitted.includes(s.id)).reduce((n,s)=>n+s.minutes,0)} 分钟 · 可自行调整</small></div>
      <ol className="fs-ritual-steps">{plan.steps.map((step,i)=><li key={step.id} className={omitted.includes(step.id)?"fs-ritual-omitted":""}><label><input type="checkbox" disabled={omitted.includes(step.id)} checked={completed.includes(step.id)} onChange={e=>{setCompleted(e.target.checked?[...completed,step.id]:completed.filter(id=>id!==step.id));setSaved(false)}}/><span><em>{String(i+1).padStart(2,'0')}</em><b>{step.title}</b><small>{step.detail}</small></span></label><button className="fs-link" onClick={()=>{setOmitted(omitted.includes(step.id)?omitted.filter(id=>id!==step.id):[...omitted,step.id]);setSaved(false)}}>{omitted.includes(step.id)?"恢复此步":"省略此步"}</button></li>)}</ol>
      <div className="fs-row"><h2>准备些什么</h2><small>已有物品可填 0 元</small></div>
      <div className="fs-ritual-items">{items.map(item=><div key={item.id}><label><input type="checkbox" checked={item.selected} onChange={e=>editItems(items.map(i=>i.id===item.id?{...i,selected:e.target.checked}:i))}/>{item.id.startsWith("custom-")?<input aria-label="补充物品名称" maxLength={80} value={item.name} onChange={e=>editItems(items.map(i=>i.id===item.id?{...i,name:e.target.value}:i))}/>:item.name}</label>
        <div><label>数量<input type="number" min={1} max={1000} disabled={!item.selected} value={item.quantity} onChange={e=>editItems(items.map(i=>i.id===item.id?{...i,quantity:Number(e.target.value)}:i))}/></label>
        <label>自填单价（元）<input inputMode="decimal" placeholder="待填" disabled={!item.selected} value={item.unitPrice} maxLength={9} onChange={e=>editItems(items.map(i=>i.id===item.id?{...i,unitPrice:e.target.value}:i))}/></label></div></div>)}</div>
      <button className="fs-link" disabled={items.length>=20} onClick={()=>editItems([...items,{id:"custom-"+crypto.randomUUID(),name:"补充物品",quantity:1,unitPrice:"",selected:true}])}>＋ 补充准备物品</button>
      <div className="fs-ritual-total"><span>已填写预算<small>{budget?.unpriced?budget.unpriced+' 项未计价':'按勾选物品计算'}</small></span><b>{budget?'¥ '+budget.total.toFixed(2):'请核对金额'}</b></div>
      <label>家里或当地的习惯 <small>选填</small><textarea maxLength={2000} rows={2} value={custom} placeholder="例如，长辈希望一起拍照，邻里需要保持安静" onChange={e=>{setCustom(e.target.value);setSaved(false)}}/></label>
      <blockquote><small>一句祝福</small><p>{plan.blessing}</p></blockquote>
      <p className="fs-note">{plan.note}</p>
      <div className="fs-actions"><button className="fs-secondary" onClick={()=>void act(()=>downloadText(plan.activity.label+'准备-'+date+'.txt',content()))}>导出清单</button><button className="fs-action" disabled={saved} onClick={()=>void act(save)}>{saved?'已加入待办':taskId?'更新待办清单':'加入当天待办'}</button></div>
      <div className="fs-ritual-links"><button className="fs-link" onClick={()=>void act(()=>downloadText(plan.activity.label+'-'+date+'.ics',renovationCalendarEntry(date,plan.activity.label+'（待确认）',content()),'text/calendar'))}>导出日历</button>
        <button className="fs-link" onClick={()=>void act(()=>{content();onCalendar(date)})}>在万年历中查看</button>
        <button className="fs-link" onClick={()=>void act(async()=>{await onDraft('/风水大师 请根据下面的家庭仪式草稿，核对流程是否适合当前装修阶段，结合我写明的当地习惯给出建议。不要推断未说明的地方风俗，尚未安排的事项请先征求意见。\n\n'+content());setNotice('已带到对话草稿，请核对后发送。')})}>请专家细化仪式</button></div>
      {error&&<p className="fs-error" role="alert">{error}</p>}{notice&&<p className="fs-note" role="status">{notice}</p>}
    </fieldset></div></>
}
