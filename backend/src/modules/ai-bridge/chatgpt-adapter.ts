import { BadRequestException, Body, Controller, Get, Header, HttpCode, Post, Res } from '@nestjs/common'
import type { INestApplication } from '@nestjs/common'
import type { Response } from 'express'
import { RequirePermissions } from '../../common/decorators/permissions.decorator'
import { Operation } from '../../common/decorators/operation.decorator'
import { AiService } from '../../builtins/ai/server/modules/ai/ai.service'
import {
  changeLogin, chatGptProvider, modelName, subscriptionChat, subscriptionProfile, subscriptionStatus, type ChatMessage,
} from './chatgpt'
import { installRuntime } from './codex-runtime'

interface Settings {
  provider: string
  model: string
  enabled: boolean
  baseURL: string
  apiKey: string
  timeoutMs: number
}

/** 各业务模块共享的模型服务。 */
interface ModelService {
  getConfig(): Promise<Settings>
  isReady(): Promise<boolean>
  getConfigView(): Promise<Settings & { providers: { id: string }[]; ready: boolean }>
  saveConfig(dto: Partial<Settings>): Promise<unknown>
  chat(messages: ChatMessage[], options?: { timeoutMs?: number }): Promise<string>
}

export function extendModelService(ai: ModelService) {
  const view = ai.getConfigView.bind(ai)
  const save = ai.saveConfig.bind(ai)
  const chat = ai.chat.bind(ai)
  const ready = ai.isReady.bind(ai)
  ai.isReady = async () => {
    const cfg = await ai.getConfig()
    if (cfg.provider !== chatGptProvider.id) return ready()
    return cfg.enabled && (await subscriptionStatus()).loggedIn
  }
  ai.getConfigView = async () => {
    const config = await view()
    const providers = [...config.providers]
    const custom = providers.findIndex(p => p.id === 'custom')
    if (!providers.some(p => p.id === chatGptProvider.id)) {
      providers.splice(custom < 0 ? providers.length : custom, 0, chatGptProvider)
    }
    const subscription = await subscriptionStatus()
    const ready = config.ready && (config.provider !== chatGptProvider.id || subscription.loggedIn)
    return { ...config, providers, subscription, ready }
  }
  ai.saveConfig = async dto => {
    const current = await ai.getConfig()
    if (!dto || (dto.provider !== undefined && typeof dto.provider !== 'string') ||
        (dto.baseURL !== undefined && typeof dto.baseURL !== 'string')) {
      throw new BadRequestException('厂商或接口地址格式错误')
    }
    const provider = (dto.provider ?? current.provider).trim()
    if (provider !== chatGptProvider.id) {
      if ((dto.baseURL ?? current.baseURL).trim().startsWith('codex:')) {
        throw new BadRequestException('请选择厂商并填写对应的接口地址')
      }
      return save(dto)
    }
    if (current.apiKey && dto.apiKey !== '') {
      throw new BadRequestException('切换到 ChatGPT 订阅前，请确认清除原厂商的 API Key')
    }
    if (dto.enabled ?? current.enabled) {
      const status = await subscriptionStatus()
      if (!status.loggedIn) throw new BadRequestException(status.message)
    }
    return save({
      provider, baseURL: chatGptProvider.baseURL, apiKey: '',
      model: modelName(dto.model ?? (current.provider === provider ? current.model : 'auto')),
      enabled: dto.enabled, timeoutMs: dto.timeoutMs ?? 60000,
    })
  }
  ai.chat = async (messages, options) => {
    const cfg = await ai.getConfig()
    if (cfg.provider !== chatGptProvider.id) return chat(messages, options)
    if (!cfg.enabled) throw new BadRequestException('请先启用模型能力')
    return subscriptionChat(messages, cfg.model, options?.timeoutMs ?? cfg.timeoutMs)
  }
}

@Controller('ai/chatgpt')
@RequirePermissions('system:ai-config')
export class ChatGptController {
  attach(app: INestApplication) {
    extendModelService(app.get(AiService) as ModelService)
  }

  @Get('status')
  status() {
    return subscriptionStatus()
  }

  @Get('profile')
  @Header('Cache-Control', 'private, no-store')
  profile() {
    return subscriptionProfile()
  }

  @Post('install')
  @Operation('下载官方 Codex 组件')
  @HttpCode(200)
  async install() {
    await installRuntime()
    return subscriptionStatus()
  }

  @Post('login')
  @Operation('连接个人 ChatGPT 订阅')
  @HttpCode(200)
  async login(@Res({ passthrough: true }) res: Response) {
    const abort = new AbortController()
    const cancel = () => abort.abort()
    res.once('close', cancel)
    try {
      return await changeLogin('login', abort.signal)
    } finally {
      res.off('close', cancel)
    }
  }

  @Post('logout')
  @Operation('断开个人 ChatGPT 订阅')
  @HttpCode(200)
  logout() {
    return changeLogin('logout')
  }

  /** 只发固定探测文本，不保存表单、不读取当前账套。 */
  @Post('test')
  @Operation('测试 ChatGPT 订阅连接')
  @HttpCode(200)
  async test(@Body() dto: { model?: string; timeoutMs?: number }) {
    const started = Date.now()
    const model = modelName(dto?.model)
    const result = await subscriptionChat(
      [{ role: 'user', content: '请只回复 BOKI_OK' }], model, Math.min(60000, Number(dto?.timeoutMs) || 60000),
    )
    if (result !== 'BOKI_OK') throw new BadRequestException('模型已响应，但未返回预期的测试文本')
    return { ok: true, latencyMs: Date.now() - started, model }
  }
}
