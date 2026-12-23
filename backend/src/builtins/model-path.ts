import { statSync } from 'node:fs'
import { join, resolve } from 'node:path'

export function builtinModelDir(relativePath: string, override?: string): string {
  return override ? resolve(override) : resolve(__dirname, '..', '..', 'models', relativePath)
}

export function missingModelFiles(directory: string, files: Record<string, string>): string[] {
  return Object.values(files).filter(name => {
    const stat = statSync(join(directory, name), { throwIfNoEntry: false })
    return !stat?.isFile() || stat.size === 0
  })
}
