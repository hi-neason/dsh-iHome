import type { SpatialFinding } from './fengshui-spatial.ts'

interface Bounds { x: number, z: number, width: number, depth: number }

export interface FindingSource {
  image: { bounds?: Bounds }
  findings: SpatialFinding[]
  scanState?: 'running' | 'complete' | 'checked'
}

// A rendered plan keeps its scale for measurement, but AI markers use image fractions.
export function findingBounds(source: FindingSource) {
  return source.scanState === 'complete' || source.scanState === 'checked' ? undefined : source.image.bounds
}

export function markerName(index: number): string {
  return (index >= 26 ? markerName(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + index % 26)
}

// Vision returns fractions of the full image. Geometry uses metres in x/z space.
// Normalisation here must not give a photograph a real-world measurement scale.
export function mapFindings(findings: SpatialFinding[], bounds?: Bounds) {
  let index = 0
  return findings.map(finding => {
    const points = finding.points.map(({ x, z }) => bounds
      ? { x: (x - bounds.x) / bounds.width, y: (z - bounds.z) / bounds.depth }
      : { x, y: z }
    ).filter(p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)
    const anchor = points.at(-1)
    return { finding, points, anchor, badge: anchor ? markerName(index++) : '' }
  })
}

export function findingIndex(findings: SpatialFinding[], bounds?: Bounds) {
  const items = mapFindings(findings, bounds).flatMap(({ anchor, finding, badge }) => anchor
    ? [badge + ' ' + finding.title.slice(0, 45) + '（左 ' + Math.round(anchor.x * 100) + '%、上 ' + Math.round(anchor.y * 100) + '%）'] : [])
  return items.length ? '工作台点位（待核对）' + items.join('，') : ''
}

export function reportMarkers(sources: (FindingSource & { imageId: string })[]) {
  const limit = Math.floor(24 / Math.max(1, sources.length))
  return sources.flatMap(s => mapFindings(s.findings, findingBounds(s)).flatMap(({ anchor, finding }) =>
    anchor ? [{ imageId: s.imageId, ...anchor, label: finding.title }] : []
  ).slice(0, limit))
}
