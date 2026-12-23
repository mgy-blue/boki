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
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.HrAiDocTypes = void 0;
const common_1 = require("@nestjs/common");
const doc_type_registry_1 = require("../../../../../modules/ai-bridge/doc-type.registry");
const loan_doc_type_1 = require("./loan.doc-type");
const expense_claim_doc_type_1 = require("./expense-claim.doc-type");
/**
 * 单据类型注册（W3）。
 *
 * 三行代码换来一个新单据类型的 AI 入口：不碰内核、不碰 receipts。
 * 新增「报销单 / 借款单」这类业务时，交付物就是这个文件里多一行 ——
 * 这也是方案里「新增单据类型对 AI 内核的改动 = 0 行」的可验证形态。
 */
let HrAiDocTypes = class HrAiDocTypes {
    registry;
    loan;
    expenseClaim;
    logger = new common_1.Logger('HrAiDocTypes');
    constructor(registry, loan, expenseClaim) {
        this.registry = registry;
        this.loan = loan;
        this.expenseClaim = expenseClaim;
    }
    onModuleInit() {
        this.registry.registerAll([this.loan, this.expenseClaim]);
        this.logger.log('已向内核注册单据类型：loan、expense_claim');
    }
};
exports.HrAiDocTypes = HrAiDocTypes;
exports.HrAiDocTypes = HrAiDocTypes = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [doc_type_registry_1.AiDocTypeRegistry,
        loan_doc_type_1.LoanDocType,
        expense_claim_doc_type_1.ExpenseClaimDocType])
], HrAiDocTypes);
