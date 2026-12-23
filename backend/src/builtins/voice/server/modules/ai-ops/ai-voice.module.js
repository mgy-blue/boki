/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiVoiceModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const voucher_entity_1 = require("../../../../../entities/voucher.entity");
const voucher_entry_entity_1 = require("../../../../../entities/voucher-entry.entity");
const account_entity_1 = require("../../../../../entities/account.entity");
const partner_entity_1 = require("../../../../../entities/partner.entity");
const department_entity_1 = require("../../../../../entities/department.entity");
const bank_account_entity_1 = require("../../../../../entities/bank-account.entity");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const audit_service_1 = require("../../../../../modules/ai-bridge/audit.service");
const ai_voice_audit_entity_1 = require("./bridge/entities/ai-voice-audit.entity");
const catalog_service_1 = require("./bridge/catalog.service");
const compiler_service_1 = require("./bridge/compiler.service");
const gateway_service_1 = require("./bridge/gateway.service");
const voucher_action_1 = require("./actions/voucher.action");
const employee_action_1 = require("./actions/employee.action");
const payroll_action_1 = require("./actions/payroll.action");
const ai_actions_registrar_1 = require("./ai-actions.registrar");
const ai_voice_service_1 = require("./ai-voice.service");
const ai_voice_controller_1 = require("./ai-voice.controller");
/**
 * 语音助手的「一句话办事」通道（原 AI 智能记账插件的语音通道）。
 *
 * 依赖关系：
 * - ai：模型接入（OpenAI 兼容），硬依赖。
 * - hr：员工与工资服务（写入落点），硬依赖。
 * - 内核 AiBridgeModule（@Global）：协议、动作注册表、一次性令牌，直接注入。
 * - 语音识别与查询在同一个插件的 voice-assistant 模块里，录音入口与
 *   指令入口共用同一个弹窗，不需要跨插件插槽或版本兼容判断。
 *
 * 本模块自己只持有审计表 + 各动作适配器，不新增业务表。
 */
let AiVoiceModule = class AiVoiceModule {
};
exports.AiVoiceModule = AiVoiceModule;
exports.AiVoiceModule = AiVoiceModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                ai_voice_audit_entity_1.AiVoiceAudit,
                voucher_entity_1.Voucher,
                voucher_entry_entity_1.VoucherEntry,
                account_entity_1.Account,
                partner_entity_1.Partner,
                department_entity_1.Department,
                bank_account_entity_1.BankAccount,
                hr_entity_1.Employee,
                hr_entity_1.Payroll,
            ]),
        ],
        controllers: [ai_voice_controller_1.AiVoiceController],
        providers: [
            catalog_service_1.CatalogService,
            compiler_service_1.CompilerService,
            gateway_service_1.GatewayService,
            ai_voice_service_1.AiVoiceService,
            ai_actions_registrar_1.VoiceAiActions,
            voucher_action_1.VoucherSupport,
            voucher_action_1.VoucherCreateAction,
            voucher_action_1.VoucherModifyAction,
            voucher_action_1.VoucherApproveAction,
            employee_action_1.EmployeeCreateAction,
            payroll_action_1.PayrollRunAction,
            // 审计逻辑在内核（AiAuditService），表归本插件：这里只做装配
            {
                provide: audit_service_1.AiAuditService,
                useFactory: (repo) => new audit_service_1.AiAuditService(repo),
                inject: [(0, company_repo_decorator_1.COMPANY_REPO_TOKEN)(ai_voice_audit_entity_1.AiVoiceAudit)],
            },
            ...(0, company_repo_decorator_1.companyRepoProviders)(ai_voice_audit_entity_1.AiVoiceAudit, voucher_entity_1.Voucher, voucher_entry_entity_1.VoucherEntry, account_entity_1.Account, partner_entity_1.Partner, department_entity_1.Department, bank_account_entity_1.BankAccount, hr_entity_1.Employee, hr_entity_1.Payroll),
        ],
        exports: [ai_voice_service_1.AiVoiceService],
    })
], AiVoiceModule);
