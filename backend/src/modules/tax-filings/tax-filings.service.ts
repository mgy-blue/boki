import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { QueryFailedError } from 'typeorm'
import { requireCompanyId } from '../../common/company/company-context'
import { InjectCompanyRepo, type ScopedRepo } from '../../common/company/company-repo.decorator'
import type { PaginationQueryDto } from '../../common/dto/pagination.dto'
import { recoverFilename } from '../../common/utils/filename.util'
import { fromCents, toCents } from '../../common/utils/money.util'
import { TaxFiling } from '../../entities/tax-filing.entity'
import type { CreateTaxFilingDto } from './tax-filings.dto'

export const MAX_TAX_RECEIPT_BYTES = 10 * 1024 * 1024

function receiptExtension(data: Buffer): string {
  if (data.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf'
  if (data.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png'
  if (data.subarray(0, 3).toString('hex') === 'ffd8ff') return 'jpg'
  throw new BadRequestException('回执文件须为 PDF、PNG 或 JPEG')
}

function receiptFilename(file: Express.Multer.File): string {
  const extension = receiptExtension(file.buffer)
  const originalName = recoverFilename(file.originalname) ?? ''
  const base = originalName.split(/[\\/]/).pop().replace(/\.[^.]*$/, '')
    .replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 190)
  return `${base || '申报回执'}.${extension}`
}

@Injectable()
export class TaxFilingsService {
  constructor(@InjectCompanyRepo(TaxFiling) private readonly filings: ScopedRepo<TaxFiling>) {}

  async list({ page, pageSize, keyword }: PaginationQueryDto) {
    const query = this.filings.createQueryBuilder('f')
    if (keyword?.trim()) {
      query.andWhere('(f.taxType LIKE :keyword OR f.receiptNo LIKE :keyword)', { keyword: `%${keyword.trim()}%` })
    }
    const [list, total] = await query.orderBy('f.periodEnd', 'DESC').addOrderBy('f.id', 'DESC')
      .skip((page - 1) * pageSize).take(pageSize).getManyAndCount()
    return {
      list: list.map(({ taxAmountCents, receiptName, ...row }) => ({
        ...row,
        receiptName: recoverFilename(receiptName),
        taxAmount: fromCents(taxAmountCents),
      })),
      total, page, pageSize,
    }
  }

  async create(dto: CreateTaxFilingDto, userId: string, receipt?: Express.Multer.File) {
    if (dto.companyId !== requireCompanyId()) throw new ConflictException('当前账套已切换，请重新打开录入窗口')
    if (dto.periodStart > dto.periodEnd) throw new BadRequestException('属期截止日不能早于起始日')
    if (dto.filingKind === 'filed' && dto.taxAmount == null) throw new BadRequestException('请按申报表填写应补退税额')
    const taxAmountCents = toCents(dto.taxAmount)
    if (dto.filingKind === 'zero' && taxAmountCents !== 0) throw new BadRequestException('零申报的应补退税额应为 0')

    const filing = this.filings.create({
      taxType: dto.taxType,
      periodStart: dto.periodStart,
      periodEnd: dto.periodEnd,
      filedOn: dto.filedOn ?? null,
      filingKind: dto.filingKind,
      taxAmountCents,
      receiptNo: dto.receiptNo || null,
      receiptName: receipt ? receiptFilename(receipt) : null,
      receiptData: receipt?.buffer ?? null,
      createdBy: userId,
    })
    try {
      const result = await this.filings.insert(filing)
      return { id: result.identifiers[0].id }
    } catch (error) {
      if (error instanceof QueryFailedError && error.driverError?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
        throw new ConflictException('该税种和属期已登记，请检查申报记录')
      }
      throw error
    }
  }

  async getReceipt(id: string) {
    const record = await this.filings.createQueryBuilder('f').select(['f.receiptName', 'f.receiptData'])
      .where('f.id = :id', { id }).getOne()
    if (!record?.receiptData || !record.receiptName) throw new NotFoundException('申报回执文件不存在')
    return { name: recoverFilename(record.receiptName), data: record.receiptData }
  }
}
