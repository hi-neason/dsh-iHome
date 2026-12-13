type HostFetch = (input: string | URL, init: RequestInit) => Promise<Response>

/** Send plugin requests over the authenticated DSH desktop bridge or web session. */
export async function requestIHome(path: string, init: RequestInit = {}): Promise<Response> {
  const globals = globalThis as typeof globalThis & { __DSH_TRANSPORT__?: { fetch?: HostFetch } }
  const options: RequestInit = { credentials: 'same-origin', ...init }
  const url = 'api/ihome/' + path
  const response = globals.__DSH_TRANSPORT__?.fetch
    ? await globals.__DSH_TRANSPORT__.fetch(url, options)
    : await globalThis.fetch(url, options)
  if (response.ok) return response
  let message = response.status === 413 && path.startsWith('file?')
    ? '附件超过当前 DSH 宿主的请求大小上限，请拆分文件后上传。'
    : `iHome 暂时无法连接（${response.status}）。`
  try {
    const body = await response.json()
    if (typeof body?.error === 'string') message = body.error
  } catch { /* A bridge error can have a plain-text response. */ }
  if (response.status === 404 && path === 'agent-settings') {
    message = 'DSH 尚未加载 iHome 专家设置接口（404）。请完整退出并重新打开 DeepSeek Harness，再进入「设置 → iHome」。'
  }
  if (response.status === 404) {
    const route = path.split('?')[0]
    // Missing attachments and old job previews also return 404 on a healthy host.
    const feature = route === 'fengshui-reports' ? '评审档案'
      : route === 'fengshui-check' && !path.includes('&preview=') ? '对话检测'
      : route === 'fengshui-scan' ? '全屋识图'
      : route === 'fengshui-image' && init.method === 'POST' ? '图纸上传' : undefined
    if (feature) message = `当前宿主未提供「${feature}」接口（404）。请先保留未保存的内容，完整退出并重新打开 DeepSeek Harness，再进入 iHome → 风水大师。`
  }
  throw Object.assign(new Error(message), { status: response.status })
}
