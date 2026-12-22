import { Transform } from 'class-transformer'
import { IsDateString, IsIn, IsNumber, IsOptional, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator'
import { TAX_FILING_KINDS, type TaxFilingKind } from '../../entities/tax-filing.entity'

const YYYY_MM_DD = /^\d{4}-\d{2}-\d{2}$/

function trimText({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value
}

export class CreateTaxFilingDto {
  @IsUUID()
  companyId: string

  @Transform(trimText)
  @Length(1, 100)
  taxType: string

  @Matches(YYYY_MM_DD, { message: '属期起始日须使用 YYYY-MM-DD 格式' })
  @IsDateString({ strict: true })
  periodStart: string

  @Matches(YYYY_MM_DD, { message: '属期截止日须使用 YYYY-MM-DD 格式' })
  @IsDateString({ strict: true })
  periodEnd: string

  @IsOptional()
  @Matches(YYYY_MM_DD, { message: '申报日期须使用 YYYY-MM-DD 格式' })
  @IsDateString({ strict: true })
  filedOn?: string

  @IsIn(TAX_FILING_KINDS)
  filingKind: TaxFilingKind = 'zero'

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' && /^-?\d+(?:\.\d{1,2})?$/.test(value.trim()) ? Number(value) : value)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: '应补退税额须为金额，最多两位小数' })
  @Min(-9_999_999_999.99)
  @Max(9_999_999_999.99)
  taxAmount?: number

  @IsOptional()
  @Transform(trimText)
  @MaxLength(100)
  receiptNo?: string
}
