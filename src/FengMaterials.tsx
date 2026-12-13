import { useRef, useState } from 'react'
import { BlobPicture, type Sheet } from './FengPlan'
import { planImage } from './fengshui-plan'
import { reviewLibrary, reviewRooms } from './fengshui-library'
import { materialTypes, quickIds, reviewRules, type MaterialKind } from './fengshui-review'
import { Mark } from './FengArtwork'

export function CheckPreview({ids = quickIds}:{ids?:string[]}) {
  return <details className="fs-check-preview">
    <summary>查看 {ids.length} 项检查清单</summary>
    <ol>{reviewRules(ids).map(c => <li key={c.id}>{c.title}<small> · {c.evidence}</small></li>)}</ol>
  </details>
}

function Kind({kind,index,change}:{kind:MaterialKind,index:number,change:(kind:MaterialKind)=>void}) {
  return <select aria-label={'图'+(index+1)+'资料类型'} value={kind} onChange={e=>change(e.target.value as MaterialKind)}>
    {materialTypes.map(k=><option key={k}>{k}</option>)}
  </select>
}

export function FengMaterials({sheet,onEdit,onLibrary,busy,setBusy}:{
  sheet:Sheet, onEdit:(next:Sheet)=>void, onLibrary:()=>void, busy:boolean, setBusy:(value:boolean)=>void
}) {
  const file = useRef<HTMLInputElement>(null)
  const [error,setError] = useState('')
  const extras = sheet.supplements ?? []
  const review = sheet.review ?? {ids:quickIds,kinds:['平面布置图' as const]}
  const ids = review.ids
  const quick = ids.join() === quickIds.join()
  const room = reviewRooms.find(name => reviewLibrary.filter(r=>r.room===name).map(r=>r.id).join() === ids.join())
  function changeKind(i:number,kind:MaterialKind) {
    onEdit({...sheet,review:{...review,kinds:review.kinds.map((v,n)=>n===i ? kind : v)}})
  }
  async function add(files: File[]) {
    if (!files.length || busy) return
    setError('')
    if (files.length+extras.length>7) {setError('主图和补充图合计最多 8 张。');return}
    setBusy(true)
    try {
      const images = []
      for (const image of files) images.push(await planImage(image))
      onEdit({...sheet,supplements:[...extras,...images],review:{...review,kinds:[...review.kinds,...images.map(()=>'现场照片' as const)]}})
    } catch(e) { setError(e instanceof Error ? e.message : '补充图片读取失败。') }
    finally {setBusy(false)}
  }
  return <fieldset className="fs-materials" disabled={busy}>
    <div className="fs-row"><b>图 1 · 主图</b><Kind kind={review.kinds[0]} index={0} change={k=>changeKind(0,k)}/></div>
    {extras.map((page,i)=><div className="fs-row" key={i}>
      <BlobPicture blob={page.blob} alt={'图'+(i+2)}/><span>图 {i+2}</span>
      <Kind kind={review.kinds[i+1]} index={i+1} change={k=>changeKind(i+1,k)}/>
      <button className="fs-link" onClick={()=>onEdit({...sheet,supplements:extras.filter((_,n)=>n!==i),review:{...review,kinds:review.kinds.filter((_,n)=>n!==i+1)}})}>移除</button>
    </div>)}
    <input type="file" ref={file} hidden multiple accept="image/png,image/jpeg,image/webp" onChange={e=>{
      void add(Array.from(e.currentTarget.files ?? [])); e.currentTarget.value=''
    }}/>
    {extras.length<7 && <button className="fs-add-material" onClick={()=>file.current?.click()}><Mark name="upload" size={17}/>{busy?'正在读取…':'补充现场照片或图纸'}<small>{extras.length+1} / 8</small></button>}
    {error && <p role="alert" className="fs-error">{error}</p>}
    <div className="fs-row"><b>检查范围</b><button className="fs-link" onClick={onLibrary}>按工序选查 <Mark name="next" size={14}/></button></div>
    <select aria-label="选择检查范围" value={quick?'quick':ids.length===100?'all':room||'custom'} onChange={e=>{
      const v=e.target.value
      onEdit({...sheet,review:{...review,ids:v==='quick'?quickIds:reviewLibrary.filter(r=>v==='all'||r.room===v).map(r=>r.id)}})
    }}>
      <option value="quick">常见 10 项 · 快检</option>
      <option value="all">全屋 100 项 · 详检</option>
      {!room && !quick && ids.length!==100 && <option value="custom">自选 {ids.length} 项</option>}
      {reviewRooms.map(name=><option value={name} key={name}>{name} · {reviewLibrary.filter(r=>r.room===name).length} 项</option>)}
    </select>
    <details open={review.kinds[0]==='现场照片' || undefined}><summary>补充问题和实测信息</summary>
      <textarea aria-label="补充问题和实测信息" rows={2} maxLength={600} placeholder="例如，图 2 是主卧，床头上方有梁，能保留现有床位吗？" value={review.question??''} onChange={e=>onEdit({...sheet,review:{...review,question:e.target.value}})}/>
    </details>
    <small>{ids.length>20?'详检用时和模型用量较多。':''}请核对图纸类型。只在主图上标点，资料不足的项目会列为待确认。</small>
  </fieldset>
}
