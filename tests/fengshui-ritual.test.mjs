import test from 'node:test'
import assert from 'node:assert/strict'
import { ritualPlan, ritualStyles, ritualBudget, ritualText, renovationCalendarEntry } from '../src/fengshui-ritual.ts'
import { renovationActivities } from '../src/fengshui-dates.ts'

test('each renovation occasion has three distinct editable rituals with practical prerequisites',()=>{
  for(const activity of renovationActivities)for(const style of ritualStyles){
    const plan=ritualPlan(activity.id,style.id)
    assert.equal(plan.steps[0].detail,activity.preparation)
    assert.equal(new Set(plan.steps.map(s=>s.id)).size,plan.steps.length)
    assert.ok(plan.items.every(i=>i.unitPrice===''))
    assert.equal(plan.steps.some(s=>s.id==='agree'),style.id==='family')
    assert.equal(plan.steps.some(s=>s.id==='wish'),style.id!=='simple')
  }
  assert.match(ritualPlan('start','simple').steps.find(s=>s.id==='begin').detail,/专业人员操作/)
  assert.throws(()=>ritualPlan('unknown','simple'))
})
test('only selected and priced items enter budget while omissions and user notes survive export',()=>{
  const items=[{id:'a',name:'茶',quantity:3,unitPrice:'0.10',selected:true},{id:'b',name:'花',quantity:1,unitPrice:'',selected:true},{id:'c',name:'不买',quantity:5,unitPrice:'100',selected:false}]
  assert.deepEqual(ritualBudget(items),{total:.3,unpriced:1})
  const text=ritualText('move','family','2026-12-20',items,'家人希望拍照',['gather'],['wish'])
  assert.match(text,/☑ 3\. 家人到齐/)
  assert.ok(!text.includes('留一张合照，写一句心愿'))
  assert.match(text,/另有 1 项未计价/)
  assert.match(text,/家人希望拍照/)
  for(const unitPrice of ['-1','NaN','1.001','<script>'])assert.throws(()=>ritualBudget([{...items[0],unitPrice}]))
  assert.throws(()=>ritualBudget([{...items[0],quantity:0}]))
})
test('calendar export is a valid all-day event with exclusive end date and escaped folded Chinese text',()=>{
  const text=renovationCalendarEntry('2026-12-31','入宅,准备;事项','第一行\n'+'家人喜欢的仪式'.repeat(50))
  assert.match(text,/DTSTART;VALUE=DATE:20261231/)
  assert.match(text,/DTEND;VALUE=DATE:20270101/)
  assert.match(text,/SUMMARY:入宅\\,准备\\;事项/)
  assert.ok(text.split('\r\n').every(line=>Buffer.byteLength(line)<=75))
  assert.match(text,/DESCRIPTION:第一行\\n/)
  assert.throws(()=>renovationCalendarEntry('2026-02-30','无效',''))
})
