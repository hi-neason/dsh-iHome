import { birthChart, chinaDate, type BirthChart } from './fengshui-dates.ts'

export const elements = ['木','火','土','金','水'] as const
export type Element = typeof elements[number]
export const headwallDirections = ['北','东北','东','东南','南','西南','西','西北'] as const
export const livingNeeds = {
  quiet:'睡眠浅，希望安静', access:'夜间起身，靠近卫浴', study:'在家学习或办公', storage:'衣物较多，需要收纳',
} as const
export type LivingNeed = keyof typeof livingNeeds
export interface FengPerson {
  id:string, name:string, archiveId?:string, needs:LivingNeed[], note:string,
  birth?:{date:string,time?:string}, element?:Element, roomId?:string
}
export interface FengRoom {
  id:string, name:string, quiet:boolean, nearBathroom:boolean, daylight:boolean, storage:boolean, solidHeadwall:boolean, headwallDirection?:typeof headwallDirections[number],
}
export interface FengFamilyData { people:FengPerson[], rooms:FengRoom[] }
export const emptyFamily = (): FengFamilyData => ({people:[],rooms:[]})
const text = (v:unknown,max:number,required=false) => {
  if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new Error('家庭信息格式有误，请检查称呼、日期和备注。')
  return v.trim()
}
export function validateFamily(raw:unknown):FengFamilyData {
  if(!raw||typeof raw!=='object')throw new Error('家庭信息无效。')
  const value=raw as FengFamilyData
  if(!Array.isArray(value.people)||!Array.isArray(value.rooms)||value.people.length>20||value.rooms.length>30)throw new Error('最多填写 20 位家人和 30 个房间。')
  const rooms=value.rooms.map(r=>{
    if(!r||typeof r!=='object'||!['quiet','nearBathroom','daylight','storage','solidHeadwall'].every(k=>typeof r[k as keyof FengRoom]==='boolean'))throw new Error('房间条件无效。')
    if(r.headwallDirection!==undefined&&!headwallDirections.includes(r.headwallDirection))throw new Error('床头朝向无效。')
    return {id:text(r.id,200,true),name:text(r.name,80,true),...(r.headwallDirection&&{headwallDirection:r.headwallDirection}),quiet:r.quiet,nearBathroom:r.nearBathroom,daylight:r.daylight,storage:r.storage,solidHeadwall:r.solidHeadwall}
  })
  const people=value.people.map(p=>{
    if(!p||typeof p!=='object'||!Array.isArray(p.needs)||p.needs.some(n=>!Object.hasOwn(livingNeeds,n)))throw new Error('家人的居住需求无效。')
    if(p.birth){birthChart(p.birth);if(p.birth.date>chinaDate())throw new Error('出生日期不能晚于今天。')}
    if(p.element!==undefined&&!elements.includes(p.element))throw new Error('请选择有效的五行配色。')
    if(p.roomId!==undefined&&!rooms.some(r=>r.id===p.roomId))throw new Error('所选房间已不存在，请重新选择。')
    return {id:text(p.id,200,true),name:text(p.name,80,true),needs:[...new Set(p.needs)],note:text(p.note,800),
      ...(p.archiveId&&{archiveId:text(p.archiveId,200,true)}),...(p.birth&&{birth:{date:p.birth.date,...(p.birth.time&&{time:p.birth.time})}}),
      ...(p.element&&{element:p.element}),...(p.roomId&&{roomId:p.roomId})}
  })
  if(new Set(people.map(p=>p.id)).size!==people.length||new Set(rooms.map(r=>r.id)).size!==rooms.length)throw new Error('家人或房间编号重复。')
  return {people,rooms}
}
const stemElements:Record<string,Element>={甲:'木',乙:'木',丙:'火',丁:'火',戊:'土',己:'土',庚:'金',辛:'金',壬:'水',癸:'水'}
const branchElements:Record<string,Element>={子:'水',丑:'土',寅:'木',卯:'木',辰:'土',巳:'火',午:'火',未:'土',申:'金',酉:'金',戌:'土',亥:'水'}
export function chartElements(chart:BirthChart) {
  const counts=Object.fromEntries(elements.map(e=>[e,0])) as Record<Element,number>
  for(const pillar of [chart.year,chart.month,chart.day,chart.hour]) {
    if(!pillar||pillar==='待确认')continue
    if(stemElements[pillar[0]])counts[stemElements[pillar[0]]]++
    if(branchElements[pillar[1]])counts[branchElements[pillar[1]]]++
  }
  return {counts,dayElement:stemElements[chart.day[0]],known:Object.values(counts).reduce((a,b)=>a+b,0),
    note:'只统计可确认四柱的天干与地支本气，未计算藏干、旺衰或喜用神。数量为零不等于需要补充该元素。'}
}
export const elementPalettes:Record<Element,{colors:string[],names:string,materials:string,application:string}>={
  木:{colors:['#677965','#c4b6a0','#e7e3d6'],names:'苔绿 · 浅木 · 米白',materials:'木纹、棉麻、藤编',application:'用木纹柜体与一件低饱和绿色织物形成层次，保持日常维护方便。'},
  火:{colors:['#a15b46','#bf9b76','#eee0ce'],names:'陶红 · 暖棕 · 奶油',materials:'陶器、暖色织物、柔和灯光',application:'把陶红用在靠垫或小幅挂画，卧室大面墙保持柔和，灯光避免照眼。'},
  土:{colors:['#aa9375','#c5b29a','#eee7d6'],names:'砂岩 · 亚麻 · 象牙',materials:'哑光砖、陶土色、肌理织物',application:'先用浅砂色墙面统一基调，以可清洁的织物补充触感。'},
  金:{colors:['#c4c4b8','#9c957f','#f3eee3'],names:'暖灰 · 香槟 · 暖白',materials:'少量金属、浅色石纹、玻璃',application:'金属用作把手或灯具细节，先核对反光、尖角和防夹手条件。'},
  水:{colors:['#49646c','#849592','#e4e5dd'],names:'灰蓝 · 青灰 · 雾白',materials:'蓝灰织物、平滑饰面',application:'用灰蓝作为局部点缀即可，不需要为五行购买鱼缸或水景。'},
}
export function roomRecommendations(person:FengPerson,rooms:FengRoom[]) {
  const mapping:Record<LivingNeed,keyof FengRoom>={quiet:'quiet',access:'nearBathroom',study:'daylight',storage:'storage'}
  const labels:Record<LivingNeed,string>={quiet:'已确认较安静，符合睡眠需求',access:'已确认靠近卫浴，便于夜间通行',study:'已确认白天光线充足，适合核对书桌位置',storage:'已确认有足够收纳，便于日常整理'}
  return rooms.map(room=>{
    const matched=person.needs.filter(n=>room[mapping[n]]===true)
    return {room,score:matched.length,reasons:matched.map(n=>labels[n]),unconfirmed:person.needs.filter(n=>!matched.includes(n)).map(n=>livingNeeds[n])}
  }).sort((a,b)=>b.score-a.score||a.room.name.localeCompare(b.room.name,'zh-CN'))
}
export function familyAdvice(person:FengPerson,rooms:FengRoom[]) {
  const chart=person.birth?birthChart(person.birth):undefined
  const stats=chart&&chartElements(chart)
  const element=person.element??stats?.dayElement
  const ranked=roomRecommendations(person,rooms)
  const chosen=rooms.find(r=>r.id===person.roomId)
  const best=chosen?ranked.find(r=>r.room.id===chosen.id):ranked.find(r=>r.score>0)
  return {chart,stats,element,palette:element&&elementPalettes[element],ranked,best,
    basis:person.element?'按本人选择的五行配色偏好':stats?'按日干五行提供配色灵感，未推断喜用神':'可先选择喜欢的配色，无需填写生辰',
    bed:best?.room.solidHeadwall?(best.room.headwallDirection?'优先比较床头朝'+best.room.headwallDirection+'的摆法，依据是你确认该方向有完整实墙。':'已确认有完整床头实墙，可以先围绕这面墙试摆。')+'还需核对门扇、窗、镜面、柜门和床边通道。':'尚未确认可用的床头实墙。先标记完整墙面及门窗位置，再比较床头朝向。',
    practical:[person.needs.includes('quiet')&&'睡眠区先远离可听见的设备和夜间活动区，现场试听后再定床位。',
      person.needs.includes('access')&&'优先核实从床到卫浴的无障碍路线、夜灯和地面防滑，靠近卫浴也要确认管道噪声。',
      person.needs.includes('study')&&'书桌先争取侧向自然光，核对屏幕反光和坐姿，再讨论文昌位。',
      person.needs.includes('storage')&&'试摆床时同时打开衣柜门和抽屉，确保收纳不会侵占通行。'].filter((s):s is string=>!!s)}
}
export function familyConsultation(data:FengFamilyData,kind:'rooms'|'bed'|'colors'|'harmony',source?:string) {
  const validated=validateFamily(data)
  if(!validated.people.length)throw new Error('请先添加至少一位家人。')
  const task={rooms:'比较房间分配，列出每位家人的首选、备选及需要现场确认的条件。',bed:'结合已确认的房间条件推荐床头位置与朝向，说明门窗、实墙、通行和镜面依据。',colors:'根据家人的实际配色偏好给出两套装修配色与材质组合，区分公共区和个人房间。',harmony:'协调家人的装修与民俗偏好，逐一列出底线、可协商项，给折中方案及可直接转述的话术。'}[kind]
  return ['/风水大师 '+task,source||'当前未附图，只依据下列自述，不套用其他住宅。',
    '已确认的房间条件\n'+(validated.rooms.map(r=>r.name+' '+[r.quiet&&'安静',r.nearBathroom&&'近卫浴',r.daylight&&'白天采光足',r.storage&&'收纳足',r.solidHeadwall&&('床头有完整实墙'+(r.headwallDirection?'，朝'+r.headwallDirection:''))].filter(Boolean).join('、')).join('\n')||'尚未录入'),
    '家人的居住需求与自主偏好\n'+validated.people.map((p,i)=>'成员'+(i+1)+'（'+p.name+'） '+p.needs.map(n=>livingNeeds[n]).join('、')+'；'+p.note+(p.element?'；本人选择'+p.element+'系配色':'')+(p.roomId?'；暂选'+validated.rooms.find(r=>r.id===p.roomId)?.name:'')).join('\n'),
    '以上为业主提供的待评资料。未附任何出生日期、时辰或八字，不能推测喜用神或吉凶。不要按五行数量判定缺什么就补什么。尊重家人自主选择，提出可逆调整。'].join('\n\n')
}
