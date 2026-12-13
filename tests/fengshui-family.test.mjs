import test from 'node:test'
import assert from 'node:assert/strict'
import { birthChart } from '../src/fengshui-dates.ts'
import { validateFamily, chartElements, familyAdvice, familyConsultation } from '../src/fengshui-family.ts'
const person={id:'p',name:'家人甲',needs:['quiet','access'],note:'保留木床',birth:{date:'2000-01-07',time:'12:00'}}
const room=(id,flags={})=>({id,name:id,quiet:false,nearBathroom:false,daylight:false,storage:false,solidHeadwall:false,...flags})

test('room advice follows confirmed living conditions and explicitly retains missing evidence',()=>{
  const rooms=[room('东房',{quiet:true}),room('西房',{quiet:true,nearBathroom:true,solidHeadwall:true})]
  const advice=familyAdvice(person,rooms)
  assert.equal(advice.best.room.id,'西房')
  assert.equal(advice.best.score,2)
  assert.match(advice.bed,/完整床头实墙/)
  assert.equal(advice.ranked[1].unconfirmed.length,1)
  assert.equal(familyAdvice(person,[room('未知')]).best,undefined)
  assert.match(familyAdvice(person,[room('南房',{quiet:true,solidHeadwall:true,headwallDirection:'东'})]).bed,/床头朝东.*你确认/)
  assert.equal(familyAdvice({...person,roomId:'东房'},rooms).best.room.id,'东房')
})
test('five-element count only uses known stems and main branches without inferring missing-element remedies',()=>{
  const chart=birthChart(person.birth),stats=chartElements(chart)
  assert.equal(stats.known,8)
  assert.equal(stats.dayElement,'木')
  assert.equal(chartElements(birthChart({date:'2024-02-04'})).known,2)
  assert.match(stats.note,/未计算藏干、旺衰或喜用神/)
  const advice=familyAdvice({...person,element:'水'},[])
  assert.equal(advice.element,'水')
  assert.match(advice.basis,/本人选择/)
  assert.match(advice.palette.application,/不需要.*鱼缸/)
})
test('consultation shares selected needs and colors without birth data or derived pillars',()=>{
  const text=familyConsultation({people:[{...person,element:'火'}],rooms:[]},'harmony')
  assert.match(text,/家人甲/)
  assert.match(text,/本人选择火系配色/)
  assert.match(text,/保留木床/)
  assert.ok(!text.includes('2000-01-07'))
  assert.ok(!text.includes('12:00'))
  assert.ok(!text.includes(birthChart(person.birth).day))
  assert.match(text,/当前未附图/)
  assert.throws(()=>familyConsultation({people:[],rooms:[]},'rooms'))
})
test('persisted family data rejects invalid births, room references, booleans and duplicate IDs',()=>{
  const data={people:[person],rooms:[room('room')]}
  assert.deepEqual(validateFamily(data),data)
  for(const invalid of [
    {...data,people:[person,person]},
    {...data,people:[{...person,birth:{date:'2100-01-01'}}]},
    {...data,people:[{...person,birth:{date:'2024-02-30'}}]},
    {...data,people:[{...person,roomId:'missing'}]},
    {...data,people:[{...person,needs:['invented']}]},
    {...data,rooms:[room('room',{quiet:'yes'})]},
  ])assert.throws(()=>validateFamily(invalid))
})
