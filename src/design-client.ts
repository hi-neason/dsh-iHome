import { requestIHome } from './ihome-http.ts'
import { validateDesignState, type DesignCommand, type DesignState } from './design-model.ts'

export async function loadDesigns(since?: number, retry = false): Promise<DesignState | undefined> {
  const query = retry ? '?retry=1' : since === undefined ? '' : '?since=' + since
  const response = await requestIHome('designs' + query)
  if (response.status === 204) return undefined
  return validateDesignState(await response.json())
}
export async function changeDesign(command: DesignCommand, signal?: AbortSignal): Promise<DesignState> {
  const response = await requestIHome('designs', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(command), signal,
  })
  return validateDesignState(await response.json())
}
