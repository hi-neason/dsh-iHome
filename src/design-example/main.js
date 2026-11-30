import * as THREE from 'three'
import { makeMaterials } from './lib/materials.js'
import { architecture } from './architecture.js'
import { furnish } from './rooms/interior.js'
import { landscape } from './garden/landscape.js'

// Optional furnished courtyard example; all geometry and textures are generated locally.
export function createScene({ scene, renderer, camera, floors }) {
  const m = makeMaterials()
  const home = new THREE.Group()
  home.name = '庭院之家 · 示例方案'
  home.userData.floorId = floors[0].id
  home.position.y = floors[0].elevation
  scene.add(home)
  landscape(home, m)
  const building = architecture(home, m)
  furnish(building, m)
  home.traverse((object) => {
    object.userData.floorId = floors[0].id
  })
  const ambient = new THREE.HemisphereLight(0xfff6e5, 0x758c87, 2.1)
  scene.add(ambient)
  const sun = new THREE.DirectionalLight(0xffe8cb, 3.2)
  sun.position.set(-8, 15, 9)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.left = -14
  sun.shadow.camera.right = 14
  sun.shadow.camera.top = 14
  sun.shadow.camera.bottom = -14
  sun.shadow.camera.near = 0.5
  sun.shadow.camera.far = 45
  sun.shadow.normalBias = 0.035
  sun.shadow.bias = -0.00015
  sun.target.position.set(0, 0, 1)
  scene.add(sun, sun.target)
  const fill = new THREE.DirectionalLight(0xc8e0ed, 1.15)
  fill.position.set(10, 7, -6)
  scene.add(fill)
  scene.background = new THREE.Color(0xece9e1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  camera.position.set(18, 19, 23)
  camera.lookAt(0, 0.3, 1)
}
