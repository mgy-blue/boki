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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ExpenseClaimsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const hr_entity_2 = require("../../../../../entities/hr.entity");
const department_entity_1 = require("../../../../../entities/department.entity");
const account_entity_1 = require("../../../../../entities/account.entity");
const bank_account_entity_1 = require("../../../../../entities/bank-account.entity");
const voucher_entity_1 = require("../../../../../entities/voucher.entity");
const enums_1 = require("../../../../../common/enums");
const money_util_1 = require("../../../../../common/utils/money.util");
const voucher_remark_util_1 = require("../../../../../common/utils/voucher-remark.util");
const company_repository_1 = require("../../../../../common/company/company.repository");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const vouchers_service_1 = require("../../../../../modules/vouchers/vouchers.service");
const employee_settlement_service_1 = require("../loans/employee-settlement.service");
const voucher_integrity_service_1 = require("../voucher-integrity.service");
/** 默认费用科目编码 */
const DEFAULT_EXPENSE_CODE = '6602'; // 管理费用
/** 员工垫付挂账科目 */
const DEFAULT_ADVANCE_CODE = '1221'; // 备用金
/** 报销超出可抵充借款时，超出部分转「其他应付款-员工」（2242，与 2241 法人垫付款分离） */
const DEFAULT_PAYABLE_CODE = '2242';
/** 备用金下挂员工辅助核算 */
const DEFAULT_CASH_CODE = '1001';
const DEFAULT_BANK_CODE = '1002';
let ExpenseClaimsService = class ExpenseClaimsService {
    repo;
    itemRepo;
    employeeRepo;
    deptRepo;
    accountRepo;
    bankRepo;
    voucherRepo;
    vouchersService;
    settlementService;
    integrity;
    constructor(repo, itemRepo, employeeRepo, deptRepo, accountRepo, bankRepo, voucherRepo, vouchersService, settlementService, integrity) {
        this.repo = repo;
        this.itemRepo = itemRepo;
        this.employeeRepo = employeeRepo;
        this.deptRepo = deptRepo;
        this.accountRepo = accountRepo;
        this.bankRepo = bankRepo;
        this.voucherRepo = voucherRepo;
        this.vouchersService = vouchersService;
        this.settlementService = settlementService;
        this.integrity = integrity;
    }
    // ==================== 查询 ====================
    async findAll(query) {
        const page = query.page ?? 1;
        const pageSize = query.pageSize ?? 20;
        const qb = this.repo.createQueryBuilder('c');
        if (query.status)
            qb.andWhere('c.status = :status', { status: query.status });
        if (query.employeeId)
            qb.andWhere('c.employeeId = :employeeId', { employeeId: query.employeeId });
        if (query.startDate)
            qb.andWhere('c.claimDate >= :startDate', { startDate: query.startDate });
        if (query.endDate)
            qb.andWhere('c.claimDate <= :endDate', { endDate: query.endDate });
        if (query.keyword) {
            qb.andWhere(new typeorm_1.Brackets((w) => {
                w.where('c.claimNo LIKE :kw', { kw: `%${query.keyword}%` })
                    .orWhere('c.employeeName LIKE :kw', { kw: `%${query.keyword}%` })
                    .orWhere('c.remark LIKE :kw', { kw: `%${query.keyword}%` });
            }));
        }
        const [list, total] = await qb
            .orderBy('c.claimDate', 'DESC')
            .addOrderBy('c.createdAt', 'DESC')
            .skip((page - 1) * pageSize)
            .take(pageSize)
            .getManyAndCount();
        // 凭证被删后单据仍留着旧 id 会显示「已生成」却点不开，这里按实际存在的凭证回传
        const alive = await this.integrity.existingVoucherIds(list.flatMap((c) => [c.voucherId, c.payVoucherId]));
        return { list: list.map((c) => this.toVo(c, [], alive)), total, page, pageSize };
    }
    async findOne(id) {
        const claim = await this.repo.findOne({ where: { id } });
        if (!claim)
            throw new common_1.NotFoundException('报销单不存在');
        const items = await this.itemRepo.find({ where: { claimId: id }, order: { sort: 'ASC' } });
        const alive = await this.integrity.existingVoucherIds([claim.voucherId, claim.payVoucherId]);
        return this.toVo(claim, items, alive);
    }
    /**
     * 批量导出 PDF（原始凭证存根）用：按 ids 或筛选条件取单据+明细，最多 300 张
     */
    async findForPdfExport(dto) {
        const MAX = 300;
        let claims;
        if (dto.ids?.length) {
            claims = await this.repo.find({ where: { id: (0, typeorm_1.In)(dto.ids.slice(0, MAX)) } });
        }
        else {
            const qb = this.repo.createQueryBuilder('c');
            if (dto.status)
                qb.andWhere('c.status = :status', { status: dto.status });
            if (dto.employeeId)
                qb.andWhere('c.employeeId = :employeeId', { employeeId: dto.employeeId });
            if (dto.startDate)
                qb.andWhere('c.claimDate >= :startDate', { startDate: dto.startDate });
            if (dto.endDate)
                qb.andWhere('c.claimDate <= :endDate', { endDate: dto.endDate });
            claims = await qb
                .orderBy('c.claimDate', 'ASC')
                .addOrderBy('c.claimNo', 'ASC')
                .take(MAX)
                .getMany();
        }
        if (!claims.length)
            return [];
        const items = await this.itemRepo.find({ where: { claimId: (0, typeorm_1.In)(claims.map((c) => c.id)) } });
        const byClaim = new Map();
        for (const it of items) {
            const arr = byClaim.get(it.claimId) ?? [];
            arr.push(it);
            byClaim.set(it.claimId, arr);
        }
        for (const arr of byClaim.values())
            arr.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
        claims.sort((a, b) => a.claimDate < b.claimDate ? -1 : a.claimDate > b.claimDate ? 1 : a.claimNo < b.claimNo ? -1 : 1);
        return claims.map((claim) => ({ claim, items: byClaim.get(claim.id) ?? [] }));
    }
    /** 下一个报销单号 */
    async getNextClaimNo(date) {
        const year = date.slice(0, 4).replace(/^0+/, '') || date.slice(0, 4);
        const prefix = `BX${year}`;
        const max = await this.repo
            .createQueryBuilder('c')
            .select('MAX(c.claimNo)', 'max')
            .where('c.claimNo LIKE :prefix', { prefix: `${prefix}%` })
            .getRawOne();
        const last = max?.max ?? `${prefix}000`;
        const seq = parseInt(last.slice(prefix.length), 10) + 1 || 1;
        return `${prefix}${String(seq).padStart(4, '0')}`;
    }
    // ==================== 写入 ====================
    async create(dto, operator) {
        const context = await this.resolveContext(dto);
        // 单号：优先使用外部单号（导入/手工指定），为空或已占用时自动生成
        let claimNo = (dto.claimNo ?? '').trim();
        if (claimNo) {
            const exists = await this.repo.findOne({ where: { claimNo } });
            if (exists)
                claimNo = '';
        }
        if (!claimNo)
            claimNo = await this.getNextClaimNo(dto.claimDate);
        const entity = this.repo.create({
            claimNo,
            claimDate: dto.claimDate.slice(0, 10),
            employeeId: context.employee.id,
            employeeName: context.employee.name,
            departmentId: context.employee.departmentId,
            departmentName: context.departmentName,
            totalAmount: context.totalAmount,
            payMethod: dto.payMethod,
            claimType: dto.claimType ?? (dto.loanId ? enums_1.ExpenseClaimType.LOAN_OFFSET : enums_1.ExpenseClaimType.PAYMENT),
            status: enums_1.ExpenseClaimStatus.DRAFT,
            expenseAccountId: context.defaultExpenseAccount?.id ?? null,
            expenseAccountName: context.defaultExpenseAccount?.name ?? null,
            bankAccountId: context.bankAccount?.id ?? null,
            bankAccountName: context.bankAccount?.name ?? null,
            loanId: dto.loanId ?? null,
            loanNo: null,
            voucherId: null,
            payVoucherId: null,
            createdBy: operator.id,
            createdByName: operator.nickname,
            remark: dto.remark ?? null,
        });
        const saved = await this.repo.save(entity);
        await this.saveItems(saved.id, dto.items, context.defaultExpenseAccount);
        return this.findOne(saved.id);
    }
    async update(id, dto, operator) {
        const claim = await this.findEntity(id);
        void operator;
        this.assertDraft(claim, '编辑');
        const context = await this.resolveContext(dto);
        claim.claimDate = dto.claimDate.slice(0, 10);
        claim.employeeId = context.employee.id;
        claim.employeeName = context.employee.name;
        claim.departmentId = context.employee.departmentId;
        claim.departmentName = context.departmentName;
        claim.totalAmount = context.totalAmount;
        claim.payMethod = dto.payMethod;
        claim.claimType = dto.claimType ?? (dto.loanId ? enums_1.ExpenseClaimType.LOAN_OFFSET : enums_1.ExpenseClaimType.PAYMENT);
        claim.expenseAccountId = context.defaultExpenseAccount?.id ?? null;
        claim.expenseAccountName = context.defaultExpenseAccount?.name ?? null;
        claim.bankAccountId = context.bankAccount?.id ?? null;
        claim.bankAccountName = context.bankAccount?.name ?? null;
        claim.loanId = dto.loanId ?? null;
        claim.remark = dto.remark ?? claim.remark;
        await this.repo.save(claim);
        await this.itemRepo.delete({ claimId: id });
        await this.saveItems(id, dto.items, context.defaultExpenseAccount);
        return this.findOne(id);
    }
    /**
     * 审核：生成费用报销凭证。
     *
     * 凭证、报销单状态、借款核销流水同事务提交 —— 任一步失败都整体回滚，
     * 不会留下「凭证已生成但报销单还是草稿」「核销没登记」这类半截数据。
     *
     * 冲抵借款时还有一道口径：可抵充额度取该员工实际未还余额，
     * 报销金额超过额度时，超出部分改挂「2242 其他应付款-员工」，
     * 不能继续贷 1221（那会把资产科目冲成贷方余额，报表口径直接错）。
     */
    async approve(id, operator) {
        const claim = await this.findEntity(id);
        this.assertDraft(claim, '审核');
        const items = await this.itemRepo.find({ where: { claimId: id }, order: { sort: 'ASC' } });
        if (!items.length)
            throw new common_1.BadRequestException('报销单没有费用明细');
        const summary = `${claim.employeeName}报销`;
        // 单据没填部门时回退到报销人档案的所属部门，尽量让费用分录带上部门辅助核算
        const employee = claim.departmentId
            ? null
            : await this.employeeRepo.findOne({ where: { id: claim.employeeId } });
        const departmentId = claim.departmentId ?? employee?.departmentId ?? undefined;
        const entries = items.map((item) => {
            if (!item.accountId) {
                throw new common_1.BadRequestException(`费用行「${item.summary || '未命名'}」未指定费用科目`);
            }
            return {
                summary: item.summary || summary,
                accountId: item.accountId,
                departmentId,
                // 借方费用行同样挂报销人：凭证列表的「辅助核算」按人可查、可汇总，
                // 否则只有贷方「备用金」有员工，费用侧看不出是谁报销的
                employeeId: claim.employeeId,
                debit: Number(item.amount),
            };
        });
        const isLoanOffset = claim.payMethod === enums_1.ExpensePayMethod.ADVANCE &&
            (claim.claimType === enums_1.ExpenseClaimType.LOAN_OFFSET || Boolean(claim.loanId));
        const total = Number(claim.totalAmount);
        // 冲抵型：能抵多少由员工实际未还决定，超出部分转应付款
        const offsetAmount = isLoanOffset
            ? Math.min(total, await this.settlementService.offsetCapacity(claim.employeeId, claim.loanId))
            : 0;
        const payableAmount = isLoanOffset ? (0, money_util_1.fromCents)(Math.max(0, (0, money_util_1.toCents)(total) - (0, money_util_1.toCents)(offsetAmount))) : 0;
        // 贷方：按支付方式（冲抵型可能是 1221 + 2242 两条）
        // 纯垫付挂账时 1221 记全额，冲抵型只记真正抵掉的额度
        const advanceCredit = isLoanOffset ? offsetAmount : total;
        entries.push(...(await this.buildCreditEntries(claim, summary, advanceCredit)));
        await this.repo.manager.transaction(async (manager) => {
            const voucher = await this.vouchersService.createFromSystem({
                word: enums_1.VoucherWord.GENERAl,
                voucherDate: claim.claimDate,
                entries,
                // 备注按真实业务写：报销人 + 报什么 + 金额 + 报销单号，冲借款的注明冲减借款
                remark: (0, voucher_remark_util_1.buildVoucherRemark)({
                    action: '报销',
                    subject: claim.employeeName,
                    amount: total,
                    refs: [
                        items.map((i) => i.summary).filter(Boolean).join('、'),
                        `报销单 ${claim.claimNo}`,
                        isLoanOffset ? `冲减借款 ${offsetAmount.toFixed(2)}` : null,
                        payableAmount > 0 ? `超出未还借款 ${payableAmount.toFixed(2)} 转其他应付款` : null,
                    ],
                }),
                sourceType: enums_1.VoucherSource.EXPENSE_CLAIM,
                sourceId: id,
                autoApprove: true,
            }, operator, manager);
            claim.status = enums_1.ExpenseClaimStatus.APPROVED;
            claim.voucherId = voucher.id;
            claim.approvedAt = new Date();
            await manager.save(claim);
            // 冲抵借款：只登记真正抵掉的那部分（超出部分挂应付款，不算抵充）
            if (isLoanOffset && offsetAmount > 0) {
                await this.settlementService.registerExisting({
                    settleType: 'expense_claim',
                    sourceId: id,
                    sourceNo: claim.claimNo,
                    loanId: claim.loanId ?? undefined,
                    employeeId: claim.employeeId,
                    amount: offsetAmount,
                    settleDate: claim.claimDate,
                    summary: `${claim.employeeName}报销抵充借款`,
                    // 复用审核已生成的凭证，不重复出账
                    voucherId: voucher.id,
                    remark: `报销单 ${claim.claimNo} 抵充借款`,
                }, operator, manager);
            }
        });
        return this.findOne(id);
    }
    /**
     * 付款：把「审核时挂在员工往来上的钱」真正付给员工。
     *
     * 口径由审核时的贷方决定，这里必须对得上：
     * - 纯垫付挂账（advance + 直接付款）：审核贷 1221 全额 → 付款借 1221
     * - 冲抵借款：审核贷 1221 = 已抵充部分（不需要付），超出部分贷 2242 → 付款只借 2242
     * - 现金/银行报销：审核时钱已经付出去（贷 1001/1002），不存在二次付款
     */
    async pay(id, dto, operator) {
        const claim = await this.findEntity(id);
        if (claim.status !== enums_1.ExpenseClaimStatus.APPROVED) {
            throw new common_1.BadRequestException('仅已审核的报销单可以付款');
        }
        if (claim.payMethod !== enums_1.ExpensePayMethod.ADVANCE) {
            throw new common_1.BadRequestException('该报销单在审核时已按现金/银行付款，不存在二次付款');
        }
        const total = Number(claim.totalAmount);
        const isLoanOffset = claim.claimType === enums_1.ExpenseClaimType.LOAN_OFFSET || Boolean(claim.loanId);
        // 审核时贷 1221 的部分 = 已登记的抵充金额（纯垫付挂账则全额）
        const advancePart = isLoanOffset
            ? Math.min(total, await this.settlementService.settledAmountOfSource('expense_claim', id))
            : total;
        const payablePart = (0, money_util_1.fromCents)(Math.max(0, (0, money_util_1.toCents)(total) - (0, money_util_1.toCents)(advancePart)));
        /**
         * 付款金额与冲减科目：
         * - 纯垫付挂账（没有抵充）：欠员工的全额，借 1221
         * - 冲抵借款且有超出：只付超出部分，借 2242（抵掉的那部分不动钱）
         * - 冲抵借款且已抵满：没有可付的钱
         */
        const payFromPayable = isLoanOffset && payablePart > 0;
        const payAmount = payFromPayable ? payablePart : isLoanOffset ? 0 : advancePart;
        if (payAmount <= 0) {
            throw new common_1.BadRequestException('该报销单审核时已全额抵充借款，无需再付款');
        }
        // 未指定付款账户时，按支付方式回退到默认资金科目
        const bankAccountId = dto.bankAccountId ?? claim.bankAccountId;
        let bankAccount;
        if (bankAccountId) {
            const bank = await this.bankRepo.findOne({ where: { id: bankAccountId } });
            if (!bank)
                throw new common_1.BadRequestException('付款账户不存在');
            bankAccount = await this.resolveAccountOfBank(bank);
        }
        else {
            // 只有垫付挂账单会走到这里，实际付款走银行转账；要付现金就显式选资金账户
            bankAccount = await this.requireAccount(DEFAULT_BANK_CODE);
        }
        const summary = `支付${claim.employeeName}报销`;
        // 有超出部分 → 冲 2242（公司欠员工）；否则冲 1221（员工垫付挂账）
        const sourceAccount = await this.requireAccount(payFromPayable ? DEFAULT_PAYABLE_CODE : DEFAULT_ADVANCE_CODE);
        const voucher = await this.vouchersService.createFromSystem({
            word: enums_1.VoucherWord.GENERAl,
            voucherDate: dto.payDate ?? new Date().toISOString().slice(0, 10),
            entries: [
                { summary, accountId: sourceAccount.id, employeeId: claim.employeeId, debit: payAmount },
                { summary, accountId: bankAccount.id, credit: payAmount },
            ],
            remark: dto.remark ?? `报销单 ${claim.claimNo} 付款`,
            sourceType: enums_1.VoucherSource.EXPENSE_CLAIM,
            sourceId: id,
            autoApprove: true,
        }, operator);
        claim.status = enums_1.ExpenseClaimStatus.PAID;
        claim.payVoucherId = voucher.id;
        claim.paidAt = new Date();
        claim.bankAccountId = bankAccountId ?? null;
        claim.bankAccountName = bankAccount.name;
        await this.repo.save(claim);
        return this.findOne(id);
    }
    /** 驳回 */
    async reject(id, reason) {
        const claim = await this.findEntity(id);
        this.assertDraft(claim, '驳回');
        claim.status = enums_1.ExpenseClaimStatus.REJECTED;
        claim.remark = `驳回原因：${reason}`;
        await this.repo.save(claim);
        return this.findOne(id);
    }
    async remove(id) {
        const claim = await this.findEntity(id);
        if (claim.status === enums_1.ExpenseClaimStatus.PAID) {
            throw new common_1.BadRequestException('已付款的报销单不可删除');
        }
        // 已审核但未付款：先撤销凭证，并回滚对应的借款核销
        if (claim.voucherId) {
            const voucher = await this.voucherRepo.findOne({ where: { id: claim.voucherId } });
            if (voucher) {
                if (voucher.status === enums_1.VoucherStatus.APPROVED) {
                    await this.vouchersService.unapprove(voucher.id);
                }
                await this.vouchersService.remove(voucher.id);
            }
        }
        await this.settlementService.cancelBySource('expense_claim', id);
        await this.itemRepo.delete({ claimId: id });
        await this.repo.delete({ id });
        return { message: '删除成功' };
    }
    // ==================== 内部 ====================
    async findEntity(id) {
        const claim = await this.repo.findOne({ where: { id } });
        if (!claim)
            throw new common_1.NotFoundException('报销单不存在');
        return claim;
    }
    assertDraft(claim, action) {
        if (claim.status !== enums_1.ExpenseClaimStatus.DRAFT) {
            throw new common_1.BadRequestException(`当前状态为「${this.statusLabel(claim.status)}」，不可${action}`);
        }
    }
    async saveItems(claimId, items, defaultAccount) {
        const rows = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if ((0, money_util_1.toCents)(item.amount) <= 0) {
                throw new common_1.BadRequestException(`第 ${i + 1} 行：金额必须大于 0`);
            }
            const accountId = item.accountId ?? defaultAccount?.id ?? null;
            let accountCode = null;
            let accountName = null;
            if (accountId) {
                const account = await this.accountRepo.findOne({ where: { id: accountId } });
                if (!account)
                    throw new common_1.BadRequestException(`第 ${i + 1} 行：费用科目不存在`);
                if (!account.isLeaf) {
                    throw new common_1.BadRequestException(`第 ${i + 1} 行：科目「${account.fullName}」不是明细科目`);
                }
                if (account.status !== 1) {
                    throw new common_1.BadRequestException(`第 ${i + 1} 行：科目「${account.fullName}」已禁用`);
                }
                accountCode = account.code;
                accountName = account.name;
            }
            rows.push(this.itemRepo.create({
                claimId,
                summary: item.summary ?? '',
                accountId,
                accountCode,
                accountName,
                amount: item.amount,
                remark: item.remark ?? null,
                sort: i + 1,
            }));
        }
        await this.itemRepo.save(rows);
    }
    async resolveContext(dto) {
        const employee = await this.employeeRepo.findOne({ where: { id: dto.employeeId } });
        if (!employee)
            throw new common_1.BadRequestException('员工不存在');
        if (employee.status !== 1)
            throw new common_1.BadRequestException('该员工已离职，无法提交报销');
        let departmentName = null;
        if (employee.departmentId) {
            const dept = await this.deptRepo.findOne({ where: { id: employee.departmentId } });
            departmentName = dept?.name ?? null;
        }
        let totalCents = 0;
        for (const [index, item] of dto.items.entries()) {
            if ((0, money_util_1.toCents)(item.amount) <= 0) {
                throw new common_1.BadRequestException(`第 ${index + 1} 行：金额必须大于 0`);
            }
            totalCents += (0, money_util_1.toCents)(item.amount);
        }
        if (totalCents <= 0)
            throw new common_1.BadRequestException('报销金额必须大于 0');
        // 默认费用科目
        let defaultExpenseAccount = null;
        const needsDefault = dto.items.some((i) => !i.accountId);
        if (needsDefault) {
            defaultExpenseAccount = await this.accountRepo.findOne({
                where: { code: DEFAULT_EXPENSE_CODE },
            });
            if (!defaultExpenseAccount) {
                throw new common_1.BadRequestException(`存在未指定费用科目的明细行，请为每行指定科目，或先确认默认科目 ${DEFAULT_EXPENSE_CODE} 存在`);
            }
        }
        // 付款账户
        let bankAccount = null;
        if (dto.bankAccountId) {
            bankAccount = await this.bankRepo.findOne({ where: { id: dto.bankAccountId } });
            if (!bankAccount)
                throw new common_1.BadRequestException('付款账户不存在');
        }
        return {
            employee,
            departmentName,
            defaultExpenseAccount,
            bankAccount,
            totalAmount: (0, money_util_1.fromCents)(totalCents),
        };
    }
    /**
     * 构造报销贷方分录。
     *
     * - 现金/银行付款：贷资金科目
     * - 垫付挂账（纯垫付）：贷 1221 全额，挂报销人辅助核算
     * - 冲抵借款：贷 1221 = 实际抵掉的借款额度，超出部分贷 2242 其他应付款
     *   （超出部分本质是公司欠员工的钱，挂应收会把资产科目做成贷方余额）
     */
    async buildCreditEntries(claim, summary, advanceAmount) {
        const total = Number(claim.totalAmount);
        if (claim.payMethod === enums_1.ExpensePayMethod.ADVANCE) {
            const advance = await this.requireAccount(DEFAULT_ADVANCE_CODE);
            // 记入 1221 的金额：纯垫付为全额，冲抵型为实际抵充额度，其余转 2242
            const offset = Math.min(total, Math.max(0, advanceAmount));
            const rows = [];
            if (offset > 0) {
                rows.push({ summary, accountId: advance.id, credit: offset, employeeId: claim.employeeId });
            }
            const payable = (0, money_util_1.fromCents)(Math.max(0, (0, money_util_1.toCents)(total) - (0, money_util_1.toCents)(offset)));
            if (payable > 0) {
                const payableAccount = await this.requireAccount(DEFAULT_PAYABLE_CODE);
                rows.push({
                    summary: `${summary}（超出借款部分）`,
                    accountId: payableAccount.id,
                    credit: payable,
                    employeeId: claim.employeeId,
                });
            }
            if (rows.length)
                return rows;
            // 金额为 0 的极端情况：保持一条 1221 贷方，交给上层校验报错
            return [{ summary, accountId: advance.id, credit: total, employeeId: claim.employeeId }];
        }
        const code = claim.payMethod === enums_1.ExpensePayMethod.CASH ? DEFAULT_CASH_CODE : DEFAULT_BANK_CODE;
        const account = await this.requireAccount(code);
        return [{ summary, accountId: account.id, credit: total }];
    }
    async resolveAccountOfBank(bank) {
        if (!bank.accountCode) {
            throw new common_1.BadRequestException(`资金账户「${bank.name}」未关联会计科目`);
        }
        const account = await this.accountRepo.findOne({ where: { code: bank.accountCode } });
        if (!account) {
            throw new common_1.BadRequestException(`资金账户「${bank.name}」关联的科目 ${bank.accountCode} 不存在`);
        }
        if (!account.isLeaf) {
            throw new common_1.BadRequestException(`资金账户关联科目「${account.fullName}」不是明细科目`);
        }
        return account;
    }
    async requireAccount(code) {
        const account = await this.accountRepo.findOne({ where: { code } });
        if (!account) {
            throw new common_1.BadRequestException(`系统默认科目「${code}」不存在，请在「会计科目」中确认`);
        }
        if (!account.isLeaf) {
            throw new common_1.BadRequestException(`系统默认科目「${code}」不是明细科目`);
        }
        return account;
    }
    statusLabel(status) {
        switch (status) {
            case enums_1.ExpenseClaimStatus.DRAFT:
                return '草稿';
            case enums_1.ExpenseClaimStatus.APPROVED:
                return '已审核';
            case enums_1.ExpenseClaimStatus.PAID:
                return '已付款';
            case enums_1.ExpenseClaimStatus.REJECTED:
                return '已驳回';
            default:
                return status;
        }
    }
    toVo(claim, items, aliveVouchers) {
        const voucherId = claim.voucherId && (!aliveVouchers || aliveVouchers.has(claim.voucherId)) ? claim.voucherId : null;
        const payVoucherId = claim.payVoucherId && (!aliveVouchers || aliveVouchers.has(claim.payVoucherId))
            ? claim.payVoucherId
            : null;
        return {
            id: claim.id,
            claimNo: claim.claimNo,
            claimDate: claim.claimDate,
            employeeId: claim.employeeId,
            employeeName: claim.employeeName,
            departmentId: claim.departmentId,
            departmentName: claim.departmentName,
            totalAmount: claim.totalAmount,
            payMethod: claim.payMethod,
            claimType: claim.claimType,
            claimTypeLabel: claim.claimType === enums_1.ExpenseClaimType.LOAN_OFFSET ? '冲抵借款' : '直接付款',
            loanId: claim.loanId,
            loanNo: claim.loanNo,
            status: claim.status,
            statusLabel: this.statusLabel(claim.status),
            expenseAccountId: claim.expenseAccountId,
            expenseAccountName: claim.expenseAccountName,
            bankAccountId: claim.bankAccountId,
            bankAccountName: claim.bankAccountName,
            voucherId,
            payVoucherId,
            createdByName: claim.createdByName,
            approvedAt: claim.approvedAt,
            paidAt: claim.paidAt,
            remark: claim.remark,
            createdAt: claim.createdAt,
            items: items.map((i) => ({
                id: i.id,
                summary: i.summary,
                accountId: i.accountId,
                accountCode: i.accountCode,
                accountName: i.accountName,
                amount: i.amount,
                remark: i.remark,
                sort: i.sort,
            })),
        };
    }
    /** 供工资/其他模块复用：查询某员工的报销记录数 */
    async countByEmployee(employeeId) {
        return this.repo.count({ where: { employeeId } });
    }
    /** 校验报销单关联的凭证是否仍然有效（用于外键约束检查） */
    async assertNoVoucher(id) {
        const claim = await this.findEntity(id);
        if (claim.voucherId) {
            throw new common_1.ConflictException('该报销单已生成凭证，无法删除');
        }
    }
};
exports.ExpenseClaimsService = ExpenseClaimsService;
exports.ExpenseClaimsService = ExpenseClaimsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.ExpenseClaim)),
    __param(1, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.ExpenseClaimItem)),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_2.Employee)),
    __param(3, (0, company_repo_decorator_1.InjectCompanyRepo)(department_entity_1.Department)),
    __param(4, (0, company_repo_decorator_1.InjectCompanyRepo)(account_entity_1.Account)),
    __param(5, (0, company_repo_decorator_1.InjectCompanyRepo)(bank_account_entity_1.BankAccount)),
    __param(6, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entity_1.Voucher)),
    __metadata("design:paramtypes", [company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        vouchers_service_1.VouchersService,
        employee_settlement_service_1.EmployeeSettlementService,
        voucher_integrity_service_1.VoucherIntegrityService])
], ExpenseClaimsService);
