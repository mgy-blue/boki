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
exports.HrAiDocsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const department_entity_1 = require("../../../../../entities/department.entity");
const bank_account_entity_1 = require("../../../../../entities/bank-account.entity");
const hr_ai_lookup_service_1 = require("./hr-ai-lookup.service");
const loan_doc_type_1 = require("./loan.doc-type");
const expense_claim_doc_type_1 = require("./expense-claim.doc-type");
const hr_ai_doc_types_1 = require("./hr-ai-doc-types");
const hr_mcp_tools_1 = require("./hr-mcp-tools");
/**
 * hr 的 AI 单据类型（W3）。
 *
 * 只做一件事：把「借款单」「报销单」声明成 `DocTypeDef` 交给内核注册表。
 * 落库仍走 LoansService / ExpenseClaimsService，本模块不含任何 SQL。
 * 同时把两张单据的**只读查询**注册进内核的 MCP 注册表（W8）。
 */
let HrAiDocsModule = class HrAiDocsModule {
};
exports.HrAiDocsModule = HrAiDocsModule;
exports.HrAiDocsModule = HrAiDocsModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([hr_entity_1.Employee, department_entity_1.Department, bank_account_entity_1.BankAccount]),
        ],
        providers: [
            hr_ai_lookup_service_1.HrAiLookupService,
            loan_doc_type_1.LoanDocType,
            expense_claim_doc_type_1.ExpenseClaimDocType,
            hr_ai_doc_types_1.HrAiDocTypes,
            hr_mcp_tools_1.HrMcpTools,
            ...(0, company_repo_decorator_1.companyRepoProviders)(hr_entity_1.Employee, department_entity_1.Department, bank_account_entity_1.BankAccount),
        ],
    })
], HrAiDocsModule);
