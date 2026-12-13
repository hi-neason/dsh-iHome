import { useEffect, useMemo, useRef, useState } from 'react'
import { Mark } from './FengArtwork'
import { calendarMonth, chinaDate } from './fengshui-dates'
import { createTaskService } from './task-client'
import { prepareTaskChange, type TaskBoard } from './task-model'

export const weekday = (day: number) => '周' + '日一二三四五六'[day]
export const shortDate = (date: string) => Number(date.slice(5, 7)) + '月' + Number(date.slice(8)) + '日'

const stages = [
  ['开工交底', '核对物业手续、施工时段、图纸版本和成品保护，确认负责人到场。'],
  ['材料进场', '对照订单清点品牌、型号、数量和批次，拍照记录破损与缺件。'],
  ['水电验收', '约好施工方和监理，核对点位及测试记录，封槽前留好管线照片。'],
  ['防水验收', '与施工方约定闭水试验和复查时间，提前联系楼下邻居。'],
  ['安装复尺', '确认完成面尺寸与设备型号，核对插座、检修口和柜门开启空间。'],
  ['竣工验收', '带上合同和变更单逐项核对，记录需整改的位置、责任人和复验日期。'],
  ['搬家入住', '核实室内空气检测结果，预约电梯和搬运时间，确认水电燃气可用。'],
]
const months = Array.from({ length: 12 }, (_, i) => i + 1)
const years = Array.from({ length: 199 }, (_, i) => 1901 + i)
const tasks = createTaskService()

export function CalendarLink({ onOpen }: { onOpen: () => void }) {
  const today = chinaDate()
  const info = useMemo(() => calendarMonth(today.slice(0,7))[Number(today.slice(8)) - 1], [today])
  return <button className="fs-calendar-link" onClick={onOpen}>
    <Mark name="calendar" size={21}/><b>装修万年历</b>
    <span>{shortDate(today)} <em>{info.festival || info.solarTerm || info.lunar.replace(/^.*年/, '')}</em></span><Mark name="next" size={16}/>
  </button>
}

