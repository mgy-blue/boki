import { MigrationInterface, QueryRunner, Table } from 'typeorm'

export class CreateZeroTaxFiling1797940800000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.createTable(new Table({
      name: 'fin_zero_tax_filing',
      columns: [
        { name: 'id', type: 'varchar', isPrimary: true, isGenerated: true, generationStrategy: 'uuid' },
        { name: 'created_at', type: 'datetime', default: "(datetime('now'))" },
        { name: 'updated_at', type: 'datetime', default: "(datetime('now'))" },
        { name: 'company_id', type: 'varchar', length: '36' },
        { name: 'tax_type', type: 'varchar', length: '100' },
        { name: 'period_start', type: 'date' },
        { name: 'period_end', type: 'date' },
        { name: 'filed_on', type: 'date', isNullable: true },
        { name: 'receipt_no', type: 'varchar', length: '100', isNullable: true },
        { name: 'receipt_name', type: 'varchar', length: '200', isNullable: true },
        { name: 'receipt_data', type: 'blob', isNullable: true },
        { name: 'created_by', type: 'varchar', length: '36' },
      ],
      indices: [{
        name: 'uk_zero_tax_filing_period',
        columnNames: ['company_id', 'tax_type', 'period_start', 'period_end'],
        isUnique: true,
      }],
      foreignKeys: [{
        name: 'fk_zero_tax_filing_company',
        columnNames: ['company_id'],
        referencedTableName: 'sys_company',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      }],
    }), true)
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.dropTable('fin_zero_tax_filing')
  }
}
