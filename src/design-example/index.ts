import type { ThreeProject } from '../three-project'
import mainSource from './main.js?source'
import materialsSource from './lib/materials.js?source'
import geometrySource from './lib/geometry.js?source'
import architectureSource from './architecture.js?source'
import interiorSource from './rooms/interior.js?source'
import landscapeSource from './garden/landscape.js?source'

/** An optional sample, never an assumption about the owner's real home. */
export const courtyardProject: ThreeProject = {
  entry: 'main.js',
  files: {
    'main.js': mainSource,
    'lib/materials.js': materialsSource,
    'lib/geometry.js': geometrySource,
    'architecture.js': architectureSource,
    'rooms/interior.js': interiorSource,
    'garden/landscape.js': landscapeSource,
  },
}
