import { Injectable, Logger } from '@nestjs/common'
import type { McpTool, McpWriteTool } from './mcp-tool'
import type { McpToolDescriptor } from './mcp.types'
import { McpWriteTools } from './mcp-write-tools'

/**
 * MCP 工具注册表。内核写入工具在启动时装载，插件注册入口只接受查询工具。
 */
@Injectable()
export class McpToolRegistry {
  private readonly logger = new Logger('McpToolRegistry')
  private readonly tools = new Map<string, McpTool>()

  constructor(private readonly writes: McpWriteTools) {}

  register(tool: McpTool): void {
    if (!tool) return
    if (tool.readOnly !== true) {
      throw new Error(`MCP 工具「${tool?.name ?? '?'}」必须声明 readOnly: true`)
    }
    const name = String(tool.name ?? '').trim()
    if (!/^[a-z][a-z0-9_.]*$/.test(name)) {
      throw new Error(`MCP 工具名不合法：${name}（要求小写点分，如 voucher.search）`)
    }
    if (!tool.description) throw new Error(`MCP 工具「${name}」缺少描述`)
    if (!tool.inputSchema || tool.inputSchema.type !== 'object') {
      throw new Error(`MCP 工具「${name}」的 inputSchema 必须是 object`)
    }
    if (this.get(name)) {
      this.logger.warn(`MCP 工具「${name}」重复注册，已忽略后者`)
      return
    }
    this.tools.set(name, tool)
    this.logger.log(`已注册只读工具 ${name}`)
  }

  registerAll(tools: McpTool[]): void {
    for (const tool of tools) this.register(tool)
  }

  get(name: string): McpTool | McpWriteTool | undefined {
    const key = String(name ?? '').trim()
    return this.tools.get(key) ?? this.writes.tools.find((tool) => tool.name === key)
  }

  list(): Array<McpTool | McpWriteTool> {
    return [...this.tools.values(), ...this.writes.tools]
  }

  descriptors(): McpToolDescriptor[] {
    return this.list().map((tool) => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: {
        readOnlyHint: tool.readOnly,
        title: tool.title,
        ...(tool.readOnly === false ? { destructiveHint: tool.destructive } : {}),
      },
    }))
  }

  get size(): number {
    return this.tools.size + this.writes.tools.length
  }
}
