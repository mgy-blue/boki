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
exports.VoucherIntegrityService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const company_repo_decorator_1 = require("../../../../common/company/company-repo.decorator");
const hr_entity_1 = require("../../../../entities/hr.entity");
const voucher_entity_1 = require("../../../../entities/voucher.entity");
/** 引用凭证的单据表与列（命中即视为悬空引用候选） */
const REFERENCE_COLUMNS = [
    { table: 'fin_loan', column: 'voucher_id', label: '借款单-借款凭证' },
    { table: 'fin_loan', column: 'repay_voucher_id', label: '借款单-还款凭证' },
    { table: 'fin_expense_claim', column: 'voucher_id', label: '报销单-费用凭证' },
    { table: 'fin_expense_claim', column: 'pay_voucher_id', label: '报销单-付款凭证' },
    { table: 'fin_employee_settlement', column: 'voucher_id', label: '核销流水-凭证' },
];
/**
 * 凭证来源类型 → 业务单据表。
 * 这些 sourceType 的凭证由业务单据审核生成（source_id = 单据ID），
 * 若单据已删而凭证还在，就是「孤儿凭证」——需要反向自检兜住。
 */
const SOURCE_DOC_TABLES = {
    expense_claim: 'fin_expense_claim',
    loan: 'fin_loan',
    employee_settlement: 'fin_employee_settlement',
};
/**
 * 凭证引用自检。
 *
 * 内核删除凭证时不会回调业务插件，所以「单据指向一张已经不存在的凭证」
 * 这种悬空引用只能由持有单据的一方兜住，分两层：
 *
 * 1) 启动自检：把所有指向已删凭证的引用清空（幂等，无悬空时不做任何写入）。
 * 2) 读时兜底：列表/详情只在凭证仍存在时才回传 voucherId，
 *    避免「显示已生成、点进去没有」。
 *
 * 另有一层反向兜底（2026-11 生产事故复盘后补）：
 * 「凭证/核销流水还在，业务单据已被删」——正常删单会级联撤凭证+回滚核销，
 * 出现孤儿说明删除链路被跳过或半截执行。孤儿凭证启动时告警（不自动删），
 * 来源单据与凭证均已不存在的核销流水直接清理（它们只会让借款 offset 虚高）。
 *
 * 不使用公司级仓储：启动阶段没有请求上下文，也就没有当前账套，
 * 直接走底层连接做全库清理（voucher_id 是 UUID，跨账套不会误伤）。
 */
let VoucherIntegrityService = class VoucherIntegrityService {
    loanRepo;
    claimRepo;
    settlementRepo;
    voucherRepo;
    logger = new common_1.Logger('VoucherIntegrity');
    constructor(loanRepo, claimRepo, settlementRepo, voucherRepo) {
        this.loanRepo = loanRepo;
        this.claimRepo = claimRepo;
        this.settlementRepo = settlementRepo;
        this.voucherRepo = voucherRepo;
    }
    async onModuleInit() {
        try {
            const cleared = await this.pruneDangling();
            if (cleared > 0) {
                this.logger.warn(`已清理 ${cleared} 处指向已删凭证的悬空引用`);
            }
            // 反向兜底：单据已删、凭证还在（孤儿凭证）——只告警不自动删，
            // 已审核凭证的删除要过期间/结转规则，自动删会绕过账务保护
            await this.reportOrphanSourceVouchers();
            // 孤儿核销流水（来源报销单与凭证均已不存在）：这类流水会让借款 offset
            // 虚高且无凭证支撑，属于确定性的垃圾数据，直接清理
            const orphanSettlements = await this.pruneOrphanClaimSettlements();
            if (orphanSettlements > 0) {
                this.logger.warn(`已清理 ${orphanSettlements} 条来源报销单与凭证均已不存在的孤儿核销流水（借款抵充额已随之虚高，请到借款单页核对）`);
            }
        }
        catch (err) {
            // 自检失败不能拦住启动，凭证删除路径本身仍可用
            this.logger.warn(`凭证引用自检失败：${err.message}`);
        }
    }
    /** 清空所有指向已删凭证的引用，返回清理条数 */
    async pruneDangling() {
        const query = this.loanRepo.raw.manager;
        let cleared = 0;
        for (const { table, column } of REFERENCE_COLUMNS) {
            const result = await query.query(`UPDATE ${table} SET ${column} = NULL
         WHERE ${column} IS NOT NULL
           AND ${column} NOT IN (SELECT id FROM fin_voucher)`);
            cleared += Number(result?.changes ?? 0);
        }
        return cleared;
    }
    /** 过滤出仍然存在的凭证 ID（列表页一次查询，避免逐行判断） */
    async existingVoucherIds(ids) {
        const unique = [...new Set(ids.filter(Boolean))];
        if (!unique.length)
            return new Set();
        const rows = await this.voucherRepo.find({ where: { id: (0, typeorm_1.In)(unique) } });
        return new Set(rows.map((row) => row.id));
    }
    /**
     * 反向孤儿凭证检查：sourceType 指向业务单据、但单据已被删除的凭证。
     *
     * 正常链路里删单据会级联撤/删凭证（报销单/借款单 remove），
     * 出现这种凭证说明删除链路曾被跳过或半截执行——只记告警，人工决定处理方式。
     * 返回孤儿凭证张数。
     */
    async reportOrphanSourceVouchers() {
        const query = this.loanRepo.raw.manager;
        let found = 0;
        for (const [sourceType, table] of Object.entries(SOURCE_DOC_TABLES)) {
            const rows = (await query.query(`SELECT v.word, v.period, v.voucher_no, v.voucher_date, v.debit_total, v.remark
         FROM fin_voucher v
         WHERE v.sourceType = '${sourceType}'
           AND v.status <> 'cancelled'
           AND v.source_id IS NOT NULL
           AND v.source_id NOT IN (SELECT id FROM ${table})`));
            if (!rows.length)
                continue;
            found += rows.length;
            const detail = rows
                .map((r) => `${r.word}-${String(r.voucher_no).padStart(4, '0')}（${r.voucher_date}，${Number(r.debit_total).toFixed(2)} 元）`)
                .join('、');
            this.logger.warn(`发现 ${rows.length} 张「${sourceType}」凭证指向已删除的单据（孤儿凭证，请人工核实）：${detail}`);
        }
        return found;
    }
    /**
     * 清理孤儿核销流水：来源报销单已删、且其凭证也已不存在。
     *
     * 正常删报销单会走 cancelBySource 把流水一起清掉并回滚借款 offset；
     * 这类两头都断的流水只会让借款抵充额虚高、无任何凭证支撑，直接删除。
     * 注意：来源单据已删但凭证仍活的流水（如人工补录核销）不动，由告警提示人工核实。
     */
    async pruneOrphanClaimSettlements() {
        const query = this.loanRepo.raw.manager;
        const result = await query.query(`DELETE FROM fin_employee_settlement
       WHERE settle_type = 'expense_claim'
         AND source_id IS NOT NULL
         AND source_id NOT IN (SELECT id FROM fin_expense_claim)
         AND (voucher_id IS NULL OR voucher_id NOT IN (SELECT id FROM fin_voucher))`);
        return Number(result?.changes ?? 0);
    }
};
exports.VoucherIntegrityService = VoucherIntegrityService;
exports.VoucherIntegrityService = VoucherIntegrityService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.Loan)),
    __param(1, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.ExpenseClaim)),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.EmployeeSettlement)),
    __param(3, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entity_1.Voucher)),
    __metadata("design:paramtypes", [Function, Function, Function, Function])
], VoucherIntegrityService);
