declare module 'node:path' { export function dirname(path: string): string }
declare module 'node:url' { export function fileURLToPath(url: string | URL): string }
declare module 'node:fs/promises' { export function readFile(path: string, encoding: 'utf8'): Promise<string> }
