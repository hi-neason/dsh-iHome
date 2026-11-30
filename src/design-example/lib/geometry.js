import * as THREE from 'three'
export function mesh(group, geometry, material, x, y, z, name = '') {
  const object = new THREE.Mesh(geometry, material)
  object.position.set(x, y, z)
  object.name = name
  object.castShadow = true
  object.receiveShadow = true
  group.add(object)
  return object
}
export const box = (g, m, w, h, d, x, y, z, name = '') =>
  mesh(g, new THREE.BoxGeometry(w, h, d), m, x, y, z, name)
export function roundBox(g, m, w, h, d, x, y, z, name = '') {
  const r = Math.min(0.055, w / 5, h / 5, d / 5),
    a = w / 2 - r,
    b = h / 2 - r
  const s = new THREE.Shape()
  s.moveTo(-a + r, -b)
  s.lineTo(a - r, -b)
  s.quadraticCurveTo(a, -b, a, -b + r)
  s.lineTo(a, b - r)
  s.quadraticCurveTo(a, b, a - r, b)
  s.lineTo(-a + r, b)
  s.quadraticCurveTo(-a, b, -a, b - r)
  s.lineTo(-a, -b + r)
  s.quadraticCurveTo(-a, -b, -a + r, -b)
  const geometry = new THREE.ExtrudeGeometry(s, {
    depth: d - 2 * r,
    bevelEnabled: true,
    bevelSize: r,
    bevelThickness: r,
    bevelSegments: 3,
    steps: 1,
    curveSegments: 4,
  })
  geometry.translate(0, 0, -d / 2 + r)
  return mesh(g, geometry, m, x, y, z, name)
}
export const cylinder = (g, m, top, bottom, h, x, y, z, segments = 20) =>
  mesh(g, new THREE.CylinderGeometry(top, bottom, h, segments), m, x, y, z)
export function sphere(g, m, r, x, y, z, sx = 1, sy = 1, sz = 1) {
  const o = mesh(g, new THREE.SphereGeometry(r, 12, 9), m, x, y, z)
  o.scale.set(sx, sy, sz)
  return o
}
export function groupAt(parent, x, y, z, rotation = 0, name = '') {
  const g = new THREE.Group()
  g.position.set(x, y, z)
  g.rotation.y = rotation
  g.name = name
  parent.add(g)
  return g
}
export function plant(parent, m, x, y, z, size = 0.65) {
  const g = groupAt(parent, x, y, z, 0, '盆栽')
  cylinder(g, m.porcelain, size * 0.24, size * 0.18, size * 0.44, 0, size * 0.22, 0)
  cylinder(g, m.soil, size * 0.22, size * 0.22, 0.025, 0, size * 0.45, 0)
  for (let i = 0; i < 7; i++) {
    const a = i * 2.399
    const leaf = sphere(
      g,
      i % 2 ? m.leaf : m.leafDark,
      size * 0.2,
      Math.cos(a) * size * 0.2,
      size * (0.64 + (i % 3) * 0.12),
      Math.sin(a) * size * 0.2,
      0.52,
      1.8,
      0.7,
    )
    leaf.rotation.z = Math.cos(a) * 0.5
  }
  return g
}
export function chair(parent, m, x, z, rotation = 0) {
  const g = groupAt(parent, x, 0, z, rotation, '餐椅')
  for (const dx of [-0.21, 0.21])
    for (const dz of [-0.21, 0.21]) box(g, m.darkWood, 0.045, 0.45, 0.045, dx, 0.25, dz)
  roundBox(g, m.sage, 0.52, 0.11, 0.53, 0, 0.51, 0)
  roundBox(g, m.sage, 0.52, 0.48, 0.09, 0, 0.78, 0.23)
  return g
}
export function books(parent, m, x, y, z) {
  for (let i = 0; i < 4; i++)
    box(
      parent,
      [m.rust, m.linen, m.navy, m.cream][i],
      0.09,
      0.24 + (i % 2) * 0.05,
      0.19,
      x + i * 0.11,
      y + 0.12,
      z,
    )
}
