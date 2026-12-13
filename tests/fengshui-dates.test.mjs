import test from 'node:test'
import assert from 'node:assert/strict'
import { birthChart, chooseStartDates } from '../src/fengshui-dates.ts'

const weekdays = [0,1,2,3,4,5,6]
const range = { start:'2024-02-10', end:'2024-02-29', weekdays }

test('Gregorian cycle anchors and Chinese new year agree with known calendar dates', () => {
  const anchor = birthChart({date:'2000-01-07',time:'12:00'})
  assert.equal(anchor.day,'甲子')
  const spring = birthChart({date:'2024-02-10',time:'12:00'})
  assert.deepEqual([spring.year,spring.month,spring.day,spring.hour],['甲辰','丙寅','甲辰','庚午'])
  const day = chooseStartDates({...range,end:range.start}).candidates[0]
  assert.match(day.lunar,/正月初一/)
  assert.equal(day.weekday,6)
  assert.equal(day.dayGanzhi,'甲辰')
})

test('year and month change at Li Chun, with approximate boundary withheld', () => {
  const before = birthChart({date:'2024-02-04',time:'12:00'})
  const after = birthChart({date:'2024-02-04',time:'19:00'})
  assert.deepEqual([before.year,before.month],['癸卯','乙丑'])
  assert.deepEqual([after.year,after.month],['甲辰','丙寅'])
  for (const birth of [{date:'2024-02-04'},{date:'2024-02-04',time:'16:27'}]) {
    const chart = birthChart(birth)
    assert.equal(chart.uncertain,true)
    assert.equal(chart.year,'待确认')
    assert.equal(chart.month,'待确认')
    assert.equal(chart.yearAnimal,'待确认')
  }
  const ordinaryBoundary = birthChart({date:'2024-03-05'})
  assert.equal(ordinaryBoundary.month,'待确认')
  assert.equal(ordinaryBoundary.year,'甲辰')
})

test('unknown time omits hour, 23:00 follows documented midnight day convention', () => {
  assert.equal(birthChart({date:'2024-02-10'}).hour,undefined)
  const late = birthChart({date:'2024-02-10',time:'23:00'})
  const midnight = birthChart({date:'2024-02-11',time:'00:00'})
  assert.equal(late.day,'甲辰')
  assert.equal(late.hour,'甲子')
  assert.equal(midnight.day,'乙巳')
  assert.equal(midnight.hour,'丙子')
  assert.ok(late.notes.some(n=>n.includes('23 点换日')))
})

test('ranks only eligible weekdays and preserves the complete bounded range', () => {
  const result=chooseStartDates({...range,weekdays:[1,3]})
  assert.ok(result.candidates.length>0)
  assert.ok(result.candidates.every(d=>[1,3].includes(d.weekday)))
  assert.ok(result.candidates.every(d=>d.date>=range.start && d.date<=range.end))
  const priority={'优先考虑':2,'可备选':1,'建议另选':0}
  result.candidates.forEach((d,i)=> { if(i) assert.ok(priority[result.candidates[i-1].rank]>=priority[d.rank]) })
  assert.equal(chooseStartDates(range).candidates.length,20)
  assert.ok(result.notes.some(n=>n.includes('未接入黄历宜忌')))
  const leap = chooseStartDates({start:'2024-01-01',end:'2024-12-31',weekdays})
  assert.equal(leap.candidates.length,366)
})

test('day officer uses solar month and marks a transition day as provisional', () => {
  const result=chooseStartDates({start:'2024-02-03',end:'2024-02-05',weekdays})
  const day4=result.candidates.find(d=>d.date==='2024-02-04')
  assert.equal(day4.rank,'可备选')
  assert.ok(day4.cautions.some(n=>n.includes('换节')))
  const next=result.candidates.find(d=>d.date==='2024-02-05')
  assert.equal(next.dayGanzhi,'己亥')
  assert.equal(next.officer,'收日')
})

test('birth year and birth day clashes have explicit reasons and optional exclusions', () => {
  const birth={date:'2000-01-07',time:'12:00'} // year rabbit, day rat
  const all=chooseStartDates({...range,birth})
  const excluded=chooseStartDates({...range,birth,avoidYearClash:true,avoidDayClash:true})
  assert.ok(all.candidates.some(c=>c.cautions.some(n=>n.includes('出生年支'))))
  assert.ok(all.candidates.some(c=>c.cautions.some(n=>n.includes('出生日支'))))
  assert.ok(excluded.candidates.length<all.candidates.length)
  assert.ok(excluded.candidates.every(c=>!c.cautions.some(n=>/出生年支|出生日支/.test(n))))
  assert.deepEqual(excluded.birth,birthChart(birth))
  assert.ok(excluded.notes.some(n=>n.includes('排除')))
})

test('rejects impossible or unbounded inputs without rolling dates forward', () => {
  for (const date of ['2023-02-29','2024-13-01','1900-01-01','2100-01-01','2024-1-01']) assert.throws(()=>birthChart({date}))
  for(const time of ['24:00','12:60','1:00','bad'])assert.throws(()=>birthChart({date:'2024-02-10',time}))
  assert.throws(()=>chooseStartDates({...range,end:'2024-02-01'}))
  assert.throws(()=>chooseStartDates({...range,end:'2025-12-31'}))
  for(const days of [[],[7],[NaN],[1.5],['1']]) assert.throws(()=>chooseStartDates({...range,weekdays:days}))
  assert.throws(()=>chooseStartDates({...range,birth:{date:'2025-01-01'}}))
  assert.throws(()=>chooseStartDates({...range,avoidYearClash:'yes'}))
})

test('all excluded dates produce a recoverable empty result', () => {
  const result=chooseStartDates({...range,end:range.start,weekdays:[1]})
  assert.deepEqual(result.candidates,[])
  assert.ok(result.notes.some(n=>n.includes('没有匹配日期')))
})
