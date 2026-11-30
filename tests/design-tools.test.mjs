import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { iHomeWorkspacePath } from '../src/ihome-workspace-path.ts'
const bundle = await build({ stdin: { contents: "export * from './src/design-tools.ts'; export * from './src/design-model.ts'", resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'esm', write: false, banner: { js: "import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; const __filename = fileURLToPath(" + JSON.stringify(import.meta.url) + "); const require = createRequire(" + JSON.stringify(import.meta.url) + ");" } })
const { mountDesignTools, prepareDesignProposal, createDesignState, applyDesignCommand } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString('base64')}`)
const execution = () => ({ agent: { session: { header: { cwd: iHomeWorkspacePath() } } }, signal: new AbortController().signal })
async function fixture(answer = '接受', onAsk = () => {}) {
  let state = createDesignState(), writes = 0, questions = 0
  const tools = {}
  await mountDesignTools({ ihomeDesigns: { read: () => structuredClone(state), async change(command, signal) { signal?.throwIfAborted(); state = applyDesignCommand(state, command); writes++; return state } },
    tools: { register(tool) { tools[tool.name] = tool; return () => {} } },
    userQuestions: { async ask(request) { questions++; onAsk({ request, mutate() { state.revision++ } }); return { answers: [{ id: request.questions[0].id, selected: [answer] }] } } }, effect: async setup => setup() })
  return { tools, state: () => state, writes: () => writes, questions: () => questions }
}
test('localized edits preserve attached assets and stable unrelated geometry', () => {
  const state = createDesignState(), floor = state.designs[0].model.floors[0]
  floor.reference = { assetId: 'sha256:' + 'a'.repeat(64), name: '底图', x: 0, z: 0, width: 10, depth: 8 }
  floor.assets = [{ id: 'asset', assetId: 'sha256:' + 'b'.repeat(64), name: '沙发', x: 0, z: 0, y: 0, scale: 1, rotation: 0 }]
  const proposal = prepareDesignProposal(state, { action: 'edit', expectedRevision: 0, operations: [{ entity: 'floor', action: 'upsert', id: floor.id, value: { name: '一楼' } }] })
  assert.deepEqual(proposal.command.model.floors[0].reference, floor.reference)
  assert.deepEqual(proposal.command.model.floors[0].assets, floor.assets)
  assert.equal(floor.name === '一楼', false)
  assert.match(proposal.summary, /一楼/)
  assert.throws(() => prepareDesignProposal(state, { action: 'edit', expectedRevision: 0, operations: [{ entity: 'wall', action: 'upsert', floorId: floor.id, id: 'wall', value: { name: '无效墙' } }] }))
})
test('design writes require accepted confirmation and CAS preserves concurrent updates', async () => {
  for (const answer of ['接受', '不接受']) {
    const f = await fixture(answer)
    const result = await f.tools.ihome_propose_design.execute({ action: 'create', expectedRevision: 0, name: '新方案' }, execution())
    assert.equal(result.status, answer === '接受' ? 'applied' : 'not_applied')
    assert.equal(f.writes(), answer === '接受' ? 1 : 0)
  }
  const f = await fixture('接受', ({ mutate }) => mutate())
  assert.equal((await f.tools.ihome_propose_design.execute({ action: 'create', expectedRevision: 0 }, execution())).status, 'conflict')
  assert.equal(f.writes(), 0)
  assert.equal(f.state().designs.length, 1)
})
test('stale, foreign and subagent requests cannot prompt or write; cancellation cannot write', async () => {
  const f = await fixture()
  const args = { action: 'create', expectedRevision: 0 }
  assert.equal((await f.tools.ihome_propose_design.execute({ ...args, expectedRevision: 1 }, execution())).status, 'conflict')
  const foreign = execution(); foreign.agent.session.header.cwd = '/tmp/other'
  await assert.rejects(f.tools.ihome_propose_design.execute(args, foreign))
  const child = execution(); Object.assign(child.agent.session.header, { origin: 'subagent', delegationDepth: 1, parentSession: 'parent' }); child.agent.session.snapshotEvents = () => [{ type: 'subagent/descriptor', data: { version: 3, mode: 'continuable', provider: 'ihome-floorplan-expert' } }]
  await assert.rejects(f.tools.ihome_propose_design.execute(args, child))
  assert.equal((await f.tools.ihome_read_design.execute({}, child)).revision, 0)
  assert.equal(f.questions(), 0)
  const controller = new AbortController(), cancelled = await fixture('接受', () => controller.abort())
  await assert.rejects(cancelled.tools.ihome_propose_design.execute(args, { ...execution(), signal: controller.signal }))
  assert.equal(cancelled.writes(), 0)
})

test('public design tools expose named schemes without snapshots or version fields', async () => {
  const f = await fixture()
  const current = await f.tools.ihome_read_design.execute({}, execution())
  assert.deepEqual(current, JSON.parse(JSON.stringify(current)))
  assert.equal(Object.hasOwn(current, 'versionId'), false)
  assert.equal(Object.hasOwn(current.designs[0], 'versions'), false)
  assert.equal(Object.hasOwn(f.tools.ihome_read_design.parameters.properties, 'versionId'), false)
  assert.deepEqual(f.tools.ihome_propose_design.parameters.properties.action.enum, ['create', 'edit', 'copy', 'rename', 'activate', 'undo'])
  await assert.rejects(f.tools.ihome_propose_design.execute({ action: 'snapshot', expectedRevision: 0 }, execution()))
  await f.tools.ihome_propose_design.execute({ action: 'copy', expectedRevision: 0, name: '客厅留白方案' }, execution())
  const copied = await f.tools.ihome_read_design.execute({}, execution())
  assert.equal(copied.name, '客厅留白方案')
  assert.equal(copied.designs.length, 2)
  assert.deepEqual(copied, JSON.parse(JSON.stringify(copied)))
})

test('renaming a scheme requires confirmation and preserves its geometry', async () => {
  const f = await fixture()
  const before = structuredClone(f.state().designs[0])
  const result = await f.tools.ihome_propose_design.execute({ action: 'rename', expectedRevision: 0, designId: before.id, name: '南向采光方案' }, execution())
  assert.equal(result.status, 'applied')
  assert.equal(f.state().designs[0].name, '南向采光方案')
  assert.deepEqual(f.state().designs[0].model, before.model)
  const declined = await fixture('不接受')
  const name = declined.state().designs[0].name
  assert.equal((await declined.tools.ihome_propose_design.execute({ action: 'rename', expectedRevision: 0, name: '不应保存' }, execution())).status, 'not_applied')
  assert.equal(declined.state().designs[0].name, name)
})

const sourceA = 'export function buildFloor(THREE) { const group = new THREE.Group(); const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 2.8, 0.15), new THREE.MeshStandardMaterial({color: 0xeeeeee})); wall.name = "客厅北墙"; wall.position.set(0, 1.4, -2); group.add(wall); return group; }'
const sourceB = sourceA.replace('BoxGeometry(4,', 'BoxGeometry(5,')
test('source edits replace only targeted floor geometry and retain references, assets and other floors', () => {
  const state = createDesignState(), floor = state.designs[0].model.floors[0]
  floor.walls = [{ id: 'old-wall', name: '旧墙', x1: 0, z1: 0, x2: 3, z2: 0, thickness: .2 }]
  floor.reference = { assetId: 'sha256:' + 'a'.repeat(64), name: '原图', x: 0, z: 0, width: 10, depth: 8 }
  const other = { id: 'other', name: '二楼', elevation: 3, height: 2.8, walls: [], openings: [], items: [] }
  state.designs[0].model.floors.push(other)
  const { command } = prepareDesignProposal(state, { action: 'edit', expectedRevision: 0, operations: [{ entity: 'floor', action: 'upsert', id: floor.id, value: { source: sourceA } }] })
  assert.equal(command.model.floors[0].source, sourceA)
  assert.deepEqual(command.model.floors[0].walls, [])
  assert.deepEqual(command.model.floors[0].reference, floor.reference)
  assert.deepEqual(command.model.floors[1], other)
  assert.equal(floor.walls.length, 1)
})
test('confirmed source create and second edit persist actual code and undo restores it', async () => {
  const f = await fixture()
  await f.tools.ihome_propose_design.execute({ action: 'create', expectedRevision: 0, name: '按图估算', model: { floors: [{ id: 'floor', name: '一楼', elevation: 0, height: 2.8, walls: [], openings: [], items: [], source: sourceA }] } }, execution())
  const designId = f.state().activeId
  const found = () => f.state().designs.find(d => d.id === designId)
  assert.equal(found().model.floors[0].source, sourceA)
  await f.tools.ihome_propose_design.execute({ action: 'edit', expectedRevision: 1, designId, operations: [{ entity: 'floor', action: 'upsert', id: 'floor', value: { source: sourceB } }] }, execution())
  assert.equal(found().model.floors[0].source, sourceB)
  await f.tools.ihome_propose_design.execute({ action: 'undo', expectedRevision: 2, designId }, execution())
  assert.equal(found().model.floors[0].source, sourceA)
  const { command } = prepareDesignProposal(f.state(), { action: 'edit', expectedRevision: 3, designId, operations: [{ entity: 'floor', action: 'upsert', id: 'floor', value: { elevation: 1 } }] })
  assert.equal(command.model.floors[0].source, sourceA)
  assert.equal(command.model.floors[0].elevation, 1)
  assert.throws(() => prepareDesignProposal(f.state(), { action: 'edit', expectedRevision: 3, designId, operations: [{ entity: 'wall', action: 'remove', floorId: 'floor', id: 'old-wall' }] }), /源码/)
})

test('geometry can be proposed and saved without room records, room labels or a reference image', async () => {
  const f = await fixture()
  const initial = f.state()
  const floor = initial.designs[0].model.floors[0]
  const source = `export function buildFloor(THREE) {
    const group = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4, 2.8, 0.15), new THREE.MeshStandardMaterial());
    wall.position.set(0, 1.4, 0);
    group.add(wall);
    return group;
  }`
  const result = await f.tools.ihome_propose_design.execute({
    action: 'edit', expectedRevision: initial.revision, designId: initial.activeId,
    operations: [{ entity: 'floor', action: 'upsert', id: floor.id, value: { source } }],
  }, execution())
  assert.equal(result.status, 'applied')
  assert.equal(f.questions(), 1)
  assert.equal(f.state().designs.length, 1)
  const updated = f.state().designs[0].model.floors[0]
  assert.deepEqual(updated, { ...floor, source })
})

test('source confirmation is readable, identifies actual floors and replacement, and never prints source', () => {
  const state = createDesignState(), floor = state.designs[0].model.floors[0]
  floor.walls = [{ id: 'wall', name: '旧墙', x1: 0, z1: 0, x2: 3, z2: 0, thickness: .2 }]
  const edit = prepareDesignProposal(state, { action: 'edit', expectedRevision: 0, description: '按附图生成客厅，门宽暂按90厘米估算。', operations: [{ entity: 'floor', action: 'upsert', id: floor.id, value: { source: sourceA } }] })
  assert.ok(edit.summary.includes(floor.name))
  assert.ok(edit.summary.includes(floor.id))
  assert.match(edit.summary, /将替换本层原有 1 面墙/)
  assert.match(edit.summary, /90厘米估算/)
  assert.equal(edit.summary.includes('buildFloor'), false)
  assert.equal(edit.summary.includes('BoxGeometry'), false)
  const withSource = applyDesignCommand(state, edit.command)
  const height = prepareDesignProposal(withSource, { action: 'edit', expectedRevision: 1, operations: [{ entity: 'floor', action: 'upsert', id: floor.id, value: { elevation: 3 } }] })
  assert.match(height.summary, /标高：0 → 3 米/)
  assert.equal(height.summary.includes('buildFloor'), false)
  const created = prepareDesignProposal(state, { action: 'create', expectedRevision: 0, name: '新命名方案', model: { floors: [{ ...floor, walls: [], source: sourceA }] } })
  assert.ok(created.summary.startsWith('方案：新命名方案'))
  assert.match(created.summary, /新增楼层/)
  assert.equal(created.summary.includes('buildFloor'), false)
  assert.throws(() => prepareDesignProposal(state, { action: 'create', expectedRevision: 0, description: 'x'.repeat(501) }), /500/)
})

test('existing imported assets can move, rotate and be removed without changing their content address', () => {
  let state = createDesignState(), floor = state.designs[0].model.floors[0]
  floor.source = sourceA
  floor.assets = [{ id: 'imported', name: '原模型', assetId: 'sha256:' + 'a'.repeat(64), x: 0, y: 0, z: 0, scale: 1, rotation: 0 }]
  const op = { entity: 'asset', action: 'upsert', floorId: floor.id, id: 'imported', value: { name: '客厅家具', x: 2, y: .1, z: 3, scale: 1.2, rotation: 90 } }
  const proposal = prepareDesignProposal(state, { action: 'edit', expectedRevision: 0, operations: [op] })
  const changed = proposal.command.model.floors[0]
  assert.equal(changed.assets[0].assetId, floor.assets[0].assetId)
  assert.equal(changed.assets[0].rotation, 90)
  assert.equal(changed.source, sourceA)
  for (const invalid of [{ ...op, id: 'missing' }, { ...op, value: { assetId: 'sha256:' + 'b'.repeat(64) } }]) assert.throws(() => prepareDesignProposal(state, { action: 'edit', expectedRevision: 0, operations: [invalid] }))
  state = applyDesignCommand(state, proposal.command)
  const removal = prepareDesignProposal(state, { action: 'edit', expectedRevision: 1, operations: [{ entity: 'asset', action: 'remove', floorId: floor.id, id: 'imported' }] })
  assert.deepEqual(removal.command.model.floors[0].assets, [])
  assert.equal(removal.command.model.floors[0].source, sourceA)
})

const projectEntry = "import * as THREE from 'three'; import { makeFurniture } from './furniture.js'; export async function createScene({scene,floors}) { for(const floor of floors){const group=new THREE.Group();group.userData.floorId=floor.id;group.position.y=floor.elevation;group.add(makeFurniture());scene.add(group);}return {update(time,delta){},dispose(){}}; }"
const furnitureModule = "import * as THREE from 'three'; export function makeFurniture(){return new THREE.Mesh(new THREE.BoxGeometry(2,1,1),new THREE.MeshStandardMaterial({color:0xeeeeee}));}"
const projectInit = [
 {entity:'project',action:'upsert',id:'project',value:{entry:'main.js'}},
 {entity:'file',action:'upsert',id:'main.js',value:{source:projectEntry}},
 {entity:'file',action:'upsert',id:'furniture.js',value:{source:furnitureModule}},
]
test('empty existing scheme accepts atomic ES module initialization then targeted file edits and undo',async()=>{
 const f=await fixture(),id=f.state().activeId
 const initial=await f.tools.ihome_propose_design.execute({action:'edit',designId:id,expectedRevision:0,operations:projectInit},execution())
 assert.equal(initial.status,'applied');assert.equal(f.state().designs.length,1)
 const before=structuredClone(f.state().designs[0].model)
 const read=await f.tools.ihome_read_design.execute({designId:id},execution())
 assert.equal(read.model.project.files['main.js'],projectEntry)
 assert.equal(read.model.project.files['furniture.js'],furnitureModule)
 const manifest=await f.tools.ihome_read_design.execute({designId:id,listFiles:true},execution())
 assert.deepEqual(manifest.files,['main.js','furniture.js'])
 assert.equal(manifest.model,undefined)
 assert.equal(manifest.revision,read.revision)
 const file=await f.tools.ihome_read_design.execute({designId:id,file:'furniture.js'},execution())
 assert.equal(file.source,furnitureModule)
 assert.equal(file.model,undefined)
 await assert.rejects(f.tools.ihome_read_design.execute({designId:id,file:'missing.js'},execution()), /找不到/)
 const replacement=furnitureModule.replace('2,1,1','3,1,1')
 const changed=await f.tools.ihome_propose_design.execute({action:'edit',designId:id,expectedRevision:1,operations:[{entity:'file',action:'upsert',id:'furniture.js',value:{source:replacement}}]},execution())
 assert.equal(changed.status,'applied')
 assert.equal(f.state().designs[0].model.project.files['main.js'],projectEntry)
 assert.equal(f.state().designs[0].model.project.files['furniture.js'],replacement)
 assert.equal((await f.tools.ihome_propose_design.execute({action:'undo',designId:id,expectedRevision:2},execution())).status,'applied')
 assert.deepEqual(f.state().designs[0].model,before)
})
test('entry replacement and file deletion validate the final atomic batch without mutating originals',()=>{
 const state=createDesignState()
 let proposal=prepareDesignProposal(state,{action:'edit',expectedRevision:0,operations:projectInit})
 let saved=applyDesignCommand(state,proposal.command)
 const before=structuredClone(saved)
 proposal=prepareDesignProposal(saved,{action:'edit',expectedRevision:1,operations:[
  {entity:'file',action:'upsert',id:'new.js',value:{source:'export function createScene() {}'}},
  {entity:'project',action:'upsert',id:'project',value:{entry:'new.js'}},
  {entity:'file',action:'remove',id:'main.js'},
 ]})
 assert.equal(proposal.command.model.project.entry,'new.js')
 assert.equal(proposal.command.model.project.files['main.js'],undefined)
 assert.equal(proposal.command.model.project.files['furniture.js'],furnitureModule)
 assert.deepEqual(saved,before)
 assert.throws(()=>prepareDesignProposal(saved,{action:'edit',expectedRevision:1,operations:[{entity:'file',action:'remove',id:'main.js'}]}),/入口/)
 assert.throws(()=>prepareDesignProposal(saved,{action:'edit',expectedRevision:1,operations:[{entity:'file',action:'upsert',id:'../escape.js',value:{source:''}}]}),/路径/)
})
test('invalid syntax or missing imports fail compilation before user confirmation and no data is written',async()=>{
 for(const code of ['export function createScene( {',"import x from './missing.js';export function createScene(){}"]){
  const f=await fixture()
  await assert.rejects(f.tools.ihome_propose_design.execute({action:'edit',expectedRevision:0,operations:[projectInit[0],{entity:'file',action:'upsert',id:'main.js',value:{source:code}}]},execution()), /main\.js/)
  assert.equal(f.questions(),0);assert.equal(f.writes(),0)
 }
})

test('per-file edits and entry updates preserve existing local project asset names and IDs',()=>{
 const state=createDesignState(),id='sha256:'+'a'.repeat(64)
 state.designs[0].model.project={entry:'main.js',files:{'main.js':'export function createScene() {}'},assets:{'textures/wood.jpg':id}}
 const proposal=prepareDesignProposal(state,{action:'edit',expectedRevision:0,operations:[
  {entity:'project',action:'upsert',id:'project',value:{entry:'next.js'}},
  {entity:'file',action:'upsert',id:'next.js',value:{source:"import wood from './textures/wood.jpg';export function createScene() {}"}},
  {entity:'file',action:'remove',id:'main.js'},
 ]})
 assert.deepEqual(proposal.command.model.project.assets,{'textures/wood.jpg':id})
 assert.deepEqual(state.designs[0].model.project.assets,proposal.command.model.project.assets)
 assert.equal(state.designs[0].model.project.entry,'main.js')
})
