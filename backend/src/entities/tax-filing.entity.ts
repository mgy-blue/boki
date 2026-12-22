import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm'
import { BaseEntity } from './base.entity'
import { Company } from './company.entity'

export const TAX_FILING_KINDS = ['zero', 'filed'] as const
export type TaxFilingKind = (typeof TAX_FILING_KINDS)[number]

/** 已办结的纳税申报归档。沿用初版零申报表，保留原有记录和附件。 */
@Entity('fin_zero_tax_filing')
@Index('uk_zero_tax_filing_period', ['companyId', 'taxType', 'periodStart', 'periodEnd'], { unique: true })
export class TaxFiling extends BaseEntity {
  @Column({ name: 'company_id', type: 'varchar', length: 36 })
  companyId: string

  @ManyToOne(() => Company, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id', foreignKeyConstraintName: 'fk_zero_tax_filing_company' })
  company: Company

  @Column({ name: 'tax_type', type: 'varchar', length: 100 })
  taxType: string

  @Column({ name: 'period_start', type: 'date' })
  periodStart: string

  @Column({ name: 'period_end', type: 'date' })
  periodEnd: string

  @Column({ name: 'filed_on', type: 'date', nullable: true })
  filedOn: string | null

  @Column({ name: 'filing_kind', type: 'varchar', length: 12, default: 'zero' })
  filingKind: TaxFilingKind

  /** 应补退税额，单位分，负数表示应退。 */
  @Column({ name: 'tax_amount_cents', type: 'integer', default: 0 })
  taxAmountCents: number

  @Column({ name: 'receipt_no', type: 'varchar', length: 100, nullable: true })
  receiptNo: string | null

  @Column({ name: 'receipt_name', type: 'varchar', length: 200, nullable: true })
  receiptName: string | null

  @Column({ name: 'receipt_data', type: 'blob', nullable: true, select: false })
  receiptData: Buffer | null

  @Column({ name: 'created_by', type: 'varchar', length: 36 })
  createdBy: string
}
