import { reviewLibrary } from './fengshui-library.ts'
import { taskDate, type OwnerTask } from './task-model.ts'

export const remedyStates = ['待处理','准备调整','已调整待复检','暂缓'] as const
export const remedyPriorities = ['近期处理','施工前确认','入住前确认'] as const
export interface RemedyPosition {x:number,y:number,angle:number}
export interface RemedyProgress {
  state:typeof remedyStates[number]
  priority:typeof remedyPriorities[number]
  option?:string
  position?:RemedyPosition
  taskId?:string
}
export interface RemedyOption {id:string,title:string,action:string,cost:string,impact:string,tradeoff:string}
export interface RemedyRow {id:string,title:string,status:string,observation:string,advice:string}
export const emptyRemedy = ():RemedyProgress=>({state:'待处理',priority:'施工前确认'})

export function remedyOptions(row:RemedyRow):RemedyOption[] {
  const rule=reviewLibrary.find(r=>r.id===row.id)
  if(!rule)throw new Error('检查项不存在。')
  if(row.status==='unknown') return [
    {id:'evidence',title:'先补齐核实材料',action:'补充'+rule.evidence+'，重点核对“'+row.observation+'”。',cost:'通常无需改造费用，可能需要现场测量',impact:'补证前保留现有设计',tradeoff:'需等待现场或图纸资料，暂不能判定已解决'},
    {id:'professional',title:'交给设计师现场核验',action:'带上现有图纸与本项观察，请设计师确认。'+rule.advice,cost:'按复尺与咨询服务询价',impact:'先确定能否调整，再安排施工',tradeoff:'可能影响交底时间，涉及专项工程需对应专业人员确认'},
  ]
  if(row.status==='keep')return [{id:'retain',title:'保留当前布置',action:'按本次图纸保留，施工与采购时核对尺寸及版本。'+row.advice,cost:'无新增改造预算',impact:'保留当前方案与使用条件',tradeoff:'图纸或现场有变化时仍需复检'}]
  let trial='用纸胶带在现场标出拟调整范围，试走通道和日常动作',alter='让设计师根据实际尺寸调整局部布置',impact='尽量保留现有家具与装修',tradeoff='试摆可撤回，最终效果需要现场核对'
  if(/mirror|reflect|glare/.test(row.id)){trial='从床、门口或常用座位观察反射，先转动镜面、调整屏幕或临时遮挡';alter='调整镜柜朝向、镜面尺寸或窗帘遮光方式';impact='改变反射与可见范围';tradeoff='可能减少镜面可用面积或采光，需要不同时间段核对'}
  else if(/entry|door|private|sightline|toilet/.test(row.id)){trial='保持门扇可用，先以门帘、家具微调或可移动半透遮挡验证视线';alter='按开门轨迹和通行尺寸调整玄关柜、隔断或门洞方案';impact='缓解直视私密区，保持通道';tradeoff='遮挡可能影响采光、清洁和搬运，移门需先核实墙体'}
  else if(/bed|sofa|desk|study/.test(row.id)){trial='按现有床、沙发或书桌的外轮廓试摆，核对背靠、开门及起身通道';alter='调整家具尺度、朝向、背景与插座配合';impact='改变休息、坐用和收纳关系';tradeoff='可能牺牲对称或部分收纳，插座和定制尺寸要同步确认'}
  else if(/kitchen|stove|water|socket|hood|fridge/.test(row.id)){trial='按设备说明标出开门、操作、检修和散热范围，先调整可移动收纳';alter='由设计师联合安装人员复核橱柜、设备和管线点位';impact='改善洗切炒与设备使用条件';tradeoff='管线变动影响费用和工期，燃气及电气须专业核验'}
  else if(/beam|lamp|light|ceiling/.test(row.id)){trial='补充仰视照片与高度，试调座位或灯光角度，避免头部净空冲突';alter='调整灯位、吊装高度或非结构装饰方案';impact='改变视觉压迫、眩光与净空';tradeoff='不得拆改结构梁，灯具安装和供电须专业人员确认'}
  else if(/plant|art|wealth|aquarium/.test(row.id)){trial='先用现有物品或纸样试摆，观察光照、通行与维护位置';alter='按实际尺寸选配轻量软装、挂画固定件或适宜植物';impact='改变装饰与维护方式';tradeoff='不需要购买开运物，鱼缸重量、用电及植物安全应另行核验'}
  else if(/route|gap|circulation|storage|cabinet|corner/.test(row.id)){trial='按人走动、开柜门及拉椅的状态试走，移走可移动障碍';alter='缩减或调整柜体、桌椅的尺寸和位置';impact='改善通道、收纳与碰撞关系';tradeoff='可能减少收纳和座位数，高柜固定仍需核验'}
  return [
    {id:'trial',title:'先做可撤回的调整',action:trial+'。'+rule.advice,cost:'低投入，优先使用已有物品',impact,tradeoff},
    {id:'local',title:'调整局部设计',action:alter+'。将“'+row.observation+'”作为设计约束。',cost:'需按实测尺寸、材质与人工询价',impact:'更新局部设计及相关采购清单',tradeoff:'需确认原材料能否复用，可能增加工期'},
    {id:'professional',title:'先现场复核再施工',action:'请相关专业人员核对'+rule.evidence+'。'+row.advice,cost:'按复尺、检测或咨询服务询价',impact:'确定可实施条件，避免依据不足时动工',tradeoff:'需安排现场人员，确认之前不认定问题已解决'},
  ]
}
export function remedyStorageKey(sessionId:string,checkId:string,itemId:string) {
  if(!sessionId||sessionId.length>500||!/^[a-f0-9]{12}$/.test(checkId)||!reviewLibrary.some(r=>r.id===itemId))throw new Error('请在有效检测报告中记录整改。')
  return 'ihome:remedy:v1:'+encodeURIComponent(sessionId)+':'+checkId+':'+itemId
}
export function readRemedy(raw:unknown):RemedyProgress {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('整改记录格式无效。')
  const r=raw as Record<string,unknown>
  if(!remedyStates.includes(r.state as never)||!remedyPriorities.includes(r.priority as never))throw new Error('整改状态无效。')
  const result:RemedyProgress={state:r.state as RemedyProgress['state'],priority:r.priority as RemedyProgress['priority']}
  if(r.option!==undefined){if(typeof r.option!=='string'||!['evidence','professional','retain','trial','local'].includes(r.option))throw new Error('整改方案无效。');result.option=r.option}
  if(r.taskId!==undefined){if(typeof r.taskId!=='string'||!r.taskId||r.taskId.length>200)throw new Error('关联待办无效。');result.taskId=r.taskId}
  if(r.position!==undefined){const p=r.position as RemedyPosition;if(!p||typeof p!=='object'||!Number.isFinite(p.x)||!Number.isFinite(p.y)||!Number.isFinite(p.angle)||p.x<0||p.x>1||p.y<0||p.y>1||p.angle<0||p.angle>=360)throw new Error('示意位置无效。');result.position={x:p.x,y:p.y,angle:p.angle}}
  return result
}
export function remedyTask(checkId:string,row:RemedyRow,option:RemedyOption,progress:RemedyProgress,dueDate:string,source:string):OwnerTask {
  if(!/^[a-f0-9]{12}$/.test(checkId)||!reviewLibrary.some(r=>r.id===row.id))throw new Error('检测记录无效。')
  return {id:'fs-remedy-'+checkId+'-'+row.id,title:('整改 · '+row.title).slice(0,240),dueDate:taskDate(dueDate),completed:false,
    notes:['检测图纸 '+source,'检测单 '+checkId,'检查项 '+row.id,'优先安排 '+progress.priority,'图上观察 '+row.observation,'选定方案 '+option.title,option.action,'成本 '+option.cost,'影响 '+option.impact,'代价 '+option.tradeoff,'完成调整后请回风水大师上传新图复检。'].join('\n').slice(0,10000)}
}
export function remedyDraft(expert:'户型设计师'|'选商核价分析师'|'财务经费专员',checkId:string,row:RemedyRow,option:RemedyOption,progress:RemedyProgress,designReference:string,source:string) {
  const mission=expert==='户型设计师'?'请读取对应的已保存方案，结合以下观察提出局部调整方案，核实尺寸、开门与通行条件，修改前说明范围并保留原方案。':expert==='选商核价分析师'?'请为选定方案列出所需材料或家具的尺寸、材质、安装条件及可核验的询价渠道，代为选材比价，缺少尺寸先询问。':'请按选定方案估算材料、人工、拆除与恢复费用，列出假设和待询价项目，不把估算当成实际账单。'
  return '/'+expert+' '+mission+'\n'+['来源 '+source,'检测单 '+checkId,'方案信息 '+designReference,'检查项 '+row.title,'图上观察 '+row.observation,'选定方案 '+option.title,option.action,'影响 '+option.impact,'代价 '+option.tradeoff,progress.position?'业主调整示意 · 左 '+Math.round(progress.position.x*100)+'%，上 '+Math.round(progress.position.y*100)+'%，旋转 '+progress.position.angle+'°；此为示意坐标，未经尺寸与施工核验。':'尚未指定调整示意位置。','请勿擅自采购、支付或安排施工。'].join('\n')
}
