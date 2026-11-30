import * as THREE from 'three'

/** World-space geometry bounds, including transformed instances and only visible subtrees. */
export function previewVisibleBounds(root: THREE.Object3D): THREE.Box3 {
  const bounds = new THREE.Box3()
  root.updateMatrixWorld(true)
  root.traverseVisible(node => {
    if (node instanceof THREE.InstancedMesh) {
      node.computeBoundingBox()
      if (node.boundingBox) bounds.union(node.boundingBox.clone().applyMatrix4(node.matrixWorld))
    } else if (node instanceof THREE.Mesh || node instanceof THREE.Line || node instanceof THREE.Points) {
      node.geometry.computeBoundingBox()
      if (node.geometry.boundingBox) bounds.union(node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld))
    }
  })
  return bounds
}

/** Reframe for the actual viewport while preserving the user's perspective viewing direction. */
export function framePreviewCamera(
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera,
  target: THREE.Vector3, inputBounds: THREE.Box3, width: number, height: number,
): void {
  const bounds = inputBounds.isEmpty() ? new THREE.Box3(new THREE.Vector3(-5, 0, -4), new THREE.Vector3(5, 3, 4)) : inputBounds
  const center = bounds.getCenter(new THREE.Vector3()), size = bounds.getSize(new THREE.Vector3())
  const aspect = Math.max(width, 1) / Math.max(height, 1)
  const direction = camera.position.clone().sub(target)
  if (direction.lengthSq() < 1e-10) direction.set(1, 1, 1.3)
  direction.normalize()
  target.copy(center)
  camera.zoom = 1
  if (camera instanceof THREE.OrthographicCamera) {
    const halfHeight = Math.max(size.x / aspect, size.z, 1) * .55
    camera.left = -halfHeight * aspect; camera.right = halfHeight * aspect
    camera.top = halfHeight; camera.bottom = -halfHeight
    camera.up.set(0, 0, -1)
    camera.position.set(center.x, bounds.max.y + Math.max(size.length(), 10) * 2, center.z)
    camera.far = Math.max(5000, size.length() * 6)
  } else {
    camera.aspect = aspect
    const right = new THREE.Vector3().crossVectors(camera.up, direction)
    if (right.lengthSq() < 1e-10) right.set(1, 0, 0)
    right.normalize()
    const up = new THREE.Vector3().crossVectors(direction, right).normalize()
    const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2), horizontal = vertical * aspect
    let distance = 1
    for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
      const point = new THREE.Vector3(x, y, z).sub(center)
      const near = point.dot(direction)
      distance = Math.max(distance, near + Math.abs(point.dot(right)) / horizontal,
        near + Math.abs(point.dot(up)) / vertical, near + camera.near * 2)
    }
    distance *= 1.1
    camera.position.copy(center).addScaledVector(direction, distance)
    camera.far = Math.max(5000, distance * 4 + size.length())
  }
  camera.lookAt(center)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
}
