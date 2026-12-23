import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Company } from '../../entities/company.entity'
import { UserCompany } from '../../entities/user-company.entity'
import { Account } from '../../entities/account.entity'
import { SetupController } from './setup.controller'
import { SetupService } from './setup.service'

/**
 * 内核建账模块。
 *
 * 提供首次建账入口，初始化会计科目和创建人的账套访问权。
 */
@Module({
  imports: [TypeOrmModule.forFeature([Company, UserCompany, Account])],
  controllers: [SetupController],
  providers: [SetupService],
})
export class SetupModule {}
