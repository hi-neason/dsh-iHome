import { renovationActivities, type RenovationActivity } from './fengshui-dates.ts'
import { taskDate } from './task-model.ts'
export const ritualStyles = [{id:'simple',label:'极简版',note:'用简洁流程开始新生活'}, {id:'traditional',label:'传统版',note:'保留祝愿与分享的仪式感'}, {id:'family',label:'尊重长辈版',note:'先问讲究，再约定共同方案'}] as const
export type RitualStyle = typeof ritualStyles[number]['id']
export interface RitualItem {id:string,name:string,quantity:number,unitPrice:string,selected:boolean}
export interface RitualStep {id:string,title:string,detail:string,minutes:number}
export function ritualPlan(activityId:RenovationActivity,style:RitualStyle) {
  const activity=renovationActivities.find(a=>a.id===activityId)
  if(!activity||!ritualStyles.some(s=>s.id===style))throw new Error('请选择事项和仪式风格。')
  const home=['move','fire','banquet'].includes(activityId)
  const steps:RitualStep[]=[
    {id:'confirm',title:'先落实当天条件',detail:activity.preparation,minutes:10},
    ...(style==='family'?[{id:'agree',title:'请长辈说说想保留的讲究',detail:'提前问清在意的时间、寓意和参与方式，共同确认哪些步骤可以省略。',minutes:10}]:[]),
    {id:'gather',title:home?'家人到齐，互道祝福':'人员到场，核对图纸',detail:home?'确认搬运与参观不会挡住通道，家人到齐后说一句祝福。':'确认业主、设计师或施工负责人理解同一版本和当天安排，再表达开工祝愿。',minutes:5},
    ...(style!=='simple'?[{id:'wish',title:'留一张合照，写一句心愿',detail:'用纸卡写下对新家的期待。合照、果盘或一杯茶都可表达祝愿，物品按家庭习惯自选。',minutes:5}]:[]),
    {id:'begin',title:activityId==='start'||activityId==='demolition'?'由施工负责人宣布正式开始':home?'完成一件安家的小事':'按安装计划开始工作',
      detail:activityId==='start'||activityId==='demolition'?'第一锤如需留影，仅由现场负责人选择已确认可施工的非结构位置并安排专业人员操作。也可用签字交底代替。':activityId==='fire'?'按设备正常操作要求做一顿家常饭，无需长时间空烧。':home?'整理一处餐桌或收纳区，分享一顿简单的饭，保持邻里安静。':'按验收规范检查安装与调试，仪式结束后给工作人员留出空间。',minutes:10},
    {id:'record',title:'记录安排，收拾现场',detail:home?'收好钥匙和入住资料，整理包装，拍照留念。':'拍照记录起始状态与交底内容，约好下一次验收，收好资料与物品。',minutes:5},
  ]
  const items:RitualItem[]=[{id:'water',name:'饮用水或茶',quantity:1,unitPrice:'',selected:true},
    {id:'records',name:home?'入住清单和钥匙袋':'图纸、记录表和签字笔',quantity:1,unitPrice:'',selected:true},
    ...(style!=='simple'?[{id:'fruit',name:'家人喜欢的水果（可选）',quantity:1,unitPrice:'',selected:false},{id:'card',name:'祝愿卡或合照用品（可选）',quantity:1,unitPrice:'',selected:false}]:[])]
  return {activity,style,steps,items,blessing:home?'愿新家常有灯火、饭香与笑声，往后的日子平安舒心。':'愿沟通顺畅、施工平安，一起把家装成喜欢的样子。',
    note:'各地、各家习俗不同，以上为可删减的流程模板。无需燃放、明火供奉或额外购买所谓化解物。'}
}
export function ritualBudget(items:RitualItem[]) {
  let total=0,unpriced=0
  for(const item of items.filter(i=>i.selected)) {
    if(typeof item.name!=='string'||!item.name.trim()||item.name.length>80)throw new Error('请填写 80 字以内的物品名称。')
    if(!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>1000)throw new Error('物品数量需为 1 至 1000 的整数。')
    if(item.unitPrice===''){unpriced++;continue}
    if(!/^\d{1,6}(\.\d{1,2})?$/.test(item.unitPrice))throw new Error('单价请填写最多两位小数的非负金额。')
    total+=Math.round(Number(item.unitPrice)*100)*item.quantity
  }
  return {total:total/100,unpriced}
}
export function ritualText(activity:RenovationActivity,style:RitualStyle,date:string,items:RitualItem[],custom:string,completed:string[]=[],omitted:string[]=[]) {
  if(!taskDate(date))throw new Error('请选择仪式日期。')
  const plan=ritualPlan(activity,style),budget=ritualBudget(items)
  if(custom.length>2000)throw new Error('当地习俗备注最多 2000 字。')
  return [plan.activity.label+' · '+ritualStyles.find(s=>s.id===style)!.label,date,
    ...plan.steps.filter(s=>!omitted.includes(s.id)).map((s,i)=>`${completed.includes(s.id)?'☑':'☐'} ${i+1}. ${s.title}（约 ${s.minutes} 分钟）\n${s.detail}`),
    '准备物品\n'+items.filter(i=>i.selected).map(i=>i.name+' × '+i.quantity+(i.unitPrice!==''?'，自填单价 ¥'+i.unitPrice:'，价格待填')).join('\n'),
    '已填写预算合计 ¥'+budget.total.toFixed(2)+(budget.unpriced?'，另有 '+budget.unpriced+' 项未计价':''),
    '可用祝福语\n'+plan.blessing,custom&&'家里或当地习俗\n'+custom,plan.note].filter(Boolean).join('\n\n')
}
const escapeIcs=(value:string)=>value.replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;').replaceAll('\r','')
function foldLine(value:string) {
  const lines:string[]=[];let current='',bytes=0
  for(const char of value){const n=new TextEncoder().encode(char).length;if(bytes+n>73){lines.push(current);current=' ';bytes=1}current+=char;bytes+=n}
  lines.push(current);return lines.join('\r\n')
}
export function renovationCalendarEntry(date:string,title:string,description:string) {
  if(!taskDate(date))throw new Error('请选择安排日期。')
  const next=new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10).replaceAll('-','')
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//iHome//Renovation//ZH','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@ihome.local','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',
    'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'DTEND;VALUE=DATE:'+next,
    'SUMMARY:'+escapeIcs(title),'DESCRIPTION:'+escapeIcs(description),'STATUS:TENTATIVE','END:VEVENT','END:VCALENDAR',''].map(foldLine).join('\r\n')
}
