import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { SetupService } from './setup.service'
import { BootstrapCompanyDto } from './dto/bootstrap-company.dto'
import { RequireRoles } from '../../common/decorators/roles.decorator'
import { Operation } from '../../common/decorators/operation.decorator'
import { getCurrentUser } from '../../common/utils/request.util'

/**
 * 内核建账入口。
 *
 * 只在系统中还没有记账公司时可用。公司管理模块提供后续的档案和成员维护。
 */
@Controller('companies')
export class SetupController {
  constructor(private readonly setupService: SetupService) {}

  @Post('bootstrap')
  @HttpCode(HttpStatus.CREATED)
  @RequireRoles('admin')
  @Operation('创建首个记账公司')
  bootstrap(@Body() dto: BootstrapCompanyDto, @Req() req: Request) {
    return this.setupService.bootstrap(dto, getCurrentUser(req).sub)
  }
}
