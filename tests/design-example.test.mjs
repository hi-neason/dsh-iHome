import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { threePreviewPlugin } from '../scripts/three-preview-build.mjs'
import { posix } from 'node:path'
import * as THREE from 'three'

const bundle = await build({ entryPoints: ['src/design-example/index.ts'], plugins: [threePreviewPlugin()], bundle: true, format: 'esm', platform: 'node', write: false })
const { courtyardProject } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'))

test('optional courtyard project loads real nested ES modules and builds furnished finite geometry', async () => {
  const result = await build({ entryPoints: [courtyardProject.entry], bundle: true, format: 'esm', platform: 'node', write: false,
    plugins: [{ name: 'example-files', setup(build) {
      build.onResolve({ filter: /.*/ }, args => {
        if (args.path === 'three') return { path: import.meta.resolve('three'), external: true }
        return { path: args.importer ? posix.normalize(posix.join(posix.dirname(args.importer), args.path)) : args.path, namespace: 'project' }
      })
      build.onLoad({ filter: /.*/, namespace: 'project' }, args => ({ contents: courtyardProject.files[args.path], loader: 'js' }))
    } }],
  })
  const { createScene } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'))
  const scene = new THREE.Scene(), renderer = { shadowMap: {} }, camera = new THREE.PerspectiveCamera()
  createScene({ scene, renderer, camera, floors: [{ id: 'example-ground', elevation: 0 }] })
  const home = scene.getObjectByName('庭院之家 · 示例方案')
  assert.ok(home)
  let meshes = 0, instancedTrees = 0, leafInstances = 0
  home.traverse(object => {
    if (!object.isMesh) return
    meshes++
    if (object.isInstancedMesh) { instancedTrees++; leafInstances += object.count; assert.ok(object.instanceColor) }
    assert.equal(object.userData.floorId, 'example-ground')
    assert.ok(Array.from(object.geometry.attributes.position.array).every(Number.isFinite))
  })
  assert.equal(instancedTrees, 4)
  assert.equal(leafInstances, 4032)
  assert.ok(home.getObjectByName('暖红色庭院枫树'))
  assert.ok(meshes < 1000, 'leaves use instancing rather than thousands of individual meshes')
  assert.ok(meshes > 300, 'the furnished scene includes actual furniture and landscape geometry')
  assert.ok(new THREE.Box3().setFromObject(home).getSize(new THREE.Vector3()).x > 12)
  assert.ok(scene.children.some(object => object.isDirectionalLight && object.castShadow))
  assert.equal(renderer.shadowMap.enabled, true)
  assert.ok(Object.keys(courtyardProject.files).some(path => path.includes('/')))
  const geometries = new Set(), materials = new Set(), textures = new Set()
  scene.traverse(object => { if (object.isMesh) { geometries.add(object.geometry); materials.add(object.material); if (object.material.map) textures.add(object.material.map) } })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) material.dispose()
  for (const texture of textures) {
    assert.equal(texture.minFilter, THREE.LinearMipmapLinearFilter)
    assert.equal(texture.generateMipmaps, true)
    assert.ok(texture.anisotropy > 1)
    texture.dispose()
  }
})
