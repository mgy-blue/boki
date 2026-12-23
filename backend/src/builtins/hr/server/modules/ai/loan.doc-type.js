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
exports.LoanDocType = void 0;
const common_1 = require("@nestjs/common");
const loans_service_1 = require("../loans/loans.service");
const employee_settlement_service_1 = require("../loans/employee-settlement.service");
const hr_ai_lookup_service_1 = require("./hr-ai-lookup.service");
const ai_doc_util_1 = require("./ai-doc.util");
/**
 * 借款单（`doc.submit` 的 `docType=loan`）。
 *
 * 「给张三申请借款单，事由备用金，5000」→ 卡片显示该员工当前未还、本次金额、
 * 累计占用，确认后落**借款单草稿**（LoansService.create 固定 DRAFT）。
 * 审核与放款仍在借款单列表里由人操作，AI 不做。
 */
let LoanDocType = class LoanDocType {
    loans;
    settlement;
    lookup;
    key = 'loan';
    title = '借款单';
    plugin = 'hr';
    permission = 'hr:loan:create';
    purposeHints = ['备用金', '差旅预支', '采购垫付', '周转'];
    fields = {
        employeeName: {
            type: 'string',
            label: '借款人',
            required: true,
            editable: true,
            resolve: 'employee',
        },
        amount: { type: 'number', label: '借款金额', required: true, editable: true, min: 0.01 },
        purpose: { type: 'string', label: '事由', editable: true, description: '如备用金 / 差旅预支' },
        docDate: { type: 'date', label: '借款日期', editable: true, default: 'today' },
        payMethod: {
            type: 'enum',
            label: '结算方式',
            editable: true,
            enum: ['bank', 'cash'],
        },
        expectedRepayDate: { type: 'date', label: '预计还款日', editable: true },
        remark: { type: 'string', label: '备注', editable: true },
    };
    constructor(loans, settlement, lookup) {
        this.loans = loans;
        this.settlement = settlement;
        this.lookup = lookup;
    }
    async preview(args, ctx) {
        const missing = [];
        const warnings = [];
        const name = (0, ai_doc_util_1.text)(args.employeeName);
        const amount = (0, ai_doc_util_1.round2)(Number(args.amount) || 0);
        const docDate = (0, ai_doc_util_1.text)(args.docDate) || ctx.today || (0, ai_doc_util_1.todayString)();
        const payMethod = (0, ai_doc_util_1.text)(args.payMethod) === 'cash' ? 'cash' : 'bank';
        const repayDate = (0, ai_doc_util_1.text)(args.expectedRepayDate);
        const match = await this.lookup.resolveEmployee(name);
        let outstanding = 0;
        if (!name) {
            (0, ai_doc_util_1.flag)(missing, 'employeeName', '借款人', 'employee');
        }
        else if (!match.employee) {
            (0, ai_doc_util_1.flag)(missing, 'employeeName', '借款人', 'employee');
            warnings.push(match.candidates.length
                ? `员工档案里没有「${name}」，相近的有：${match.candidates.join('、')}（请改选或先建档）`
                : `员工档案里没有「${name}」，请先在「员工档案」建档`);
        }
        else if (match.employee.status !== 1) {
            warnings.push(`${match.employee.name} 已离职，无法办理借款`);
        }
        else {
            const map = await this.settlement.outstandingMapByEmployees([match.employee.id]);
            outstanding = (0, ai_doc_util_1.yuan)(map.get(match.employee.id) ?? 0);
        }
        if (!amount)
            (0, ai_doc_util_1.flag)(missing, 'amount', '借款金额');
        const total = (0, ai_doc_util_1.round2)(outstanding + amount);
        if (amount >= ai_doc_util_1.HIGH_AMOUNT) {
            warnings.push(`单笔借款 ${(0, ai_doc_util_1.money)(amount)} 元达到 5 万，请确认用途与还款计划`);
        }
        if (repayDate && repayDate < docDate) {
            warnings.push(`预计还款日 ${repayDate} 早于借款日期 ${docDate}`);
        }
        const summary = match.employee
            ? `${match.employee.name} 当前未还 ${(0, ai_doc_util_1.money)(outstanding)}；本次 ${(0, ai_doc_util_1.money)(amount)}；累计 ${(0, ai_doc_util_1.money)(total)}`
            : '请先指定借款人';
        const fields = [
            (0, ai_doc_util_1.field)('employeeName', '借款人', match.employee?.name ?? name, true, {
                kind: 'employee',
                placeholder: '从员工档案里选择',
            }),
            (0, ai_doc_util_1.field)('amount', '借款金额', amount ? (0, ai_doc_util_1.money)(amount) : '', true, { kind: 'amount' }),
            (0, ai_doc_util_1.field)('purpose', '事由', (0, ai_doc_util_1.text)(args.purpose), true, { placeholder: '如备用金 / 差旅预支' }),
            (0, ai_doc_util_1.field)('docDate', '借款日期', docDate, true, { kind: 'date' }),
            (0, ai_doc_util_1.field)('payMethod', '结算方式', payMethod, true, {
                kind: 'enum',
                options: [
                    { value: 'bank', label: '银行转账' },
                    { value: 'cash', label: '现金' },
                ],
            }),
            (0, ai_doc_util_1.field)('expectedRepayDate', '预计还款日', repayDate, true, { kind: 'date' }),
            (0, ai_doc_util_1.field)('remark', '备注', (0, ai_doc_util_1.text)(args.remark), true),
        ];
        return {
            title: `借款单${match.employee ? ` · ${match.employee.name}` : ''}`,
            summary,
            fields,
            // 单据阶段不出分录：只有审核通过才生成凭证，避免预览与入账口径不一致
            lines: [],
            missing,
            warnings,
        };
    }
    async submit(args, ctx) {
        const name = (0, ai_doc_util_1.text)(args.employeeName);
        if (!name)
            throw new common_1.BadRequestException('请先说明向谁借款');
        const match = await this.lookup.resolveEmployee(name);
        if (!match.employee)
            throw new common_1.BadRequestException(`员工档案里没有「${name}」，请先建档`);
        if (match.employee.status !== 1)
            throw new common_1.BadRequestException('该员工已离职，无法办理借款');
        const amount = (0, ai_doc_util_1.round2)(Number(args.amount) || 0);
        if (amount <= 0)
            throw new common_1.BadRequestException('借款金额必须大于 0');
        const payMethod = (0, ai_doc_util_1.text)(args.payMethod) === 'cash' ? 'cash' : 'bank';
        const bank = payMethod === 'bank' ? await this.lookup.defaultBankAccount() : undefined;
        const repayDate = (0, ai_doc_util_1.text)(args.expectedRepayDate);
        const remark = [(0, ai_doc_util_1.text)(args.remark), repayDate ? `预计还款日 ${repayDate}` : '']
            .filter(Boolean)
            .join('；');
        const dto = {
            loanDate: (0, ai_doc_util_1.text)(args.docDate) || ctx.today || (0, ai_doc_util_1.todayString)(),
            employeeId: match.employee.id,
            amount,
            reason: (0, ai_doc_util_1.text)(args.purpose) || '借款',
            payMethod: payMethod,
            ...(bank?.id ? { bankAccountId: bank.id } : {}),
            ...(remark ? { remark } : {}),
        };
        const loan = await this.loans.create(dto, ctx.operator);
        return {
            docId: loan.id,
            docNo: loan.loanNo,
            docType: 'loan',
            // 草稿状态原样回传：协议层 assertDraftOnly 会校验它没被直通成已借款
            status: loan.status,
            amount: (0, ai_doc_util_1.money)(amount),
            route: '/hr/loans',
            routeText: '查看借款单',
            message: `已生成借款单草稿 ${loan.loanNo}，请到「借款单」复核后审核`,
        };
    }
};
exports.LoanDocType = LoanDocType;
exports.LoanDocType = LoanDocType = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [loans_service_1.LoansService,
        employee_settlement_service_1.EmployeeSettlementService,
        hr_ai_lookup_service_1.HrAiLookupService])
], LoanDocType);
