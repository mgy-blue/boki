import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import { Account } from '../../entities/account.entity'
import { InitialBalance } from '../../entities/initial-balance.entity'
import { VoucherEntry } from '../../entities/voucher-entry.entity'
import { BankAccount } from '../../entities/bank-account.entity'
import { buildTree, collectDescendantIds, sortTree } from '../../common/utils/tree.util'
import { AccountCategory, BalanceDirection } from '../../common/enums'
import { CompanyScopedRepository } from '../../common/company/company.repository'
import { InjectCompanyRepo } from '../../common/company/company-repo.decorator'
import type {
  CreateAccountDto,
  UpdateAccountDto,
} from './dto/account.dto'

/** 类别 → 科目编码首位（与科目种子一致：1 资产 / 2 负债 / 3 权益 / 4 成本 / 6 损益） */
const CATEGORY_CODE_HEAD: Record<string, string> = {
  [AccountCategory.ASSET]: '1',
  [AccountCategory.LIABILITY]: '2',
  [AccountCategory.EQUITY]: '3',
  [AccountCategory.COST]: '4',
  [AccountCategory.PROFIT]: '6',
}

@Injectable()
export class AccountsService {
  constructor(
    @InjectCompanyRepo(Account) private readonly accountRepo: CompanyScopedRepository<Account>,
    @InjectCompanyRepo(VoucherEntry) private readonly entryRepo: CompanyScopedRepository<VoucherEntry>,
    @InjectCompanyRepo(InitialBalance)
    private readonly initialBalanceRepo: CompanyScopedRepository<InitialBalance>,
    @InjectCompanyRepo(BankAccount) private readonly bankRepo: CompanyScopedRepository<BankAccount>,
  ) {}

  // ==================== 查询 ====================

  /** 科目扁平列表（支持关键字、类别、状态过滤） */
  async findAll(params: {
    keyword?: string
    category?: string
    status?: number
    leafOnly?: boolean
  } = {}): Promise<Account[]> {
    const qb = this.accountRepo.createQueryBuilder('a')
    if (params.keyword) {
      qb.andWhere('(a.code LIKE :kw OR a.name LIKE :kw OR a.fullName LIKE :kw)', {
        kw: `%${params.keyword}%`,
      })
    }
    if (params.category) {
      qb.andWhere('a.category = :category', { category: params.category })
    }
    if (params.status !== undefined && params.status !== null) {
      qb.andWhere('a.status = :status', { status: params.status })
    }
    if (params.leafOnly) {
      qb.andWhere('a.isLeaf = :leaf', { leaf: true })
    }
    return qb.orderBy('a.code', 'ASC').getMany()
  }

  /** 科目树 */
  async findTree(params: { keyword?: string; status?: number } = {}): Promise<any[]> {
    const list = await this.findAll(params)
    const tree = buildTree(list)
    sortTree(tree)
    return tree
  }

  /** 明细科目（下拉选项用） */
  async findLeafOptions(params: { status?: number } = {}): Promise<any[]> {
    const list = await this.findAll({ ...params, leafOnly: true })
    return list.map((a) => ({
      id: a.id,
      code: a.code,
      name: a.name,
      fullName: a.fullName,
      category: a.category,
      direction: a.direction,
      auxiliaryTypes: a.auxiliaryTypes ?? [],
      isCash: a.isCash,
      isBank: a.isBank,
    }))
  }

  async findOne(id: string, repo = this.accountRepo): Promise<Account> {
    const account = await repo.findOne({ where: { id } })
    if (!account) throw new NotFoundException('会计科目不存在')
    return account
  }

  /** 按编码查询 */
  async findByCode(code: string): Promise<Account | null> {
    return this.accountRepo.findOne({ where: { code } })
  }

  /** 批量按 ID 查询，返回 Map */
  async getCodeNameMap(ids: string[]): Promise<Map<string, { code: string; name: string; fullName: string }>> {
    if (!ids.length) return new Map()
    const list = await this.accountRepo.createQueryBuilder('a').where('a.id IN (:...ids)', { ids }).getMany()
    return new Map(list.map((a) => [a.id, { code: a.code, name: a.name, fullName: a.fullName }]))
  }

