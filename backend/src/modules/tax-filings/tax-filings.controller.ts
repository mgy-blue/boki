import {
  Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Query, Req, StreamableFile,
  UploadedFile, UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import type { Request } from 'express'
import { memoryStorage } from 'multer'
import { Operation } from '../../common/decorators/operation.decorator'
import { RequirePermissions } from '../../common/decorators/permissions.decorator'
import { SkipWrap } from '../../common/decorators/skip-wrap.decorator'
import { PaginationQueryDto } from '../../common/dto/pagination.dto'
import { getCurrentUser } from '../../common/utils/request.util'
import { CreateTaxFilingDto } from './tax-filings.dto'
import { MAX_TAX_RECEIPT_BYTES, TaxFilingsService } from './tax-filings.service'

@Controller('tax-filings')
export class TaxFilingsController {
  constructor(private readonly filings: TaxFilingsService) {}

  @Get()
  @RequirePermissions('tax-filing:list')
  list(@Query() query: PaginationQueryDto) {
    return this.filings.list(query)
  }

  @Post()
  @RequirePermissions('tax-filing:create')
  @Operation('补录已完成的纳税申报')
  @UseInterceptors(FileInterceptor('receipt', { storage: memoryStorage(), limits: { fileSize: MAX_TAX_RECEIPT_BYTES } }))
  create(@Body() dto: CreateTaxFilingDto, @Req() req: Request, @UploadedFile() receipt?: Express.Multer.File) {
    return this.filings.create(dto, getCurrentUser(req).sub, receipt)
  }

  @Get(':id/receipt')
  @RequirePermissions('tax-filing:list')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Operation('下载纳税申报附件')
  @SkipWrap()
  async receipt(@Param('id', ParseUUIDPipe) id: string): Promise<StreamableFile> {
    const file = await this.filings.getReceipt(id)
    const filename = encodeURIComponent(file.name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)
    return new StreamableFile(file.data, { disposition: `attachment; filename*=UTF-8''${filename}` })
  }
}
