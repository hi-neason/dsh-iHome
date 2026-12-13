import test from 'node:test'
import assert from 'node:assert/strict'
import { calendarMonth, chooseStartDates } from '../src/fengshui-dates.ts'

const day = date => calendarMonth(date.slice(0, 7)).find(item => item.date === date)

test('month contains each civil date exactly once in date order, including leap day and supported bounds', () => {
  for (const [month, count] of [['2024-02',29],['2023-02',28],['2024-04',30],['1901-01',31],['2099-12',31]]) {
    const days = calendarMonth(month)
    assert.equal(days.length, count)
    assert.deepEqual(days.map(item => item.date), Array.from({length:count}, (_,i) => month + '-' + String(i + 1).padStart(2,'0')))
  }
  assert.equal(day('2024-02-29').weekday, 4)
  for (const invalid of ['1900-12','2100-01','2024-00','2024-13','2024-2','2024-02-01','',null])
    assert.throws(() => calendarMonth(invalid))
})

test('month reuses the same daily traditional preferences as start-date selection', () => {
  const expected = chooseStartDates({start:'2024-02-01',end:'2024-02-29',weekdays:[0,1,2,3,4,5,6]}).candidates
  for (const actual of calendarMonth('2024-02')) {
    const {lunarShort,solarTerm,festival,...candidate} = actual
    assert.deepEqual(candidate, expected.find(item => item.date === candidate.date))
  }
})

test('lunar month begins with its month name, retains leap months and labels traditional festivals once', () => {
  assert.equal(day('2024-02-10').lunar, '甲辰年正月初一')
  assert.equal(day('2024-02-10').lunarShort, '正月')
  assert.equal(day('2024-02-10').festival, '春节')
  assert.equal(day('2024-02-24').festival, '元宵节')
  assert.equal(day('2024-06-10').festival, '端午节')
  assert.equal(day('2024-09-17').festival, '中秋节')
  assert.equal(day('2024-04-04').lunarShort, '廿六')
  assert.equal(day('2023-03-22').lunarShort, '闰二月')
  assert.equal(day('2023-03-23').festival, undefined)
  assert.equal(day('2023-02-21').festival, '龙抬头')
})

test('New Year eve follows the next lunar new year for both 29-day and 30-day final months', () => {
  assert.equal(day('2024-02-09').festival, '除夕')
  assert.equal(day('2024-02-09').lunarShort, '三十')
  assert.equal(day('2025-01-28').festival, '除夕')
  assert.equal(day('2025-01-28').lunarShort, '廿九')
  assert.equal(day('2025-01-29').festival, '春节')
  assert.equal(day('2025-01-01').festival, '元旦')
})

test('approximate Beijing solar term dates include the longitude wrap and both solstices', () => {
  for (const [date, term] of [
    ['2024-02-04','立春'], ['2024-03-20','春分'], ['2024-04-04','清明'],
    ['2024-06-21','夏至'], ['2024-09-22','秋分'], ['2024-12-21','冬至'], ['2025-01-05','小寒'],
  ]) assert.equal(day(date).solarTerm, term)
  assert.equal(day('2024-04-04').festival, '清明节')
  const terms = Array.from({length:12},(_,i) => calendarMonth('2024-' + String(i + 1).padStart(2,'0')))
    .flat().filter(item => item.solarTerm).map(item => item.solarTerm)
  assert.equal(terms.length, 24)
  assert.equal(new Set(terms).size, 24)
})
