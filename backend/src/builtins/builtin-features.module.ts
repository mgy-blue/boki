// ONNX Runtime must load before Sherpa to avoid Windows DLL conflicts.
import 'onnxruntime-node'
import { Module } from '@nestjs/common'
import { AiModule } from './ai/server/modules/ai/ai.module'
import { ArApModule } from './ar-ap/server/modules/ar-ap/ar-ap.module'
import { BanksModule } from './banks/server/modules/banks/banks.module'
import { BankStmtModule } from './cash-bank/server/modules/bank-stmt/bank-stmt.module'
import { ContractsModule } from './contracts/server/modules/contracts/contracts.module'
import { DepartmentsModule } from './departments/server/modules/departments/departments.module'
import { HrModule } from './hr/server/modules/hr.module'
import { IamModule } from './iam/server/modules/iam.module'
import { FixedExpenseModule } from './income-expense/server/modules/fixed-expense/fixed-expense.module'
import { MultiCompanyModule } from './multi-company/server/modules/multi-company.module'
import { OcrModule } from './ocr/server/modules/ocr/ocr.module'
import { ProjectsModule } from './projects/server/modules/projects/projects.module'
import { ReportsModule } from './report-pack/server/modules/reports/reports.module'
import { VoiceModule } from './voice/server/modules/voice.module'

@Module({
  imports: [
    AiModule,
    ArApModule,
    BanksModule,
    BankStmtModule,
    ContractsModule,
    DepartmentsModule,
    HrModule,
    IamModule,
    FixedExpenseModule,
    MultiCompanyModule,
    OcrModule,
    ProjectsModule,
    ReportsModule,
    VoiceModule,
  ],
})
export class BuiltinFeaturesModule {}
