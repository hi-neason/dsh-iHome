import assert from 'node:assert/strict'
import test from 'node:test'
import { scopedTools } from '../src/tool-registry.ts'
import { allowedExpertTools, isIHomeCoordinator } from '../src/expert-dispatch.ts'
import { iHomeWorkspacePath } from '../src/ihome-workspace-path.ts'

test('DSH registry lists and resolves the same tools for each live scope', () => {
  const sources = new Set()
  const tools = scopedTools({ include(source) { sources.add(source); return () => sources.delete(source) } })
  const read = { name: 'ihome_read_archive' }
  const write = { name: 'ihome_propose_need' }
  const consult = { name: 'ihome_consult_expert' }
  const dispose = tools.register(read, { when: context => allowedExpertTools(context).has(read.name) })
  tools.register(write, { when: context => allowedExpertTools(context).has(write.name) })
  tools.register(consult, { when: isIHomeCoordinator })
  function verify(scope, expected) {
    assert.deepEqual([...sources].flatMap(source => source.getAll(scope)), expected)
    for (const tool of [read, write, consult]) {
      const matches = [...sources].map(source => source.get(tool.name, scope)).filter(Boolean)
      assert.deepEqual(matches, expected.includes(tool) ? [tool] : [])
      if (matches.length) assert.equal(matches[0], tool)
    }
  }
  verify(undefined, [read, write, consult])
  verify({}, [])
  const header = { cwd: '/other', agentPreset: 'ihome-needs-analyst' }
  const agent = { session: { header } }
  verify(agent, [])
  header.cwd = iHomeWorkspacePath()
  verify(agent, [read, write, consult])
  header.agentPreset = 'standard'
  verify(agent, [read, write])
  const child = { session: { header: { ...header, parentSession: 'parent', delegationDepth: 1 },
    snapshotEvents: () => [{ type: 'subagent/descriptor', data: { version: 3, mode: 'continuable', provider: 'ihome-needs-expert' } }] } }
  verify(child, [read])
  dispose()
  verify(child, [])
  verify(agent, [write])
})
