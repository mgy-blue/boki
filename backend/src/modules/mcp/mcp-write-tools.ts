import { BadRequestException, Injectable, Type, ValidationPipe } from '@nestjs/common'
import { IsUUID } from 'class-validator'
import { AccountCategory, BalanceDirection } from '../../common/enums'
import { AccountsService } from '../accounts/accounts.service'
import { CreateAccountDto, UpdateAccountDto } from '../accounts/dto/account.dto'
import { SaveVoucherDraftDto } from '../vouchers/dto/voucher.dto'
import { VouchersService } from '../vouchers/vouchers.service'
import type { McpToolContext, McpWriteTool } from './mcp-tool'
import type { McpToolDescriptor } from './mcp.types'

class RecordIdDto {
  @IsUUID()
  id: string
}

class UpdateVoucherDraftDto extends SaveVoucherDraftDto {
  @IsUUID()
  id: string
}

class UpdateMcpAccountDto extends UpdateAccountDto {
  @IsUUID()
  id: string
}

const id = { type: 'string', format: 'uuid', description: '记录 ID' }
const remark = { type: 'string', maxLength: 200, description: '备注' }
const money = { type: 'number', minimum: 0, description: '金额，最多两位小数' }
const voucherFields = {
  word: { type: 'string', minLength: 1, maxLength: 10, description: '凭证字，如记、现、银、转' },
  voucherDate: { type: 'string', format: 'date', description: '实际业务日期，YYYY-MM-DD' },
  entries: {
    type: 'array', minItems: 2, maxItems: 200,
    items: {
      type: 'object',
      properties: {
        accountId: { ...id, description: '会计科目 ID，可用 account.search 查询' },
        summary: { type: 'string', maxLength: 200, description: '分录摘要' },
        debit: money,
        credit: money,
        partnerId: id,
        departmentId: id,
        projectId: id,
        employeeId: id,
      },
      required: ['accountId'],
      additionalProperties: false,
    },
  },
  attachments: { type: 'integer', minimum: 0, description: '附单据数' },
  remark,
}

const accountFields = {
  name: { type: 'string', minLength: 1, maxLength: 100, description: '科目名称' },
  direction: { type: 'string', enum: Object.values(BalanceDirection), description: '余额方向' },
  auxiliaryTypes: {
    type: 'array', maxItems: 3,
    items: { type: 'string', enum: ['partner', 'department', 'project'] },
    description: '辅助核算维度，空数组表示清除',
  },
  isCash: { type: 'boolean', description: '现金科目' },
  isBank: { type: 'boolean', description: '银行科目' },
  sort: { type: 'integer', minimum: 0, maximum: 9999, description: '排序' },
  remark,
}

function schema(
  properties: McpToolDescriptor['inputSchema']['properties'],
  required: string[],
): McpToolDescriptor['inputSchema'] {
  return { type: 'object', properties, required, additionalProperties: false }
}

function operator({ user }: McpToolContext): { id: string; nickname: string } {
  return { id: user.sub, nickname: user.nickname }
}

/** 由内核注册的写入工具，复用网页端业务服务和 DTO。 */
@Injectable()
export class McpWriteTools {
  private readonly validation = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    transformOptions: { enableImplicitConversion: false },
    validationError: { target: false, value: false },
  })

  constructor(
    private readonly vouchers: VouchersService,
    private readonly accounts: AccountsService,
  ) {}

  readonly tools: readonly McpWriteTool[] = [
    {
      name: 'voucher.create', title: '新增凭证草稿', readOnly: false, destructive: false,
      permission: 'voucher:create',
      description: '新建凭证草稿。按实际业务日期录入完整分录，借贷合计必须相等。',
      inputSchema: schema(voucherFields, ['word', 'voucherDate', 'entries']),
      call: async (args, ctx) => this.vouchers.create(await this.parse(SaveVoucherDraftDto, args), operator(ctx)),
    },
    {
      name: 'voucher.update', title: '编辑凭证草稿', readOnly: false, destructive: true,
      permission: 'voucher:update',
      description: '按 ID 编辑凭证草稿。先用 voucher.get 读取原凭证，再提交完整内容，含需保留的附单据数和备注。',
      inputSchema: schema({ id, ...voucherFields }, ['id', 'word', 'voucherDate', 'entries']),
      call: async (args, ctx) => {
        const { id, ...dto } = await this.parse(UpdateVoucherDraftDto, args)
        return this.vouchers.update(id, dto, operator(ctx))
      },
    },
    {
      name: 'voucher.delete', title: '删除凭证草稿', readOnly: false, destructive: true,
      permission: 'voucher:delete',
      description: '按 ID 删除凭证草稿。',
      inputSchema: schema({ id }, ['id']),
      call: async (args) => this.vouchers.remove((await this.parse(RecordIdDto, args)).id, { draftOnly: true }),
    },
    {
      name: 'account.create', title: '新增会计科目', readOnly: false, destructive: false,
      permission: 'account:create',
      description: '新增会计科目。可指定上级科目 ID，编码省略时自动分配。',
      inputSchema: schema({
        ...accountFields,
        code: { type: 'string', maxLength: 20, description: '科目编码，可省略' },
        parentId: { ...id, description: '上级科目 ID，可用 account.get 查询' },
        category: { type: 'string', enum: Object.values(AccountCategory), description: '科目类别' },
      }, ['name']),
      call: async (args) => {
        const dto = await this.parse(CreateAccountDto, args)
        if (!dto.name.trim()) throw new BadRequestException('请输入科目名称')
        return this.accounts.create(dto)
      },
    },
    {
      name: 'account.update', title: '编辑会计科目', readOnly: false, destructive: true,
      permission: 'account:update',
      description: '按 ID 编辑会计科目，提供要修改的字段。',
      inputSchema: schema({ id, ...accountFields }, ['id']),
      call: async (args) => {
        const { id, ...dto } = await this.parse(UpdateMcpAccountDto, args)
        const changes = Object.values(dto).filter((value) => value !== undefined)
        if (!changes.length || changes.includes(null)) {
          throw new BadRequestException('请提供要修改的科目字段，字段值须符合工具参数说明')
        }
        if (dto.name !== undefined && !dto.name.trim()) throw new BadRequestException('请输入科目名称')
        return this.accounts.update(id, dto)
      },
    },
    {
      name: 'account.delete', title: '删除会计科目', readOnly: false, destructive: true,
      permission: 'account:delete',
      description: '按 ID 删除无下级、无业务引用的会计科目。',
      inputSchema: schema({ id }, ['id']),
      call: async (args) => this.accounts.remove((await this.parse(RecordIdDto, args)).id),
    },
  ]

  private async parse<T>(metatype: Type<T>, args: Record<string, unknown>): Promise<T> {
    return this.validation.transform(args, { type: 'body', metatype })
  }
}
