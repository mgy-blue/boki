import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm'

export class ExpandTaxFiling1797944400000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.addColumns('fin_zero_tax_filing', [
      new TableColumn({ name: 'filing_kind', type: 'varchar', length: '12', default: "'zero'" }),
      new TableColumn({ name: 'tax_amount_cents', type: 'integer', default: 0 }),
    ])
  }

  async down(runner: QueryRunner): Promise<void> {
    const result = await runner.manager.createQueryBuilder().select('COUNT(*)', 'count').from('fin_zero_tax_filing', 'f')
      .where('f.filing_kind <> :kind', { kind: 'zero' }).getRawOne<{ count: number }>()
    if (result?.count) throw new Error('存在普通申报记录，无法回退为仅支持零申报的版本')
    await runner.dropColumns('fin_zero_tax_filing', ['filing_kind', 'tax_amount_cents'])
  }
}
