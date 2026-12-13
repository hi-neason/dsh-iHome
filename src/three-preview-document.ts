import type { PreparedThreeProject } from './three-project-client'
import type { DesignFloor } from './design-model'

export interface ThreePreviewPayload {
  project: PreparedThreeProject
  floors: Pick<DesignFloor, 'id' | 'name' | 'elevation' | 'height'>[]
  mode: 'plan' | 'space'
  floorId: string
  allFloors: boolean
  capturePlan?: boolean
}

/** No user code runs in the parent document. All source is inert JSON until the iframe imports it. */
export function threePreviewDocument(payload: ThreePreviewPayload, runtime: string): string {
  const data = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; connect-src data: blob:; font-src 'none'; media-src 'none'; object-src 'none'; frame-src 'none'; worker-src 'none'; base-uri 'none'; form-action 'none'">
<style>html,body{margin:0;width:100%;height:100%;overflow:hidden;color-scheme:light dark;font:13px system-ui;background:light-dark(#eff0eb,#202623);color:light-dark(#272c28,#ecefe9)}#app,#root{position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;pointer-events:none}#app:not(:empty),#root:not(:empty){pointer-events:auto}canvas{display:block;width:100%;height:100%;touch-action:none}.controls{z-index:2;position:absolute;right:10px;bottom:10px;display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end;max-width:calc(100% - 20px)}button{font:inherit;border:1px solid light-dark(#cbd0c9,#4b554e);color:inherit;background:light-dark(#fafbf7,#242c27);border-radius:6px;padding:7px 10px;cursor:pointer}button:disabled{opacity:.55;cursor:wait}button:focus-visible{outline:2px solid #ae8f69;outline-offset:2px}#status{z-index:3;position:absolute;inset:20px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;white-space:pre-wrap;overflow-wrap:anywhere;text-align:center;padding:16px;background:light-dark(#fafbf7ed,#202623ef);border-radius:8px}#status[hidden]{display:none}#status p{max-height:70%;overflow:auto;margin:0}#hint{z-index:2;position:absolute;top:10px;left:12px;pointer-events:none;font-size:11px;opacity:.7}</style></head><body>
<div id="app"></div><div id="root"></div><canvas id="ihome-runtime-canvas" aria-label="${payload.mode === 'plan' ? '房屋平面模型' : '房屋立体模型'}"></canvas><span id="hint"></span><div class="controls"><button id="zoom-in" aria-label="放大模型">＋</button><button id="zoom-out" aria-label="缩小模型">−</button><button id="fit">适应画布</button><button id="export" disabled>导出 GLB</button></div><div id="status" role="status"><p>正在加载本地模型…</p></div>
<script id="project-data" type="application/json">${data}</script><script>${runtime.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
}
