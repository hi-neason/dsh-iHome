import { useEffect, useState } from 'react'
import { validateArchive } from './archive-model'
import { requestIHome } from './ihome-http'
import { emptyFamily, validateFamily, type FengFamilyData } from './fengshui-family'

const memory=new Map<string,FengFamilyData>()
const listeners=new Set<()=>void>()
const storageKey=(id:string)=>'ihome.fengshui.family.v1.'+encodeURIComponent(id)
const notify=()=>listeners.forEach(listener=>listener())
function read(id?:string):FengFamilyData {
  if(!id)return emptyFamily()
  const existing=memory.get(id)
  if(existing)return existing
  try {
    const saved=localStorage.getItem(storageKey(id))
    if(saved){const data=validateFamily(JSON.parse(saved));memory.set(id,data);return data}
  } catch { /* Invalid or unavailable local storage does not block a temporary form. */ }
  const data=emptyFamily();memory.set(id,data);return data
}
export function useFengFamily(sessionId?:string) {
  const [data,setData]=useState(()=>read(sessionId))
  const [saved,setSaved]=useState(false)
  useEffect(()=>{
    const update=()=>{setData(read(sessionId));try{setSaved(!!sessionId&&!!localStorage.getItem(storageKey(sessionId)))}catch{setSaved(false)}}
    update();listeners.add(update)
    return ()=>{listeners.delete(update)}
  },[sessionId])
  function change(next:FengFamilyData) {
    setData(next)
    if(sessionId){memory.set(sessionId,next);notify()}
  }
  function persist() {
    if(!sessionId)throw new Error('请在 iHome 会话中保存家人信息。')
    const valid=validateFamily(data)
    localStorage.setItem(storageKey(sessionId),JSON.stringify(valid))
    memory.set(sessionId,valid);setSaved(true);notify()
  }
  function forget() {
    if(sessionId){localStorage.removeItem(storageKey(sessionId));memory.set(sessionId,emptyFamily())}
    setSaved(false);setData(emptyFamily());notify()
  }
  return {data,change,persist,forget,saved}
}
export async function importFengFamily(current:FengFamilyData):Promise<FengFamilyData> {
  const archive=validateArchive(await (await requestIHome('archive')).json())
  const people=[...current.people]
  for(const member of archive.members) {
    if(people.some(p=>p.archiveId===member.id))continue
    people.push({id:crypto.randomUUID(),archiveId:member.id,name:member.name,needs:[],note:(member.needsText??'').slice(0,800)})
  }
  const rooms=[...current.rooms]
  for(const room of archive.rooms.filter(r=>r.houseId===archive.houses[0]?.id)) {
    if(rooms.some(r=>r.id==='archive-'+room.id))continue
    rooms.push({id:'archive-'+room.id,name:room.name,quiet:false,nearBathroom:false,daylight:false,storage:false,solidHeadwall:false})
  }
  return validateFamily({people,rooms})
}
