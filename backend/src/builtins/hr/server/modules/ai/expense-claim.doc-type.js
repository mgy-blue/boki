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
exports.ExpenseClaimDocType = void 0;
const common_1 = require("@nestjs/common");
const expense_claims_service_1 = require("../expense-claims/expense-claims.service");
const hr_ai_lookup_service_1 = require("./hr-ai-lookup.service");
const ai_doc_util_1 = require("./ai-doc.util");
/**
 * 费用报销单（`doc.submit` 的 `docType=expense_claim`）。
 *
 * 口语只带「谁、多少钱、什么事」，费用科目由服务端默认值兜底
 * （未指定科目的明细行走 ExpenseClaimsService 的默认费用科目），
 * 落的是**报销单草稿**，审核与付款仍在报销单列表里由人操作。
 */
let ExpenseClaimDocType = class ExpenseClaimDocType {
    claims;
    lookup;
    key = 'expense_claim';
    title = '报销单';
    plugin = 'hr';
    permission = 'hr:expense-claim:create';
    purposeHints = ['差旅费', '办公用品', '招待费', '交通费'];
    fields = {
        employeeName: {
            type: 'string',
            label: '报销人',
            required: true,
            editable: true,
            resolve: 'employee',
        },
        amount: { type: 'number', label: '报销金额', required: true, editable: true, min: 0.01 },
        purpose: { type: 'string', label: '费用说明', editable: true, description: '如差旅费 / 办公用品' },
        docDate: { type: 'date', label: '报销日期', editable: true, default: 'today' },
        payMethod: {
            type: 'enum',
            label: '支付方式',
            editable: true,
            enum: ['bank', 'cash', 'advance'],
            description: 'bank 银行付款 / cash 现金 / advance 挂账（借款冲抵）',
        },
        remark: { type: 'string', label: '备注', editable: true },
    };
    constructor(claims, lookup) {
        this.claims = claims;
        this.lookup = lookup;
    }
    async preview(args, ctx) {
        const missing = [];
        const warnings = [];
        const name = (0, ai_doc_util_1.text)(args.employeeName);
        const amount = (0, ai_doc_util_1.round2)(Number(args.amount) || 0);
        const docDate = (0, ai_doc_util_1.text)(args.docDate) || ctx.today || (0, ai_doc_util_1.todayString)();
        const payMethod = this.normalizePayMethod(args.payMethod);
        const match = await this.lookup.resolveEmployee(name);
        if (!name) {
            (0, ai_doc_util_1.flag)(missing, 'employeeName', '报销人', 'employee');
        }
        else if (!match.employee) {
            (0, ai_doc_util_1.flag)(missing, 'employeeName', '报销人', 'employee');
            warnings.push(match.candidates.length
                ? `员工档案里没有「${name}」，相近的有：${match.candidates.join('、')}（请改选或先建档）`
                : `员工档案里没有「${name}」，请先在「员工档案」建档`);
        }
        else if (match.employee.status !== 1) {
            warnings.push(`${match.employee.name} 已离职，无法提交报销`);
        }
        if (!amount)
            (0, ai_doc_util_1.flag)(missing, 'amount', '报销金额');
        if (amount >= ai_doc_util_1.HIGH_AMOUNT) {
            warnings.push(`单笔报销 ${(0, ai_doc_util_1.money)(amount)} 元达到 5 万，请确认票据齐全`);
        }
        if (payMethod === 'advance') {
            warnings.push('按「挂账」处理，不产生付款；后续用借款冲抵或另行付款');
        }
        const fields = [
            (0, ai_doc_util_1.field)('employeeName', '报销人', match.employee?.name ?? name, true, {
                kind: 'employee',
                placeholder: '从员工档案里选择',
            }),
            (0, ai_doc_util_1.field)('amount', '报销金额', amount ? (0, ai_doc_util_1.money)(amount) : '', true, { kind: 'amount' }),
            (0, ai_doc_util_1.field)('purpose', '费用说明', (0, ai_doc_util_1.text)(args.purpose), true, { placeholder: '如差旅费 / 办公用品' }),
            (0, ai_doc_util_1.field)('docDate', '报销日期', docDate, true, { kind: 'date' }),
            (0, ai_doc_util_1.field)('payMethod', '支付方式', payMethod, true, {
                kind: 'enum',
                options: [
                    { value: 'bank', label: '银行付款' },
                    { value: 'cash', label: '现金' },
                    { value: 'advance', label: '挂账（借款冲抵）' },
                ],
            }),
            (0, ai_doc_util_1.field)('remark', '备注', (0, ai_doc_util_1.text)(args.remark), true),
        ];
        return {
            title: `报销单${match.employee ? ` · ${match.employee.name}` : ''}`,
            summary: match.employee
                ? `${match.employee.name} 报销 ${(0, ai_doc_util_1.money)(amount)}（${(0, ai_doc_util_1.text)(args.purpose) || '未填费用说明'}），费用科目取默认值`
                : '请先指定报销人',
            fields,
            lines: [],
            missing,
            warnings,
        };
    }
    async submit(args, ctx) {
        const name = (0, ai_doc_util_1.text)(args.employeeName);
        if (!name)
            throw new common_1.BadRequestException('请先说明报销人是谁');
        const match = await this.lookup.resolveEmployee(name);
        if (!match.employee)
            throw new common_1.BadRequestException(`员工档案里没有「${name}」，请先建档`);
        if (match.employee.status !== 1)
            throw new common_1.BadRequestException('该员工已离职，无法提交报销');
        const amount = (0, ai_doc_util_1.round2)(Number(args.amount) || 0);
        if (amount <= 0)
            throw new common_1.BadRequestException('报销金额必须大于 0');
        const payMethod = this.normalizePayMethod(args.payMethod);
        const bank = payMethod === 'bank' ? await this.lookup.defaultBankAccount() : undefined;
        const purpose = (0, ai_doc_util_1.text)(args.purpose) || '报销';
        const dto = {
            claimDate: (0, ai_doc_util_1.text)(args.docDate) || ctx.today || (0, ai_doc_util_1.todayString)(),
            employeeId: match.employee.id,
            payMethod: payMethod,
            ...(bank?.id ? { bankAccountId: bank.id } : {}),
            items: [{ summary: purpose, amount }],
            ...((0, ai_doc_util_1.text)(args.remark) ? { remark: (0, ai_doc_util_1.text)(args.remark) } : {}),
        };
        const claim = await this.claims.create(dto, ctx.operator);
        return {
            docId: claim.id,
            docNo: claim.claimNo,
            docType: 'expense_claim',
            status: claim.status,
            amount: (0, ai_doc_util_1.money)(amount),
            route: '/hr/expense-claims',
            routeText: '查看报销单',
            message: `已生成报销单草稿 ${claim.claimNo}，请到「费用报销」复核后审核`,
        };
    }
    /** 模型可能给中文/英文别名，统一收口到三个合法值 */
    normalizePayMethod(value) {
        const raw = (0, ai_doc_util_1.text)(value).toLowerCase();
        if (raw === 'cash' || raw === '现金')
            return 'cash';
        if (raw === 'advance' || raw === '挂账' || raw === '借款冲抵')
            return 'advance';
        return 'bank';
    }
};
exports.ExpenseClaimDocType = ExpenseClaimDocType;
exports.ExpenseClaimDocType = ExpenseClaimDocType = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [expense_claims_service_1.ExpenseClaimsService,
        hr_ai_lookup_service_1.HrAiLookupService])
], ExpenseClaimDocType);
