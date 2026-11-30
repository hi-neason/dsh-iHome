import * as THREE from 'three'
function texture(kind) {
  const size = 256,
    pixels = new Uint8Array(size * size * 4)
  let seed = 731
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const u = x / size,
        v = y / size
      const grain =
        kind === 'wood'
          ? Math.sin(u * 70 + Math.sin(v * 6.283) * 1.4) * 3 +
            Math.sin(u * 170 + Math.sin(v * 12.566) * 2) * 1.1
          : kind === 'grass'
            ? Math.sin(u * 12.566) * Math.cos(v * 18.85) * 2.8 + Math.sin((u + v) * 31.416) * 1.2
            : Math.sin(u * 12.566) * Math.cos(v * 12.566) * 0.9
      const noise = (random() - 0.5) * (kind === 'wood' ? 1.4 : kind === 'grass' ? 2 : 1)
      const base = kind === 'wood' ? [177, 139, 99] : kind === 'grass' ? [112, 140, 86] : [224, 218, 204]
      for (let c = 0; c < 3; c++) pixels[i + c] = Math.max(0, Math.min(255, base[c] + grain + noise))
      pixels[i + 3] = 255
    }
  const map = new THREE.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(kind === 'wood' ? 1 : 3, kind === 'wood' ? 1 : 3)
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 8
  map.colorSpace = THREE.SRGBColorSpace
  map.needsUpdate = true
  return map
}
const material = (color, roughness = 0.75, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra })
export function makeMaterials() {
  return {
    plaster: material(0xf1e9da),
    cut: material(0xd7d0c1),
    floor: material(0xffffff, 0.72, { map: texture('stone') }),
    wood: material(0xffffff, 0.62, { map: texture('wood') }),
    darkWood: material(0x70513c),
    grass: material(0xffffff, 1, { map: texture('grass') }),
    stone: material(0xc8c4b7),
    soil: material(0x544538),
    charcoal: material(0x303c39),
    metal: material(0x293b36, 0.4, { metalness: 0.4 }),
    cream: material(0xf4eee2),
    linen: material(0xd5cbb6),
    sage: material(0x8c9b7c),
    rust: material(0xc47b55),
    navy: material(0x435a61),
    leaf: material(0x648454),
    leafLight: material(0x829f63),
    leafDark: material(0x3e6547),
    trunk: material(0x80624a),
    glass: material(0xa7c5c3, 0.15, { transparent: true, opacity: 0.32, metalness: 0.15 }),
    brass: material(0xc3a267, 0.36, { metalness: 0.6 }),
    porcelain: material(0xf9f7f0, 0.25),
    water: material(0x82aaa5, 0.22, { transparent: true, opacity: 0.7 }),
    glow: material(0xffd68d, 0.5, { emissive: 0xffc478, emissiveIntensity: 0.8 }),
    rug: material(0xc3b9a4),
    pink: material(0xe6ad97),
  }
}
