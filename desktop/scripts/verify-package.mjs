/** 验证桌面暂存产物在隔离的新账套中可直接启动并使用内置功能。 */
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const desktopDir = path.resolve(__dirname, '..')
const repoRoot = path.resolve(desktopDir, '..')

const releaseDir = process.env.RELEASE_DIR
  ? path.resolve(desktopDir, process.env.RELEASE_DIR)
  : path.join(desktopDir, 'release')
// 新安装包不再产出 win-unpacked：轻壳安装目录就是 desktop/stage-shell。
// 两种布局都支持，旧 release/win-unpacked 仍可用于回归旧产物。
const stagedResources = path.join(desktopDir, 'stage-shell', 'resources')
const unpackedResources = path.join(releaseDir, 'win-unpacked', 'resources')
const resources = fs.existsSync(path.join(stagedResources, 'server'))
  ? stagedResources
  : unpackedResources
const serverDir = path.join(resources, 'server')
const PORT = Number(process.env.VERIFY_PORT || 19300)
const BASE = `http://127.0.0.1:${PORT}/api`

let passed = 0
let failed = 0

function check(name, ok, detail = '') {
  if (ok) {
    passed += 1
    console.log(`  [通过] ${name}${detail ? ` — ${detail}` : ''}`)
  } else {
    failed += 1
    console.log(`  [失败] ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

/**
 * 警告项：计入输出但不影响退出码。
 *
 * 用于「可选组件不在本机」这类情形——例如票据冒烟脚本只存在于打包机，
 * 不该让整条打包流水线红掉；但它同样不该被悄悄吞掉，必须留在输出里。
 */
function warn(name, detail = '') {
  console.log(`  [警告] ${name}${detail ? ` — ${detail}` : ''}`)
}

function request(urlPath, { method = 'GET', body, token } = {}) {
  return new Promise((resolve) => {
    const payload = body ? JSON.stringify(body) : null
    const req = http.request(
      `${BASE}${urlPath}`,
      {
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let text = ''
        res.on('data', (c) => (text += c))
        res.on('end', () => {
          let json = null
          try {
            json = text ? JSON.parse(text) : null
          } catch {
            json = null
          }
          resolve({ status: res.statusCode, json, text })
        })
      },
    )
    req.on('error', () => resolve({ status: 0, json: null, text: '' }))
    if (payload) req.write(payload)
    req.end()
  })
}

function requestRoot() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: PORT, path: '/', timeout: 3000 }, (res) => {
      let text = ''
      res.on('data', (c) => (text += c))
      res.on('end', () => resolve({ status: res.statusCode, text }))
    })
    req.on('timeout', () => req.destroy())
    req.on('error', () => resolve({ status: 0, text: '' }))
  })
}

function waitReady(timeoutMs, child) {
  const deadline = Date.now() + timeoutMs
  return new Promise((resolve) => {
    const attempt = () => {
      if (Date.now() > deadline || child.exitCode !== null) return resolve(false)
      request('/health').then(res => {
        if (res.status === 200 && unwrap(res.json)?.pid === child.pid) resolve(true)
        else setTimeout(attempt, 500)
      })
    }
    attempt()
  })
}

const unwrap = (b) => (b && typeof b === 'object' && 'data' in b ? b.data : b)

/**
 * 首次启动的空库还没有记账公司，业务接口会因缺少公司上下文而拒绝。
 * 这里按前端「创建记账公司」引导补齐：无公司则新建一家并切换令牌；
 * 已有公司则直接切换。
 */
async function ensureCompanyContext(token) {
  const mine = unwrap((await request('/companies', { token })).json)
  let companyId = Array.isArray(mine) && mine.length ? mine[0].id : null
  if (!companyId) {
    const created = await request('/companies', {
      method: 'POST',
      token,
      // taxpayerType 为 DTO 必填项（决定增值税记账口径），缺失会 400
      body: { name: '打包验证公司', taxNo: '91310000MA1FL2KX3T', taxpayerType: 'small_scale' },
    })
    companyId = unwrap(created.json)?.id ?? null
  }
  if (!companyId) return { token, companyId: null }
  const switched = await request('/auth/switch-company', {
    method: 'POST',
    token,
    body: { companyId },
  })
  return { token: unwrap(switched.json)?.accessToken || token, companyId }
}

async function main() {
  if (!fs.existsSync(path.join(serverDir, 'node.exe'))) {
    console.error(`未找到打包产物：${serverDir}\n请先执行 npm run pack（用 RELEASE_DIR 指定其它产物目录）`)
    process.exit(1)
  }

  const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'financial-verify-'))
  console.log(`临时数据目录: ${dataRoot}`)
  console.log(`验证端口: ${PORT}\n`)

  const env = {
    ...process.env,
    NODE_ENV: 'production',
    APP_PORT: String(PORT),
    APP_HOST: '127.0.0.1',
    APP_PREFIX: 'api',
    DB_DATABASE: path.join(dataRoot, 'data', 'financial.db'),
    DB_CIPHER: 'sqlcipher',
    DB_SYNCHRONIZE: '',
    VAULT_FILE: path.join(dataRoot, 'data', 'vault.json'),
    VAULT_KEY_FILE: path.join(dataRoot, 'vault.key'),
    INIT_ADMIN_USERNAME: 'admin',
    INIT_ADMIN_PASSWORD: '123456',
    OCR_MODEL_DIR: '',
    VOICE_MODEL_DIR: '',
    UPLOAD_DIR: path.join(dataRoot, 'data', 'uploads'),
    WEB_DIST_DIR: path.join(resources, 'web'),
    JWT_SECRET: 'verify-only-secret-not-for-production',
    JWT_EXPIRES_IN: '8h',
    CORS_ORIGIN: '*',
  }

  let child = null
  let logs = []

  const stop = () =>
    new Promise((resolve) => {
      if (!child || child.exitCode !== null || child.signalCode !== null) return resolve()
      const target = child
      const timer = setTimeout(() => {
        try {
          target.kill('SIGKILL')
        } catch {
          // 已退出
        }
        resolve()
      }, 5000)
      target.once('exit', () => {
        clearTimeout(timer)
        resolve()
      })
      try {
        target.kill()
      } catch {
        clearTimeout(timer)
        resolve()
      }
    })

  async function start(label) {
    logs = []
    child = spawn(path.join(serverDir, 'node.exe'), [path.join(serverDir, 'dist', 'main.js')], {
      cwd: serverDir,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    child.stdout.on('data', (d) => logs.push(d.toString()))
    child.stderr.on('data', (d) => logs.push(d.toString()))
    const ready = await waitReady(120000, child)
    check(`后端启动并就绪（${label}）`, ready, ready ? `端口 ${PORT}` : '120 秒内未就绪')
    if (!ready) {
      console.log('\n--- 后端日志 ---\n' + logs.join('').slice(-4000))
      throw new Error('后端未就绪')
    }
  }

  try {
    console.log('\n[1/6] 启动打包后的后端（node.exe + dist/main.js）')
    await start('首次启动')

    console.log('\n[2/6] 静态托管与 SPA')
    const root = await requestRoot()
    check('根路径返回前端页面', root.status === 200 && root.text.includes('<div id="app">'), `status=${root.status}`)

    console.log('\n[3/6] 认证与种子数据')
    const login = await request('/auth/login', { method: 'POST', body: { username: 'admin', password: '123456' } })
    const loginToken = login.status === 200 || login.status === 201 ? unwrap(login.json)?.accessToken : null
    check('管理员可登录（种子数据已初始化）', Boolean(loginToken), `status=${login.status}`)

    const retired = loginToken ? await request('/plugins', { token: loginToken }) : { status: 0 }
    check('旧插件管理接口已移除', retired.status === 404)

    console.log('\n[4/6] 建账与科目')
    const ctx = loginToken ? await ensureCompanyContext(loginToken) : { token: null, companyId: null }
    const token = ctx.token
    check('记账公司上下文就绪（建账入口可用）', Boolean(ctx.companyId), ctx.companyId ? `companyId=${ctx.companyId}` : '未取到公司')

    const accounts = token ? await request('/accounts/tree', { token }) : { status: 0 }
    const accountTree = unwrap(accounts.json)
    check('会计科目种子已就绪', accounts.status === 200 && Array.isArray(accountTree) && accountTree.length > 0,
      `一级科目 ${Array.isArray(accountTree) ? accountTree.length : '-'} 个`)

    console.log('\n[5/6] 内置报表与业务模块')
    for (const route of [
      '/reports/balance-sheet', '/reports/profit-loss', '/reports/ledger', '/reports/cash-flow',
      '/reports/expense-analysis', '/reports/monthly-close', '/reports/cockpit', '/reports/overview',
      '/contracts', '/projects', '/employees', '/banks', '/users', '/voice/actions/capabilities',
    ]) {
      const res = token ? await request(route, { token }) : { status: 0 }
      check(route, res.status === 200, `status=${res.status}`)
    }

    console.log('\n[6/6] 离线 OCR / ASR')
    const ocr = token ? await request('/ocr/status', { token }) : { status: 0 }
    const ocrData = unwrap(ocr.json)
    check('OCR 状态就绪', ocr.status === 200 && ocrData?.ready === true,
      `ready=${ocrData?.ready} missing=${JSON.stringify(ocrData?.missing ?? [])}`)

    const voice = token ? await request('/voice/status', { token }) : { status: 0 }
    const voiceData = unwrap(voice.json)
    // ASR 模型是懒加载的：status.ready 要等首次识别后才为 true，这里先校验模型文件齐全
    check('ASR 模型已随包就位', voice.status === 200 && Array.isArray(voiceData?.missing) && voiceData.missing.length === 0,
      `missing=${JSON.stringify(voiceData?.missing ?? [])}`)

    const testWav = path.join(repoRoot, 'backend', 'models', 'asr', 'zipformer-zh-streaming-int8', 'test_wavs', '0.wav')
    if (token && fs.existsSync(testWav)) {
      const form = new FormData()
      form.append('audio', new Blob([fs.readFileSync(testWav)], { type: 'audio/wav' }), '0.wav')
      const res = await fetch(`${BASE}/voice/transcribe`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      })
      const body = await res.json().catch(() => null)
      const text = unwrap(body)?.text ?? ''
      check('语音识别端到端（真实 WAV）', res.status === 200 && text.length > 0,
        res.status === 200 ? `转写「${text}」` : `status=${res.status} ${JSON.stringify(body).slice(0, 200)}`)
    } else {
      warn('语音识别端到端', `未找到测试音频 ${testWav}，本项跳过（生产安装后会做真实语音测试）`)
    }

    // 票据冒烟测试原在 backend/test（源码瘦身 307b3f8 时移出仓库），
    // 现仅存于打包机的 desktop/scripts/receipts-verify.mjs（desktop/ 不进库）；
    // 旧路径保留兜底，两处都没有时该项降级为警告而非失败。
    const receiptsTest = path.join(desktopDir, 'scripts', 'receipts-verify.mjs')
    const receiptsTestLegacy = path.join(repoRoot, 'backend', 'test', 'receipts-verify.mjs')
    const receiptsTestPath = fs.existsSync(receiptsTest)
      ? receiptsTest
      : fs.existsSync(receiptsTestLegacy)
        ? receiptsTestLegacy
        : null
    if (receiptsTestPath) {
      const result = spawnSync(process.execPath, [receiptsTestPath, BASE], { encoding: 'utf8' })
      const output = `${result.stdout || ''}${result.stderr || ''}`
      const tail = output.split('\n').filter((l) => /通过|失败|PASS|FAIL|✓|✗/.test(l)).slice(-6).join('\n')
      check('票据上传识别端到端', result.status === 0, tail || `退出码 ${result.status}`)
      if (result.status !== 0) {
        console.log('--- 票据验证输出 ---\n' + output.slice(-2000))
      }
    } else {
      // 脚本不在本机（如换台机器打包）→ 只警告，不让整条流水线失败
      warn('票据上传识别端到端', `未找到 ${receiptsTest}（也未找到旧路径 ${receiptsTestLegacy}），本项跳过`)
    }
  } finally {
    await stop()
    // 子进程刚退出时 SQLite 句柄可能尚未释放，临时目录清理失败不影响验证结论
    try {
      fs.rmSync(dataRoot, { recursive: true, force: true })
    } catch {
      // 忽略：系统临时目录会自行回收
    }
  }

  console.log(`\n结果：${passed} 项通过，${failed} 项失败`)
  process.exit(failed ? 1 : 0)
}

main().catch((err) => {
  console.error('验证脚本异常:', err)
  process.exit(1)
})
