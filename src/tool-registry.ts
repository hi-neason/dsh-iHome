import type { IHomeToolContext } from './ihome-workspace-path.ts'

type Scope = IHomeToolContext['agent']
interface ToolSource {
  get(name: string, scope?: Scope): unknown
  getAll(scope?: Scope): readonly unknown[]
}
export interface HostTools {
  include(source: ToolSource): () => void
}

export function scopedTools(host: HostTools) {
  return {
    register<Tool extends { name: string }>(tool: Tool, options: { when(context: IHomeToolContext): boolean }) {
      const visible = (scope: Scope) => scope === undefined || options.when({ agent: scope })
      return host.include({
        get: (name, scope) => name === tool.name && visible(scope) ? tool : undefined,
        getAll: scope => visible(scope) ? [tool] : [],
      })
    },
  }
}
