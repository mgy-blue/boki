/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI hr 1.0.4 implementation for built-in use.
 */
"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PayrollModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const department_entity_1 = require("../../../../../entities/department.entity");
const account_entity_1 = require("../../../../../entities/account.entity");
const bank_account_entity_1 = require("../../../../../entities/bank-account.entity");
const voucher_entity_1 = require("../../../../../entities/voucher.entity");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const payroll_service_1 = require("./payroll.service");
const payroll_import_service_1 = require("./payroll-import.service");
const hr_doc_pdf_service_1 = require("../../../../../common/pdf/hr-doc-pdf.service");
const payroll_controller_1 = require("./payroll.controller");
let PayrollModule = class PayrollModule {
};
exports.PayrollModule = PayrollModule;
exports.PayrollModule = PayrollModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                hr_entity_1.Payroll,
                hr_entity_1.PayrollItem,
                hr_entity_1.Employee,
                department_entity_1.Department,
                account_entity_1.Account,
                bank_account_entity_1.BankAccount,
                voucher_entity_1.Voucher,
            ]),
        ],
        controllers: [payroll_controller_1.PayrollController],
        providers: [
            payroll_service_1.PayrollService,
            payroll_import_service_1.PayrollImportService,
            hr_doc_pdf_service_1.HrDocPdfService,
            ...(0, company_repo_decorator_1.companyRepoProviders)(hr_entity_1.Payroll, hr_entity_1.PayrollItem, hr_entity_1.Employee, department_entity_1.Department, account_entity_1.Account, bank_account_entity_1.BankAccount, voucher_entity_1.Voucher),
        ],
        exports: [payroll_service_1.PayrollService],
    })
], PayrollModule);
