import { requestIHome } from './ihome-http.ts'
import { readDesignAsset } from './design-media-client.ts'
import type { ThreeProject } from './three-project.ts'

export interface PreparedThreeProject extends ThreeProject {
  assetUrls?: Record<string, string>
  libraries?: Record<string, string>
}

function asDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error ?? new Error('无法读取本地素材。'))
    reader.readAsDataURL(blob)
  })
}

export async function prepareThreeProject(project: ThreeProject, signal?: AbortSignal): Promise<PreparedThreeProject> {
  const response = await requestIHome('design-project-preview', {
    method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(project),
  })
  const prepared: PreparedThreeProject = await response.json()
  if (!project.assets) return prepared
  const urls = new Map<string, string>()
  const assetUrls: Record<string, string> = {}
  for (const [path, id] of Object.entries(project.assets)) {
    signal?.throwIfAborted()
    let url = urls.get(id)
    if (!url) {
      url = await asDataUrl(await readDesignAsset(id, signal))
      urls.set(id, url)
    }
    assetUrls[path] = url
  }
  return { ...prepared, assetUrls }
}
