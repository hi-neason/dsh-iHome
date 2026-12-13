import { useState } from 'react'
import { Mark } from './FengArtwork'
import { BlobPicture, type Sheet } from './FengPlan'
import { evidenceText } from './fengshui-assessment'
import { uploadFengImage } from './fengshui-client'
import { chinaDate } from './fengshui-dates'
import { elements, headwallDirections, livingNeeds, familyAdvice, familyConsultation, type FengPerson, type FengRoom } from './fengshui-family'
import { importFengFamily, useFengFamily } from './fengshui-family-client'
import css from './fengshui-family.css'

export function FengFamily({onBack,onDraft,onDates,sheet,sessionId}:{
  onBack:()=>void,onDraft:(text:string)=>Promise<void>,onDates:()=>void,sheet?:Sheet,sessionId?:string
}) {
  const family=useFengFamily(sessionId)
  const {people,rooms}=family.data
  const [active,setActive]=useState<string>()
  const person=people.find(p=>p.id===active)??people[0]
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  const [confirmClear,setConfirmClear]=useState(false)
  let advice:ReturnType<typeof familyAdvice>|undefined, birthError=''
  try {if(person)advice=familyAdvice(person,rooms)}catch(e){birthError=e instanceof Error?e.message:'请核对生辰。'}
  function changePerson(patch:Partial<FengPerson>){if(!person)return;family.change({...family.data,people:people.map(p=>p.id===person.id?{...p,...patch}:p)});setNotice('')}
  function changeRoom(id:string,patch:Partial<FengRoom>){family.change({...family.data,rooms:rooms.map(r=>r.id===id?{...r,...patch}:r)});setNotice('')}
  async function act(action:()=>Promise<void>|void){setError('');setNotice('');setBusy(true);try{await action()}catch(e){setError(e instanceof Error?e.message:'未能完成，请重试。')}finally{setBusy(false)}}
  async function consult(kind:Parameters<typeof familyConsultation>[1]) {
    let source:string|undefined
    // Validate the family before writing an attachment or modifying the composer.
    familyConsultation(family.data,kind)
    if(sheet){
      const imageId=await uploadFengImage(new File([sheet.image.blob],'家庭布局.'+sheet.image.blob.type.split('/')[1],{type:sheet.image.blob.type}))
      source=evidenceText({...sheet,imageId})+'\n请用 ihome_read_fengshui_image 读取这张图。'
    }
    await onDraft(familyConsultation(family.data,kind,source))
    setNotice('已带到对话草稿，请核对后发送。未附出生日期、时辰或八字。')
  }
  return <><style>{css}</style>
    <div className="fs-nav"><button disabled={busy} onClick={onBack}><Mark name="back"/>风水大师</button><b>看家庭命理</b><button disabled={busy} onClick={onDates}>挑装修吉日</button></div>
    <div className="fs-body fs-family"><fieldset disabled={busy}>
      <header className="fs-family-heading"><span>一家人的居住偏好</span><h2>安放日常，也照顾讲究</h2><p>从真实生活习惯安排房间，用传统五行寻找配色灵感。</p><i aria-hidden="true">家</i></header>
      <div className="fs-family-toolbar"><button className="fs-secondary" onClick={()=>void act(async()=>{family.change(await importFengFamily(family.data));setNotice('已读取家庭档案中的称呼、居住需求和房间。请补充确认房间条件。')})}>从家庭档案读取</button>
        <button className="fs-link" disabled={people.length>=20} onClick={()=>{const id=crypto.randomUUID();family.change({...family.data,people:[...people,{id,name:'家人'+(people.length+1),needs:[],note:''}]});setActive(id)}}>＋ 添加家人</button></div>
      {!people.length&&<div className="fs-empty">添加家人后，可查看房间建议、床位条件与五行配色。生辰可留空。</div>}
      {!!people.length&&<><div className="fs-family-tabs" role="group" aria-label="选择家人">{people.map(p=><button key={p.id} aria-pressed={p.id===person?.id} onClick={()=>{setActive(p.id);setError('')}}>{p.name||'未命名'}</button>)}</div>
      {person&&<section className="fs-family-person">
        <div className="fs-row"><label>家人称呼<input maxLength={80} value={person.name} onChange={e=>changePerson({name:e.target.value})}/></label><button className="fs-link" onClick={()=>{family.change({...family.data,people:people.filter(p=>p.id!==person.id)});setActive(undefined)}}>移除</button></div>
        <div className="fs-family-needs">{Object.entries(livingNeeds).map(([key,label])=><label key={key}><input type="checkbox" checked={person.needs.includes(key as keyof typeof livingNeeds)} onChange={e=>changePerson({needs:e.target.checked?[...person.needs,key as keyof typeof livingNeeds]:person.needs.filter(n=>n!==key)})}/>{label}</label>)}</div>
        <label>偏好和希望保留的条件<textarea rows={2} maxLength={800} value={person.note} placeholder="例如，长辈希望床头靠墙；想保留原来的木床" onChange={e=>changePerson({note:e.target.value})}/></label>
        <details className="fs-family-birth"><summary>排生辰八字 <small>选填 · 本机计算</small></summary>
          <div className="fs-date-fields"><label>公历生日<input type="date" min="1901-01-01" max={chinaDate()} value={person.birth?.date??''} onChange={e=>changePerson({birth:e.target.value?{date:e.target.value,time:person.birth?.time}:undefined})}/></label><label>北京时间 <small>未知留空</small><input type="time" disabled={!person.birth?.date} value={person.birth?.time??''} onChange={e=>person.birth&&changePerson({birth:{...person.birth,time:e.target.value}})}/></label></div>
          {birthError&&<p role="alert" className="fs-error">{birthError}</p>}
          {advice?.chart&&<><div className="fs-pillars">{['年','月','日','时'].map((name,i)=><div key={name}><small>{name}柱</small><b>{[advice!.chart!.year,advice!.chart!.month,advice!.chart!.day,advice!.chart!.hour??'未知'][i]}</b></div>)}</div>
          <div className="fs-elements">{elements.map(e=><div key={e}><span>{e}</span><meter min={0} max={8} value={advice!.stats!.counts[e]} aria-label={e+'的本气数量'}/><b>{advice!.stats!.counts[e]}</b></div>)}</div>
          <small>{advice.stats?.note}</small><details><summary>查看排盘依据</summary>{advice.chart.notes.map(n=><p key={n}>{n}</p>)}</details></>}
          <small>生辰默认暂存于当前应用内存。离开本功能后可用于同一会话择日，重启后清除。点击下方“保存到本机”才会持久保存。</small>
        </details>
      </section>}</>}
      <details className="fs-family-rooms" open={!rooms.length}><summary>确认房间条件 <small>{rooms.length?rooms.length+' 个房间':'先录入，再推荐'}</small></summary>
        <p>仅勾选已经现场确认的条件。未勾选表示资料不足。</p>
        {rooms.map(room=><section key={room.id}>
          <div className="fs-row"><input aria-label="房间名称" maxLength={80} value={room.name} onChange={e=>changeRoom(room.id,{name:e.target.value})}/><button className="fs-link" onClick={()=>family.change({people:people.map(p=>p.roomId===room.id?{...p,roomId:undefined}:p),rooms:rooms.filter(r=>r.id!==room.id)})}>移除</button></div>
          <div className="fs-family-needs">{([['quiet','较安静'],['nearBathroom','靠近卫浴'],['daylight','白天采光足'],['storage','收纳足'],['solidHeadwall','床头有完整实墙']] as const).map(([key,label])=><label key={key}><input type="checkbox" checked={room[key]} onChange={e=>changeRoom(room.id,{[key]:e.target.checked})}/>{label}</label>)}</div>
          {room.solidHeadwall&&<label>该实墙可放床头的朝向 <small>以校准北向或现场测量为准</small><select value={room.headwallDirection??''} onChange={e=>changeRoom(room.id,{headwallDirection:(e.target.value||undefined) as FengRoom['headwallDirection']})}><option value="">尚未确认方位</option>{headwallDirections.map(d=><option key={d} value={d}>{d}</option>)}</select></label>}
        </section>)}
        <button className="fs-link" disabled={rooms.length>=30} onClick={()=>family.change({...family.data,rooms:[...rooms,{id:crypto.randomUUID(),name:'房间'+(rooms.length+1),quiet:false,nearBathroom:false,daylight:false,storage:false,solidHeadwall:false}]})}>＋ 添加房间</button>
      </details>
      {person&&advice&&<>
        <section className="fs-family-advice"><div className="fs-row"><h2>给{person.name}的布置建议</h2><Mark name="family" size={24}/></div>
          <h3>选房间</h3><label>暂选房间<select value={person.roomId??''} onChange={e=>changePerson({roomId:e.target.value||undefined})}><option value="">按已确认需求比较</option>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
          {advice.best?<p><b>{person.roomId?'暂选':'优先比较'} {advice.best.room.name}</b> · {advice.best.reasons.join('。')||'已按你的选择展示，尚需确认需求是否满足。'}{advice.best.unconfirmed.length>0&&'；仍需确认'+advice.best.unconfirmed.join('、')}。</p>:<p>补充居住需求并确认房间条件后，才能比较合适的房间。</p>}
          {advice.ranked.length>1&&<div className="fs-family-rank">{advice.ranked.map(r=><span key={r.room.id}>{r.room.name}<b>{r.score} 项需求已确认</b></span>)}</div>}
          <h3>摆床和书桌</h3><p>{advice.bed}</p>{advice.practical.map(p=><p key={p}>{p}</p>)}
          <small>{sheet?.north===undefined?'当前户型尚未校准北向，暂不指定东南西北朝向。':'当前北向已标注，从图上方顺时针 '+sheet.north+'°。具体床头朝向仍需结合可用墙面确认。'}</small>
          <h3>选颜色和材质</h3><label>五行配色偏好<select value={person.element??''} onChange={e=>changePerson({element:(e.target.value||undefined) as FengPerson['element']})}><option value="">{advice.stats?'参考日干五行':'暂不选择'}</option>{elements.map(e=><option value={e} key={e}>{e}系配色</option>)}</select></label>
          {advice.palette?<><div className="fs-family-palette" aria-label={advice.palette.names}>{advice.palette.colors.map(color=><span key={color} style={{background:color}}/>)}</div><b>{advice.palette.names}</b><p>{advice.palette.materials}。{advice.palette.application}</p></>:<p>先选喜欢的色系，也可保留家里的原有风格。</p>}
          <small>{advice.basis}。色彩与材质以光照、维护和审美为准。</small>
        </section>
        <section className="fs-family-harmony"><h2>把一家人的想法放在一起</h2>{people.map(p=><p key={p.id}><b>{p.name}</b> · {p.needs.map(n=>livingNeeds[n]).join('、')||'尚未勾选居住需求'}{p.element&&' · '+p.element+'系配色'}{p.note&&' · '+p.note}</p>)}
          {people.some(p=>p.roomId&&people.filter(o=>o.roomId===p.roomId).length>1)&&<p className="fs-note">有家人暂选了同一个房间，请确认是否同住，再安排睡眠与储物空间。</p>}
          <ol><li>先满足通行、睡眠与日常照护，再协商传统讲究。</li><li>公共空间保留共同接受的中性色，各自房间用可更换的软装表达偏好。</li><li>有争议的屏风、镜面或床位先试摆，约定体验后再决定。</li></ol>
        </section>
        {sheet&&<details><summary>已共享当前户型 · {sheet.name}</summary><BlobPicture blob={sheet.image.blob} alt={sheet.name}/></details>}
        <div className="fs-family-consult">{([['rooms','请专家细化分房'],['bed','请专家细化床位'],['colors','请专家搭配颜色'],['harmony','请专家协调偏好']] as const).map(([kind,title])=><button className="fs-secondary" key={kind} disabled={busy||!!birthError} onClick={()=>void act(()=>consult(kind))}>{title}<Mark name="next" size={14}/></button>)}</div>
        <small>点击后将当前图纸和居住需求放入对话草稿，确认发送后由风水大师处理。生辰和八字留在本机。</small>
      </>}
      <div className="fs-family-save"><div><b>{family.saved?'已有本机保存版本':'当前为临时资料'}</b><small>修改后请重新保存。本机保存含生辰，不加密、不上传模型，与当前会话关联。</small></div><button className="fs-secondary" disabled={!sessionId} onClick={()=>void act(()=>{family.persist();setNotice('已保存到本机，可在同一会话的择日功能中选用。')})}>保存到本机</button></div>
      {(!!people.length||family.saved)&&<button className="fs-link" onClick={()=>setConfirmClear(!confirmClear)}>{confirmClear?'取消清除':'清除本机家庭命理资料'}</button>}
      {confirmClear&&<div className="fs-note">将清除本模块的临时资料和本机保存版本。家庭档案原件仍保留。<button className="fs-link" onClick={()=>void act(()=>{family.forget();setConfirmClear(false);setNotice('本模块的家庭命理资料已清除。')})}>确认清除</button></div>}
      {error&&<p className="fs-error" role="alert">{error}</p>}{notice&&<p className="fs-note" role="status">{notice}</p>}
    </fieldset></div>
  </>
}
