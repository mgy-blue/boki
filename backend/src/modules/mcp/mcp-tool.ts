import type { CurrentUser } from '../../common/interfaces/jwt-payload.interface'
import type { McpToolDescriptor, McpToolResult } from './mcp.types'

/** 工具执行上下文 */
export interface McpToolContext {
  user: CurrentUser
  companyId: string
  /** 调用来源（审计/日志用） */
  source: string
}

interface McpToolDefinition {
  /** 工具名：小写，点分命名空间，如 voucher.search */
  readonly name: string
  /** 展示名（中文），客户端工具选择列表里显示 */
  readonly title: string
  readonly description: string
  /** 需要的业务权限码；调用时按当前用户校验，admin 直接放行 */
  readonly permission?: string
  readonly inputSchema: McpToolDescriptor['inputSchema']
  call(args: Record<string, unknown>, ctx: McpToolContext): Promise<McpToolResult | unknown>
}

/** 插件注册的工具只支持查询。 */
export interface McpTool extends McpToolDefinition {
  readonly readOnly: true
}

export interface McpWriteTool extends McpToolDefinition {
  readonly readOnly: false
  readonly destructive: boolean
  readonly permission: string
}
