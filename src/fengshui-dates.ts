/** Local calendar calculations. All input times use China Standard Time (UTC+8). */
const stems = '甲乙丙丁戊己庚辛壬癸'
const branches = '子丑寅卯辰巳午未申酉戌亥'
const animals = '鼠牛虎兔龙蛇马羊猴鸡狗猪'
const officers = ['建','除','满','平','定','执','破','危','成','收','开','闭']
const dayMs = 86400000
export const chinaDate = (offset = 0) => new Date(Date.now() + 8 * 3600000 + offset * dayMs).toISOString().slice(0, 10)
const mod = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor
const pair = (stem: number, branch: number) => stems[mod(stem, 10)] + branches[mod(branch, 12)]
const lunarCalendar = new Intl.DateTimeFormat('zh-CN-u-ca-chinese', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' })

export interface BirthInput { date: string, time?: string }
export interface BirthChart {
  year: string, month: string, day: string, hour?: string, yearAnimal: string,
  notes: string[], uncertain: boolean
}
export interface DateCandidate {
  date: string, weekday: number, lunar: string, dayGanzhi: string, officer: string,
  clashAnimal: string, rank: '优先考虑' | '可备选' | '建议另选', reasons: string[], cautions: string[]
}
export interface CalendarDay extends DateCandidate {
  lunarShort: string, solarTerm?: string, festival?: string
}
export interface StartDateInput {
  start: string, end: string, weekdays: number[], birth?: BirthInput,
  avoidYearClash?: boolean, avoidDayClash?: boolean
}

function dateNumber(value: string): number {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('请填写有效的公历日期。')
  const date = Date.parse(value + 'T00:00:00Z')
  if (!Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== value) throw new Error('请填写有效的公历日期。')
  const year = Number(value.slice(0, 4))
  if (year < 1901 || year > 2099) throw new Error('历法计算支持 1901 至 2099 年。')
  return date
}
function timeMinutes(time: string): number {
  if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('出生时间请填写 00:00 至 23:59，未知时留空。')
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
}
function cycleDay(date: number): number {
  // 2000-01-07 is a Jia-Zi day. Civil date changes at 00:00 in this implementation.
  return mod(Math.round((date - Date.UTC(2000, 0, 7)) / dayMs), 60)
}

/** Low-order solar apparent longitude from the Meeus/NOAA equations, degrees.
 * Reference https://gml.noaa.gov/grad/solcalc/calcdetails.html
 * UTC is used as an approximation to ephemeris time. Boundary guard below
 * intentionally suppresses precise pillars close to a monthly jie transition.
 */
function solarLongitude(utc: number): number {
  const t = (utc / dayMs + 2440587.5 - 2451545) / 36525
  const l = 280.46646 + t * (36000.76983 + .0003032 * t)
  const m = (357.52911 + t * (35999.05029 - .0001537 * t)) * Math.PI / 180
  const c = Math.sin(m) * (1.914602 - t * (.004817 + .000014 * t))
    + Math.sin(2 * m) * (.019993 - .000101 * t) + Math.sin(3 * m) * .000289
  const omega = (125.04 - 1934.136 * t) * Math.PI / 180
  return mod(l + c - .00569 - .00478 * Math.sin(omega), 360)
}
function solarPosition(date: number, minutes: number) {
  const longitude = solarLongitude(date + (minutes - 480) * 60000)
  const position = mod(longitude - 315, 360) / 30
  const month = Math.floor(position)
  const year = new Date(date).getUTCFullYear() - (new Date(date).getUTCMonth() < 2 && month >= 10 ? 1 : 0)
  // Conservative 0.1 degree guard (roughly 2.4 hours) around any monthly jie boundary.
  const boundary = Math.min(position % 1, 1 - position % 1) * 30 < .1
  const yearBoundary = Math.min(mod(longitude - 315, 360), mod(315 - longitude, 360)) < .1
  return { month, year, boundary, yearBoundary }
}
function solarDay(date: number) {
  const start = solarPosition(date, 0), end = solarPosition(date, 1439), noon = solarPosition(date, 720)
  return { ...noon, crossing: start.month !== end.month || start.year !== end.year || start.boundary || end.boundary,
    yearCrossing: start.year !== end.year || start.yearBoundary || end.yearBoundary }
}
function lunarInfo(date: number) {
  const parts = lunarCalendar.formatToParts(new Date(date + 4 * 3600000))
  const month = parts.find(part => part.type === 'month')!.value
  const day = Number(parts.find(part => part.type === 'day')!.value)
  const digits = '一二三四五六七八九十'
  const dayLabel = day <= 10 ? '初' + digits[day - 1] : day < 20 ? '十' + digits[day - 11]
    : day === 20 ? '二十' : day < 30 ? '廿' + digits[day - 21] : '三十'
  const label = parts.filter(part => String(part.type) !== 'relatedYear')
    .map(part => part.type === 'day' ? dayLabel : part.value).join('')
  return { month, day, label, short: day === 1 ? month : dayLabel }
}

const solarTerms = ['春分','清明','谷雨','立夏','小满','芒种','夏至','小暑','大暑','立秋','处暑','白露',
  '秋分','寒露','霜降','立冬','小雪','大雪','冬至','小寒','大寒','立春','雨水','惊蛰']
const lunarFestivals: Record<string, string> = {
  '正月-1': '春节', '正月-15': '元宵节', '二月-2': '龙抬头', '五月-5': '端午节',
  '七月-7': '七夕', '七月-15': '中元节', '八月-15': '中秋节', '九月-9': '重阳节', '腊月-8': '腊八节',
}
const solarFestivals: Record<string, string> = {
  '01-01': '元旦', '03-08': '妇女节', '05-01': '劳动节', '05-04': '青年节',
  '06-01': '儿童节', '09-10': '教师节', '10-01': '国庆节',
}

/** Approximate term date in Beijing civil time, with no assertion of holiday leave. */
function termOnDate(date: number): string | undefined {
  const start = solarLongitude(date - 8 * 3600000)
  const span = mod(solarLongitude(date + 16 * 3600000) - start, 360)
  const next = Math.ceil(start / 15)
  return next * 15 - start < span ? solarTerms[next % 24] : undefined
}

/** Complete civil month in date order. Traditional preferences use the same basis as date selection. */
export function calendarMonth(month: string): CalendarDay[] {
  if (typeof month !== 'string' || !/^\d{4}-\d{2}$/.test(month)) throw new Error('请填写有效的月份，格式为 YYYY-MM。')
  const start = dateNumber(month + '-01')
  const end = new Date(Date.UTC(new Date(start).getUTCFullYear(), new Date(start).getUTCMonth() + 1, 0))
    .toISOString().slice(0, 10)
  return chooseStartDates({ start: month + '-01', end, weekdays: [0,1,2,3,4,5,6] }).candidates
    .sort((a, b) => a.date.localeCompare(b.date)).map(candidate => {
      const date = dateNumber(candidate.date)
      const lunar = lunarInfo(date), tomorrow = lunarInfo(date + dayMs)
      const solarTerm = termOnDate(date)
      const festivals = [solarFestivals[candidate.date.slice(5)], lunarFestivals[lunar.month + '-' + lunar.day],
        tomorrow.month === '正月' && tomorrow.day === 1 ? '除夕' : undefined,
        solarTerm === '清明' ? '清明节' : undefined].filter(Boolean)
      return { ...candidate, lunarShort: lunar.short,
        ...(solarTerm && { solarTerm }), ...(festivals.length && { festival: festivals.join(' · ') }) }
    })
}
export function birthChart(birth: BirthInput): BirthChart {
  if (!birth || typeof birth !== 'object') throw new Error('请填写出生日期。')
  const date = dateNumber(birth.date)
  const knownTime = birth.time !== undefined && birth.time !== ''
  const minutes = knownTime ? timeMinutes(birth.time!) : 720
  const solar = solarPosition(date, minutes)
  const span = solarDay(date)
  const uncertain = solar.boundary || (!knownTime && span.crossing)
  const yearUncertain = solar.yearBoundary || (!knownTime && span.yearCrossing)
  const yearStem = mod(solar.year - 4, 10), yearBranch = mod(solar.year - 4, 12)
  const day = cycleDay(date), hour = Math.floor((minutes + 60) / 120) % 12
  const notes = ['按公历出生日期、北京时间排四柱，以立春换年、十二节换月、零点换日。', '节气按太阳视黄经近似计算，未校正出生地真太阳时；23 点换日等其他流派可能得出不同结果。']
  if (!knownTime) notes.push('出生时辰未知，时柱留空。')
  if (uncertain) notes.push('出生时间接近节气交界，年柱或月柱需用精确节气表复核，暂不据此筛除日期。')
  return {
    year: yearUncertain ? '待确认' : pair(yearStem, yearBranch),
    month: uncertain ? '待确认' : pair((yearStem % 5) * 2 + 2 + solar.month, solar.month + 2),
    day: pair(day % 10, day % 12), ...(knownTime && { hour: pair((day % 10 % 5) * 2 + hour, hour) }),
    yearAnimal: yearUncertain ? '待确认' : animals[yearBranch], notes, uncertain,
  }
}

/** Sort a bounded construction window by an explicit, limited traditional preference. */
export function chooseStartDates(input: StartDateInput): { candidates: DateCandidate[], birth?: BirthChart, notes: string[] } {
  if (!input || typeof input !== 'object') throw new Error('请设置计划开工日期范围。')
  const start = dateNumber(input.start), end = dateNumber(input.end)
  if (end < start || end - start >= 366 * dayMs) throw new Error('结束日期需不早于开始日期，范围最多 366 天。')
  if (!Array.isArray(input.weekdays) || !input.weekdays.length || input.weekdays.some(d => !Number.isInteger(d) || d < 0 || d > 6))
    throw new Error('请至少选择一个可施工的星期。')
  for (const flag of [input.avoidYearClash, input.avoidDayClash]) if (flag !== undefined && typeof flag !== 'boolean') throw new Error('避冲选项无效。')
  const birth = input.birth ? birthChart(input.birth) : undefined
  if (input.birth && dateNumber(input.birth.date) > start) throw new Error('出生日期不能晚于计划开工日期。')
  const yearBranch = birth && birth.yearAnimal !== '待确认' ? animals.indexOf(birth.yearAnimal) : -1
  const dayBranch = birth ? branches.indexOf(birth.day[1]) : -1
  const rows: { value: DateCandidate, preference: number }[] = []
  let excluded = 0
  for (let date = start; date <= end; date += dayMs) {
    const weekday = new Date(date).getUTCDay()
    if (!input.weekdays.includes(weekday)) continue
    const solar = solarDay(date), day = cycleDay(date), branch = day % 12
    const officer = officers[mod(branch - (solar.month + 2), 12)]
    const yearClash = yearBranch >= 0 && mod(branch - yearBranch, 12) === 6
    const dayClash = dayBranch >= 0 && mod(branch - dayBranch, 12) === 6
    if ((yearClash && input.avoidYearClash) || (dayClash && input.avoidDayClash)) { excluded++; continue }
    const reasons = ['符合所选可施工星期。']
    const cautions: string[] = []
    let preference = ['定','成','开'].includes(officer) ? 2 : ['破','闭'].includes(officer) ? 0 : 1
    if (solar.crossing) {
      preference = 1
      cautions.push('当天接近换节，建除值日按正午暂算，确定开工时刻后需复核。')
    } else if (preference === 2) reasons.push('按建除十二值日的简化取法，' + officer + '日可作为安排开工的候选。')
    else if (preference === 0) cautions.push('按当前采用的简化取法，' + officer + '日暂不优先。')
    else reasons.push('建除值日为' + officer + '日，优先结合工期安排比较。')
    if (yearClash) { cautions.push('日支与出生年支相冲，介意生肖冲日时可另选。'); preference = 0 }
    if (dayClash) { cautions.push('日支与出生日支相冲，介意本命日支冲日时可另选。'); preference = 0 }
    rows.push({ preference, value: {
      date: new Date(date).toISOString().slice(0, 10), weekday,
      lunar: lunarInfo(date).label,
      dayGanzhi: pair(day % 10, branch), officer: officer + '日', clashAnimal: animals[mod(branch + 6, 12)],
      rank: preference === 2 ? '优先考虑' : preference === 1 ? '可备选' : '建议另选', reasons, cautions,
    } })
  }
  rows.sort((a, b) => b.preference - a.preference || a.value.date.localeCompare(b.value.date))
  const notes = [
    '日期与四柱在本机计算，采用北京时间。农历由系统中国历提供，节月由太阳视黄经近似计算。',
    '排序仅使用可施工星期、建除十二值日及所选冲支偏好。未接入黄历宜忌、神煞或八字喜用神，不等同于完整黄历择日。',
    '择日属于传统习俗，没有可靠证据证明某日开工能改变运势或施工结果。物业许可、人员到场、材料和天气仍需落实。',
  ]
  if (excluded) notes.push('已按避冲偏好排除 ' + excluded + ' 个可施工日期。')
  if (!rows.length) notes.push('当前范围没有匹配日期，可以扩大范围或调整可施工星期及避冲偏好。')
  return { candidates: rows.map(r => r.value), ...(birth && { birth }), notes }
}

export const renovationActivities = [
  {id:'start',label:'装修开工',verb:'开工',preparation:'核对物业手续、施工时段、图纸版本和施工队到场。'},
  {id:'demolition',label:'拆改动工',verb:'拆改',preparation:'由专业人员确认可拆范围，核对结构图与物业许可，完成管线断开和成品保护。'},
  {id:'door',label:'安装入户门',verb:'安门',preparation:'复核门洞尺寸、门扇开启、消防通道和邻门关系，预约物业放行。'},
  {id:'stove',label:'安装灶台',verb:'安灶',preparation:'核对设备型号、开孔、燃气或电气条件，安排持资质人员安装和检查。'},
  {id:'bed',label:'安装床具',verb:'安床',preparation:'复尺床体、床头与柜门通道，安装后核对稳固性和室内空气条件。'},
  {id:'furniture',label:'家具进场',verb:'进家具',preparation:'确认搬运路线、电梯预约、成品保护，按清单验货。'},
  {id:'move',label:'搬家入宅',verb:'入宅',preparation:'确认室内空气与基本设施可用，预约搬运和电梯，准备入住必需品。'},
  {id:'fire',label:'新居开火',verb:'开火',preparation:'确认灶具验收、燃气或供电、通风和灭火条件，正常做一顿家常饭即可。'},
  {id:'banquet',label:'乔迁宴客',verb:'宴客',preparation:'核对到场人数、饮食禁忌、座位和邻里休息时间。'},
] as const
export type RenovationActivity = typeof renovationActivities[number]['id']
export interface FamilyDateInput extends StartDateInput {
  activity:RenovationActivity
  participants?:{name:string,birth:BirthInput}[]
  excludedDates?:string[]
}
/** Shared explicit convention across renovation occasions, with real availability applied first. */
export function chooseRenovationDates(input:FamilyDateInput) {
  const activity=renovationActivities.find(a=>a.id===input.activity)
  if(!activity)throw new Error('请选择装修事项。')
  if(input.participants!==undefined&&(!Array.isArray(input.participants)||input.participants.length>20))throw new Error('最多选择 20 位家人。')
  if(input.excludedDates!==undefined&&(!Array.isArray(input.excludedDates)||input.excludedDates.length>366))throw new Error('排除日期最多 366 天。')
  const excluded=new Set((input.excludedDates??[]).map(date=>{dateNumber(date);return date}))
  const participants=(input.participants??[]).map(p=>{
    if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>80)throw new Error('请填写家人称呼。')
    const chart=birthChart(p.birth)
    if(p.birth.date>input.start)throw new Error('出生日期不能晚于计划日期。')
    return {name:p.name.trim(),chart}
  })
  const base=chooseStartDates(input)
  let unavailable=0,clashes=0
  const candidates=base.candidates.flatMap(candidate=>{
    if(excluded.has(candidate.date)){unavailable++;return []}
    const dayBranch=branches.indexOf(candidate.dayGanzhi[1])
    const matched=participants.flatMap(p=>{
      const yearBranch=p.chart.yearAnimal==='待确认'?-1:animals.indexOf(p.chart.yearAnimal)
      const birthDay=branches.indexOf(p.chart.day[1])
      return [yearBranch>=0&&mod(dayBranch-yearBranch,12)===6&&{name:p.name,type:'year'},
        birthDay>=0&&mod(dayBranch-birthDay,12)===6&&{name:p.name,type:'day'}].filter((v):v is {name:string,type:string}=>!!v)
    })
    if(matched.some(m=>m.type==='year'?input.avoidYearClash:input.avoidDayClash)){clashes++;return []}
    const rank=matched.length?'建议另选' as const:candidate.rank
    return [{...candidate,rank,reasons:candidate.reasons.map(r=>r.replaceAll('施工','安排').replaceAll('开工',activity.verb)),
      cautions:[...candidate.cautions.map(r=>r.replaceAll('开工',activity.verb)),...matched.map(m=>m.name+'的'+(m.type==='year'?'出生年支':'出生日支')+'与当天日支相冲，仅作传统偏好参考。')]}]
  })
  const rankOrder={'优先考虑':2,'可备选':1,'建议另选':0}
  candidates.sort((a,b)=>rankOrder[b.rank]-rankOrder[a.rank]||a.date.localeCompare(b.date))
  return {...base,candidates,participants,activity,notes:[...base.notes.map(n=>n.replaceAll('施工','安排').replaceAll('开工',activity.verb)),
    '本工具对各类装修事项统一采用建除值日的简化排序，没有逐事项黄历宜忌来源；同一天的传统排序不会因切换事项而改变。',
    activity.preparation,...(unavailable?['已排除 '+unavailable+' 个家人、物业或施工方无档期的日期。']:[]),
    ...(clashes?['已按家庭成员避冲偏好排除 '+clashes+' 个日期。']:[]),
    ...participants.filter(p=>p.chart.uncertain).map(p=>p.name+'接近节气交界，未确认的柱不用于避冲。')]}
}
