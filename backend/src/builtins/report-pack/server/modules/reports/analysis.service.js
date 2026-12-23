/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI report-pack 1.1.3 implementation for built-in use.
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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AnalysisService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const company_repository_1 = require("../../../../../common/company/company.repository");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const account_entity_1 = require("../../../../../entities/account.entity");
const voucher_entity_1 = require("../../../../../entities/voucher.entity");
const voucher_entry_entity_1 = require("../../../../../entities/voucher-entry.entity");
const receipt_entity_1 = require("../../../../../entities/receipt.entity");
const partner_entity_1 = require("../../../../../entities/partner.entity");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const fixed_expense_entity_1 = require("../../../../../entities/fixed-expense.entity");
const enums_1 = require("../../../../../common/enums");
const money_util_1 = require("../../../../../common/utils/money.util");
const date_util_1 = require("../../../../../common/utils/date.util");
const books_service_1 = require("../../../../../modules/books/books.service");
const reports_service_1 = require("./reports.service");
/** 现金流分类规则：按对方科目编码前缀/整段匹配（自上而下优先） */
const INVESTING_PREFIXES = ['1511', '1601', '1604', '1701', '1501', '1101', '1521', '1512', '1602', '1603'];
const FINANCING_CODES = ['2001', '2501', '4001', '4002', '4101', '2232', '2231'];
/** 费用分析涉及的损益类费用科目一级编码 */
const EXPENSE_CODES = ['6401', '6301', '6601', '6602', '6603', '6701', '6801'];
// 这些损益科目进入净利润，单独于销售收入与费用构成统计。
const PROFIT_ADJUSTMENT_CODES = ['6111', '6201', '6901'];
const emptyCategory = (key, title) => ({
    key,
    title,
    inflow: 0,
    outflow: 0,
});
let AnalysisService = class AnalysisService {
    accountRepo;
    voucherRepo;
    entryRepo;
    receiptRepo;
    partnerRepo;
    payrollRepo;
    expenseClaimRepo;
    loanRepo;
    fixedExpenseRepo;
    fixedExpenseLogRepo;
    booksService;
    reportsService;
    constructor(accountRepo, voucherRepo, entryRepo, receiptRepo, partnerRepo, payrollRepo, expenseClaimRepo, loanRepo, fixedExpenseRepo, fixedExpenseLogRepo, booksService, reportsService) {
        this.accountRepo = accountRepo;
        this.voucherRepo = voucherRepo;
        this.entryRepo = entryRepo;
        this.receiptRepo = receiptRepo;
        this.partnerRepo = partnerRepo;
        this.payrollRepo = payrollRepo;
        this.expenseClaimRepo = expenseClaimRepo;
        this.loanRepo = loanRepo;
        this.fixedExpenseRepo = fixedExpenseRepo;
        this.fixedExpenseLogRepo = fixedExpenseLogRepo;
        this.booksService = booksService;
        this.reportsService = reportsService;
    }
    // ==================== P18.1 票据台账 ====================
    async receiptLedger(query) {
        const endPeriod = query.endPeriod ?? (0, date_util_1.currentPeriod)();
        const startPeriod = query.startPeriod ?? endPeriod;
        if (startPeriod > endPeriod) {
            return this.throwPeriodError();
        }
        const endOfEnd = (0, date_util_1.periodEndDate)(endPeriod);
        const startOfStart = (0, date_util_1.periodStartDate)(startPeriod);
        const qb = this.receiptRepo
            .createQueryBuilder('r')
            .where('r.status NOT IN (:...excluded)', {
            excluded: [enums_1.ReceiptStatus.DUPLICATE, enums_1.ReceiptStatus.FAILED],
        })
            .andWhere('(r.issueDate IS NULL OR r.issueDate >= :startDate)', { startDate: startOfStart })
            .andWhere('r.issueDate <= :endDate', { endDate: endOfEnd });
        if (query.receiptType) {
            qb.andWhere('r.receiptType = :receiptType', { receiptType: query.receiptType });
        }
        if (query.keyword) {
            qb.andWhere('(r.fileName LIKE :kw OR r.sellerName LIKE :kw OR r.buyerName LIKE :kw)', {
                kw: `%${query.keyword}%`,
            });
        }
        const rows = await qb.orderBy('r.issueDate', 'ASC').addOrderBy('r.createdAt', 'ASC').getMany();
        /** 按票据类型分组汇总 */
        const byType = new Map();
        let amount = 0;
        let taxAmount = 0;
        for (const r of rows) {
            const key = r.receiptType || 'unknown';
            const g = byType.get(key) ?? {
                type: key,
                typeName: r.receiptTypeName || '未识别',
                count: 0,
                amount: 0,
                taxAmount: 0,
            };
            g.count += 1;
            g.amount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(g.amount) + (0, money_util_1.toCents)(r.amount ?? 0));
            g.taxAmount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(g.taxAmount) + (0, money_util_1.toCents)(r.taxAmount ?? 0));
            byType.set(key, g);
            amount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(amount) + (0, money_util_1.toCents)(r.amount ?? 0));
            taxAmount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(taxAmount) + (0, money_util_1.toCents)(r.taxAmount ?? 0));
        }
        return {
            title: '票据台账',
            period: { startPeriod, endPeriod },
            startDate: startOfStart,
            endDate: endOfEnd,
            summary: {
                count: rows.length,
                amount,
                taxAmount,
                byType: Array.from(byType.values()).sort((a, b) => b.amount - a.amount),
            },
            rows: rows.map((r) => ({
                id: r.id,
                fileName: r.fileName,
                receiptType: r.receiptType,
                receiptTypeName: r.receiptTypeName,
                issueDate: r.issueDate,
                amount: r.amount,
                taxAmount: r.taxAmount,
                invoiceNo: r.invoiceNo,
                sellerName: r.sellerName,
                buyerName: r.buyerName,
                status: r.status,
                statusLabel: this.receiptStatusLabel(r.status),
                voucherId: r.voucherId,
                confirmedAt: r.confirmedAt,
                rejectedAt: r.rejectedAt,
            })),
        };
    }
    // ==================== P18.2 现金流量简表 ====================
    async cashFlow(query) {
        const endPeriod = query.endPeriod ?? (0, date_util_1.currentPeriod)();
        const startPeriod = query.startPeriod ?? endPeriod;
        if (startPeriod > endPeriod) {
            return this.throwPeriodError();
        }
        const fiscalYear = query.fiscalYear ?? (0, date_util_1.periodToYear)(endPeriod);
        const includeUnapproved = query.includeUnapproved ?? false;
        const accounts = await this.accountRepo.find();
        const accountMap = new Map(accounts.map((a) => [a.id, a]));
        const parentMap = new Map();
        for (const a of accounts)
            parentMap.set(a.id, a.parentId);
        /** 科目自身或其祖先是否为现金/银行科目 */
        const isCashAccount = (accountId) => {
            let cursor = accountId;
            const guard = new Set();
            while (cursor && !guard.has(cursor)) {
                guard.add(cursor);
                const acc = accountMap.get(cursor);
                if (!acc)
                    return false;
                if (acc.isCash || acc.isBank)
                    return true;
                cursor = parentMap.get(cursor) ?? null;
            }
            return false;
        };
        /** 现金流分类 */
        const classify = (code) => {
            for (const prefix of INVESTING_PREFIXES) {
                if (code.startsWith(prefix))
                    return 'investing';
            }
            for (const codeOf of FINANCING_CODES) {
                if (code.startsWith(codeOf))
                    return 'financing';
            }
            return 'operating';
        };
        const categories = {
            operating: emptyCategory('operating', '经营活动'),
            investing: emptyCategory('investing', '投资活动'),
            financing: emptyCategory('financing', '筹资活动'),
        };
        // 期间内已审核凭证
        const voucherQb = this.voucherRepo
            .createQueryBuilder('v')
            .where('v.period >= :startPeriod AND v.period <= :endPeriod', { startPeriod, endPeriod });
        if (!includeUnapproved) {
            voucherQb.andWhere('v.status = :status', { status: enums_1.VoucherStatus.APPROVED });
        }
        else {
            voucherQb.andWhere('v.status IN (:...statuses)', {
                statuses: [enums_1.VoucherStatus.APPROVED, enums_1.VoucherStatus.DRAFT],
            });
        }
        const vouchers = await voucherQb.orderBy('v.voucherDate', 'ASC').addOrderBy('v.voucherNo', 'ASC').getMany();
        const detail = [];
        if (vouchers.length) {
            const entries = await this.entryRepo
                .createQueryBuilder('e')
                .where('e.voucherId IN (:...ids)', { ids: vouchers.map((v) => v.id) })
                .orderBy('e.sort', 'ASC')
                .getMany();
            const byVoucher = new Map();
            for (const e of entries) {
                const arr = byVoucher.get(e.voucherId) ?? [];
                arr.push(e);
                byVoucher.set(e.voucherId, arr);
            }
            for (const v of vouchers) {
                const es = byVoucher.get(v.id) ?? [];
                const cashIds = new Set(es.filter((e) => isCashAccount(e.accountId)).map((e) => e.id));
                if (cashIds.size === 0)
                    continue;
                const hasCashFlow = es.some((e) => cashIds.has(e.id) && ((0, money_util_1.toCents)(e.debit) > 0 || (0, money_util_1.toCents)(e.credit) > 0));
                if (!hasCashFlow)
                    continue;
                // 对方分录：现金借方对应流入（对方贷方），现金贷方对应流出（对方借方）
                const direction = { inflow: 0, outflow: 0 };
                for (const e of es) {
                    if (cashIds.has(e.id))
                        continue;
                    const cat = classify(e.accountCode);
                    const debit = (0, money_util_1.toCents)(e.debit);
                    const credit = (0, money_util_1.toCents)(e.credit);
                    if (debit > 0) {
                        categories[cat].outflow = (0, money_util_1.fromCents)((0, money_util_1.toCents)(categories[cat].outflow) + debit);
                        direction.outflow = (0, money_util_1.fromCents)((0, money_util_1.toCents)(direction.outflow) + debit);
                    }
                    if (credit > 0) {
                        categories[cat].inflow = (0, money_util_1.fromCents)((0, money_util_1.toCents)(categories[cat].inflow) + credit);
                        direction.inflow = (0, money_util_1.fromCents)((0, money_util_1.toCents)(direction.inflow) + credit);
                    }
                }
                // 明细行：以现金侧分录呈现
                for (const e of es) {
                    if (!cashIds.has(e.id))
                        continue;
                    const debit = (0, money_util_1.toCents)(e.debit);
                    const credit = (0, money_util_1.toCents)(e.credit);
                    if (debit === 0 && credit === 0)
                        continue;
                    detail.push({
                        voucherId: v.id,
                        period: v.period,
                        voucherDate: v.voucherDate,
                        word: v.word,
                        voucherNo: v.voucherNo,
                        summary: e.summary,
                        accountName: e.accountName,
                        direction: debit > 0 ? 'inflow' : 'outflow',
                        amount: (0, money_util_1.fromCents)(debit > 0 ? debit : credit),
                        category: null,
                    });
                }
                void direction;
            }
        }
        // 期初/期末现金余额（含所有现金与银行科目）
        const closingState = await this.booksService.getClosingBalancesByCategory(endPeriod, fiscalYear, includeUnapproved);
        const closing = this.cashBalance(closingState.balances, accounts);
        // 期初须与期末保持同一会计年度上下文，否则跨年期间会漏掉该年度期初余额
        const openingPeriod = (0, date_util_1.addPeriod)(startPeriod, -1);
        const openingState = await this.booksService.getClosingBalancesByCategory(openingPeriod, fiscalYear, includeUnapproved);
        const opening = this.cashBalance(openingState.balances, accounts);
        const list = Object.values(categories);
        const net = (c) => (0, money_util_1.fromCents)((0, money_util_1.toCents)(c.inflow) - (0, money_util_1.toCents)(c.outflow));
        const netIncrease = (0, money_util_1.fromCents)((0, money_util_1.toCents)(closing) - (0, money_util_1.toCents)(opening));
        // 分累加，避免反复 toCents 把已累加的「分」再放大 100 倍
        const sumNetCents = list.reduce((acc, c) => acc + (0, money_util_1.toCents)(net(c)), 0);
        const sumNet = (0, money_util_1.fromCents)(sumNetCents);
        return {
            title: '现金流量简表',
            period: { startPeriod, endPeriod },
            startDate: (0, date_util_1.periodStartDate)(startPeriod),
            endDate: (0, date_util_1.periodEndDate)(endPeriod),
            openingBalance: opening,
            closingBalance: closing,
            netIncrease,
            categories: list.map((c) => ({ ...c, net: net(c) })),
            balanced: (0, money_util_1.toCents)(sumNet) === (0, money_util_1.toCents)(netIncrease),
            difference: (0, money_util_1.fromCents)(Math.abs((0, money_util_1.toCents)(sumNet) - (0, money_util_1.toCents)(netIncrease))),
            detail,
        };
    }
    // ==================== P18.3 费用结构分析 ====================
    async expenseAnalysis(query) {
        const endPeriod = query.endPeriod ?? (0, date_util_1.currentPeriod)();
        const startPeriod = query.startPeriod ?? endPeriod;
        if (startPeriod > endPeriod) {
            return this.throwPeriodError();
        }
        const includeUnapproved = query.includeUnapproved ?? false;
        const accounts = await this.accountRepo.find();
        const levelOne = new Map();
        for (const a of accounts) {
            if (a.level === 1)
                levelOne.set(a.code, { code: a.code, name: a.name });
        }
        const voucherQb = this.voucherRepo
            .createQueryBuilder('v')
            .where('v.period >= :startPeriod AND v.period <= :endPeriod', { startPeriod, endPeriod });
        if (!includeUnapproved) {
            voucherQb.andWhere('v.status = :status', { status: enums_1.VoucherStatus.APPROVED });
        }
        else {
            voucherQb.andWhere('v.status IN (:...statuses)', {
                statuses: [enums_1.VoucherStatus.APPROVED, enums_1.VoucherStatus.DRAFT],
            });
        }
        const vouchers = await voucherQb.orderBy('v.voucherDate', 'ASC').addOrderBy('v.voucherNo', 'ASC').getMany();
        const voucherMap = new Map(vouchers.map((v) => [v.id, v]));
        const whereParts = EXPENSE_CODES.map((c) => `e.accountCode LIKE '${c}%'`).join(' OR ');
        const entries = vouchers.length
            ? await this.entryRepo
                .createQueryBuilder('e')
                .where(`e.voucherId IN (:...ids) AND (${whereParts})`, { ids: vouchers.map((v) => v.id) })
                .getMany()
            : [];
        const byAccount = new Map();
        const byPartner = new Map();
        let total = 0;
        const rows = [];
        for (const e of entries) {
            const voucher = voucherMap.get(e.voucherId);
            if (!voucher)
                continue;
            const amount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(e.debit) - (0, money_util_1.toCents)(e.credit));
            if (amount <= 0)
                continue;
            total = (0, money_util_1.fromCents)((0, money_util_1.toCents)(total) + (0, money_util_1.toCents)(amount));
            const code = e.accountCode.slice(0, 4);
            const a = levelOne.get(code) ?? { code, name: e.accountName };
            const g = byAccount.get(code) ?? { code, name: a.name, amount: 0 };
            g.amount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(g.amount) + (0, money_util_1.toCents)(amount));
            byAccount.set(code, g);
            const key = e.partnerId ?? '';
            const p = byPartner.get(key) ?? { partnerId: e.partnerId, partnerName: '', amount: 0 };
            p.amount = (0, money_util_1.fromCents)((0, money_util_1.toCents)(p.amount) + (0, money_util_1.toCents)(amount));
            byPartner.set(key, p);
            rows.push({
                voucherId: voucher.id,
                period: voucher.period,
                voucherDate: voucher.voucherDate,
                word: voucher.word,
                voucherNo: voucher.voucherNo,
                summary: e.summary,
                accountCode: e.accountCode,
                accountName: e.accountName,
                amount,
                partnerId: e.partnerId,
            });
        }
        // 交易对手名称
        const partnerIds = Array.from(byPartner.values())
            .map((p) => p.partnerId)
            .filter(Boolean);
        const partners = partnerIds.length
            ? await this.partnerRepo.find({ where: { id: (0, typeorm_1.In)(partnerIds) } })
            : [];
        const partnerNameMap = new Map(partners.map((p) => [p.id, p.name]));
        const percent = (v) => {
            if (total <= 0)
                return 0;
            return Math.round((v / total) * 10000) / 100;
        };
        return {
            title: '费用结构分析',
            period: { startPeriod, endPeriod },
            startDate: (0, date_util_1.periodStartDate)(startPeriod),
            endDate: (0, date_util_1.periodEndDate)(endPeriod),
            total,
            byAccount: Array.from(byAccount.values())
                .map((g) => ({ ...g, percent: percent(g.amount) }))
                .sort((a, b) => b.amount - a.amount),
            byPartner: Array.from(byPartner.values())
                .map((g) => ({
                ...g,
                partnerName: g.partnerId ? partnerNameMap.get(g.partnerId) ?? '未知往来单位' : '未指定',
                percent: percent(g.amount),
            }))
                .sort((a, b) => b.amount - a.amount),
            rows: rows.map((r) => ({
                ...r,
                partnerName: r.partnerId ? partnerNameMap.get(r.partnerId) ?? null : null,
            })),
        };
    }
    // ==================== P18.4 一键月结 ====================
    async monthlyClose(query) {
        const endPeriod = query.endPeriod ?? (0, date_util_1.currentPeriod)();
        const fiscalYear = query.fiscalYear ?? (0, date_util_1.periodToYear)(endPeriod);
        const [pendingReceipts, unapprovedVouchers, openPayrolls, unapprovedExpenseClaims] = await Promise.all([
            this.receiptRepo
                .createQueryBuilder('r')
                .where('r.status IN (:...statuses)', {
                statuses: [enums_1.ReceiptStatus.PARSED, enums_1.ReceiptStatus.DRAFTED],
            })
                .getCount(),
            this.voucherRepo.count({ where: { status: enums_1.VoucherStatus.DRAFT } }),
            this.payrollRepo
                .createQueryBuilder('p')
                .where("p.status != 'paid'")
                .getCount(),
            this.expenseClaimRepo.count({ where: { status: 'draft' } }),
        ]);
        const checks = {
            pendingReceipts,
            unapprovedVouchers,
            openPayrolls,
            unapprovedExpenseClaims,
        };
        const issues = [];
        // 固定费用：截至结账期间应生成而未生成的项（期间 202610 -> '2026-10'）
        const untilPeriod = `${Math.floor(endPeriod / 100)}-${String(endPeriod % 100).padStart(2, '0')}`;
        const fixedPending = await this.pendingFixedExpense(untilPeriod);
        checks.pendingFixedExpenses = fixedPending.count;
        checks.pendingFixedExpenseAmount = fixedPending.totalAmount;
        if (fixedPending.count > 0) {
            issues.push(`尚有 ${fixedPending.count} 期固定费用未生成（预计合计 ${fixedPending.totalAmount} 元，可在「固定费用」页一键生成）`);
        }
        if (pendingReceipts > 0) {
            issues.push(`尚有 ${pendingReceipts} 个文件未确认入账（语音助手）`);
        }
        if (unapprovedVouchers > 0) {
            issues.push(`尚有 ${unapprovedVouchers} 张凭证未审核`);
        }
        if (openPayrolls > 0) {
            issues.push(`尚有 ${openPayrolls} 张工资单未发放`);
        }
        if (unapprovedExpenseClaims > 0) {
            issues.push(`尚有 ${unapprovedExpenseClaims} 张报销单未审核`);
        }
        // 报表包：资产负债表 + 利润表 + 现金流量简表 + 票据台账汇总
        const [balanceSheet, profitLoss, cashFlow, receiptLedger] = await Promise.all([
            this.reportsService.balanceSheet({ endPeriod, fiscalYear }),
            this.reportsService.profitLoss({ endPeriod, startPeriod: endPeriod, fiscalYear }),
            this.cashFlow({ endPeriod, startPeriod: endPeriod, fiscalYear }),
            this.receiptLedger({ endPeriod, startPeriod: endPeriod, fiscalYear }),
        ]);
        return {
            title: '一键月结',
            period: endPeriod,
            endDate: (0, date_util_1.periodEndDate)(endPeriod),
            checks,
            issues,
            ready: issues.length === 0,
            report: {
                balanceSheet: {
                    totalAssets: balanceSheet.totals.totalAssets,
                    totalLiabilities: balanceSheet.totals.totalLiabilities,
                    totalEquity: balanceSheet.totals.totalEquity,
                    balanced: balanceSheet.balanced,
                },
                profitLoss: {
                    operatingRevenue: profitLoss.currentPeriod.totals.operatingRevenue,
                    operatingProfit: profitLoss.currentPeriod.totals.operatingProfit,
                    netProfit: profitLoss.currentPeriod.totals.netProfit,
                },
                cashFlow: {
                    openingBalance: cashFlow.openingBalance,
                    closingBalance: cashFlow.closingBalance,
                    netIncrease: cashFlow.netIncrease,
                    categories: cashFlow.categories,
                    balanced: cashFlow.balanced,
                },
                receiptSummary: {
                    count: receiptLedger.summary.count,
                    amount: receiptLedger.summary.amount,
                    taxAmount: receiptLedger.summary.taxAmount,
                    byType: receiptLedger.summary.byType,
                },
            },
        };
    }
    // ==================== P18.5 经营看板 ====================
    async overview(query) {
        const endPeriod = query.endPeriod ?? (0, date_util_1.currentPeriod)();
        const fiscalYear = query.fiscalYear ?? (0, date_util_1.periodToYear)(endPeriod);
        const { balances, accounts } = await this.booksService.getClosingBalancesByCategory(endPeriod, fiscalYear, false);
        const byCode = new Map(accounts.map((a) => [a.code, a]));
        const closingOf = (code) => {
            const account = byCode.get(code);
            if (!account)
                return 0;
            const set = balances.get(account.id);
            if (!set)
                return 0;
            return (0, money_util_1.fromCents)(account.direction === enums_1.BalanceDirection.DEBIT
                ? set.closeDebit - set.closeCredit
                : set.closeCredit - set.closeDebit);
        };
        const cashAccountIds = new Set(accounts.filter(account => account.isCash || account.isBank).map(account => account.id));
        const { trend: [month], taxPaidCents, taxAccruedCents } = await this.cockpitMovements(
            endPeriod, endPeriod, endPeriod, cashAccountIds);
        const [pendingReceipts, monthVoucherCount] = await Promise.all([
            this.receiptRepo
                .createQueryBuilder('r')
                .where('r.status IN (:...statuses)', {
                statuses: [enums_1.ReceiptStatus.PARSED, enums_1.ReceiptStatus.DRAFTED],
            })
                .getCount(),
            this.voucherRepo
                .createQueryBuilder('v')
                .where('v.period = :period', { period: endPeriod })
                .getCount(),
        ]);
        const cashBalance = (0, money_util_1.fromCents)(accounts
            .filter((a) => a.isCash || a.isBank)
            .reduce((acc, a) => {
            const set = balances.get(a.id);
            if (!set)
                return acc;
            return acc + (set.closeDebit - set.closeCredit);
        }, 0));
        return {
            period: endPeriod,
            month: {
                income: month?.income ?? 0,
                expense: month?.expense ?? 0,
                netProfit: month?.net ?? 0,
                taxPaid: (0, money_util_1.fromCents)(taxPaidCents),
                taxAccrued: (0, money_util_1.fromCents)(taxAccruedCents),
            },
            balance: {
                cash: cashBalance,
                receivable: closingOf('1122'),
                payable: closingOf('2202'),
            },
            pendingReceipts,
            monthVoucherCount,
        };
    }
    // ==================== 内部 ====================
    /**
     * 数据驾驶舱：面向老板/财务负责人的核心指标一屏总览。
     *
     * - 经营成果：本年累计收入 / 营业成本 / 费用 / 净利润 / 毛利 / 实缴税额（排除结转凭证，口径与利润表一致）
     * - 趋势：近 12 个月收入与支出，供前端绘图
     * - 资金：期末现金及银行各账户余额分布
     * - 往来：应收 / 应付期末余额，TOP5 客户与供应商
     * - 员工：未还借款总额与明细
     * - 待办：待确认票据 / 待审核凭证 / 未发放工资 / 待审核报销单
     */
    async cockpit(query) {
        const endPeriod = query.endPeriod ?? (0, date_util_1.currentPeriod)();
        const fiscalYear = query.fiscalYear ?? (0, date_util_1.periodToYear)(endPeriod);
        const yearAccounts = await this.accountRepo.find();
        // ---- 1. 本年累计（复用利润表口径：排除期末结转） ----
        const yearMap = await this.booksService.getYearToDateAmounts(endPeriod, fiscalYear, false);
        const yearOf = (code) => {
            const account = yearAccounts.find((a) => a.code === code);
            return yearMap.get(account?.id ?? '') ?? { debit: 0, credit: 0 };
        };
        const yearIncome = (0, money_util_1.fromCents)((0, money_util_1.toCents)(yearOf('6001').credit - yearOf('6001').debit) + (0, money_util_1.toCents)(yearOf('6051').credit - yearOf('6051').debit));
        const cost = yearOf('6401');
        const yearCost = (0, money_util_1.round2)(cost.debit - cost.credit);
        // 费用按净额合计（与利润表口径一致，贷方余额如利息收入冲减费用）
        const yearExpense = (0, money_util_1.fromCents)(EXPENSE_CODES.reduce((acc, code) => acc + (0, money_util_1.toCents)(yearOf(code).debit - yearOf(code).credit), 0));
        const yearAdjustments = PROFIT_ADJUSTMENT_CODES.reduce((total, code) => {
            const amount = yearOf(code);
            return total + (0, money_util_1.toCents)(amount.credit - amount.debit);
        }, 0);
        const yearTax = yearOf('2221');
        // 本年费用构成（一级科目，降序）。yearMap 金额单位已是元，直接使用
        const expenseStructure = EXPENSE_CODES.map((code) => {
            const account = yearAccounts.find((a) => a.code === code);
            const { debit, credit } = yearOf(code);
            return {
                code,
                name: account?.name ?? code,
                amount: (0, money_util_1.fromCents)(Math.max((0, money_util_1.toCents)(debit - credit), 0)),
            };
        })
            .filter((e) => e.amount > 0)
            .sort((a, b) => b.amount - a.amount);
        // ---- 2. 近 12 个月趋势 ----
        const trendStart = this.shiftPeriod(endPeriod, -11);
        const cashAccountIds = new Set(yearAccounts
            .filter((account) => account.isCash || account.isBank)
            .map((account) => account.id));
        const { trend, taxPaidCents, taxAccruedCents } = await this.cockpitMovements(
            trendStart, endPeriod, fiscalYear * 100 + 1, cashAccountIds);
        // ---- 3. 期末余额快照 ----
        const { balances, accounts } = await this.booksService.getClosingBalancesByCategory(endPeriod, fiscalYear, false);
        const closingOf = (code) => {
            const account = accounts.find((a) => a.code === code);
            if (!account)
                return 0;
            const set = balances.get(account.id);
            if (!set)
                return 0;
            return (0, money_util_1.fromCents)(account.direction === enums_1.BalanceDirection.DEBIT
                ? set.closeDebit - set.closeCredit
                : set.closeCredit - set.closeDebit);
        };
        const cashAccounts = accounts
            .filter((a) => a.isCash || a.isBank)
            .map((a) => {
            const set = balances.get(a.id);
            const balance = set ? (0, money_util_1.fromCents)(set.closeDebit - set.closeCredit) : 0;
            return { code: a.code, name: a.name, balance };
        })
            .filter((a) => a.balance !== 0)
            .sort((a, b) => b.balance - a.balance);
        const cashTotal = (0, money_util_1.fromCents)(cashAccounts.reduce((acc, a) => acc + (0, money_util_1.toCents)(a.balance), 0));
        // ---- 4. 应收 / 应付 TOP5（明细账按往来单位分组） ----
        const [arTop, apTop] = await Promise.all([
            this.topPartners('1122', endPeriod, fiscalYear),
            this.topPartners('2202', endPeriod, fiscalYear),
        ]);
        // ---- 5. 员工借款未还 ----
        const loans = await this.loanRepo
            .createQueryBuilder('l')
            .where("l.status = 'approved'")
            .getMany();
        const loanRows = loans
            .map((l) => ({
            employeeName: l.employeeName,
            outstanding: (0, money_util_1.fromCents)((0, money_util_1.toCents)(l.amount) - (0, money_util_1.toCents)(l.repaidAmount ?? 0)),
        }))
            .filter((l) => l.outstanding > 0)
            .sort((a, b) => b.outstanding - a.outstanding);
        const loanTotal = (0, money_util_1.fromCents)(loanRows.reduce((acc, l) => acc + (0, money_util_1.toCents)(l.outstanding), 0));
        // ---- 6. 待办 ----
        const [pendingReceipts, draftVouchers, openPayrolls, draftClaims] = await Promise.all([
            this.receiptRepo
                .createQueryBuilder('r')
                .where('r.status IN (:...statuses)', { statuses: [enums_1.ReceiptStatus.PARSED, enums_1.ReceiptStatus.DRAFTED] })
                .getCount(),
            this.voucherRepo.count({ where: { status: enums_1.VoucherStatus.DRAFT } }),
            this.payrollRepo.createQueryBuilder('p').where("p.status != 'paid'").getCount(),
            this.expenseClaimRepo
                .createQueryBuilder('c')
                .where("c.status = 'draft'")
                .select('c.totalAmount', 'totalAmount')
                .getRawMany(),
        ]);
        const draftClaimAmount = (0, money_util_1.fromCents)(draftClaims.reduce((acc, c) => acc + (0, money_util_1.toCents)(Number(c.totalAmount ?? 0)), 0));
        const last = trend[trend.length - 1];
        return {
            period: endPeriod,
            year: {
                income: yearIncome,
                cost: yearCost,
                grossProfit: (0, money_util_1.fromCents)((0, money_util_1.toCents)(yearIncome) - (0, money_util_1.toCents)(yearCost)),
                expense: yearExpense,
                netProfit: (0, money_util_1.fromCents)((0, money_util_1.toCents)(yearIncome) - (0, money_util_1.toCents)(yearExpense) + yearAdjustments),
                taxPaid: (0, money_util_1.fromCents)(taxPaidCents),
                taxAccrued: (0, money_util_1.fromCents)(taxAccruedCents),
            },
            expenseStructure,
            month: last
                ? { period: last.period, income: last.income, expense: last.expense, netProfit: last.net }
                : { period: endPeriod, income: 0, expense: 0, netProfit: 0 },
            trend,
            balance: {
                cash: cashTotal,
                cashAccounts,
                receivable: closingOf('1122'),
                payable: closingOf('2202'),
                otherReceivable: closingOf('1221'),
            },
            arTop,
            apTop,
            employeeLoans: { total: loanTotal, count: loanRows.length, rows: loanRows.slice(0, 5) },
            todos: {
                pendingReceipts,
                draftVouchers,
                openPayrolls,
                draftExpenseClaims: draftClaims.length,
                draftExpenseClaimAmount: draftClaimAmount,
            },
        };
    }
    /** 工作台趋势和本年缴税流水，仅取已审核凭证并排除期末结转。 */
    async cockpitMovements(startPeriod, endPeriod, yearStart, cashAccountIds) {
        const vouchers = await this.voucherRepo
            .createQueryBuilder('v')
            .select(['v.id', 'v.period'])
            .where('v.period >= :startPeriod AND v.period <= :endPeriod', {
            startPeriod: Math.min(startPeriod, yearStart), endPeriod
        })
            .andWhere('v.status = :status', { status: enums_1.VoucherStatus.APPROVED })
            .andWhere('v.sourceType != :closing', { closing: enums_1.VoucherSource.CLOSING })
            .getMany();
        const series = new Map();
        const taxByVoucher = new Map();
        if (vouchers.length) {
            const voucherPeriod = new Map(vouchers.map((v) => [v.id, v.period]));
            const entries = await this.entryRepo
                .createQueryBuilder('e')
                .where('e.voucherId IN (:...ids)', { ids: vouchers.map((v) => v.id) })
                .getMany();
            for (const entry of entries) {
                const period = voucherPeriod.get(entry.voucherId);
                if (!period)
                    continue;
                const code = entry.accountCode.slice(0, 4);
                const debitNet = (0, money_util_1.toCents)(entry.debit) - (0, money_util_1.toCents)(entry.credit);
                const isCash = cashAccountIds.has(entry.accountId);
                if (period >= yearStart && (code === '2221' || isCash)) {
                    const payment = taxByVoucher.get(entry.voucherId) ?? { cashOut: 0, taxDebit: 0 };
                    if (isCash)
                        payment.cashOut -= debitNet;
                    else
                        payment.taxDebit += debitNet;
                    taxByVoucher.set(entry.voucherId, payment);
                }
                if (period < startPeriod)
                    continue;
                const bucket = series.get(period) ?? { incomeCents: 0, expenseCents: 0, adjustmentCents: 0 };
                if (code === '6001' || code === '6051')
                    bucket.incomeCents -= debitNet;
                else if (EXPENSE_CODES.includes(code))
                    bucket.expenseCents += debitNet;
                else if (PROFIT_ADJUSTMENT_CODES.includes(code))
                    bucket.adjustmentCents -= debitNet;
                else
                    continue;
                series.set(period, bucket);
            }
        }
        let taxPaidCents = 0;
        let taxAccruedCents = 0;
        for (const { cashOut, taxDebit } of taxByVoucher.values()) {
            // 税费与资金同向且同凭证才形成实缴或退税，内部转科目不会被计入。
            const paid = Math.max(Math.min(cashOut, taxDebit), 0);
            const refunded = Math.max(Math.min(-cashOut, -taxDebit), 0);
            taxPaidCents += paid;
            // 应交税费净增加额加现金净缴税额，得到扣除红冲后的计提。
            taxAccruedCents += paid - refunded - taxDebit;
        }
        const trend = [];
        let cursor = startPeriod;
        for (let i = 0; i < 12 && cursor <= endPeriod; i++) {
            const { incomeCents, expenseCents, adjustmentCents } = series.get(cursor)
                ?? { incomeCents: 0, expenseCents: 0, adjustmentCents: 0 };
            trend.push({
                period: cursor,
                income: (0, money_util_1.fromCents)(incomeCents),
                expense: (0, money_util_1.fromCents)(expenseCents),
                net: (0, money_util_1.fromCents)(incomeCents - expenseCents + adjustmentCents),
            });
            cursor = this.shiftPeriod(cursor, 1);
        }
        return { trend, taxPaidCents, taxAccruedCents };
    }
    /** 按科目编码取明细账期末余额 TOP5 往来单位 */
    async topPartners(code, endPeriod, fiscalYear) {
        try {
            const account = await this.accountRepo.findOne({ where: { code } });
            if (!account)
                return [];
            const result = await this.booksService.subLedger({ accountId: account.id, endPeriod, fiscalYear });
            return (result.groups ?? [])
                .filter((g) => g.partnerId && (g.closingDebit > 0 || g.closingCredit > 0))
                .map((g) => ({
                partnerName: g.partnerName ?? '未知往来单位',
                balance: (0, money_util_1.fromCents)(Math.abs((0, money_util_1.toCents)(g.closingDebit) - (0, money_util_1.toCents)(g.closingCredit))),
            }))
                .sort((a, b) => b.balance - a.balance)
                .slice(0, 5);
        }
        catch {
            return [];
        }
    }
    /** 期间平移（正数向后，负数向前），跨年自动进退位 */
    shiftPeriod(period, n) {
        const y = Math.floor(period / 100);
        const m = period % 100;
        const total = y * 12 + (m - 1) + n;
        return Math.floor(total / 12) * 100 + (total % 12) + 1;
    }
    /**
     * 固定费用待生成汇总。
     *
     * 报表只读取固定费用数据，不依赖固定费用插件是否安装，避免内核报表模块
     * 与插件服务形成运行时依赖。
     */
    async pendingFixedExpense(untilPeriod) {
        const templates = await this.fixedExpenseRepo.find({ where: { status: 1 } });
        const logs = await this.fixedExpenseLogRepo.find();
        const done = new Set(logs.map((l) => `${l.templateId}:${l.period}`));
        let count = 0;
        let totalAmount = 0;
        for (const template of templates) {
            const periods = this.pendingPeriodsOf(template, untilPeriod).filter((p) => !done.has(`${template.id}:${p}`));
            count += periods.length;
            totalAmount += Number(template.amount) * periods.length;
        }
        return { count, totalAmount: Math.round(totalAmount * 100) / 100 };
    }
    pendingPeriodsOf(template, untilPeriod) {
        const start = String(template.startDate).slice(0, 7);
        const end = template.endDate ? String(template.endDate).slice(0, 7) : null;
        if (template.frequency === 'once') {
            const inRange = this.comparePeriod(start, untilPeriod) <= 0 &&
                (!end || this.comparePeriod(start, end) <= 0);
            return inRange ? [start] : [];
        }
        const periods = [];
        let cursor = start;
        for (let i = 0; i < 600 && this.comparePeriod(cursor, untilPeriod) <= 0; i++) {
            if (!end || this.comparePeriod(cursor, end) <= 0)
                periods.push(cursor);
            cursor = this.addPeriod(cursor, this.frequencyStep(template.frequency));
        }
        return periods;
    }
    frequencyStep(frequency) {
        if (frequency === 'quarterly')
            return 3;
        if (frequency === 'yearly')
            return 12;
        return 1;
    }
    addPeriod(period, n) {
        const [y, m] = period.split('-').map(Number);
        const total = y * 12 + (m - 1) + n;
        return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
    }
    comparePeriod(a, b) {
        return a === b ? 0 : a < b ? -1 : 1;
    }
    cashBalance(balances, accounts) {
        // balances 为 computeBalances 原样返回，内部金额单位是「分」
        return (0, money_util_1.fromCents)(accounts
            .filter((a) => a.isCash || a.isBank)
            .reduce((acc, a) => {
            const set = balances.get(a.id);
            if (!set)
                return acc;
            return acc + (set.closeDebit - set.closeCredit);
        }, 0));
    }
    receiptStatusLabel(status) {
        const map = {
            parsed: '已解析',
            drafted: '草稿',
            confirmed: '已确认',
            rejected: '已驳回',
            duplicate: '重复',
            failed: '失败',
        };
        return map[status] ?? status;
    }
    throwPeriodError() {
        throw new common_1.BadRequestException('起始期间不能大于结束期间');
    }
};
exports.AnalysisService = AnalysisService;
exports.AnalysisService = AnalysisService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, company_repo_decorator_1.InjectCompanyRepo)(account_entity_1.Account)),
    __param(1, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entity_1.Voucher)),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entry_entity_1.VoucherEntry)),
    __param(3, (0, company_repo_decorator_1.InjectCompanyRepo)(receipt_entity_1.Receipt)),
    __param(4, (0, company_repo_decorator_1.InjectCompanyRepo)(partner_entity_1.Partner)),
    __param(5, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.Payroll)),
    __param(6, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.ExpenseClaim)),
    __param(7, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.Loan)),
    __param(8, (0, company_repo_decorator_1.InjectCompanyRepo)(fixed_expense_entity_1.FixedExpense)),
    __param(9, (0, company_repo_decorator_1.InjectCompanyRepo)(fixed_expense_entity_1.FixedExpenseLog)),
    __metadata("design:paramtypes", [company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        books_service_1.BooksService,
        reports_service_1.ReportsService])
], AnalysisService);
