import { mountFengJobs, type FengJobHost } from './fengshui-job-host'
import { mountArchive } from './archive-host'
import type { ArchiveHostContext } from './archive-host'
import { mountIHomeWorkspace, type WorkspaceHostContext } from './ihome-workspace'
import { mountDesignMedia, type MediaHost } from './design-media-host'
import { mountDesignTools, type DesignToolsContext } from './design-tools'
import { mountDesigns, type DesignHostContext } from './design-host'
import type { QuoteSourceHost } from './quote-source-host'
import { mountQuotes, type QuoteHostContext } from './quote-host'
import { mountTasks, type TaskHostContext } from './task-host'
import { mountExpenses, type ExpenseHostContext } from './expense-host'
import { mountAgentSettings, type AgentSettingsHostContext } from './agent-settings-host'
import { mountExpertRequests, type ExpertRequestContext } from './expert-request'
import { mountExpertDispatch, type ExpertDispatchContext } from './expert-dispatch'
import { mountFengshui, type FengHostContext } from './fengshui-host'
import { mountFengScan, type FengScanHost } from './fengshui-scan-host'
import { scopedTools, type HostTools } from './tool-registry'

export const name = 'ihome'
export const inject = ['storageDomain', 'connection', 'attachments', 'tools', 'userQuestions', 'workspaceRegistry', 'sessionController', 'sessionPersistence', 'sessions', 'systemPrompt', 'agentPresets', 'agents', 'subagents', 'llm']

type PluginContext = QuoteSourceHost & QuoteHostContext & ArchiveHostContext & WorkspaceHostContext & TaskHostContext & ExpenseHostContext & AgentSettingsHostContext & ExpertDispatchContext & ExpertRequestContext & DesignHostContext & DesignToolsContext & MediaHost & FengHostContext & FengScanHost & FengJobHost

export async function apply(host: Omit<PluginContext, 'tools'> & { tools: HostTools }): Promise<void> {
  const ctx: PluginContext = Object.create(host, { tools: { value: scopedTools(host.tools) } })
  await mountArchive(ctx)
  await mountTasks(ctx)
  await mountExpenses(ctx)
  await mountQuotes(ctx)
  await mountFengshui(ctx)
  mountFengScan(ctx)
  await mountDesigns(host)
  await mountDesignMedia(ctx)
  await mountDesignTools(ctx)
  await mountAgentSettings(host)
  mountExpertDispatch(ctx)
  mountExpertRequests(host, await mountFengJobs(ctx))
  await mountIHomeWorkspace(host)
}