  // ==================== 写入 ====================

  async create(dto: CreateAccountDto): Promise<Account> {
    return this.accountRepo.manager.transaction((manager) =>
      this.createAccount(dto, this.accountRepo.withManager(manager)),
    )
  }

  private async createAccount(dto: CreateAccountDto, repo: CompanyScopedRepository<Account>): Promise<Account> {
    let parent: Account | null = null
    if (dto.parentId) {
      parent = await repo.findOne({ where: { id: dto.parentId } })
      if (!parent) throw new BadRequestException('上级科目不存在')
      if (parent.level >= 4) throw new BadRequestException('科目级次最多 4 级')
    }

    const category = (dto.category ?? parent?.category ?? AccountCategory.ASSET) as AccountCategory
    const level = parent ? parent.level + 1 : 1
    const fullName = parent ? `${parent.fullName}.${dto.name}` : dto.name
    const direction = (dto.direction ??
      parent?.direction ??
      (category === AccountCategory.ASSET || category === AccountCategory.COST
        ? BalanceDirection.DEBIT
        : BalanceDirection.CREDIT)) as BalanceDirection

    // 编码未填则自动生成（档案编码统一由后端分配，前端不再收集）
    const code = (dto.code ?? '').trim() || (await this.generateCode(parent, category, repo))
    const exists = await repo.findOne({ where: { code } })
    if (exists) throw new ConflictException(`科目编码「${code}」已存在`)

    const account = repo.create({
      code,
      name: dto.name,
      fullName,
      category,
      level,
      direction,
      parentId: parent?.id ?? null,
      isLeaf: true,
      auxiliaryTypes: dto.auxiliaryTypes?.length ? (dto.auxiliaryTypes as any) : null,
      isCash: dto.isCash ?? false,
      isBank: dto.isBank ?? false,
      status: 1,
      sort: dto.sort ?? 0,
      remark: dto.remark ?? null,
    })

    const saved = await repo.save(account)
    if (parent) {
      await repo.update({ id: parent.id }, { isLeaf: false })
    }
    return saved
  }

  /**
   * 科目编码自动生成（编码由后端统一分配，前端不再收集）：
   * - 下级科目：上级编码 + 序号，如 2211.01、2211.02（取已有子科目最大序号 +1）
   * - 一级科目：按类别首位递增，如资产类取现有 1xxx 最大编码 +1
   */
  private async generateCode(parent: Account | null, category: AccountCategory, repo: CompanyScopedRepository<Account>): Promise<string> {
    if (parent) {
      const rows: { code: string }[] = await repo
        .createQueryBuilder('a')
        .select('a.code', 'code')
        .where('a.parentId = :parentId', { parentId: parent.id })
        .getRawMany()
      let max = 0
      for (const row of rows) {
        const seq = parseInt(String(row.code ?? '').split('.').pop() ?? '', 10)
        if (!Number.isNaN(seq) && seq > max) max = seq
      }
      return `${parent.code}.${String(max + 1).padStart(2, '0')}`
    }

    const head = CATEGORY_CODE_HEAD[category] ?? '1'
    const rows: { code: string }[] = await repo
      .createQueryBuilder('a')
      .select('a.code', 'code')
      .where('a.code LIKE :like', { like: `${head}%` })
      .getRawMany()
    let max = 0
    for (const row of rows) {
      const code = String(row.code ?? '')
      if (!/^\d{4}$/.test(code)) continue // 跳过下级科目（如 2211.01）
      const seq = parseInt(code, 10)
      if (seq > max) max = seq
    }
    if (max === 0) return `${head}001`
    return String(max + 1)
  }

  async update(id: string, dto: UpdateAccountDto): Promise<Account> {
    return this.accountRepo.manager.transaction((manager) =>
      this.updateAccount(id, dto, this.accountRepo.withManager(manager)),
    )
  }

