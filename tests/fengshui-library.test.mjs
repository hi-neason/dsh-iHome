import test from 'node:test'
import assert from 'node:assert/strict'
import { reviewLibrary, reviewRooms, reviewStages, selectReviewRules, libraryProgress, stageReminder, furnishingScenes, traditionQuestions } from '../src/fengshui-library.ts'
import { checklist } from '../src/fengshui-checklist.ts'
import { prepareTaskChange, validateTaskBoard } from '../src/task-model.ts'

test('renovation library covers 100 distinct evidence-based rules and retains the original check IDs and topics', () => {
  assert.equal(reviewLibrary.length,100)
  assert.equal(new Set(reviewLibrary.map(r=>r.id)).size,100)
  assert.equal(new Set(reviewLibrary.map(r=>r.title)).size,100)
  assert.deepEqual(reviewRooms.map(room=>reviewLibrary.filter(r=>r.room===room).length),[10,12,6,10,15,8,8,8,5,18])
  for (const old of checklist) assert.equal(reviewLibrary.find(r=>r.id===old.id)?.topic,old.topic)
  for (const r of reviewLibrary) {
    assert.ok(reviewStages.includes(r.stage))
    assert.ok(r.evidence.trim())
    assert.ok(r.advice.trim())
  }
  for (const stage of reviewStages) assert.ok(selectReviewRules('','',stage).length>0)
})

test('library filters combine room, stage, and search words without changing the source list', () => {
  const kitchen = selectReviewRules('水槽','厨房','水电交底')
  assert.ok(kitchen.some(r=>r.id==='kitchen-water'))
  assert.ok(kitchen.every(r=>r.room==='厨房'&&r.stage==='水电交底'))
  assert.deepEqual(selectReviewRules('一个不存在的检查项'),[])
  assert.ok(selectReviewRules('床头 开窗').some(r=>r.id==='bed-head'))
  assert.equal(reviewLibrary.length,100)
})

test('manual progress keeps known unique IDs and rejects untrusted or stale entries', () => {
  assert.deepEqual(libraryProgress(['bed-head','bad','bed-head',null,2,'orientation']),['bed-head','orientation'])
  assert.deepEqual(libraryProgress({['bed-head']:true}),[])
  assert.deepEqual(libraryProgress(null),[])
})

test('stage reminders use calendar dates, preserve existing tasks, and are idempotent', () => {
  const reminder=stageReminder('水电交底','2027-01-02',3,'home-1')
  assert.equal(reminder.dueDate,'2026-12-30')
  assert.match(reminder.notes,/来源会话 home-1/)
  assert.match(reminder.notes,/检查灶台与水槽是否好用/)
  assert.doesNotMatch(reminder.notes,/检查客厅高柜防倾倒/)
  const existing={id:'other',title:'已有任务',dueDate:'2027-01-01',notes:'保留',completed:false}
  const board=validateTaskBoard({revision:4,tasks:[existing]})
  const change=prepareTaskChange(board,{action:'create',expectedRevision:4,...reminder})
  assert.equal(change.changed,true)
  assert.deepEqual(change.next.tasks[0],existing)
  assert.equal(prepareTaskChange(change.next,{action:'create',expectedRevision:4,...reminder}).changed,false)
  assert.equal(stageReminder('入住前','2028-03-01',1).dueDate,'2028-02-29')
  assert.equal(stageReminder('入住前','2027-01-02',0).dueDate,'2027-01-02')
  for (const args of [['不存在','2027-01-01',3],['水电交底','2027-02-29',3],['水电交底','',3],['水电交底','2027-01-01',-1],['水电交底','2027-01-01',31],['水电交底','2027-01-01',1.5]]) {
    assert.throws(()=>stageReminder(...args))
  }
})

test('furnishing questions cover the ten requested actions with evidence prompts', () => {
  assert.equal(furnishingScenes.length,10)
  assert.equal(new Set(furnishingScenes.map(s=>s.title)).size,10)
  for(const s of furnishingScenes){assert.ok(s.query.length>25);assert.ok(s.needs.length>8)}
  assert.ok(traditionQuestions.some(s=>s.title.includes('父母')))
  assert.ok(traditionQuestions.every(s=>s.tradition && s.reality && s.ask))
})
