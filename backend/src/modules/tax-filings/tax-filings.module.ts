import { Module } from '@nestjs/common'
import { TaxFilingsController } from './tax-filings.controller'
import { TaxFilingsService } from './tax-filings.service'

@Module({
  controllers: [TaxFilingsController],
  providers: [TaxFilingsService],
})
export class TaxFilingsModule {}
