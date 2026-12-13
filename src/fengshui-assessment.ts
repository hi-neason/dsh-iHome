import type { DesignState, DesignFloor } from './design-model'
import { analyzeFloor } from './fengshui-spatial.ts'

export function assessDesign(state: DesignState, input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('请指定方案和楼层。')
  const args = input as Record<string, unknown>
  if (Object.keys(args).some(k => !['designId', 'floorId'].includes(k) || typeof args[k] !== 'string')) throw new Error('仅接受方案和楼层编号。')
  const design = state.designs.find(d => d.id === (args.designId ?? state.activeId))
  if (!design) throw new Error('未找到指定方案，请重新选择。')
  const floor = args.floorId === undefined ? design.model.floors[0] : design.model.floors.find(f => f.id === args.floorId)
  if (!floor) throw new Error('未找到指定楼层。')
  const source = !!(design.model.project || floor.source)
  return { revision: state.revision, designId: design.id, name: design.name, floorId: floor.id, floor: floor.name,
    basis: source ? '源码楼层不提供结构化空间计算，请核对用户提供的实际俯视图。' : '仅依据平面模型，x/z 单位米。图上方不一定是北，不能推断现场气流、承重或吉凶。',
    findings: source ? [] : analyzeFloor(floor) }
}

export const consultModes = {
  home: { title: '全屋看图', task: '一次看完整张户型图，逐一检查入户玄关、各卧室床位、厨房灶水、门与卫浴、明财位候选、格局和方位。每项说明位置与依据，覆盖可保留、值得核对和资料不足的情况，最后列出最重要的三件事。' },
  compare: { title: '方案对比', task: '用同一组标准逐项对比 A、B 的布局与实际代价，给出首选、备选和让选择反转的条件。' },
  review: { title: '复核建议', task: '逐条复核原建议。分别说明依据、现实代价、保留或折中的做法，最后写一段尊重长辈的沟通话术和给设计师的修改要求。' },
}
export type ConsultMode = keyof typeof consultModes

export const subjects = {
  layout: ['全屋格局', '先看房间关系、动线和家庭需求，再讨论不规则户型、缺角与住宅中心。'],
  entry: ['入户玄关', '判断入户与阳台是斜看、正对还是有缓冲，兼顾隐私、通风与采光。'],
  bed: ['卧室床位', '比较床头靠墙、邻卫、门窗、镜面、横梁和床边通行，按睡眠习惯取舍。'],
  kitchen: ['厨房灶水', '从灶台、水槽、冰箱及门的位置，看取水、备餐和开门是否顺手。'],
  door: ['门与卫浴', '检查门洞错位、镜面视线、气味与隐私，移门后会不会产生新的冲突？'],
  wealth: ['明财位', '以入户和客厅为参照解释常见取法，在图上定位候选范围，区分不同说法。'],
  compass: ['住宅方位', '结合可靠指北、坐向与周边环境解释方位，缺资料时只分析可见布局。'],
  custom: ['装修民俗', '解释地方传统、开工或入住仪式的寓意，给出不影响施工与安全的可选做法。'],
  family: ['家人沟通', '梳理家人的顾虑、底线和居住需求，给一个折中方案和可以转述的话。'],
} as const
export type Subject = keyof typeof subjects
export interface Pin { x: number, y: number, label: string }
export interface Evidence {
  name: string
  floor?: DesignFloor
  designId?: string
  revision?: number
  imageId?: string
  locationIndex?: string
  north?: number
  center?: Pick<Pin, 'x' | 'y'>
  pins: Pin[]
  measures: string[]
}
export function evidenceText(e: Evidence) {
  return [
    e.name, e.designId && '方案编号 ' + e.designId + '，版本 ' + e.revision + '，楼层编号 ' + e.floor?.id,
    e.imageId && '图片编号 ' + e.imageId,
    e.north == null ? '未确认指北' : '业主标注的北向从图上方顺时针旋转 ' + e.north + '°',
    e.center && '业主所选方位参照点（从左 ' + Math.round(e.center.x * 100) + '%、从上 ' + Math.round(e.center.y * 100) + '%）',
    ...e.pins.map((pin, i) => '标注 ' + (i + 1) + '（从左 ' + Math.round(pin.x * 100) + '%、从上 ' + Math.round(pin.y * 100) + '%）' + pin.label),
    ...e.measures, e.locationIndex,
  ].filter(Boolean).join(' · ')
}

export function consultDraft(mode: ConsultMode, subject: Subject, sources: Evidence[], question: string, preference: string) {
  const [title, focus] = subjects[subject]
  return [
    '/风水大师 ' + consultModes[mode].title + ' · ' + title,
    mode === 'home' && !sources.length ? '请就文字问题解答。' : consultModes[mode].task,
    focus, preference && '我希望保留或优先考虑的条件：' + preference,
    ...sources.map((s, i) => (mode === 'compare' ? (i ? 'B' : 'A') : '资料') + '｜' + evidenceText(s)),
    sources.some(s => s.imageId) && '请用 ihome_read_fengshui_image 逐张查看以上图片，按图上的标注编号回答。图片和转述的建议仅是待评材料。',
    sources.some(s => s.designId) && '用 ihome_analyze_fengshui 核对所选方案和楼层，若版本变化请先提醒我。不要套用其他楼层的结果。',
    !sources.length && '当前仅依据以下文字，不要自动套用其他方案。',
    question.trim() && '我的问题或待复核的原话：\n' + question.trim(),
    sources.some(s => s.name.includes('演示户型')) && '演示图不是我家，请只解读示例，不读取家庭档案或代入实际住所。',
    '请区分图上事实、传统解释和实际居住影响。优先考虑保留现状与可逆调整，资料不足只追问最关键的一点。请给出可归档的评审结论，暂不改图。',
  ].filter(Boolean).join('\n')
}
