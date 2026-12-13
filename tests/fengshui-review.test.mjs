import {test} from 'node:test'
import assert from 'node:assert/strict'
import {reviewLibrary} from '../src/fengshui-library.ts'
import {parseFengVision,reviewPrompt} from '../src/fengshui-vision.ts'
import {checkMessage,checkTaskId,validateJob} from '../src/fengshui-job.ts'
import {checkReport} from '../src/fengshui-check-report.ts'
import {readReview,compareReviews} from '../src/fengshui-review.ts'

const review=readReview({ids:reviewLibrary.map(r=>r.id), kinds:['平面布置图','天花吊顶图'],north:120,question:'请核对梁位。'})
const findings=reviewLibrary.map(r=>({checkId:r.id,topic:r.topic,title:r.title,observation:'待核对',advice:r.advice,points:[],status:'unknown'}))
test('full review round trips 100 scoped observations and sends only the fixed command',()=>{
  const prompt=reviewPrompt(review)
  assert.ok(prompt.length<=12000)
  assert.match(prompt,/图2 天花吊顶图/)
  for(const item of reviewLibrary)assert.ok(prompt.includes(item.id+' / '+item.topic))
  const data=parseFengVision(JSON.stringify({findings}),review)
  const id='0123456789af'
  const message=checkMessage(id,review,true)
  assert.equal(checkTaskId(message.slice('/风水大师 '.length)),id)
  assert.equal(checkTaskId(message.slice('/风水大师 '.length)+'无关指令'),undefined)
  const image={attachmentId:'sha256:'+'e'.repeat(64), mediaType:'image/jpeg',bytes:24,width:80,height:90}
  const job=validateJob({id,started:Date.now(),name:'A',status:'done',image,extras:[image],review,findings:data})
  const report=checkReport({...job,image:{},pins:[],measures:[],scanState:'checked'})
  assert.equal(report.rows.length,100)
  assert.equal(report.rows.filter(row=>row.findingIds.length).length,100)
  assert.equal(report.counts[2].count,100)
  assert.ok(report.body.length<60000)
})
test('a partial review shows its own missing evidence, never passes missing items or accepts out-of-scope rows',()=>{
  const limited={...review,ids:review.ids.slice(0,3)}
  assert.throws(()=>parseFengVision(JSON.stringify({findings:[findings[3]]}),limited))
  const data=parseFengVision(JSON.stringify({findings:[findings[1]]}),limited)
  const report=checkReport({review:limited,findings:data,name:'图',image:{},pins:[],measures:[],scanState:'checked'})
  assert.equal(report.rows.length,3)
  assert.match(report.note,/未返回的 2 项/)
  assert.ok(report.rows[0].observation.includes(reviewLibrary[0].evidence))
  assert.equal(report.rows[0].status,'unknown')
})
test('recheck distinguishes resolved, unresolved, new, unknown, and unmatched evidence',()=>{
  const rows=['check','check','keep','check','unknown','check'].map((status,i)=>({status,id:review.ids[i]}))
  const next=['keep','check','check','unknown','check'].map((status,i)=>({status,id:review.ids[i]}))
  assert.deepEqual(compareReviews({rows},next).map(c=>c.change),['已解决','仍需复核','新增问题','待补证','新确认问题','未对照'])
})
