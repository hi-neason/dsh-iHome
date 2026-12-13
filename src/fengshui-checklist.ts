import type { DesignFloor } from './design-model.ts'
import { analyzeFloor, openingSegment, type SpatialFinding } from './fengshui-spatial.ts'

interface CheckDefinition {
  id: string
  title: string
  topic: SpatialFinding['topic']
  observation: string
  advice: string
}

export const checklist: readonly CheckDefinition[] = [
  { id: 'entry-sightline', title: '检查入户是否直对门窗', topic: 'entry',
    observation: '还不能确认入户门、阳台及其他门窗的完整位置。',
    advice: '补充完整平面图和入口标记。图上连线需结合开门视线核对，不据此断定穿堂风；遮挡先用可移动家具试摆。' },
  { id: 'door-facing', title: '检查房门和卫浴门是否相对', topic: 'door',
    observation: '还不能完整核对房门、卫浴门及门扇开启关系。',
    advice: '标出房门用途和开启方向，核对隐私、气味与相互碰撞；优先考虑关门、门帘或使用习惯，再讨论移门。' },
  { id: 'door-bed', title: '检查开门是否直对床位', topic: 'bed',
    observation: '尚缺可对应的床位与房门位置。',
    advice: '逐间卧室确认开门是否直接看见休息的人，试摆时保留床边通行和衣柜开启空间。' },
  { id: 'bed-head', title: '检查床头是否靠稳、邻窗或邻卫', topic: 'bed',
    observation: '现有资料未可靠标明床头朝向、背后墙体与窗卫关系。',
    advice: '标出床头并补充现场照片，核对靠背稳定、开窗、渗漏和噪声。邻卫本身不能证明不适合睡眠。' },
  { id: 'kitchen-water', title: '检查灶台与水槽是否好用', topic: 'kitchen',
    observation: '尚未取得同一厨房内灶台和水槽的可靠位置。',
    advice: '补充灶台、水槽和冰箱布局，核对洗切炒顺序及设备安装要求。传统水火说法不能代替燃气与用电规范。' },
  { id: 'mirror-facing', title: '检查镜面是否直照床和门', topic: 'bed',
    observation: '现有平面信息不足以确认镜面位置、朝向和反射范围。',
    advice: '补充镜面照片，从床上和入口观察反光与隐私；可先转向或临时遮挡，再决定是否更换。' },
  { id: 'overhead-beam', title: '检查床和沙发上方是否有梁', topic: 'layout',
    observation: '现有资料未提供可核对的梁位、梁底高度或顶面图。',
    advice: '补充顶面图或仰视照片，关注头部净空和视觉压迫。结构梁不可自行拆改，必要时让设计师核实。' },
  { id: 'circulation', title: '检查调整后是否挡光或挡路', topic: 'layout',
    observation: '尚不能核对拟增屏风、柜体或摆件对通道、采光和开门的影响。',
    advice: '把拟增物件画到图上，复尺通道和门柜开启范围。传统布置优先采用可撤回、保留采光和通行的办法。' },
  { id: 'wealth-corner', title: '核对明财位候选和取法', topic: 'wealth',
    observation: '尚未明确入户门、客厅边界及采用的传统取法。',
    advice: '确认以客厅还是全屋为参照，列出候选及不同说法。候选位置不代表财运，也无需因此购置摆件。' },
  { id: 'orientation', title: '核对北向与住宅方位', topic: 'layout',
    observation: '尚未确认可靠指北、住宅坐向和周边环境。',
    advice: '讨论方位前核对建筑图纸或现场测量来源，不能默认图上方为北。没有方位资料仍可检查门窗与家具关系。' },
]

export interface ChecklistResult {
  id: string
  title: string
  status: SpatialFinding['status']
  observation: string
  advice: string
  findingIds: string[]
}

function joinNotes(values: string[]): string {
  const unique = [...new Set(values)]
  return unique.slice(0, 12).join('\n') + (unique.length > 12 ? '\n其余同项观察请在图中继续核对。' : '')
}

/** A negative geometry check is scoped to valid, explicitly represented objects. */
function negativeGeometry(id: string, floor: DesignFloor): string | undefined {
  if (!floor.walls.length || floor.openings.some(o => !openingSegment(floor, o))) return undefined
  const doors = floor.openings.filter(o => o.kind === 'door')
  const entries = doors.filter(o => /入户|进户|大门|entrance|entry/i.test(o.name))
  if (id === 'entry-sightline' && entries.length && floor.openings.some(o => o.kind === 'window'))
    return '在已标出的入户门与有效门窗对象中，未检出平行开口投影重合。此结论仅覆盖模型中的开口，不包含未录入的阳台或斜向视线。'
  const internal = doors.filter(o => !entries.includes(o))
  if (id === 'door-facing' && internal.some(o => /卫浴|卫生间|洗手间|厕所|bathroom|toilet/i.test(o.name))
    && internal.some(o => /卧室|主卧|次卧|客卧|儿童房|书房|bedroom|study/i.test(o.name)))
    return '在已标明用途的房门与卫浴门中，未检出平行开口投影重合。结论仅覆盖已录入的门，斜向视线和门扇碰撞仍需核对。'
  // Openings have no room association. A missing bedroom door cannot establish
  // that every bed has been checked, even when an entrance is represented.
  return undefined
}

/** Return every check. Missing findings, missing objects and unavailable metadata remain unknown. */
export function evaluateChecklist({ floor, findings, north }: {
  floor?: DesignFloor
  findings: SpatialFinding[]
  north?: number
}, rules: readonly CheckDefinition[] = checklist): ChecklistResult[] {
  const canCalculate = floor && !floor.source && floor.walls.length > 0
    && floor.openings.length <= 100 && floor.walls.length <= 500 && floor.items.length <= 500
  // Recompute from the complete floor so a filtered UI result cannot imply a pass.
  const evidence = canCalculate ? analyzeFloor(floor) : floor ? [] : findings
  return rules.map(item => {
    const matches = evidence.filter(f => f.checkId === item.id)
    const findingIds = [...new Set(matches.map(f => f.id))]
    const base = { id: item.id, title: item.title, findingIds }
    const northNote = item.id === 'orientation' && typeof north === 'number' && Number.isFinite(north) && north >= 0 && north < 360
      ? `业主标注北向为从图上方顺时针 ${north}°，仍需核实来源和住宅坐向。` : ''
    if (matches.length) {
      const status = matches.some(f => f.status === 'check') ? 'check' : matches.some(f => f.status === 'unknown') ? 'unknown' : 'keep'
      return { ...base, status,
        observation: joinNotes([...matches.map(f => f.observation), ...(northNote ? [northNote] : [])]),
        advice: joinNotes(matches.map(f => f.advice)) }
    }
    const negative = canCalculate && !evidence.some(f => f.id.endsWith(':truncated')) ? negativeGeometry(item.id, floor) : undefined
    return { ...base, status: negative ? 'keep' : 'unknown',
      observation: negative || northNote || item.observation, advice: item.advice }
  })
}
