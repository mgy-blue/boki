import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, HttpException, Logger, Post, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { requireCompanyId } from '../../common/company/company-context'
import { SkipWrap } from '../../common/decorators/skip-wrap.decorator'
import type { CurrentUser } from '../../common/interfaces/jwt-payload.interface'
import { getCurrentUser } from '../../common/utils/request.util'
import { SystemService } from '../system/system.service'
import type { McpToolContext, McpWriteTool } from './mcp-tool'
import { McpToolRegistry } from './mcp-tool.registry'
import { MCP_PROTOCOL_VERSION, RpcError } from './mcp.types'
import type { JsonRpcRequest, JsonRpcResponse, McpToolResult } from './mcp.types'

/**
 * MCP 服务端。
 *
 * 协议面：JSON-RPC 2.0 over HTTP POST（MCP 的 streamable HTTP 传输中
 * 最核心的一条路径）。实现的方法只有 initialize / tools/list / tools/call / ping，
 * 不实现 resources / prompts / sampling。
 *
 * 安全边界：
 * - 走全局 JWT 守卫，身份与账套与网页端完全一致；
 * - 工具自带 permission，调用时按当前用户再校验一次；
 * - 写入工具由内核提供，使用业务服务校验并记录操作日志。
 */
@Controller('mcp')
export class McpController {
  private readonly logger = new Logger('Mcp')
  private pendingWrite: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly registry: McpToolRegistry,
    private readonly system: SystemService,
  ) {}

  /** 有些客户端会先 GET 探测 SSE 通道：明确告诉它本服务只用 POST */
  @Get()
  @SkipWrap()
  probe(@Res() res: Response): void {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: RpcError.INVALID_REQUEST,
        message: '本服务只支持 POST JSON-RPC（无 SSE 通道）',
      },
    })
  }

  @Post()
  @HttpCode(200)
  @SkipWrap()
  async rpc(
    @Body() body: JsonRpcRequest | JsonRpcRequest[],
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<JsonRpcResponse | JsonRpcResponse[] | undefined> {
    if (Array.isArray(body)) {
      const out: JsonRpcResponse[] = []
      for (const item of body) {
        const one = await this.handle(item, req)
        if (one) out.push(one)
      }
      // 全是通知时按协议返回 202 空体
      if (!out.length) {
        res.status(202)
        return undefined
      }
      return out
    }

    const one = await this.handle(body, req)
    if (!one) {
      res.status(202)
      return undefined
    }
    return one
  }

  // ==================== 分发 ====================

  private async handle(raw: JsonRpcRequest, req: Request): Promise<JsonRpcResponse | null> {
    if (!raw || raw.jsonrpc !== '2.0' || typeof raw.method !== 'string') {
      return this.fail(raw?.id ?? null, RpcError.INVALID_REQUEST, '请求不是合法的 JSON-RPC 2.0')
    }

    // tools/call 必须是有 ID 的请求，通知不得触发业务写入。
    const isNotification = raw.id === undefined || raw.id === null
    if (isNotification && raw.method === 'tools/call') return null

    try {
      const result = await this.dispatch(raw, req)
      if (isNotification) return null
      return { jsonrpc: '2.0', id: raw.id ?? null, result }
    } catch (err) {
      const message = (err as Error).message ?? '调用失败'
      if (isNotification) return null
      // 权限不足按 JSON-RPC error 返回，客户端能直接展示
      if (err instanceof ForbiddenException) {
        return this.fail(raw.id ?? null, RpcError.INVALID_REQUEST, message)
      }
      return this.fail(raw.id ?? null, RpcError.INTERNAL, message)
    }
  }

  private async dispatch(raw: JsonRpcRequest, req: Request): Promise<unknown> {
    switch (raw.method) {
      case 'initialize':
        return {
          // 回显客户端要求的版本，兼容不同版本的客户端
          protocolVersion: String((raw.params?.protocolVersion as string) ?? MCP_PROTOCOL_VERSION),
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: 'boki', version: '1.1.0' },
          instructions:
            '查询使用当前选定的账套。写入工具按当前账号权限新增、编辑、删除凭证草稿和会计科目。凭证审核、反审核及结转请在网页端办理。',
        }

      case 'notifications/initialized':
      case 'notifications/cancelled':
        return {}

      case 'ping':
        return {}

      case 'tools/list':
        return { tools: this.registry.descriptors() }

      case 'tools/call': {
        const name = String((raw.params?.name as string) ?? '').trim()
        const tool = this.registry.get(name)
        if (!tool) throw new Error(`工具不存在：${name || '(空)'}`)
        const user = getCurrentUser(req)
        const ctx = { user, companyId: requireCompanyId(), source: 'mcp' }
        if (tool.readOnly === false) {
          const write = this.pendingWrite.then(() => this.executeWrite(tool, raw.params?.arguments, ctx, req))
          this.pendingWrite = write.catch(() => undefined)
          return write
        }
        this.assertPermission(user, tool.permission, tool.title)
        const args = (raw.params?.arguments ?? {}) as Record<string, unknown>
        const out = await tool.call(args, ctx)
        this.logger.log(`tools/call ${name} by ${user?.username ?? '?'}`)
        return this.toResult(out)
      }

      default:
        throw new Error(`不支持的方法：${raw.method}`)
    }
  }

  // ==================== 内部 ====================

  private async executeWrite(tool: McpWriteTool, input: unknown, ctx: McpToolContext, req: Request): Promise<McpToolResult> {
    const start = Date.now()
    let recordId: string | undefined
    let error: string | undefined
    try {
      this.assertPermission(ctx.user, tool.permission, tool.title)
      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        throw new BadRequestException('工具参数必须是对象')
      }
      const args = input as Record<string, unknown>
      if (typeof args.id === 'string') recordId = args.id.slice(0, 36)
      const result = await tool.call(args, ctx)
      if (result && typeof result === 'object' && 'id' in result && typeof result.id === 'string') {
        recordId = result.id
      }
      return this.toResult(result)
    } catch (err) {
      const response = err instanceof HttpException ? err.getResponse() : undefined
      const details = response && typeof response === 'object' && 'message' in response
        ? response.message : response
      error = Array.isArray(details) ? details.join('；') : typeof details === 'string' ? details : '写入失败，请查看服务日志'
      if (!(err instanceof HttpException)) this.logger.error(`MCP 写入失败 ${tool.name}`, (err as Error).stack)
      if (err instanceof ForbiddenException) throw err
      return { isError: true, content: [{ type: 'text', text: error }] }
    } finally {
      await this.system.record({
        userId: ctx.user.sub,
        username: ctx.user.username,
        module: 'mcp',
        action: tool.title,
        method: req.method,
        path: req.originalUrl ?? req.url,
        params: JSON.stringify({ tool: tool.name, companyId: ctx.companyId, id: recordId }),
        ip: req.ip ?? req.socket.remoteAddress ?? null,
        userAgent: req.get('user-agent')?.slice(0, 300) ?? null,
        success: !error,
        errorMsg: error ?? null,
        duration: Date.now() - start,
      })
    }
  }

  private assertPermission(user: CurrentUser, code: string | undefined, title: string): void {
    if (!code) return
    const roles: string[] = user?.roles ?? []
    if (roles.includes('admin')) return
    const owned: string[] = user?.permissions ?? []
    if (!owned.includes(code)) {
      throw new ForbiddenException(`无权限使用「${title}」，需要权限：${code}`)
    }
  }

  /** 工具可以直接返回字符串/对象，也可以返回已组装好的 MCP 结果 */
  private toResult(out: unknown): McpToolResult {
    if (out && typeof out === 'object' && Array.isArray((out as McpToolResult).content)) {
      return out as McpToolResult
    }
    return {
      content: [
        {
          type: 'text',
          text: typeof out === 'string' ? out : JSON.stringify(out ?? null),
        },
      ],
    }
  }

  private fail(id: string | number | null, code: number, message: string): JsonRpcResponse {
    return { jsonrpc: '2.0', id, error: { code, message } }
  }
}
