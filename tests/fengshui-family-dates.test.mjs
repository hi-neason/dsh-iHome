import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseStartDates, chooseRenovationDates, renovationActivities } from '../src/fengshui-dates.ts'
const range={start:'2026-12-14',end:'2027-01-12',weekdays:[0,1,2,3,4,5,6]}
const participants=[{name:'甲',birth:{date:'2000-01-07'}},{name:'乙',birth:{date:'1990-06-18'}}]

test('nine renovation occasions share an explicitly limited ranking with different preparation details',()=>{
  assert.equal(renovationActivities.length,9)
  const expected=chooseStartDates(range).candidates.map(c=>[c.date,c.rank])
  for(const activity of renovationActivities){
    const result=chooseRenovationDates({...range,activity:activity.id})
    assert.deepEqual(result.candidates.map(c=>[c.date,c.rank]),expected)
    assert.ok(result.notes.includes(activity.preparation))
    assert.ok(result.notes.some(n=>n.includes('统一采用建除值日')))
  }
})
test('family filtering respects every selected member and removes explicit unavailable dates',()=>{
  const result=chooseRenovationDates({...range,activity:'move',participants,avoidYearClash:true,avoidDayClash:true,excludedDates:['2026-12-14','2026-12-15']})
  const independent=participants.map(p=>new Set(chooseStartDates({...range,birth:p.birth,avoidYearClash:true,avoidDayClash:true}).candidates.map(c=>c.date)))
  assert.ok(result.candidates.length>0)
  assert.ok(result.candidates.every(c=>independent.every(days=>days.has(c.date))&&!['2026-12-14','2026-12-15'].includes(c.date)))
  assert.equal(result.candidates.length,chooseStartDates(range).candidates.filter(c=>independent.every(days=>days.has(c.date))&&!['2026-12-14','2026-12-15'].includes(c.date)).length)
  assert.equal(result.participants.length,2)
})
test('unfiltered family clashes name the member and lower rank without inventing missing birth information',()=>{
  const result=chooseRenovationDates({...range,activity:'bed',participants})
  assert.ok(result.candidates.some(c=>c.cautions.some(n=>n.startsWith('甲的'))))
  assert.ok(result.candidates.filter(c=>c.cautions.some(n=>n.includes('当天日支相冲'))).every(c=>c.rank==='建议另选'))
  assert.equal(result.candidates.length,30)
  for(const changes of [{activity:'purchase'},{excludedDates:['2026-02-30']},{participants:[{name:'',birth:participants[0].birth}]},{participants:[{name:'未来',birth:{date:'2028-01-01'}}]}])assert.throws(()=>chooseRenovationDates({...range,activity:'start',...changes}))
})
