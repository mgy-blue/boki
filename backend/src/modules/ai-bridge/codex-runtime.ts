import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { lstat, mkdir, readdir, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { promisify } from 'node:util'
import { createZstdDecompress } from 'node:zlib'
import { BadRequestException, ForbiddenException } from '@nestjs/common'
import { getCompanyContext } from '../../common/company/company-context'

// 固定官方发行版，按需下载。压缩文件和解压后的可执行文件均按发布页 SHA-256 校验。
const version = '0.179.0'
const url = 'https://github.com/openai/codex/releases/download/rust-v' + version + '/codex-x86_64-pc-windows-msvc.exe.zst'
const compressedHash = 'e8ab0eff86a910b793bb3dc814651d7aec02d4d99765e1525376881bad648e45'
const exeHash = 'a6820f2e507da17ca63f7d27b0ab1dae8481895f99f8f3192924c6c0fddd2213'

function dataRoot() {
  if (process.env.BOKI_DEV_MANAGED === '1' && process.env.DB_DATABASE) {
    return resolve(dirname(process.env.DB_DATABASE), '..', 'chatgpt')
  }
  return join(process.env.LOCALAPPDATA || join(homedir(), '.local', 'share'), 'BOKI', 'chatgpt')
}

export function accountHome() {
  const ctx = getCompanyContext()
  if (!ctx?.userId || !ctx.localRequest) {
    throw new ForbiddenException('请在安装 BOKI 的电脑上登录并选择记账公司后使用 ChatGPT 订阅')
  }
  // 同一电脑上的不同 BOKI 用户也不能共用登录态。路径中不使用传入的账号名。
  return join(dataRoot(), 'accounts', createHash('sha256').update(ctx.userId).digest('hex'))
}

export const canDownload = process.platform === 'win32' && process.arch === 'x64'
function managedPath() {
  return join(dataRoot(), 'runtime', version, 'codex.exe')
}

const run = promisify(execFile)
const versions = new Map<string, { stamp: string; version: Promise<string> }>()

async function inspectVersion(program: string) {
  const file = await lstat(program).catch(() => null)
  if (!file?.isFile()) return ''
  const stamp = [file.ino, file.size, file.mtimeMs].join(':')
  const previous = versions.get(program)
  if (previous?.stamp === stamp) return previous.version
  const probe = run(program, ['--version'], {
    windowsHide: true, timeout: 4000, maxBuffer: 4096, cwd: dirname(program),
    env: { SystemRoot: process.env.SystemRoot, LOCALAPPDATA: process.env.LOCALAPPDATA },
  }).then(({ stdout }) => /^codex-cli (\d+\.\d+\.\d+)$/.exec(stdout.trim())?.[1] ?? '')
    .catch(() => {
      versions.delete(program)
      return ''
    })
  versions.set(program, { stamp, version: probe })
  return probe
}

// 旧 CLI 会让同一账号只收到旧模型。只查看官方安装位置，按版本号选择，避免依赖 PATH 顺序。
export async function codexRuntime() {
  if (process.platform !== 'win32') return { program: 'codex', version: '' }
  const candidates = [managedPath()]
  const local = process.env.LOCALAPPDATA
  if (local) {
    candidates.push(join(local, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'))
    const desktop = join(local, 'OpenAI', 'Codex', 'bin')
    const folders = await readdir(desktop, { withFileTypes: true }).catch(() => [])
    for (const folder of folders) {
      if (folder.isDirectory() && /^[a-f0-9]{16}$/i.test(folder.name)) {
        candidates.push(join(desktop, folder.name, 'codex.exe'))
      }
    }
  }
  const runtimes = await Promise.all(candidates.map(async program => ({ program, version: await inspectVersion(program) })))
  const compare = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })
  return runtimes.filter(r => r.version && compare(r.version, version) >= 0)
    .sort((a, b) => compare(b.version, a.version))[0] ?? null
}

async function download() {
  const target = managedPath()
  await mkdir(dirname(target), { recursive: true })
  const partial = target + '.' + randomUUID()
  const archive = partial + '.zst'
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(180000) })
    if (!response.ok || !response.body) throw new Error()
    const hash = createHash('sha256')
    let size = 0
    await pipeline(response.body, async function* (chunks) {
      for await (const chunk of chunks) {
        size += chunk.length
        if (size > 103254469) throw new Error()
        hash.update(chunk)
        yield chunk
      }
    }, createWriteStream(archive, { flags: 'wx' }))
    if (hash.digest('hex') !== compressedHash) throw new Error()
    const binary = createHash('sha256')
    const decode = createZstdDecompress()
    decode.on('data', chunk => binary.update(chunk))
    await pipeline(createReadStream(archive), decode, createWriteStream(partial, { flags: 'wx' }))
    if (binary.digest('hex') !== exeHash) throw new Error()
    await rename(partial, target)
  } catch {
    throw new BadRequestException('Codex 组件下载或校验失败，请检查 GitHub 连接和磁盘空间后重试')
  } finally {
    await Promise.all([archive, partial].map(file => rm(file, { force: true })))
  }
}

let installing: Promise<void> | undefined

export async function installRuntime() {
  accountHome()
  if (await codexRuntime()) return
  if (!canDownload) throw new BadRequestException('此平台请先安装官方 Codex CLI')
  installing ??= download().finally(() => { installing = undefined })
  await installing
}
