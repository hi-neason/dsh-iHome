import test from 'node:test'
import assert from 'node:assert/strict'
import { mountFengJobs } from '../src/fengshui-job-host.ts'
import { checkMessage } from '../src/fengshui-job.ts'
import { mountExpertRequests } from '../src/expert-request.ts'
import { iHomeWorkspacePath } from '../src/ihome-workspace-path.ts'

const attachment = { attachmentId:'sha256:'+'e'.repeat(64), mediaType:'image/jpeg', bytes:24, width:80, height:90 }
const image = { type:'image', attachment }
const answer = JSON.stringify({findings:[{topic:'bed',checkId:'door-bed',title:'卧室',status:'check',
  observation:'开门可见床位。',advice:'现场核对视线。',points:[{x:.36,z:.5}]}]})

async function fixture() {
  let route, step, context, finish
  const jobs = new Map(), calls = []
  const agent = {session:{id:'root',header:{cwd:iHomeWorkspacePath()}}}
  const ctx = {
    agents:{get:key=>key==='root'?agent:undefined},
    workspaceRegistry:{archivedSessionIds:[]},
    connection:{fetch:{register(r){route=r;return ()=>{}}}},
    storageDomain:{async open({tables}) {
      const put = (k,v) => jobs.set(k,tables.jobs.valueSchema.parse(v)).get(k)
      return {table:()=>({get:key=>jobs.get(key),put,async update(k,fn){return put(k,fn(jobs.get(k)))}}),async close(){}}
    }},
    attachments:{async readImage(ref){assert.deepEqual(ref,attachment);return {data:new Uint8Array([1,2,3])}}},
    async effect(setup){await setup()},
    on(event,handler){assert.equal(event,'agent/pre-step');step=handler},
    systemPrompt:{context(provider){context=provider}},
    subagents:{async startActivation(spec){
      calls.push(spec)
      return {childId:spec.childId,result:new Promise(resolve=>{finish=resolve}),async dispose(){}}
    }},
  }
  mountExpertRequests(ctx,await mountFengJobs(ctx))
  const http=(data,query='sessionId=root')=>route.fetch(new Request('http://local/api/ihome/fengshui-check?'+query,
    data?{method:'POST',body:JSON.stringify(data)}:{}))
  return {calls,ctx,http,read:async()=> (await http()).json(), summary:()=>context.text({agent}),
    create:async()=> (await http({action:'create',name:'现代风 · 一层'})).json(),
    dispatch(id,parts=[image],signal=new AbortController().signal){
      const message={id,role:'user',source:{kind:'user'},content:[{type:'text',text:checkMessage(id)},...parts]}
      return step({agent,signal},async()=>({kind:'enter',messages:[message]}))
    },
    finish(text=answer,stopReason='completed'){finish({stopReason,output:[{type:'text',text}]})}}
}

test('only the matching native chat command starts a fengshui agent and publishes its completed findings', async()=>{
  const f=await fixture()
  const job=await f.create()
  assert.equal(job.status,'queued')
  assert.equal((await f.http({action:'create',name:'重复'})).status,409)
  assert.equal((await f.http({action:'done',findings:[]})).status,400)
  await f.dispatch('000000000000')
  assert.equal(f.calls.length,0)
  const routed=f.dispatch(job.id)
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.calls[0].provider,'ihome-fengshui-expert')
  assert.deepEqual(f.calls[0].prompt[1],image)
  assert.match(f.calls[0].prompt[0].text,/entry-sightline/)
  assert.equal((await f.read()).status,'running')
  assert.equal((await f.read()).findings,undefined)
  f.finish()
  await routed
  const saved=await f.read()
  assert.equal(saved.status,'done')
  assert.equal(saved.findings[0].checkId,'door-bed')
  assert.match(f.summary(),/已写回工作台/)
  assert.match(f.summary(),/报告共 10 项，建议复核 1 项、可以保留 0 项、待确认 9 项/)
  assert.equal((await f.http(null,'sessionId=root&preview='+job.id)).status,200)
  assert.equal((await f.http(null,'sessionId=root&preview=wrong')).status,404)
  await f.dispatch(job.id)
  assert.equal(f.calls.length,1)
})