  private async updateAccount(id: string, dto: UpdateAccountDto, repo: CompanyScopedRepository<Account>): Promise<Account> {
    const account = await this.findOne(id, repo)
    const previousName = account.name

    if (dto.name !== undefined) account.name = dto.name
    if (dto.direction !== undefined) {
      account.direction = dto.direction as BalanceDirection
    }
    if (dto.auxiliaryTypes !== undefined) {
      account.auxiliaryTypes = dto.auxiliaryTypes.length ? (dto.auxiliaryTypes as any) : null
    }
    if (dto.isCash !== undefined) account.isCash = dto.isCash
    if (dto.isBank !== undefined) account.isBank = dto.isBank
    if (dto.sort !== undefined) account.sort = dto.sort
    if (dto.remark !== undefined) account.remark = dto.remark || null

    const saved = await repo.save(account)
    if (saved.name !== previousName) {
      await this.refreshFullNames(saved, previousName, repo)
    }
    return saved
  }

  async updateStatus(id: string, status: number): Promise<Account> {
    const account = await this.findOne(id)
    if (status === 0 && account.isLeaf) {
      const used = await this.entryRepo.count({ where: { accountId: id } })
      if (used > 0) {
        throw new BadRequestException('该科目已有凭证分录，无法禁用')
      }
    }
    account.status = status
    return this.accountRepo.save(account)
  }

  async remove(id: string): Promise<{ message: string }> {
    return this.accountRepo.manager.transaction(async (manager) => {
      const repo = this.accountRepo.withManager(manager)
      const account = await this.findOne(id, repo)

      if (await repo.existsBy({ parentId: id })) {
        throw new BadRequestException('请先删除下级科目后再删除当前科目')
      }

      const usedEntries = await this.entryRepo.withManager(manager).countBy({ accountId: id })
      if (usedEntries > 0) {
        throw new BadRequestException(`该科目已被 ${usedEntries} 条凭证分录引用，无法删除`)
      }

      if (await this.initialBalanceRepo.withManager(manager).existsBy({ accountId: id })) {
        throw new BadRequestException('该科目已录入期初余额，无法删除')
      }

      if (await this.bankRepo.withManager(manager).existsBy({ accountCode: account.code })) {
        throw new BadRequestException('该科目已被资金账户引用，无法删除')
      }

      await repo.delete({ id })
      if (account.parentId && !(await repo.existsBy({ parentId: account.parentId }))) {
        await repo.update({ id: account.parentId }, { isLeaf: true })
      }
      return { message: '删除成功' }
    })
  }

  // ==================== 内部方法 ====================

  /**
   * 科目名称变更后，级联刷新自身及所有子孙科目的 fullName
   */
  private async refreshFullNames(account: Account, previousName: string, repo: CompanyScopedRepository<Account>): Promise<void> {
    const rootPrefix = account.fullName.endsWith(`.${previousName}`)
      ? account.fullName.slice(0, -previousName.length - 1)
      : null
    const prefix = account.parentId
      ? (await repo.findOneBy({ id: account.parentId }))?.fullName
      : rootPrefix
    account.fullName = prefix ? `${prefix}.${account.name}` : account.name
    await repo.update({ id: account.id }, { fullName: account.fullName })

    const all = await repo.find()
    const descendants = collectDescendantIds(all, account.id)
    if (!descendants.size) return

    const namesById = new Map(all.map((row) => [row.id, row.fullName]))
    const childList = all.filter((a) => descendants.has(a.id)).sort((a, b) => a.level - b.level)
    for (const child of childList) {
      const parentName = namesById.get(child.parentId)
      if (parentName) {
        const fullName = `${parentName}.${child.name}`
        namesById.set(child.id, fullName)
        if (fullName !== child.fullName) await repo.update({ id: child.id }, { fullName })
      }
    }
  }

  /** 校验科目可用于分录（存在、启用、明细科目） */
  async assertUsable(accountId: string): Promise<Account> {
    const account = await this.accountRepo.findOne({
      where: { id: accountId, status: 1 },
    })
    if (!account) throw new BadRequestException('会计科目不存在或已禁用')
    if (!account.isLeaf) throw new BadRequestException(`科目「${account.fullName}」非明细科目，不能记账`)
    return account
  }
}
