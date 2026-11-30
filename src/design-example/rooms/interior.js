import * as THREE from 'three'
import { box, roundBox, cylinder, sphere, groupAt, plant, chair, books } from '../lib/geometry.js'
export function furnish(parent, m) {
  const g = groupAt(parent, 0, 0, 0, 0, '室内家具与生活细节')
  // Open kitchen: pale sage cabinetry, oak slats, warm stone worktop.
  for (let i = 0; i < 5; i++) {
    box(g, m.sage, 0.87, 0.84, 0.65, -4.75 + i * 0.9, 0.42, -3.2)
    box(g, m.brass, 0.28, 0.025, 0.025, -4.75 + i * 0.9, 0.64, -2.86)
  }
  box(g, m.cream, 4.6, 0.08, 0.78, -2.95, 0.88, -3.18, '厨房台面')
  box(g, m.cream, 4.6, 0.58, 0.045, -2.95, 1.2, -3.54)
  box(g, m.charcoal, 0.88, 0.025, 0.49, -4.3, 0.935, -3.15, '灶台')
  for (const x of [-4.52, -4.1])
    for (const z of [-3.3, -3.02]) cylinder(g, m.metal, 0.115, 0.115, 0.015, x, 0.956, z)
  box(g, m.metal, 0.58, 0.02, 0.42, -1.45, 0.935, -3.15, '水槽')
  box(g, m.charcoal, 0.43, 0.022, 0.29, -1.45, 0.946, -3.15)
  const tap = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.018, 8, 16, Math.PI), m.brass)
  tap.rotation.y = Math.PI / 2
  tap.position.set(-1.45, 1.15, -3.4)
  g.add(tap)
  cylinder(g, m.brass, 0.018, 0.018, 0.22, -1.45, 1.04, -3.53)
  box(g, m.wood, 4.5, 0.07, 0.3, -2.95, 1.85, -3.4, '开放橡木层板')
  books(g, m, -4.6, 1.9, -3.38)
  plant(g, m, -1.15, 1.9, -3.38, 0.32)
  box(g, m.linen, 0.8, 2.1, 0.74, -0.2, 1.05, -3.16, '高柜冰箱')
  box(g, m.brass, 0.025, 0.5, 0.025, 0.07, 1.2, -2.77)
  box(g, m.wood, 2.3, 0.83, 0.83, -2.8, 0.415, -1.5, '岛台')
  box(g, m.cream, 2.48, 0.08, 1, -2.8, 0.87, -1.5)
  for (let i = 0; i < 13; i++) box(g, m.darkWood, 0.025, 0.74, 0.02, -3.88 + i * 0.18, 0.42, -0.974)
  for (const x of [-3.45, -2.25]) {
    cylinder(g, m.wood, 0.23, 0.23, 0.08, x, 0.66, -0.52)
    for (const dx of [-0.14, 0.14])
      for (const dz of [-0.14, 0.14]) box(g, m.metal, 0.025, 0.61, 0.025, x + dx, 0.305, -0.52 + dz)
  }
  cylinder(g, m.porcelain, 0.12, 0.1, 0.16, -2.5, 0.99, -1.45)
  sphere(g, m.rust, 0.085, -3.25, 0.98, -1.5)
  sphere(g, m.sage, 0.08, -3.08, 0.98, -1.5)
  // Living: generously scaled lounge, rug, layered tables and readable soft objects.
  box(g, m.rug, 3.8, 0.025, 2.55, -3.2, 0.025, 1.55, '客厅地毯')
  for (let i = 0; i < 12; i++) box(g, m.linen, 0.035, 0.005, 2.5, -4.9 + i * 0.3, 0.041, 1.55)
  const sofa = groupAt(g, -4.35, 0, 1.2, Math.PI / 2, '奶油色沙发')
  roundBox(sofa, m.cream, 2.75, 0.36, 0.93, 0, 0.32, 0)
  roundBox(sofa, m.linen, 2.75, 0.52, 0.18, 0, 0.72, -0.4)
  for (const x of [-1.31, 1.31]) roundBox(sofa, m.cream, 0.19, 0.55, 1, x, 0.57, 0)
  for (const x of [-0.86, 0, 0.86]) roundBox(sofa, m.cream, 0.8, 0.15, 0.72, x, 0.57, 0.04)
  for (const [x, mat] of [
    [-0.83, m.sage],
    [0.82, m.rust],
  ]) {
    const cushion = roundBox(sofa, mat, 0.47, 0.4, 0.14, x, 0.84, -0.22)
    cushion.rotation.x = -0.15
  }
  cylinder(g, m.wood, 0.6, 0.6, 0.07, -2.9, 0.43, 1.3)
  cylinder(g, m.darkWood, 0.19, 0.27, 0.39, -2.9, 0.215, 1.3)
  cylinder(g, m.cream, 0.38, 0.38, 0.055, -2.15, 0.33, 1.94)
  cylinder(g, m.darkWood, 0.13, 0.18, 0.29, -2.15, 0.17, 1.94)
  box(g, m.navy, 0.32, 0.035, 0.23, -3, 0.49, 1.3)
  cylinder(g, m.porcelain, 0.07, 0.06, 0.11, -2.65, 0.52, 1.25)
  plant(g, m, -2.15, 0.37, 1.94, 0.24)
  roundBox(g, m.rust, 0.65, 0.38, 0.65, -1.55, 0.23, 2.25, '脚凳')
  plant(g, m, -5, 0, 2.9, 0.85)
  // Dining placed between garden and kitchen.
  roundBox(g, m.wood, 1.0, 0.09, 1.9, 0.3, 0.78, 0.6, '餐桌')
  for (const x of [-0.03, 0.63])
    for (const z of [-0.13, 1.33]) box(g, m.darkWood, 0.07, 0.72, 0.07, x, 0.36, z)
  for (const z of [0.03, 1.17]) {
    chair(g, m, -0.52, z, -Math.PI / 2)
    chair(g, m, 1.12, z, Math.PI / 2)
  }
  for (const z of [0.05, 1.13])
    for (const x of [0.02, 0.58]) {
      cylinder(g, m.porcelain, 0.16, 0.16, 0.018, x, 0.843, z)
      box(g, m.linen, 0.12, 0.008, 0.2, x, 0.86, z)
    }
  cylinder(g, m.porcelain, 0.1, 0.14, 0.27, 0.3, 0.95, 0.6)
  sphere(g, m.leaf, 0.15, 0.3, 1.17, 0.6, 0.85, 1.2, 0.8)
  for (const z of [0.05, 1.15]) {
    cylinder(g, m.brass, 0.008, 0.008, 0.7, 0.3, 2.5, z)
    cylinder(g, m.linen, 0.23, 0.35, 0.24, 0.3, 2.03, z)
    cylinder(g, m.glow, 0.2, 0.2, 0.018, 0.3, 1.9, z)
  }
  // Quiet bedroom at rear right; cut-away partitions keep furniture visible.
  box(g, m.linen, 2.8, 0.025, 2.65, 3.5, 0.025, -1.9, '卧室地毯')
  roundBox(g, m.wood, 1.95, 0.3, 2.12, 3.55, 0.23, -2.0, '床架')
  roundBox(g, m.cream, 1.85, 0.24, 2.0, 3.55, 0.48, -2.0)
  roundBox(g, m.sage, 2.02, 1.05, 0.15, 3.55, 0.67, -3.05, '床头')
  roundBox(g, m.linen, 1.88, 0.08, 1.15, 3.55, 0.64, -1.52)
  for (const x of [3.08, 4.02]) roundBox(g, m.cream, 0.71, 0.18, 0.43, x, 0.68, -2.65)
  for (const x of [2.22, 4.87]) {
    box(g, m.wood, 0.5, 0.47, 0.48, x, 0.235, -2.75)
    cylinder(g, m.brass, 0.07, 0.1, 0.25, x, 0.64, -2.75)
    cylinder(g, m.linen, 0.14, 0.21, 0.22, x, 0.88, -2.75)
  }
  box(g, m.wood, 0.64, 2.35, 1.75, 5.06, 1.175, -1.45, '衣柜')
  for (const z of [-1.87, -1.02]) box(g, m.brass, 0.025, 0.34, 0.025, 4.72, 1.2, z)
  // Reading niche / study in the foreground, deliberately open to the cut-away.
  box(g, m.wood, 2.2, 0.08, 0.65, 3.7, 0.77, 1.0, '书桌')
  for (const x of [2.75, 4.65]) box(g, m.darkWood, 0.06, 0.73, 0.5, x, 0.365, 1.0)
  chair(g, m, 3.65, 1.75, 0)
  box(g, m.charcoal, 0.66, 0.4, 0.025, 3.65, 1.02, 0.85, '显示器')
  box(g, m.metal, 0.2, 0.025, 0.18, 3.65, 0.825, 0.93)
  books(g, m, 4.15, 0.82, 0.95)
  plant(g, m, 2.88, 0.82, 1.0, 0.32)
  box(g, m.wood, 2.15, 0.08, 0.3, 3.7, 1.76, 0.47)
  books(g, m, 3.1, 1.81, 0.47)
  return g
}
