import { canonicalThreeAddon, loadThreeAddonLibraries } from './three-addon-library.ts'
import { validateThreeProject, type ThreeProject } from './three-project.ts'

const builtin = new Set(['three', 'three/addons/controls/OrbitControls.js', 'three/addons/geometries/RoundedBoxGeometry.js', 'three/addons/loaders/GLTFLoader.js'])

function resolveImport(project: ThreeProject, file: string, specifier: string, addons: Set<string>): string {
  const addon = canonicalThreeAddon(specifier)
  if (addon) { addons.add(addon); return addon }
  if (builtin.has(specifier)) return specifier
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    throw new Error('未提供本地模块 ' + specifier + '。可以使用 three、内置 addons 或工程内的相对路径。')
  }
  const parts = file.split('/').slice(0, -1)
  for (const segment of specifier.split('/')) {
    if (segment === '.') continue
    if (segment === '..') {
      if (!parts.length) throw new Error('引用超出工程目录：' + specifier)
      parts.pop()
    } else parts.push(segment)
  }
  const target = parts.join('/')
  if (project.assets && Object.hasOwn(project.assets, target)) return '@ihome/asset/' + target
  if (!Object.hasOwn(project.files, target)) throw new Error('找不到工程文件 ' + target)
  return '@ihome/project/' + target
}

/** Parse only. Project modules execute in the isolated preview, never on the DSH host. */
export interface PreparedThreeProject extends ThreeProject { libraries?: Record<string,string> }
export async function prepareProjectModules(input: ThreeProject, options: { libraryDirectory?: string } = {}): Promise<PreparedThreeProject> {
  const moduleAddons = new Map<string, Set<string>>()
  const moduleImports = new Map<string, Set<string>>()
  const project = validateThreeProject(input)
  const { default: ts } = await import('typescript')
  const output: Record<string, string> = {}
  const files = Object.entries(project.files)
  const sources = new Map(files.map(([path, code]) => [path,
    ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS)]))
  const program = ts.createProgram([...sources.keys()], { allowJs: true, noResolve: true, noLib: true, target: ts.ScriptTarget.Latest }, {
    getSourceFile: path => sources.get(path), fileExists: path => sources.has(path), readFile: path => sources.get(path)?.text,
    getDefaultLibFileName: () => '', writeFile: () => {}, getCurrentDirectory: () => '',
    getDirectories: () => [], getCanonicalFileName: path => path, useCaseSensitiveFileNames: () => true, getNewLine: () => '\n',
  })
  for (const [path, source] of sources) {
    const addons = new Set<string>()
    const dependencies = new Set<string>()
    moduleAddons.set(path, addons)
    moduleImports.set(path, dependencies)
    const position = (offset: number) => {
      const { line, character } = source.getLineAndCharacterOfPosition(offset)
      return path + ':' + (line + 1) + ':' + (character + 1)
    }
    const [diagnostic] = program.getSyntacticDiagnostics(source)
    if (diagnostic) throw new Error(position(diagnostic.start ?? 0) + ' ' + ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'))
    const edits: { start: number, end: number, text: string }[] = []
    function walk(node: import('typescript').Node) {
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'URL') {
        const [relative, base] = node.arguments ?? []
        if (relative && ts.isStringLiteralLike(relative) && base && ts.isPropertyAccessExpression(base) &&
            base.name.text === 'url' && ts.isMetaProperty(base.expression) && base.expression.keywordToken === ts.SyntaxKind.ImportKeyword) {
          const start = node.getStart(source)
          try {
            const resolved = resolveImport(project, path, relative.text, addons)
            if (!resolved.startsWith('@ihome/asset/')) throw new Error('此 URL 需要工程内本地素材。')
            edits.push({ start, end: node.end, text: 'new URL(globalThis.__ihomeProjectAssets[' + JSON.stringify(resolved.slice('@ihome/asset/'.length)) + '])' })
          } catch (error) {
            throw new Error(position(start) + ' ' + (error instanceof Error ? error.message : String(error)))
          }
          return
        }
      }
      let specifier: import('typescript').Node | undefined
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) specifier = node.moduleSpecifier
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) specifier = node.arguments[0]
      if (specifier) {
        const start = specifier.getStart(source)
        if (!ts.isStringLiteralLike(specifier)) throw new Error(position(start) + ' 动态 import 需要明确的工程文件名。')
        try {
          const target = resolveImport(project, path, specifier.text, addons)
          if (target.startsWith('@ihome/project/')) dependencies.add(target.slice('@ihome/project/'.length))
          if (target !== specifier.text) edits.push({ start, end: specifier.end, text: JSON.stringify(target) })
        } catch (error) {
          throw new Error(position(start) + ' ' + (error instanceof Error ? error.message : String(error)))
        }
      }
      ts.forEachChild(node, walk)
    }
    walk(source)
    let offset = 0
    const chunks: string[] = []
    for (const edit of edits) {
      chunks.push(source.text.slice(offset, edit.start), edit.text)
      offset = edit.end
    }
    output[path] = chunks.join('') + source.text.slice(offset)
  }
  const addons = new Set<string>(), visited = new Set<string>()
  function collect(path: string): void {
    if (visited.has(path)) return
    visited.add(path)
    for (const id of moduleAddons.get(path) ?? []) addons.add(id)
    for (const dependency of moduleImports.get(path) ?? []) collect(dependency)
  }
  collect(project.entry)
  const libraries = await loadThreeAddonLibraries(addons, options.libraryDirectory)
  return { ...project, files: output, ...(Object.keys(libraries).length ? {libraries} : {}) }
}
