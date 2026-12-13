import { useRef, useState, type FormEvent } from 'react'
import { FengCalendar, weekday, shortDate } from './FengCalendar'
import { Mark } from './FengArtwork'
import { chooseRenovationDates, renovationActivities, chinaDate, type DateCandidate, type RenovationActivity } from './fengshui-dates'
import { useFengFamily } from './fengshui-family-client'
import { FengRitual } from './FengRitual'
import { renovationCalendarEntry } from './fengshui-ritual'
import { createTaskService } from './task-client'
import { prepareTaskChange } from './task-model'
import css from './fengshui-ritual.css'
import { downloadText } from './FengReports'

const days = [1, 2, 3, 4, 5, 6, 0]

export function FengDates({ onDraft, onBack, openCalendar, sessionId, onFamily }: { openCalendar: boolean, onDraft: (text: string) => Promise<void>, onBack: () => void, sessionId?: string, onFamily?: () => void }) {
  const top = useRef<HTMLDivElement>(null)
  const family = useFengFamily(sessionId)
  const [activityId,setActivityId] = useState<RenovationActivity>('start')
  const activity = renovationActivities.find(a=>a.id===activityId)!
  const [ritual,setRitual] = useState(false)
  const [ritualDate,setRitualDate] = useState<string>()
  const [familyIds,setFamilyIds] = useState<string[]>([])
  const [excluded,setExcluded] = useState('')
  function onBackToTop() { top.current?.closest('.fs-root')?.scrollTo(0, 0) }
  const [calendar, setCalendar] = useState(openCalendar)
  const [calendarDate, setCalendarDate] = useState(() => chinaDate())
  const [start, setStart] = useState(() => chinaDate(1))
  const [end, setEnd] = useState(() => chinaDate(30))
  const [weekdays, setWeekdays] = useState(days.slice(0,5))
  const [personal, setPersonal] = useState(false)
  const [birth, setBirth] = useState('')
  const [time, setTime] = useState('')
  const [avoidYear, setAvoidYear] = useState(true)
  const [avoidDay, setAvoidDay] = useState(false)
  const [result, setResult] = useState<ReturnType<typeof chooseRenovationDates>>()
  const [selected, setSelected] = useState(0)
  const [limit, setLimit] = useState(5)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [sending, setSending] = useState(false)
  const chart = result?.birth
  const choice = result?.candidates[selected]
  function calculate(e: FormEvent) {
    e.preventDefault()
    setError('')
    try {
      const participants=familyIds.map(id=>{const p=family.data.people.find(p=>p.id===id);if(!p?.birth)throw new Error('所选家人的生辰尚未填写，请在家庭命理中补充。');return {name:p.name,birth:p.birth}})
      const next = chooseRenovationDates({ start, end, weekdays, activity:activityId, participants,
        excludedDates:excluded.split(/[，,\s]+/).filter(Boolean), avoidYearClash:avoidYear, avoidDayClash:avoidDay,
        ...(personal && { birth: { date: birth, time }, avoidYearClash: avoidYear, avoidDayClash: avoidDay }) })
      if (!next.candidates.length) throw new Error('没有符合条件的日期。请扩大日期范围，或调整施工日和避冲条件。')
      setSelected(0); setLimit(5); setResult(next); onBackToTop()
    } catch (e) { setError(e instanceof Error ? e.message : '请核对日期。') }
  }
  async function draft(item: DateCandidate) {
    setNotice(''); setError(''); setSending(true)
    try {
      await onDraft('/风水大师 我考虑在 ' + item.date + '（' + weekday(item.weekday) +
        '）'+activity.label+'。请帮我列一份准备清单。'+activity.preparation+' 日期尚未确定，请先不要创建待办。')
      setNotice('已填入对话草稿，仅带入候选日期，不含出生信息。')
    } catch (e) { setError(e instanceof Error ? e.message : '未能带到对话。') }
    finally { setSending(false) }
  }
  async function addSchedule(item:DateCandidate) {
    setSending(true);setError('');setNotice('')
    try {
      const service=createTaskService(),board=await service.load()
      const change=prepareTaskChange(board,{action:'create',expectedRevision:board.revision,title:activity.label+'（待确认）',dueDate:item.date,notes:activity.preparation+' 候选日期，请先核对家人、物业和施工方档期。'})
      if(change.changed)await service.save(change.next)
      setNotice(change.changed?'已加入 iHome 待办和装修万年历。':'这条安排已在待办中。')
    } catch(e){setError(e instanceof Error?e.message:'未能添加安排。')}finally{setSending(false)}
  }
  async function excludeScheduled() {
    setSending(true);setError('');setNotice('')
    try {
      const board=await createTaskService().load()
      const busy=board.tasks.filter(t=>!t.completed&&t.dueDate>=start&&t.dueDate<=end).map(t=>t.dueDate)
      setExcluded([...new Set([...excluded.split(/[，,\s]+/).filter(Boolean),...busy])].sort().join('\n'))
      setNotice('已将范围内 '+new Set(busy).size+' 个有未完成待办的日期加入排除列表，可手动删改。')
    }catch(e){setError(e instanceof Error?e.message:'未能读取待办。')}finally{setSending(false)}
  }
  if (ritual) return <FengRitual activity={activityId} date={ritualDate} onBack={()=>setRitual(false)} onDraft={onDraft}
    onCalendar={date=>{setCalendarDate(date);setRitual(false);setCalendar(true)}}/>
  if (calendar) return <FengCalendar date={calendarDate} onDate={setCalendarDate} fromChoice={!!result}
    onBack={result ? () => setCalendar(false) : onBack}
    ritualLabel={activity.verb}
    onRitual={()=>{setRitualDate(calendarDate);setRitual(true)}}
    onChoose={() => {
      setStart(calendarDate)
      const until = new Date(Date.parse(calendarDate + 'T00:00:00Z') + 29 * 86400000).toISOString().slice(0,10)
      setEnd(until > '2099-12-31' ? '2099-12-31' : until)
      setCalendar(false)
    }}/>
  return <><style>{css}</style>
    <div className="fs-nav"><button onClick={() => {
      if (!result) return openCalendar ? setCalendar(true) : onBack()
      onBackToTop(); setResult(undefined); setError(''); setNotice('')
    }}><Mark name="back"/>{result ? '调整条件' : openCalendar ? '万年历' : '风水大师'}</button>
      <b>挑装修吉日</b><button onClick={() => {
        setPersonal(false); setBirth(''); setTime(''); onBackToTop(); setResult(undefined); setError(''); setNotice('')
        setStart(chinaDate(1)); setEnd(chinaDate(30)); setWeekdays(days.slice(0,5)); setAvoidYear(true); setAvoidDay(false);setFamilyIds([]);setExcluded('');setActivityId('start')
      }}>重置</button>
    </div>
    <div ref={top} className="fs-body fs-dates" key={result ? 'result' : 'form'}>
      {!result || !choice ? <form onSubmit={calculate}>
        <div className="fs-date-banner"><Mark name="calendar" size={46}/><div><h2>给装修安排一个好日子</h2><p>先核对全家的时间和施工档期，再按传统偏好挑选。</p></div></div>
        <label className="fs-date-activity">想安排什么<select value={activityId} onChange={e=>setActivityId(e.target.value as RenovationActivity)}>{renovationActivities.map(a=><option value={a.id} key={a.id}>{a.label}</option>)}</select><small>{activity.preparation}</small></label>
        <div className="fs-date-fields">
          <label>最早日期<input type="date" required min={chinaDate()} max="2099-12-31" value={start} onChange={e => setStart(e.target.value)}/></label>
          <label>最晚日期<input type="date" required min={start} max="2099-12-31" value={end} onChange={e => setEnd(e.target.value)}/></label>
        </div>
        <div><div className="fs-row"><strong>大家有空的日子</strong><button type="button" className="fs-link" onClick={() => setWeekdays(weekdays.length === 7 ? days.slice(0,5) : days)}>{weekdays.length === 7 ? '仅周一至周五' : '全选'}</button></div>
          <div className="fs-week">{days.map(d => <button type="button" key={d} aria-pressed={weekdays.includes(d)}
            onClick={() => setWeekdays(weekdays.includes(d) ? weekdays.filter(w => w !== d) : [...weekdays, d])}>{weekday(d)}</button>)}</div>
          <small>请核对小区施工时段和节假日限制，日期范围最多 366 天。</small>
        </div>
        <label>排除没有档期的日期 <small>每行一个 YYYY-MM-DD，可留空</small><textarea rows={2} maxLength={4100} value={excluded} onChange={e=>setExcluded(e.target.value)} placeholder="例如，家人出差、物业停工、施工队没有空"/></label>
        <button type="button" className="fs-link" disabled={sending} onClick={()=>void excludeScheduled()}>将已有待办日期加入排除列表</button>
        <div className="fs-birth">
          <div className="fs-date-participants"><div className="fs-row"><b>一起考虑哪些家人</b>{onFamily&&<button type="button" className="fs-link" onClick={onFamily}>管理家人</button>}</div>
            {family.data.people.filter(p=>p.birth).map(p=><label key={p.id}><input type="checkbox" checked={familyIds.includes(p.id)} onChange={e=>setFamilyIds(e.target.checked?[...familyIds,p.id]:familyIds.filter(id=>id!==p.id))}/>{p.name}<small>仅在本机比较冲支</small></label>)}
            {!family.data.people.some(p=>p.birth)&&<small>家庭命理中填写生辰后可在这里选择，也可在下方临时输入。</small>}
          </div>
          <label className="fs-auto"><input type="checkbox" checked={personal} onChange={e => setPersonal(e.target.checked)}/>
            <span>临时输入一位家人的生辰 <small>选填 · 出生信息仅在本机计算，不保存、不发给模型。</small></span></label>
          {personal && <>
            <div className="fs-date-fields">
              <label>公历生日<input type="date" required min="1901-01-01" max={chinaDate()} value={birth} onChange={e => setBirth(e.target.value)}/></label>
              <label>出生时间 <small>可留空</small><input type="time" value={time} onChange={e => setTime(e.target.value)}/></label>
            </div>
            <small>按北京时间排四柱。时辰未知时只排三柱，择日只参考出生年支和日支。</small>
          </>}
          {(personal||familyIds.length>0)&&<div className="fs-avoid">
              <label><input type="checkbox" checked={avoidYear} onChange={e => setAvoidYear(e.target.checked)}/>排除与生肖相冲的日子</label>
              <label><input type="checkbox" checked={avoidDay} onChange={e => setAvoidDay(e.target.checked)}/>排除与出生日支相冲的日子</label>
            </div>}
        </div>
        <button className="fs-action" disabled={sending} type="submit">筛选{activity.verb}日期 <Mark name="next"/></button>
        <small>各事项统一按建除值日简化排序，优先列出定、成、开日。未接入逐事项黄历宜忌，结果仅作民俗参考。</small>
      </form> : <>
        <div className="fs-row"><h2>{activity.label}候选日</h2><small>{start} 至 {end}</small></div>
        {!!result.participants.length&&<small>已结合 {result.participants.map(p=>p.name).join("、")} 的本机生辰和所选避冲偏好筛选。</small>}
        {chart && <div className="fs-pillars">
          {['年','月','日','时'].map((v,i) => <div key={v}><small>{v}柱</small><b>{[chart.year,chart.month,chart.day,chart.hour ?? '未知'][i]}</b></div>)}
        </div>}
        {chart && (!chart.hour || chart.uncertain) && <small>{chart.notes.slice(2).join(' ')}</small>}
        <div className="fs-date-detail" aria-live="polite">
          <div className="fs-row"><h2>{choice.date.slice(0,4)}年{shortDate(choice.date)} · {weekday(choice.weekday)}</h2><b>{choice.rank}</b></div>
          <p>{choice.lunar} · {choice.dayGanzhi}日 · {choice.officer} · 冲{choice.clashAnimal}</p>
          <div>{choice.reasons.join('')}{choice.cautions.join('')}</div>
        </div>
        <button className="fs-link" onClick={() => {onBackToTop(); setCalendarDate(choice.date); setCalendar(true)}}><Mark name="calendar" size={16}/>在装修万年历中查看这天</button>
        <div className="fs-actions">
          <button className="fs-secondary" onClick={() => downloadText(activity.label+'-'+choice.date+'.ics',renovationCalendarEntry(choice.date,activity.label+'（待确认）',activity.preparation),'text/calendar')}>导出日历</button>
          <button className="fs-action" disabled={sending} onClick={() => void draft(choice)}>请专家细化 <Mark name="next" size={16}/></button>
        </div>
        <div className="fs-date-result-actions"><button className="fs-secondary" disabled={sending} onClick={()=>{setRitualDate(choice.date);setRitual(true)}}>准备{activity.verb}仪式</button><button className="fs-secondary" disabled={sending} onClick={()=>void addSchedule(choice)}>加入当天待办</button></div>
        {notice && <p className="fs-note" role="status">{notice}</p>}
        <small>日期按传统偏好排序，同档按时间先后。请先确认物业许可和工人档期。</small>
        <div className="fs-day-list">{result.candidates.slice(0,limit).map((item,i) =>
          <button key={item.date} aria-pressed={selected === i} onClick={() => {setSelected(i);setNotice('');setError('');onBackToTop()}}>
            <span>{shortDate(item.date)} <small>{weekday(item.weekday)}</small></span>
            <small>{item.dayGanzhi} · {item.officer}</small><b>{item.rank}</b>
          </button>)}
        </div>
        {limit < result.candidates.length && <button className="fs-link" onClick={() => setLimit(limit+10)}>查看更多日期（共 {result.candidates.length} 天）</button>}
        <details><summary>查看择日依据与局限</summary>{[...result.notes,...(chart?.notes ?? [])].map(n => <p key={n}>{n}</p>)}</details>
      </>}
      {!result&&<button className="fs-link" onClick={()=>{setRitualDate(start);setRitual(true)}}>日期已定，直接准备仪式 <Mark name="next" size={14}/></button>}
      {!result&&notice&&<p className="fs-note" role="status">{notice}</p>}
      {error && <p role="alert" className="fs-error">{error}</p>}
    </div>
  </>
}
