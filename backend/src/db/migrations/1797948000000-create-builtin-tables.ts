import { Table, type MigrationInterface, type QueryRunner } from 'typeorm'

export class CreateBuiltinTables1797948000000 implements MigrationInterface {
  async up(queryRunner: QueryRunner): Promise<void> {
    for (const name of ['fin_contract', 'fin_ai_voice_audit']) {
      const metadata = queryRunner.connection.getMetadata(name)
      const table = Table.create(metadata, queryRunner.connection.driver)
      await queryRunner.createTable(table, true)
    }
  }

  async down(): Promise<void> {
    // These tables can predate this migration and contain existing business data.
  }
}
