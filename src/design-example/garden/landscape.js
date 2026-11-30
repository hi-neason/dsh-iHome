import * as THREE from 'three'
import { box, roundBox, cylinder, sphere, groupAt, plant } from '../lib/geometry.js'
function tree(parent, m, x, z, size = 1, autumn = false) {
  const g = groupAt(parent, x, 0, z, 0, autumn ? '暖红色庭院枫树' : '疏密树冠庭院乔木')
  cylinder(g, m.trunk, 0.065 * size, 0.13 * size, 2.2 * size, 0, 1.1 * size, 0, 10)
  let seed = Math.floor((x + 20) * 101 + (z + 20) * 53)
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  const leafMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 })
  const count = 14 * 72
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), leafMaterial, count)
  leaves.name = autumn ? '枫叶实例簇' : '绿叶实例簇'
  leaves.castShadow = true
  leaves.receiveShadow = true
  const dummy = new THREE.Object3D(),
    color = new THREE.Color(),
    up = new THREE.Vector3(0, 1, 0)
  const palette = autumn
    ? [0x9e4538, 0xb95d3d, 0xc47748, 0x803e36, 0xc98b55]
    : [0x526f3d, 0x789653, 0x405d38, 0x91a868, 0x637e43]
  let index = 0
  for (let branch = 0; branch < 14; branch++) {
    const angle = branch * 2.399,
      radius = 0.52 + random() * 0.45
    const end = new THREE.Vector3(
      Math.cos(angle) * radius,
      2.15 + random() * 1.03,
      Math.sin(angle) * radius,
    ).multiplyScalar(size)
    const start = new THREE.Vector3(0, (1.12 + random() * 0.5) * size, 0),
      delta = end.clone().sub(start)
    const twig = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014 * size, 0.042 * size, delta.length(), 7),
      m.trunk,
    )
    twig.position.copy(start).add(end).multiplyScalar(0.5)
    twig.quaternion.setFromUnitVectors(up, delta.clone().normalize())
    twig.castShadow = true
    g.add(twig)
    for (let j = 0; j < 72; j++) {
      const az = random() * Math.PI * 2,
        h = random() * 2 - 1,
        rr = Math.cbrt(random()) * 0.48 * size
      const radial = Math.sqrt(1 - h * h) * rr
      dummy.position
        .copy(end)
        .add(new THREE.Vector3(Math.cos(az) * radial, h * rr * 0.74, Math.sin(az) * radial))
      dummy.rotation.set((random() - 0.5) * 1.7, az, (random() - 0.5) * 1.7)
      const length = (0.105 + random() * 0.095) * size
      dummy.scale.set(length * 0.58, length * 0.1, length)
      dummy.updateMatrix()
      leaves.setMatrixAt(index, dummy.matrix)
      color.setHex(palette[Math.floor(random() * palette.length)])
      color.multiplyScalar(0.91 + random() * 0.18)
      leaves.setColorAt(index++, color)
    }
  }
  leaves.instanceMatrix.needsUpdate = true
  leaves.instanceColor.needsUpdate = true
  g.add(leaves)
  cylinder(g, m.soil, 0.48 * size, 0.48 * size, 0.035, 0, 0.02, 0)
  return g
}
function fence(parent, m, x, z, w, rotation = 0) {
  const g = groupAt(parent, x, 0, z, rotation, '木栅栏')
  for (let i = 0; i <= Math.floor(w / 0.15); i++)
    box(g, m.wood, 0.09, 0.95, 0.045, -w / 2 + i * 0.15, 0.49, 0)
  for (const y of [0.2, 0.75]) box(g, m.darkWood, w, 0.07, 0.05, 0, y, -0.04)
  for (const px of [-w / 2, w / 2]) box(g, m.charcoal, 0.1, 1.08, 0.1, px, 0.54, 0)
}
export function landscape(parent, m) {
  const g = groupAt(parent, 0, 0, 0, 0, '花园与户外起居')
  box(g, m.stone, 15.7, 0.35, 14.3, 0, -0.23, 1.25, '庭院基座')
  box(g, m.grass, 15.3, 0.06, 13.9, 0, -0.025, 1.25, '草坪')
  // Low boundary and a front opening for the path.
  fence(g, m, 0, -5.65, 15.2)
  fence(g, m, -7.6, 1.25, 13.8, Math.PI / 2)
  fence(g, m, 7.6, 1.25, 13.8, Math.PI / 2)
  fence(g, m, -4.3, 8.15, 6.5)
  fence(g, m, 4.4, 8.15, 6.4)
  box(g, m.soil, 1.0, 0.1, 10.5, -6.8, 0.04, 0.5)
  box(g, m.soil, 1.0, 0.1, 10.5, 6.8, 0.04, 0.5)
  for (let i = 0; i < 12; i++) {
    for (const x of [-6.8, 6.8]) {
      const z = -4.6 + i * 0.9
      sphere(g, i % 2 ? m.leaf : m.leafDark, 0.32, x, 0.26, z, 1, 0.75, 1)
      if (i % 3 === 0) sphere(g, m.pink, 0.13, x, 0.5, z)
    }
  }
  tree(g, m, -6.2, -4.6, 0.95)
  tree(g, m, 6.3, -4.55, 1.05)
  tree(g, m, 6.3, 5.7, 0.95, true)
  tree(g, m, -6.45, 6.8, 0.78)
  // Offset concrete stepping stones lead to the front threshold.
  for (let i = 0; i < 6; i++) {
    const z = 3.25 + i * 0.81
    box(g, m.stone, 1.35, 0.09, 0.62, 0.35, 0.045, z, '踏步石')
  }
  // Deck and pergola to the left of the path.
  box(g, m.darkWood, 4.65, 0.14, 3.2, -3.3, 0.07, 5.35, '户外木平台')
  for (let i = 0; i < 20; i++) box(g, m.wood, 0.215, 0.025, 3.16, -5.52 + i * 0.234, 0.15, 5.35)
  for (const x of [-5.35, -1.3])
    for (const z of [3.95, 6.75]) box(g, m.darkWood, 0.14, 2.65, 0.14, x, 1.45, z, '廊架立柱')
  for (const x of [-5.35, -1.3]) box(g, m.wood, 0.16, 0.18, 3.4, x, 2.73, 5.35)
  for (let i = 0; i < 12; i++) box(g, m.wood, 4.5, 0.1, 0.09, -3.3, 2.87, 3.82 + i * 0.28, '廊架格栅')
  const seat = groupAt(g, -4.3, 0.17, 5.45, 0, '户外休闲沙发')
  box(seat, m.darkWood, 1.8, 0.32, 0.75, 0, 0.28, 0)
  roundBox(seat, m.cream, 1.77, 0.13, 0.72, 0, 0.5, 0)
  roundBox(seat, m.linen, 1.8, 0.46, 0.13, 0, 0.7, 0.32)
  for (const x of [-0.65, 0.65]) roundBox(seat, m.sage, 0.4, 0.35, 0.12, x, 0.73, 0.2)
  cylinder(g, m.charcoal, 0.44, 0.44, 0.06, -2.9, 0.63, 5.5)
  cylinder(g, m.metal, 0.12, 0.16, 0.43, -2.9, 0.39, 5.5)
  plant(g, m, -2.9, 0.67, 5.5, 0.26)
  plant(g, m, -5.3, 0.17, 4.15, 0.6)
  plant(g, m, -1.42, 0.17, 6.48, 0.6)
  // Pebble bed and a low reflecting basin give the right garden an intentional focal point.
  box(g, m.stone, 3.7, 0.08, 2.5, 3.65, 0.04, 5.05)
  box(g, m.charcoal, 2.45, 0.26, 1.32, 3.65, 0.18, 5.05)
  box(g, m.water, 2.22, 0.025, 1.1, 3.65, 0.32, 5.05, '浅水景')
  for (let i = 0; i < 15; i++) {
    const a = i * 2.399
    const r = 1.55 + (i % 3) * 0.15
    sphere(g, m.stone, 0.12, 3.65 + Math.cos(a) * r, 0.14, 5.05 + Math.sin(a) * 1.05, 1.5, 0.65, 1)
  }
  for (const [x, z] of [
    [1.45, 7],
    [5.7, 7],
    [-0.85, 7.35],
  ]) {
    box(g, m.charcoal, 0.09, 0.58, 0.09, x, 0.29, z)
    box(g, m.glow, 0.13, 0.1, 0.13, x, 0.55, z)
  }
  return g
}
