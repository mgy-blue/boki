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
exports.VoucherIntegrityModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const hr_entity_1 = require("../../../../entities/hr.entity");
const voucher_entity_1 = require("../../../../entities/voucher.entity");
const company_repo_decorator_1 = require("../../../../common/company/company-repo.decorator");
const voucher_integrity_service_1 = require("./voucher-integrity.service");
/**
 * 凭证引用自检模块：只依赖实体，不依赖任何业务服务，可被借款/报销模块共用。
 */
let VoucherIntegrityModule = class VoucherIntegrityModule {
};
exports.VoucherIntegrityModule = VoucherIntegrityModule;
exports.VoucherIntegrityModule = VoucherIntegrityModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([hr_entity_1.Loan, hr_entity_1.ExpenseClaim, hr_entity_1.EmployeeSettlement, voucher_entity_1.Voucher])],
        providers: [
            voucher_integrity_service_1.VoucherIntegrityService,
            ...(0, company_repo_decorator_1.companyRepoProviders)(hr_entity_1.Loan, hr_entity_1.ExpenseClaim, hr_entity_1.EmployeeSettlement, voucher_entity_1.Voucher),
        ],
        exports: [voucher_integrity_service_1.VoucherIntegrityService],
    })
], VoucherIntegrityModule);
