import * as THREE from 'three'
import { box, groupAt } from './lib/geometry.js'
function windowPanel(g, m, x, y, z, width, height) {
  box(g, m.glass, width, height, 0.045, x, y, z, '窗玻璃')
  for (const dx of [-width / 2, 0, width / 2]) box(g, m.charcoal, 0.045, height + 0.08, 0.075, x + dx, y, z)
  for (const dy of [-height / 2, height / 2]) box(g, m.charcoal, width + 0.08, 0.045, 0.075, x, y + dy, z)
}
export function architecture(parent, m) {
  const g = groupAt(parent, 0, 0.12, 0, 0, '剖切住宅建筑')
  box(g, m.cut, 11.5, 0.22, 7.6, 0, -0.11, -0.05, '建筑台基')
  box(g, m.floor, 11.12, 0.035, 7.12, 0, 0.018, -0.05, '室内地面')
  // Rear wall has a real large window opening, not glass laid over solid wall.
  box(g, m.plaster, 11.4, 0.9, 0.2, 0, 0.45, -3.7)
  box(g, m.plaster, 11.4, 0.4, 0.2, 0, 2.65, -3.7)
  for (const [x, w] of [
    [-5.2, 1],
    [-0.55, 2.05],
    [5.1, 1.2],
  ])
    box(g, m.plaster, w, 1.55, 0.2, x, 1.675, -3.7)
  windowPanel(g, m, -2.9, 1.65, -3.7, 3.5, 1.5)
  windowPanel(g, m, 3.0, 1.65, -3.7, 3.0, 1.5)
  box(g, m.plaster, 0.2, 2.85, 7.5, -5.6, 1.425, -0.05, '西侧墙')
  // Reduced front/right perimeter explicitly depicts an architectural cutaway.
  box(g, m.cut, 0.2, 0.42, 7.5, 5.6, 0.21, -0.05, '东侧剖切墙')
  box(g, m.cut, 11.3, 0.22, 0.17, 0, 0.11, 3.65, '前侧剖切墙')
  // Bedroom partition leaves a generous doorway at the front.
  box(g, m.plaster, 0.14, 2.7, 2.35, 1.55, 1.35, -2.45, '卧室隔墙')
  box(g, m.wood, 0.16, 0.07, 2.4, 1.55, 2.735, -2.45)
  box(g, m.cut, 3.95, 0.7, 0.14, 3.6, 0.35, -0.45, '卧室前侧剖切墙')
  box(g, m.wood, 2.05, 0.12, 0.16, 3.65, 1.65, 0.4, '书房展示层板')
  for (const x of [-5.48, 5.48]) box(g, m.wood, 0.03, 0.09, 7.1, x, 0.08, -0.05)
  box(g, m.wood, 11.1, 0.09, 0.03, 0, 0.08, -3.58)
  // Artwork above living area, visible against the far-left wall.
  const art = groupAt(g, -5.46, 1.65, 1.15, Math.PI / 2, '抽象挂画')
  box(art, m.darkWood, 1.1, 0.85, 0.05, 0, 0, 0)
  box(art, m.cream, 1.02, 0.77, 0.025, 0, 0, 0.04)
  box(art, m.rust, 0.4, 0.42, 0.015, -0.18, 0.04, 0.065)
  box(art, m.sage, 0.3, 0.55, 0.015, 0.22, -0.04, 0.065)
  return g
}