test('queued and active checks can be cancelled without publishing late results or stopping unrelated chat turns',async()=>{
  const f=await fixture()
  const first=await f.create()
  await f.http({action:'cancel',id:first.id})
  await f.dispatch(first.id)
  assert.equal(f.calls.length,0)
  const job=await f.create()
  const parent=new AbortController()
  const step=f.dispatch(job.id,[image],parent.signal)
  await new Promise(resolve=>setImmediate(resolve))
  await f.http({action:'cancel',id:job.id})
  const replacement=await f.create()
  f.finish()
  await step
  assert.equal(f.calls[0].signal.aborted,true)
  assert.equal(parent.signal.aborted,false)
  assert.deepEqual(await f.read(),replacement)
})

test('invalid, incomplete and missing-image activations never produce a report',async()=>{
  for (const [output,reason] of [['not JSON','completed'],[answer,'aborted'],[answer,'error'],[null,'completed']]) {
    const f=await fixture()
    const job=await f.create()
    const step=f.dispatch(job.id,output ? [image] : [])
    if (output) {await new Promise(resolve=>setImmediate(resolve));f.finish(output,reason)}
    await step
    const result=await f.read()
    assert.equal(result.status,'failed')
    assert.equal(result.findings,undefined)
  }
})
test('only a live iHome root may access the check in that conversation',async()=>{
  const f=await fixture()
  assert.equal((await f.http(null,'sessionId=other')).status,403)
  f.ctx.workspaceRegistry.archivedSessionIds.push('root')
  assert.equal((await f.http({action:'create',name:'已归档'})).status,403)
})

test('multi-image task uses the selected scope and all ordered attachments, with a read-only capability check',async()=>{
  const f=await fixture()
  const caps=await f.http(null,'sessionId=root&capabilities=1')
  assert.equal((await caps.json()).reviewVersion,2)
  assert.equal(await f.read(),null)
  const review={ids:['door-bed'],kinds:['平面布置图','现场照片'],question:'门对床吗？',north:30}
  const job=await (await f.http({action:'create',name:'一层',review})).json()
  assert.deepEqual(job.review,review)
  const routed=f.dispatch(job.id,[image,image])
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(f.calls[0].prompt.length,3)
  assert.match(f.calls[0].prompt[0].text,/图2 现场照片/)
  assert.match(f.calls[0].prompt[0].text,/门对床吗/)
  assert.doesNotMatch(f.calls[0].prompt[0].text,/entry-sightline/)
  f.finish()
  await routed
  assert.equal((await f.read()).status,'done')
  assert.equal((await f.http(null,'sessionId=root&preview='+job.id+'&index=1')).status,200)
  assert.equal((await f.http(null,'sessionId=root&preview='+job.id+'&index=2')).status,404)
  assert.equal((await f.http({action:'create',baseId:'wrong',name:'二层'})).status,409)
  const retry=await (await f.http({action:'create',baseId:job.id,name:'一层调整',review})).json()
  assert.deepEqual(retry.baseline.rows,[{id:'door-bed',status:'check'}])
  await f.dispatch(retry.id,[image])
  assert.equal((await f.read()).status,'failed')
  assert.equal((await (await f.http(null,'sessionId=root&last=1')).json()).id,job.id)
  assert.equal((await f.http(null,'sessionId=other&last=1')).status,403)
  assert.equal(f.calls.length,1)
})

test('unsupported task input cannot fabricate a prior report or choose inaccessible image references',async()=>{
  const f=await fixture()
  for (const review of [{ids:['missing'],kinds:['平面布置图']},{ids:['door-bed'],kinds:['fake']},
    {ids:['door-bed'],kinds:Array(9).fill('现场照片')},{ids:[],kinds:['现场照片']}]){
    assert.equal((await f.http({action:'create',name:'一层',review})).status,400)
  }
  const job=await (await f.http({action:'create',name:'一层',baseline:{id:'wrong'},image:attachment})).json()
  assert.equal(job.baseline,undefined)
  assert.equal(job.image,undefined)
  assert.equal(await (await f.http(null,'sessionId=root&last=1')).json(),null)
})
