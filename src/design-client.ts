import { requestIHome } from './ihome-http.ts'
import { validateDesignState, type DesignCommand, type DesignState } from './design-model.ts'

export async function loadDesigns(since?: number): Promise<DesignState | undefined> {
  const response = await requestIHome(since === undefined ? 'designs' : 'designs?since=' + since)
  if (response.status === 204) return undefined
  return validateDesignState(await response.json())
}
export async function changeDesign(command: DesignCommand, signal?: AbortSignal): Promise<DesignState> {
  const response = await requestIHome('designs', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(command), signal,
  })
  return validateDesignState(await response.json())
}
