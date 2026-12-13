import { useState } from 'react'
import { BlobPicture, type Sheet } from './FengPlan'
import { Mark } from './FengArtwork'
import { compassDirections as directions, mountains, normalizeAngle, radialPoint, wenchangDirection, annualStars } from './fengshui-compass'
import { findingBounds, mapFindings } from './fengshui-overview'
import css from './fengshui-compass.css'
import { chinaDate } from './fengshui-dates'

export function FengCompass({sheet,onChange,onCheck,onPlan}:{sheet:Sheet,onChange:(sheet:Sheet)=>void,onCheck:()=>void,onPlan:()=>void}) {
  const [layer,setLayer]=useState<'八方'|'九宫'|'二十四山'>('八方')
  const [active,setActive]=useState(0)
  const [pick,setPick]=useState<'center'|'wealth'>()
  const [sitting,setSitting]=useState('')
  const [showWealth,setShowWealth]=useState(true)
  const [showAnnual,setShowAnnual]=useState(false)
  const [year,setYear]=useState(Number(chinaDate().slice(0,4)))
  const annual=annualStars(year)
  const north=sheet.north,center=sheet.center
  const calibrated=north!=null && !!center
  const width=1000,height=width*sheet.image.height/sheet.image.width
  const radius=Math.min(width,height)*.38
  const direction=directions[active]
  const wenchang=sitting===''?undefined:wenchangDirection(Number(sitting))
  const wealth=mapFindings(sheet.findings,findingBounds(sheet)).filter(f=>f.finding.topic==='wealth'&&f.anchor)
  const manual=sheet.pins.map((p,index)=>({...p,index})).filter(p=>p.label.startsWith('明财位候选'))
  function update(changes:Partial<Sheet>) {onChange({...sheet,...changes})}
  function select(x:number,y:number) {
    if(pick==='center') update({center:{x,y}})
    if(pick==='wealth' && sheet.pins.length<12) update({pins:[...sheet.pins,{x,y,label:'明财位候选 · 业主按入口斜对角取法标记，需核对客厅边界与通行'}]})
    setPick(undefined)
  }
  return <section className="fs-compass">
    <style>{css}</style>
    <header className="fc-title"><span>方位手册 · 01</span><h2>校准一张图，看懂八方</h2><p>共用当前户型、北向与图上标注。适用于平面图，透视照片请先换回户型图。</p></header>
    <div className="fc-layers" role="group" aria-label="选择罗盘图层">{(['八方','九宫','二十四山'] as const).map(l=><button key={l} aria-pressed={l===layer} onClick={()=>setLayer(l)}>{l}</button>)}</div>
    <div className={'fc-map'+(pick?' fc-picking':'')}>
      <BlobPicture blob={sheet.image.blob} alt={sheet.name}/>
      <svg viewBox={'0 0 '+width+' '+height} aria-label="住宅方位叠加图" className="fc-overlay">
        {calibrated && <g transform={'translate('+center.x*width+' '+center.y*height+')'}>
          <circle r={radius} className="fc-disc"/>
          {Array.from({length:72},(_,i)=>{const p=radialPoint(i*5+north,radius),q=radialPoint(i*5+north,radius-(i%3?8:16));return <line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className="fc-tick"/>})}
          {layer==='九宫' ? <g transform={'rotate('+north+')'}>
            <rect x={-radius*.64} y={-radius*.64} width={radius*1.28} height={radius*1.28} className="fc-grid"/>
            {[-1,1].map(i=><g key={i}><path d={'M'+i*radius*.64/3+' '+(-radius*.64)+'v'+radius*1.28} className="fc-grid"/><path d={'M'+(-radius*.64)+' '+i*radius*.64/3+'h'+radius*1.28} className="fc-grid"/></g>)}
            <text textAnchor="middle" className="fc-label" transform={'rotate('+(-north)+')'} dy=".35em">中宫</text>
          </g> : directions.map((d,i)=>{const p=radialPoint(north+i*45+22.5,radius*.9);return <line key={d.name} x2={p.x} y2={p.y} className="fc-spoke"/>})}
          {layer==='二十四山' && mountains.map((m,i)=>{const p=radialPoint(north+i*15,radius*.85);return <text key={m} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="fc-mountain">{m}</text>})}
          {directions.map((d,i)=>{const p=radialPoint(north+i*45,radius*(layer==='二十四山'?.58:.8));return <g key={d.name} className={i===active?'fc-selected':''}>
            {i===wenchang && <circle cx={p.x} cy={p.y} r={radius*.13} className="fc-wenchang"/>}
            <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="fc-label">{d.name} · {d.trigram}</text>
          </g>})}
          <path d={'M0 '+(-radius*.44)+'l-7 22h14Z'} transform={'rotate('+north+')'} className="fc-needle"/>
          {showAnnual && <g className="fc-stars">{annual.directions.map((star,i)=>{const p=radialPoint(north+i*45,radius*.36);return <g key={i}><circle cx={p.x} cy={p.y} r="16"/><text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central">{star}</text></g>})}<circle r="16"/><text textAnchor="middle" dominantBaseline="central">{annual.center}</text></g>}
          {!showAnnual&&<circle r="5" className="fc-center"/>}
        </g>}
      </svg>
      {showWealth && wealth.map(f=><span key={f.finding.id} className="fc-wealth" title={f.finding.title+' · '+f.finding.observation} style={{left:f.anchor!.x*100+'%',top:f.anchor!.y*100+'%'}}>财?</span>)}
      {showWealth && manual.map(p=><span key={p.index} className="fc-wealth" title={p.label} style={{left:p.x*100+'%',top:p.y*100+'%'}}>财?</span>)}
      {pick && <button className="fc-pick" aria-label={pick==='center'?'点击户型图选择参照中心，键盘确认选择图片中心':'点击户型图标记财位候选，键盘确认选择图片中心'} onClick={e=>{const box=e.currentTarget.getBoundingClientRect();select(e.detail?Math.max(0,Math.min(1,(e.clientX-box.left)/box.width)):.5,e.detail?Math.max(0,Math.min(1,(e.clientY-box.top)/box.height)):.5)}}/>}
      {!calibrated&&!pick&&<div className="fc-unset">先确认北向与参照中心</div>}
    </div>
    <div className="fc-caption"><span>{sheet.name}</span><span>{calibrated?'北向 '+Math.round(north)+'°':'方位未校准'}</span></div>
    <div className="fc-calibrate">
      <div className="fs-row"><b>校准北向</b>{north!=null&&<button className="fs-link" onClick={()=>update({north:undefined})}>清除</button>}</div>
      <small>从图纸正上方顺时针旋转到北向。请以建筑图纸或现场测量为据。</small>
      <div className="fc-angle"><input aria-label="北向角度" type="range" min="0" max="359" value={north??0} onChange={e=>update({north:Number(e.target.value)})}/><input aria-label="北向角度数值" type="number" min="0" max="359" placeholder="未知" value={north??''} onChange={e=>update({north:e.target.value===''?undefined:normalizeAngle(Number(e.target.value))})}/><span>°</span></div>
      <div className="fc-buttons"><button className="fs-secondary" onClick={()=>update({north:0})}>确认上方为北</button><button className="fs-secondary" aria-pressed={pick==='center'} onClick={()=>setPick(pick==='center'?undefined:'center')}>{pick==='center'?'取消选点':center?'调整参照中心':'点选参照中心'}</button></div>
      <small>中心由你确认，不规则户型请先和设计师核对。九宫图为围绕参照点的方位示意，不判断缺角或空间面积。</small>
    </div>
    <div className="fc-directions" role="group" aria-label="查看方位解释">{directions.map((d,i)=><button key={d.name} aria-pressed={i===active} onClick={()=>setActive(i)}><span>{d.sign}</span><b>{d.name}</b><small>{d.trigram} · {d.element}</small></button>)}</div>
    <article className="fc-reading"><span className="fc-symbol">{direction.sign}</span><div><h3>{direction.name} · {direction.trigram}宫</h3><p>{direction.advice}</p><small>后天八卦的方位与五行对应，仅作传统文化参考。</small></div></article>
    <details className="fc-detail"><summary>叠加流年飞星</summary>
      <label className="fc-toggle"><input type="checkbox" checked={showAnnual} onChange={e=>setShowAnnual(e.target.checked)}/>显示流年飞星</label>
      <label>查看年份<select value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:198},(_,i)=>1901+i).map(y=><option key={y} value={y}>{y} 年</option>)}</select></label>
      <p>{year} 年立春后至 {year+1} 年立春前，中宫为 {annual.center}。年星按洛书顺飞，圈内数字为星号。</p>
      <small>以立春交节时刻换年，不按元旦或农历春节。查看立春前的日期请选上一年，交节当天须以精确节气时刻核对。此图仅显示所选年度的传统年星分布，未排房屋元运、山星与向星，不能据此判断个人运势或要求改动装修。</small>
      <div className="fc-star-table"><span>中宫 <b>{annual.center}</b></span>{directions.map((d,i)=><span key={d.name}>{d.name} <b>{annual.directions[i]}</b></span>)}</div>
      {!calibrated&&<small>校准北向与中心后可在图上叠加。年度表格仍可查阅。</small>}
    </details>
    <details className="fc-detail"><summary>寻找明财位候选</summary><p>常见取法以客厅入口斜对角为候选。先明确入口和客厅边界，再核对候选处是否临门、临窗或占用通道；多入口可能产生不同候选。</p><label className="fc-toggle"><input type="checkbox" checked={showWealth} onChange={e=>setShowWealth(e.target.checked)}/>显示财位候选</label>
      {!wealth.length&&!manual.length&&<small>当前图上尚无财位候选。可以交给风水大师看完整户型，或先标出你和家人讨论的位置。</small>}
      {wealth.map(f=><p key={f.finding.id}><b>{f.finding.title}</b> · {f.finding.observation}</p>)}
      <div className="fc-buttons"><button className="fs-secondary" onClick={onCheck}>让风水大师核对</button><button className="fs-secondary" disabled={sheet.pins.length>=12} onClick={()=>setPick(pick==='wealth'?undefined:'wealth')}>{pick==='wealth'?'取消标记':'标记候选位置'}</button></div>
      {manual.map(p=><div className="fs-row" key={p.index}><small>候选 {p.index+1} · 左 {Math.round(p.x*100)}%，上 {Math.round(p.y*100)}%</small><button className="fs-link" onClick={()=>update({pins:sheet.pins.filter((_,i)=>i!==p.index)})}>移除</button></div>)}
      <small>{sheet.pins.length>=12?'当前图纸已有 12 处标注，请先移除不需要的标注。':'财位候选会和其他图纸标注一起保留。'}候选不代表财运变化，不需要据此购买摆件。</small>
    </details>
    <details className="fc-detail"><summary>查看宅文昌位</summary><p>采用“宅文昌”传统取法，依据住宅坐向查表。坐向指坐山方向，不能直接用入户门方向代替。</p><label>已确认的坐山方向<select value={sitting} onChange={e=>setSitting(e.target.value)}><option value="">尚未确认</option>{directions.map((d,i)=><option key={d.name} value={i}>坐{d.name} · 向{directions[(i+4)%8].name}</option>)}</select></label>
      {wenchang!==undefined&&<p className="fc-result">此取法的文昌位在{directions[wenchang].name}方。{calibrated?'已在罗盘上圈出对应方位。':'校准图纸后可在罗盘上查看。'}</p>}
      <small>这是宅文昌取法，不包含个人文昌或流年飞星。书桌仍须满足照明、坐姿、安静和通行需要。</small>
    </details>
    <button className="fs-secondary" onClick={onPlan}><Mark name="layout"/>返回户型标注与测距</button>
  </section>
}
