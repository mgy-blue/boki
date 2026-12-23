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
exports.ReceiptsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const receipt_entity_1 = require("../../../../../entities/receipt.entity");
const classify_rule_entity_1 = require("../../../../../entities/classify-rule.entity");
const partner_entity_1 = require("../../../../../entities/partner.entity");
const account_entity_1 = require("../../../../../entities/account.entity");
const department_entity_1 = require("../../../../../entities/department.entity");
const voucher_entity_1 = require("../../../../../entities/voucher.entity");
const voucher_entry_entity_1 = require("../../../../../entities/voucher-entry.entity");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const receipts_controller_1 = require("./receipts.controller");
const receipts_service_1 = require("./receipts.service");
const classify_service_1 = require("./classify.service");
const workbench_service_1 = require("./workbench.service");
const party_sync_service_1 = require("./party-sync.service");
/**
 * 语音助手的「文件记账」通道：上传多张票据/文件 → OCR 解析 → 归类 → 生成草稿。
 *
 * 原 receipts 插件（AI 智能记账）的独立页面已下线，能力并入语音助手统一入口：
 * 没有独立菜单、没有归类规则维护页、没有按文件夹分类，只保留
 * 「描述或上传文件 → 出草稿 → 人工确认」这一条主链路。
 */
let ReceiptsModule = class ReceiptsModule {
};
exports.ReceiptsModule = ReceiptsModule;
exports.ReceiptsModule = ReceiptsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                receipt_entity_1.Receipt,
                classify_rule_entity_1.ClassifyRule,
                partner_entity_1.Partner,
                account_entity_1.Account,
                department_entity_1.Department,
                voucher_entity_1.Voucher,
                voucher_entry_entity_1.VoucherEntry,
                hr_entity_1.Employee,
                hr_entity_1.Loan,
            ]),
        ],
        controllers: [receipts_controller_1.ReceiptsController],
        providers: [
            receipts_service_1.ReceiptsService,
            classify_service_1.ClassifyService,
            workbench_service_1.ReceiptWorkbenchService,
            party_sync_service_1.PartySyncService,
            ...(0, company_repo_decorator_1.companyRepoProviders)(receipt_entity_1.Receipt, classify_rule_entity_1.ClassifyRule, partner_entity_1.Partner, account_entity_1.Account, department_entity_1.Department, voucher_entity_1.Voucher, voucher_entry_entity_1.VoucherEntry, hr_entity_1.Employee, hr_entity_1.Loan),
        ],
        exports: [receipts_service_1.ReceiptsService, classify_service_1.ClassifyService],
    })
], ReceiptsModule);