export function FengCalendar({ date, onDate, onBack, onChoose, fromChoice, onRitual, ritualLabel }: {
  date: string, onDate: (iso: string) => void, onBack: () => void, onChoose: () => void, fromChoice: boolean, onRitual?: () => void, ritualLabel?: string
}) {
  const top = useRef<HTMLDivElement>(null)
  const today = chinaDate()
  const month = date.slice(0,7)
  const year = Number(date.slice(0,4)), mm = Number(date.slice(5,7))
  const grid = useMemo(() => calendarMonth(month), [month])
  const current = grid[Number(date.slice(8)) - 1]
  const [board, setBoard] = useState<TaskBoard>()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [title, setTitle] = useState<string>()
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => { form.current?.scrollIntoView({ block: 'nearest' }) }, [title !== undefined])
  const scheduled = useMemo(() => {
    const byDay = new Map<string, TaskBoard['tasks']>()
    for (const task of board?.tasks ?? []) {
      if (!task.dueDate.startsWith(month)) continue
      if (!byDay.has(task.dueDate)) byDay.set(task.dueDate, [])
      byDay.get(task.dueDate)!.push(task)
    }
    return byDay
  }, [board, month])
  const agenda = scheduled.get(date) ?? []
  const stage = stages.find(([name]) => name === title)
  const weekend = current.weekday === 0 || current.weekday === 6
  const special = [current.festival, current.solarTerm !== '清明' && current.solarTerm].filter(Boolean).join(' · ')
  function go(action: () => void) {
    top.current?.closest('.fs-root')?.scrollTo(0,0)
    action()
  }
  function select(iso: string) {
    if (iso === date) return
    setNotice(''); setTitle(undefined); onDate(iso)
  }
  function jump(y: number, m: number) {
    const day = Math.min(Number(date.slice(8)), new Date(Date.UTC(y, m, 0)).getUTCDate())
    select(new Date(Date.UTC(y, m - 1, day)).toISOString().slice(0,10))
  }
  async function reload() {
    setLoading(true); setError('')
    try { setBoard(await tasks.load()) }
    catch (e) { setError(e instanceof Error ? e.message : '读取待办失败，请重试。') }
    finally { setLoading(false) }
  }
  useEffect(() => { void reload() }, [])
  async function save() {
    if (!board || saving || !title?.trim()) return
    setSaving(true); setError(''); setNotice('')
    try {
      const change = prepareTaskChange(board, { action: 'create', title, notes: stage?.[1] ?? '',
        dueDate: date, expectedRevision: board.revision })
      if (change.changed) setBoard(await tasks.save(change.next))
      setNotice(change.changed ? '已保存到 iHome 待办。' : '这条安排已在待办中。')
      setTitle(undefined)
    } catch (e) { setError(e instanceof Error ? e.message : '保存失败，请重新载入待办。') }
    finally { setSaving(false) }
  }
  return <>
    <div className="fs-nav" ref={top}>
      <button disabled={saving} onClick={() => go(onBack)}><Mark name="back"/>{fromChoice ? '候选日' : '风水大师'}</button>
      <b>装修万年历</b>
      <button disabled={saving} onClick={() => go(() => select(today))}>回到今天</button>
    </div>
    <div className="fs-body fs-calendar">
      <fieldset disabled={saving}>
        <div className="fs-month">
          <div className="fs-month-head">
            <button aria-label="上个月" disabled={month === '1901-01'} onClick={() => jump(year,mm-1)}><Mark name="back"/></button>
            <select aria-label="年份" value={year} onChange={e => jump(Number(e.target.value),mm)}>
              {years.map(y => <option value={y} key={y}>{y}年</option>)}</select>
            <select aria-label="月份" value={mm} onChange={e => jump(year,Number(e.target.value))}>
              {months.map(m => <option value={m} key={m}>{m}月</option>)}</select>
            <button aria-label="下个月" disabled={month === '2099-12'} onClick={() => jump(year,mm+1)}><Mark name="next"/></button>
          </div>
          <div className="fs-grid">
            {[...'一二三四五六日'].map(w => <span key={w}>{w}</span>)}
            {grid.map((d,i) => {
              const count = scheduled.get(d.date)?.length ?? 0
              const preferred = d.rank === '优先考虑'
              const label = d.festival?.split(' · ')[0] || d.solarTerm
              return <button key={d.date} aria-pressed={d.date === date} aria-current={d.date === today ? 'date' : undefined}
                aria-label={[d.date,weekday(d.weekday),d.lunar,label,preferred && '开工候选',count && count+'项安排'].filter(Boolean).join(' ')}
                style={i ? undefined : { gridColumnStart: (d.weekday + 6) % 7 + 1 }}
                className={(preferred ? 'fs-favored ' : '') + (count ? 'fs-planned' : '')}
                onClick={() => select(d.date)}>
                <b>{i+1}</b><small className={label ? 'fs-term' : ''}>{label || d.lunarShort}</small>
              </button>
            })}
          </div>
          <div className="fs-key"><span>开工候选</span><span>有安排</span><span>节日或节气</span></div>
        </div>
        <div className="fs-day-info" aria-live="polite">
          <div className="fs-row"><h2>{shortDate(date)} · {weekday(current.weekday)}</h2><b>{special || current.lunar}</b></div>
          <p>{special && current.lunar + ' · '}{current.dayGanzhi}日 · {current.officer} · 冲{current.clashAnimal}</p>
          <p>{current.cautions[0] || (current.rank === '优先考虑' ? '按传统建除值日，这天可作为开工候选。' : '这天可作备选，建议先核对工人和材料能否到场。')}{current.festival || weekend ? '请先向物业确认当天能否进行有噪声的施工。' : ''}</p>
          {!fromChoice && date >= today && <button className="fs-link" onClick={() => go(onChoose)}>从这天起挑装修吉日 <Mark name="next" size={15}/></button>}
        </div>
        {onRitual&&date>=today&&<button className="fs-secondary" onClick={onRitual}>准备{ritualLabel??"当天"}仪式与物品清单</button>}
        <section className="fs-agenda">
          <div className="fs-row"><h2>当日安排</h2>
            <button className="fs-link" onClick={() => void reload()} disabled={loading}>{loading ? '载入中…' : '刷新待办'}</button>
          </div>
          {agenda.map(t => <details key={t.id}><summary>{t.title} <small>{t.completed ? '已完成' : '待完成'}</small></summary>
            <p>{t.notes || '没有备注'}</p></details>)}
          {board && !agenda.length && <small>这天还没有安排。</small>}
          {title === undefined ? <button className="fs-action" disabled={!board || loading}
            onClick={() => { setTitle(''); setNotice('') }}>＋ 添加装修安排</button> :
            <form ref={form} onSubmit={e => {e.preventDefault(); void save()}}>
              <div>{stages.map(([name]) => <button type="button" key={name} aria-pressed={title === name} onClick={() => setTitle(name)}>{name}</button>)}</div>
              <label>{shortDate(date)}的待办<input value={title} placeholder="选择上方事项，或输入自己的安排" maxLength={240} onChange={e => setTitle(e.target.value)}/></label>
              {stage && <small>备注 · {stage[1]}</small>}
              <div className="fs-actions">
                <button type="button" className="fs-secondary" onClick={() => setTitle(undefined)}>取消</button>
                <button type="submit" className="fs-action" disabled={loading || !title.trim()}>{saving ? '保存中…' : '保存到待办'}</button>
              </div>
            </form>}
          {error && <p className="fs-error" role="alert">{error}</p>}
          {notice && <p className="fs-note" role="status">{notice}</p>}
        </section>
        <small>按北京时间显示，节气日期为估算，节日标记不代表放假。开工候选按传统定、成、开日标出，未筛选生辰和施工星期，仅供民俗参考。</small>
      </fieldset>
    </div>
  </>
}
