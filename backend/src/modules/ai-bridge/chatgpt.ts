import { BadRequestException, ServiceUnavailableException } from '@nestjs/common'
import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { accountHome, codexRuntime, canDownload } from './codex-runtime'

export const chatGptProvider = {
  id: 'chatgpt',
  name: 'ChatGPT 订阅（Codex）',
  // AI 插件 1.x 用非空 baseURL 判断是否填写完整。此标识不参与 HTTP 请求。
  baseURL: 'codex://chatgpt',
  model: 'auto',
  keyRequired: false,
  local: false,
}

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

// 仅传递 CLI 定位、用户登录和网络所需的环境，避免继承 BOKI 密钥或 API 计费凭据。
function environment(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { CODEX_HOME: home }
  for (const key of [
    'PATH', 'HOME', 'USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'SystemRoot', 'TEMP', 'TMP',
    'HTTPS_PROXY', 'HTTP_PROXY', 'ALL_PROXY', 'NO_PROXY', 'SSL_CERT_FILE',
  ]) {
    if (process.env[key]) env[key] = process.env[key]
  }
  return env
}

const credentials = ['-c', 'cli_auth_credentials_store="auto"']
const provider = ['-c', 'forced_login_method="chatgpt"', '-c', 'model_provider="openai"']
const modelId = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/

async function cliContext() {
  const home = accountHome()
  const runtime = await codexRuntime()
  if (!runtime) throw new BadRequestException('请先下载或更新 Codex 组件')
  const cwd = join(home, 'work')
  await mkdir(cwd, { recursive: true, mode: 0o700 })
  return { program: runtime.program, cwd, windowsHide: true, env: environment(home) }
}

async function cli(args: string[], timeout: number, input = '', signal?: AbortSignal): Promise<string> {
  const { program, ...options } = await cliContext()
  // exec --ignore-user-config 需要在子命令后指定凭据存储，
  // 否则 login status 能识别系统凭据，模型请求却没有携带登录信息。
  const argv = args[0] === 'exec' ? ['exec', ...credentials, ...args.slice(1)] : [...credentials, ...args]
  return new Promise((resolve, reject) => {
    const child = execFile(program, argv, {
      ...options, timeout, signal, maxBuffer: 1024 * 1024, encoding: 'utf8',
    }, (error, stdout, stderr) => {
      // 登录状态可能写在 stderr。不要把原始 CLI 输出或请求内容写入日志、返回前端。
      if (error?.code === 'ENOENT') return reject(new Error('请在 BOKI 服务所在电脑安装 Codex CLI'))
      if (error?.killed) return reject(new Error('Codex 请求超时，请检查网络或调大请求超时'))
      if (args[0] === 'login' && args[1] === 'status') {
        if (error || !/Logged in using ChatGPT/i.test(stdout + stderr)) {
          return reject(new Error('尚未登录，请使用自己的 ChatGPT 账号登录'))
        }
        return resolve('已通过 ChatGPT 登录 Codex')
      }
      if (args[0] === 'login' || args[0] === 'logout') {
        if (error) return reject(new Error('ChatGPT 登录操作未完成，请检查浏览器授权和网络后重试'))
        return resolve('')
      }
      if (error) {
        if (/missing bearer or basic authentication/i.test(stderr)) {
          return reject(new Error('Codex 未能读取当前账号的登录信息，请检查 Codex 组件版本并重新连接 ChatGPT'))
        }
        if (/\b401 Unauthorized\b|token_expired|token_invalidated/i.test(stderr)) {
          return reject(new Error('ChatGPT 授权未通过，请断开连接后重新登录'))
        }
        if (/quota|usage limit|rate limit|\b429\b/i.test(stderr)) return reject(new Error('请检查 ChatGPT 订阅额度，稍后重试'))
        if (/unsupported model|model .*not supported|model_not_found/i.test(stderr)) {
          return reject(new Error('当前订阅不支持此模型，请刷新状态后重新选择'))
        }
        return reject(new Error('Codex 调用失败，请检查 CLI 版本、登录状态、模型和网络'))
      }
      if (!stdout.trim()) return reject(new Error('Codex 未返回内容'))
      resolve(stdout.trim())
    })
    child.stdin?.on('error', () => { /* 启动失败由 execFile 回调处理 */ })
    child.stdin?.end(input, 'utf8')
  })
}

export interface SubscriptionModel {
  id: string
  name: string
  isDefault: boolean
}

