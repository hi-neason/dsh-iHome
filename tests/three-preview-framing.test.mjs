import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { previewVisibleBounds, framePreviewCamera } from '../src/three-preview-framing.ts'

function assertFramed(camera, bounds) {
  for (const x of [bounds.min.x,bounds.max.x]) for (const y of [bounds.min.y,bounds.max.y]) for (const z of [bounds.min.z,bounds.max.z]) {
    const point = new THREE.Vector3(x,y,z).project(camera)
    assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && Math.abs(point.z) <= 1, JSON.stringify(point))
  }
}
test('wide to narrow to wide framing keeps every corner in view and preserves the orbit direction', () => {
  const bounds = new THREE.Box3(new THREE.Vector3(30,-3,50),new THREE.Vector3(48,5,60))
  const camera = new THREE.PerspectiveCamera(40,1,.05,5000), target = new THREE.Vector3(39,1,55)
  camera.position.copy(target).add(new THREE.Vector3(-10,7,4))
  const direction = camera.position.clone().sub(target).normalize()
  for (const [width,height] of [[1100,620],[390,620],[1400,600]]) {
    framePreviewCamera(camera,target,bounds,width,height)
    assertFramed(camera,bounds)
    assert.ok(camera.position.clone().sub(target).normalize().distanceTo(direction)<1e-10)
  }
})
test('orthographic viewport resizing fits the entire footprint including nonzero elevations', () => {
  const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,5000), target = new THREE.Vector3()
  const bounds = new THREE.Box3(new THREE.Vector3(-20,10,-2),new THREE.Vector3(20,13,2))
  for (const [width,height] of [[1100,600],[390,700],[1300,650]]) {
    framePreviewCamera(camera,target,bounds,width,height)
    assertFramed(camera,bounds)
  }
})
test('visible bounds account for every instance transform and ignore hidden floor groups', () => {
  const root = new THREE.Group(), floor = new THREE.Group()
  floor.position.set(100,3,50)
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(2,2,2),new THREE.MeshBasicMaterial(),2)
  mesh.setMatrixAt(0,new THREE.Matrix4().makeTranslation(-10,1,0))
  mesh.setMatrixAt(1,new THREE.Matrix4().makeTranslation(10,1,5))
  floor.add(mesh);root.add(floor)
  const hidden = new THREE.Group();hidden.visible=false
  const far = new THREE.Mesh(new THREE.BoxGeometry(1000,1000,1000),mesh.material)
  hidden.add(far);root.add(hidden)
  assert.deepEqual(previewVisibleBounds(root).min.toArray(),[89,3,49])
  assert.deepEqual(previewVisibleBounds(root).max.toArray(),[111,5,56])
  mesh.setMatrixAt(1,new THREE.Matrix4().makeTranslation(20,1,5))
  assert.equal(previewVisibleBounds(root).max.x,121)
  mesh.geometry.dispose();far.geometry.dispose();mesh.material.dispose()
})