/** 通过当前用户独立的 Codex 会话读取模型选择器信息，不启动对话，不开放监听端口。 */
export async function subscriptionProfile() {
  const { program, ...options } = await cliContext()
  const child = spawn(program, [
    'app-server', ...credentials, ...provider, '-c', 'features.plugins=false', '--listen', 'stdio://',
  ], { ...options, timeout: 16000, stdio: ['pipe', 'pipe', 'ignore'] })
  const lines = createInterface({ input: child.stdout })
  const send = (message: object) => child.stdin.write(JSON.stringify(message) + '\n')
  child.on('error', () => lines.close())
  child.stdin.on('error', () => lines.close())
  const models = new Map<string, SubscriptionModel>()
  let email = ''
  let id = 1
  try {
    send({ id, method: 'initialize', params: { clientInfo: { name: 'boki', version: '1.0.0' } } })
    for await (const line of lines) {
      const message = JSON.parse(line)
      if (message.id !== id || message.method) continue
      const result = message.result
      if (!result) break
      if (id === 1) {
        send({ method: 'initialized' })
        send({ id: ++id, method: 'account/read', params: { refreshToken: false } })
        continue
      }
      if (id === 2) {
        const account = result.account
        if (account?.type !== 'chatgpt') throw new BadRequestException('请先使用 ChatGPT 登录')
        if (typeof account.email === 'string') email = account.email
      } else {
        if (!Array.isArray(result.data)) break
        for (const item of result.data) {
          const key = item?.model
          if (item?.hidden || typeof key !== 'string' || key === 'auto' || !modelId.test(key)) continue
          if (item.inputModalities && !item.inputModalities.includes('text')) continue
          const name = typeof item.displayName === 'string' ? item.displayName.trim() : ''
          models.set(key, { id: key, name: name || key, isDefault: item.isDefault === true })
        }
        if (!result.nextCursor) return { email, models: [...models.values()] }
      }
      send({ id: ++id, method: 'model/list', params: {
        limit: 100, includeHidden: false, cursor: result.nextCursor ?? null,
      } })
    }
  } catch (err) {
    if (err instanceof BadRequestException) throw err
    // 不向浏览器或日志传递原始进程输出。
  } finally {
    lines.close()
    child.stdin.end()
  }
  if (email) return { email, models: [] }
  throw new ServiceUnavailableException('无法读取 ChatGPT 账号和模型，请检查 Codex 组件后刷新状态')
}

export async function subscriptionStatus() {
  const status = { loggedIn: false, installed: false, canDownload, local: true, version: '' }
  let home: string
  try {
    home = accountHome()
  } catch {
    return { ...status, local: false, message: '请在安装 BOKI 的电脑上登录并选择记账公司' }
  }
  const runtime = await codexRuntime()
  if (!runtime) return { ...status, message: canDownload ? '请下载或更新官方 Codex 组件' : '请安装或更新官方 Codex CLI' }
  status.installed = true
  status.version = runtime.version
  if (!existsSync(home)) return { ...status, message: '请使用自己的 ChatGPT 账号登录' }
  try {
    return { ...status, loggedIn: true, message: await cli(['login', 'status'], 5000) }
  } catch (err) {
    return { ...status, message: (err as Error).message }
  }
}

let signingIn = false

export async function changeLogin(action: 'login' | 'logout', signal?: AbortSignal) {
  accountHome()
  if (signingIn) throw new BadRequestException('已有登录操作在进行中，请稍后再试')
  signingIn = true
  try {
    await cli([action], action === 'login' ? 180000 : 15000, '', signal)
    return await subscriptionStatus()
  } catch (err) {
    throw new BadRequestException((err as Error).message)
  } finally {
    signingIn = false
  }
}

export function modelName(input: unknown): string {
  const model = typeof input === 'string' ? input.trim() : ''
  if (!model) return 'auto'
  if (!modelId.test(model)) {
    throw new BadRequestException('请选择有效的 Codex 模型')
  }
  return model
}

let active = 0

export async function subscriptionChat(messages: ChatMessage[], model: string, timeoutMs: number) {
  const selected = modelName(model)
  if (!Array.isArray(messages) || !messages.length ||
      messages.some(m => !m || !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string')) {
    throw new BadRequestException('ChatGPT 订阅仅支持文本消息')
  }
  const input = JSON.stringify(messages.map(({ role, content }) => ({ role, content })))
  if (Buffer.byteLength(input) > 256 * 1024) throw new BadRequestException('对话过长，请缩短后重试')
  if (active >= 2) throw new ServiceUnavailableException('ChatGPT 正在处理其他请求，请稍后重试')
  active++
  try {
    const status = await subscriptionStatus()
    if (!status.loggedIn) throw new Error(status.message)
    const args = [
      'exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check', '--sandbox', 'read-only',
      ...provider,
      '-c', 'approval_policy="never"', '-c', 'web_search="disabled"', '-c', 'project_doc_max_bytes=0',
      '-c', 'history.persistence="none"', '-c', 'shell_environment_policy.inherit="none"',
      ...['shell_tool', 'apps', 'plugins', 'hooks', 'multi_agent', 'memories', 'image_generation',
        'browser_use', 'computer_use', 'view_image', 'code_mode_host', 'skill_search']
        .flatMap(name => ['-c', 'features.' + name + '=false']),
    ]
    if (selected !== 'auto') args.push('--model', selected)
    // 业务输入只走标准输入，不拼接到命令行或配置中。
    return await cli([...args, '-'], Math.max(3000, Math.min(240000, timeoutMs || 60000)),
      '请按以下 JSON 消息数组完成一次文本对话。按 role 区分系统指令、用户和历史回复。' +
      '只返回最终助手消息正文，严格遵守指定输出格式，不访问文件、网络或工具。\n' + input)
  } catch (err) {
    throw new BadRequestException((err as Error).message)
  } finally {
    active--
  }
}
