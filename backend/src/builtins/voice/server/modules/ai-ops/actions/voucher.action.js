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
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.VoucherApproveAction = exports.VoucherModifyAction = exports.VoucherCreateAction = exports.VoucherSupport = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const company_repo_decorator_1 = require("../../../../../../common/company/company-repo.decorator");
const voucher_entity_1 = require("../../../../../../entities/voucher.entity");
const voucher_entry_entity_1 = require("../../../../../../entities/voucher-entry.entity");
const enums_1 = require("../../../../../../common/enums");
const vouchers_service_1 = require("../../../../../../modules/vouchers/vouchers.service");
const voucher_remark_util_1 = require("../../../../../../common/utils/voucher-remark.util");
const catalog_service_1 = require("../bridge/catalog.service");
const action_util_1 = require("./action.util");
const MAX_APPROVE_BATCH = 20;
/** 凭证字白名单（与内核 VoucherWord 对齐）：记=记账 / 现=现金 / 银=银行 / 转=转账 */
const VOUCHER_WORDS = ['记', '现', '银', '转'];
const WORD_OPTIONS = [
    { value: '记', label: '记 · 记账凭证（默认）' },
    { value: '现', label: '现 · 现金收付凭证' },
    { value: '银', label: '银 · 银行收付凭证' },
    { value: '转', label: '转 · 转账凭证' },
];
/** 解析凭证类型参数：不在白名单时回退「记」并给出提示 */
function resolveWord(raw) {
    const w = (0, action_util_1.text)(raw);
    if (!w)
        return { word: '记' };
    if (VOUCHER_WORDS.includes(w))
        return { word: w };
    return { word: '记', warning: `凭证类型「${w}」不认识，已按「记」处理；可在卡片上改选（记/现/银/转）` };
}
/** 货币资金科目：付款场景的贷方主角 */
const CASH_NAMES = new Set(['库存现金', '银行存款', '其他货币资金']);
function isCashAccount(account) {
    if (CASH_NAMES.has(account.name))
        return true;
    return ['1001', '1002', '1012'].includes(String(account.code ?? '').slice(0, 4));
}
/** 成本 / 费用类：5001 生产成本、6401/6402 营业成本、6601~6603 三项费用（收入类不算） */
function isCostOrExpense(account) {
    const code = String(account.code ?? '').slice(0, 4);
    return code.startsWith('5') || ['6401', '6402', '6601', '6602', '6603'].includes(code);
}
/** 收入类：6051 其他业务收入、6001 营业收入…正常余额在贷方 */
function isRevenueAccount(account) {
    const code = String(account.code ?? '').slice(0, 4);
    return code.startsWith('60') || /收入$/.test(String(account.name ?? ''));
}
/**
 * 原话给的科目写法是否已经明确指向该科目。
 * 用来决定「按 XX 处理」这类提示要不要出现：用户写对了就不该提示，
 * 写错（如 6601其他业务收入）就必须提示，否则账错了也看不出来。
 */
function sameAccount(raw, account) {
    const value = String(raw ?? '').replace(/\s/g, '');
    if (!value)
        return false;
    const compact = `${account.code}${account.name}`.replace(/\s/g, '');
    return value === compact || value === String(account.code) || value === String(account.name);
}
/**
 * 凭证类动作的共享能力：科目辅助核算、凭证号解析、凭证定位。
 *
 * 用组合而不是继承：Nest 的构造器依赖元数据在继承链上容易踩坑，
 * 显式注入更清楚，也便于单独测试。
 */
let VoucherSupport = class VoucherSupport {
    vouchers;
    catalog;
    voucherRepo;
    entryRepo;
    constructor(vouchers, catalog, voucherRepo, entryRepo) {
        this.vouchers = vouchers;
        this.catalog = catalog;
        this.voucherRepo = voucherRepo;
        this.entryRepo = entryRepo;
    }
    /** 科目辅助核算要求（partner/department/project/employee） */
    auxOf(account) {
        return (account?.auxiliaryTypes ?? []) ?? [];
    }
    accountLabel(account) {
        return `${account.code} ${account.name}`;
    }
    /** 解析凭证号：支持「记-0012」「记12」「0012」 */
    parseVoucherNo(raw) {
        const value = (0, action_util_1.text)(raw).replace(/\s/g, '');
        if (!value)
            return null;
        const match = value.match(/^([\u4e00-\u9fa5]{1,3})?[-－#号]?(\d{1,6})$/);
        if (!match)
            return null;
        return { word: match[1] || undefined, no: Number(match[2]) };
    }
    /** 按凭证号 + 期间定位凭证（期间缺省时取最近一期） */
    async findVoucher(rawNo, period) {
        const parsed = this.parseVoucherNo(rawNo);
        if (!parsed)
            return null;
        const where = { voucherNo: parsed.no };
        if (parsed.word)
            where.word = parsed.word;
        if (period)
            where.period = period;
        const voucher = (await this.voucherRepo.findOne({
            where: where,
            order: { period: 'DESC', createdAt: 'DESC' },
        }));
        if (!voucher)
            return null;
        const entries = (await this.entryRepo.find({
            where: { voucherId: voucher.id },
            order: { createdAt: 'ASC' },
        }));
        return { voucher, entries };
    }
    statusLabel(status) {
        if (status === enums_1.VoucherStatus.APPROVED)
            return '已审核';
        if (status === enums_1.VoucherStatus.CANCELLED)
            return '已作废';
        return '草稿';
    }
    formatNo(voucher) {
        return `${voucher.word}-${String(voucher.voucherNo).padStart(4, '0')}`;
    }
};
exports.VoucherSupport = VoucherSupport;
exports.VoucherSupport = VoucherSupport = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entity_1.Voucher)),
    __param(3, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entry_entity_1.VoucherEntry)),
    __metadata("design:paramtypes", [vouchers_service_1.VouchersService,
        catalog_service_1.CatalogService, Function, Function])
], VoucherSupport);
/**
 * 一句话记账。
 *
 * 只生成**草稿**凭证：科目映射、辅助核算、借贷方向全在这里决定，
 * 模型只负责听懂「多少钱、什么科目、对方是谁」。
 */
let VoucherCreateAction = class VoucherCreateAction {
    support;
    manifest = {
        id: 'voucher.create',
        title: '一句话记账',
        description: '按口语生成一张记账凭证（草稿），需要金额、借方科目、贷方科目',
        params: {
            summary: { type: 'string', label: '摘要', editable: true, description: '如「购买电脑」「收到货款」' },
            amount: { type: 'number', label: '金额', required: true, editable: true, min: 0.01 },
            debitAccount: {
                type: 'string',
                label: '借方科目',
                required: true,
                editable: true,
                resolve: 'account',
                description: '填科目名称或编码，如「应收账款」「1122」',
            },
            creditAccount: {
                type: 'string',
                label: '贷方科目',
                required: true,
                editable: true,
                resolve: 'account',
                description: '填科目名称或编码，如「主营业务收入」「6001」',
            },
            date: { type: 'date', label: '凭证日期', editable: true, default: 'today' },
            word: {
                type: 'enum',
                label: '凭证类型',
                editable: true,
                enum: VOUCHER_WORDS,
                description: '记=记账凭证（默认）/ 现=现金凭证 / 银=银行凭证 / 转=转账凭证',
            },
            partnerName: { type: 'string', label: '往来单位', editable: true, resolve: 'partner' },
            departmentName: { type: 'string', label: '部门', editable: true, resolve: 'department' },
            employeeName: { type: 'string', label: '员工', editable: true, resolve: 'employee' },
            remark: { type: 'string', label: '备注', editable: true },
        },
        examples: [
            '记一笔 8000 应收，客户某某公司，还没开票',
            '今天收到客户回款 12000，工行到账',
            '买了台电脑 6000，从工行付的',
        ],
        permission: 'voucher:create',
        amountField: 'amount',
        landing: 'draft',
        group: 'bookkeeping',
        aliases: ['记账', '记一笔', '入账', '做张凭证', '挂账', '收到货款', '付了费用'],
    };
    constructor(support) {
        this.support = support;
    }
    async preview(args, ctx) {
        return (await this.build(args, ctx.text)).preview;
    }
    async commit(args, ctx) {
        const { auxOf } = this.support;
        // 与 preview 共用同一份解析结论：卡片上看到的科目，就是最终写进账里的科目
        const { preview, plan } = await this.build(args, ctx.text);
        if (preview.missing.length) {
            throw new common_1.BadRequestException(`还缺：${preview.missing.map((m) => m.label).join('、')}`);
        }
        if (!plan.debit || !plan.credit || !(0, action_util_1.balanced)(preview.lines)) {
            throw new common_1.BadRequestException('借贷不平衡，已中止入账');
        }
        const summary = (0, action_util_1.text)(args.summary);
        const entries = [plan.debit, plan.credit].map((account, index) => ({
            summary,
            accountId: account.id,
            debit: index === 0 ? plan.amount : 0,
            credit: index === 1 ? plan.amount : 0,
            partnerId: auxOf(account).includes('partner') ? plan.partnerId : undefined,
            departmentId: auxOf(account).includes('department') ? plan.departmentId : undefined,
            employeeId: auxOf(account).includes('employee') ? plan.employeeId : undefined,
        }));
        const saved = await this.support.vouchers.create({
            word: resolveWord(args.word).word,
            voucherDate: plan.date,
            entries: entries,
            remark: (0, action_util_1.text)(args.remark) ||
                (0, voucher_remark_util_1.buildVoucherRemark)({
                    action: summary || '语音记账',
                    subject: plan.partnerName,
                    amount: plan.amount,
                    refs: ['语音记账'],
                }),
        }, ctx.operator,
        /** 方案 §11.5：财务默认只落草稿，人工在凭证页复核后审核 */
        false);
        return {
            voucherId: saved.id,
            voucherNo: `${saved.word}-${String(saved.voucherNo).padStart(4, '0')}`,
            status: saved.status,
            period: saved.period,
            amount: (0, action_util_1.money)(plan.amount),
            /** 前端据此渲染「查看草稿」跳转，路由由适配器给出，面板不硬编码页面 */
            route: `/voucher/list?status=draft&period=${saved.period}`,
            routeText: '查看草稿凭证',
            message: '已生成草稿凭证，请到「凭证列表」复核后审核',
        };
    }
    /**
     * preview 与 commit 共用同一套推断，保证「看到的」=「写进去的」。
     *
     * 借方科目缺失时不再干等用户输入：按贷方科目 + 原话线索推荐一条并预填，
     * 同时在 warnings 里写明「按推荐填写」，用户可随时改选（仍是草稿）。
     */
    async build(args, userText) {
        const { catalog, auxOf, accountLabel } = this.support;
        const missing = [];
        const warnings = [];
        const amount = (0, action_util_1.round2)(args.amount);
        const date = (0, action_util_1.text)(args.date) || (0, action_util_1.todayString)();
        const { word: voucherWord, warning: wordWarning } = resolveWord(args.word);
        if (wordWarning)
            warnings.push(wordWarning);
        if (!amount || amount <= 0)
            (0, action_util_1.flag)(missing, 'amount', '金额');
        const debitRaw = (0, action_util_1.text)(args.debitAccount);
        const creditRaw = (0, action_util_1.text)(args.creditAccount);
        // 用 resolveAccount 而不是「先截编码再匹配」：模型常写「6601其他业务收入」，
        // 这种编码是估的、名称才是本意，按编码取会静默记错科目。
        const debit = debitRaw ? await catalog.resolveAccount(debitRaw) : { hit: null, others: [] };
        const credit = creditRaw ? await catalog.resolveAccount(creditRaw) : { hit: null, others: [] };
        if (!debitRaw)
            (0, action_util_1.flag)(missing, 'debitAccount', '借方科目', 'account');
        else if (!debit.hit) {
            (0, action_util_1.flag)(missing, 'debitAccount', '借方科目', 'account');
            warnings.push(`没找到科目「${debitRaw}」，可从下拉里改选`);
        }
        else if (!sameAccount(debitRaw, debit.hit)) {
            warnings.push(`借方科目按「${accountLabel(debit.hit)}」处理，如有偏差请修改`);
        }
        if (!creditRaw)
            (0, action_util_1.flag)(missing, 'creditAccount', '贷方科目', 'account');
        else if (!credit.hit) {
            (0, action_util_1.flag)(missing, 'creditAccount', '贷方科目', 'account');
            warnings.push(`没找到科目「${creditRaw}」，可从下拉里改选`);
        }
        else if (!sameAccount(creditRaw, credit.hit)) {
            warnings.push(`贷方科目按「${accountLabel(credit.hit)}」处理，如有偏差请修改`);
        }
        // 借方推荐：贷方先定性，再由原话线索选借方。只有贷方认出来了才敢预填，
        // 否则整笔业务方向都还没定，预填等于瞎猜。
        // 推荐列表始终计算（不只在借方为空时），否则用户改过一次以后下拉里就再也没有推荐项了。
        let debitAccount = debit.hit;
        let creditAccount = credit.hit;
        let debitSuggest = await catalog.suggestDebit(creditAccount, userText);
        if (!debitAccount && creditAccount && debitSuggest.length) {
            debitAccount = debitSuggest[0].account;
            const drop = missing.findIndex((item) => item.field === 'debitAccount');
            if (drop >= 0)
                missing.splice(drop, 1);
            warnings.push(`借方科目按推荐填为「${accountLabel(debitAccount)}」（${debitSuggest[0].hint}），不对请直接改选`);
        }
        /**
         * 方向纠偏：收入科目落在借方、货币资金落在贷方。
         * 「借 营业收入 / 贷 银行存款」不是任何真实业务的写法（收入类正常在贷方），
         * 小模型却经常这么输出，用户看到的就是「收入 6000，借方是销售费用」。
         * 这种组合可以直接判定为写反，对调后继续走预演，并在卡片上说明。
         */
        if (debitAccount && creditAccount && isRevenueAccount(debitAccount) && isCashAccount(creditAccount)) {
            const cash = creditAccount;
            creditAccount = debitAccount;
            debitAccount = cash;
            // 换边后原来的推荐（按「付款」推的费用）已经没意义，按收入重算
            debitSuggest = await catalog.suggestDebit(creditAccount, userText);
            warnings.push(`借贷方向已按「借 ${debitAccount.name} / 贷 ${creditAccount.name}」纠正：收入科目应记贷方，不对请直接改选科目`);
        }
        // 辅助核算：科目要求往来单位/部门/员工时必须给出，否则内核会拒绝记账
        const needPartner = auxOf(debitAccount).includes('partner') || auxOf(creditAccount).includes('partner');
        const needDept = auxOf(debitAccount).includes('department') || auxOf(creditAccount).includes('department');
        const needEmployee = auxOf(debitAccount).includes('employee') || auxOf(creditAccount).includes('employee');
        const employeeName = (0, action_util_1.text)(args.employeeName);
        const deptName = (0, action_util_1.text)(args.departmentName);
        /** 模型漏掉「对方是 XX」时，用档案反查原话兜底 */
        let partnerName = (0, action_util_1.text)(args.partnerName);
        let partnerGuessed = false;
        if (!partnerName) {
            const guess = await catalog.guessPartner(userText);
            if (guess) {
                partnerName = guess.name;
                partnerGuessed = true;
            }
        }
        let partnerId;
        let partnerLabel = '';
        if (partnerName) {
            const partner = await catalog.matchPartner(partnerName);
            if (partner.hit) {
                partnerId = partner.hit.id;
                partnerLabel = partner.hit.name;
                if (partnerGuessed) {
                    warnings.push(`往来单位按原话匹配为「${partner.hit.name}」，不对请直接改选`);
                }
                else if (partner.hit.name !== partnerName) {
                    warnings.push(`往来单位按「${partner.hit.name}」处理`);
                }
            }
            else {
                (0, action_util_1.flag)(missing, 'partnerName', '往来单位', 'partner');
                warnings.push(`往来单位「${partnerName}」不在档案里，请先在「基础资料 → 往来单位」新增，或改成已有名称`);
            }
        }
        else if (needPartner) {
            (0, action_util_1.flag)(missing, 'partnerName', '往来单位', 'partner');
            warnings.push('所选科目需要往来单位辅助核算，请补一个客户/供应商');
        }
        let departmentId;
        let deptLabel = '';
        if (deptName) {
            const dept = await catalog.matchDepartment(deptName);
            if (dept.hit) {
                departmentId = dept.hit.id;
                deptLabel = dept.hit.name;
                if (dept.hit.name !== deptName)
                    warnings.push(`部门按「${dept.hit.name}」处理`);
            }
            else if (needDept) {
                (0, action_util_1.flag)(missing, 'departmentName', '部门', 'department');
                warnings.push(`部门「${deptName}」不在档案里，请先新增部门`);
            }
        }
        else if (needDept) {
            (0, action_util_1.flag)(missing, 'departmentName', '部门', 'department');
            warnings.push('所选科目需要部门辅助核算，请补一个部门');
        }
        let employeeId;
        let employeeLabel = '';
        if (employeeName) {
            const employee = await catalog.matchEmployee(employeeName);
            if (employee.hit) {
                employeeId = employee.hit.id;
                employeeLabel = employee.hit.name;
            }
            else if (needEmployee) {
                (0, action_util_1.flag)(missing, 'employeeName', '员工', 'employee');
                warnings.push(`员工「${employeeName}」不在档案里`);
            }
        }
        else if (needEmployee) {
            (0, action_util_1.flag)(missing, 'employeeName', '员工', 'employee');
        }
        const lines = [];
        if (amount > 0) {
            // 辅助核算逐科目判断：只有声明了对应辅助类型的科目才挂载，
            // 否则收入类科目会被错误地显示成「客户：xxx」。
            const auxFor = (account) => {
                if (!account)
                    return '';
                const types = auxOf(account);
                const parts = [];
                if (types.includes('partner') && partnerLabel)
                    parts.push(`客户：${partnerLabel}`);
                if (types.includes('department') && deptLabel)
                    parts.push(`部门：${deptLabel}`);
                return parts.join(' / ');
            };
            if (debitAccount)
                lines.push((0, action_util_1.line)(accountLabel(debitAccount), amount, 0, auxFor(debitAccount)));
            if (creditAccount)
                lines.push((0, action_util_1.line)(accountLabel(creditAccount), 0, amount, auxFor(creditAccount)));
        }
        // 客户选了但两个科目都不带往来单位辅助核算 → 入账时会被静默丢掉，
        // 用户看到的是「明明填了客户，凭证上却没有」，必须先说清楚。
        if (partnerId && !needPartner) {
            warnings.push(`往来单位「${partnerLabel}」不会写进这张凭证：所选科目都没启用往来单位辅助核算`);
        }
        if (amount >= action_util_1.HIGH_AMOUNT) {
            warnings.push(`金额较大（${(0, action_util_1.money)(amount)} 元），请再核对一次原始单据`);
        }
        // 方向体检：付款场景小模型常把货币资金写到借方、费用写到贷方。
        // 只提示不自动翻，借方/贷方都是可编辑字段，用户改完会重新预演。
        if (debitAccount && creditAccount && isCashAccount(debitAccount) && isCostOrExpense(creditAccount)) {
            warnings.push(`借贷方向可能反了：${debitAccount.name} 在借方、${creditAccount.name} 在贷方。` +
                '一般付款应「借 费用/成本、贷 银行存款（库存现金）」，请核对后再确认');
        }
        const accountField = (key, label, account, raw, options = []) => (0, action_util_1.field)(key, label, account ? accountLabel(account) : raw, true, {
            kind: 'account',
            placeholder: '从科目表选择',
            options,
        });
        return {
            preview: {
                title: `记账凭证 · ${(0, action_util_1.text)(args.summary) || '一句话记账'}`,
                summary: debitAccount && creditAccount
                    ? `借 ${debitAccount.name} ${(0, action_util_1.money)(amount)} / 贷 ${creditAccount.name} ${(0, action_util_1.money)(amount)}`
                    : '等待补全科目后生成分录',
                fields: [
                    (0, action_util_1.field)('date', '凭证日期', date, true, { kind: 'date' }),
                    (0, action_util_1.field)('word', '凭证类型', voucherWord, true, { kind: 'enum', options: WORD_OPTIONS }),
                    (0, action_util_1.field)('summary', '摘要', (0, action_util_1.text)(args.summary)),
                    (0, action_util_1.field)('amount', '金额', amount ? (0, action_util_1.money)(amount) : '', true, { kind: 'amount' }),
                    accountField('debitAccount', '借方科目', debitAccount, debitRaw, debitSuggest.map((item) => ({
                        value: accountLabel(item.account),
                        label: accountLabel(item.account),
                        hint: item.hint,
                    }))),
                    accountField('creditAccount', '贷方科目', creditAccount, creditRaw),
                    (0, action_util_1.field)('partnerName', '往来单位', partnerLabel || partnerName, true, {
                        kind: 'partner',
                        placeholder: '从往来单位里选择',
                    }),
                    (0, action_util_1.field)('departmentName', '部门', deptLabel || deptName, true, {
                        kind: 'department',
                        placeholder: '从部门里选择',
                    }),
                    ...(needEmployee || employeeName
                        ? [
                            (0, action_util_1.field)('employeeName', '员工', employeeLabel || employeeName, true, {
                                kind: 'employee',
                                placeholder: '从员工里选择',
                            }),
                        ]
                        : []),
                    (0, action_util_1.field)('remark', '备注', (0, action_util_1.text)(args.remark)),
                ],
                lines,
                missing,
                warnings,
                items: [],
            },
            plan: {
                amount,
                date,
                debit: debitAccount,
                credit: creditAccount,
                partnerId,
                partnerName: partnerLabel || partnerName || undefined,
                departmentId,
                employeeId,
            },
        };
    }
};
exports.VoucherCreateAction = VoucherCreateAction;
exports.VoucherCreateAction = VoucherCreateAction = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [VoucherSupport])
], VoucherCreateAction);
/**
 * 一句话改凭证。
 *
 * 只处理两边分录的常见场景（改摘要/金额/日期/科目）。
 * 多分录凭证一律要求去凭证页改——比在这里猜怎么分摊安全。
 */
let VoucherModifyAction = class VoucherModifyAction {
    support;
    manifest = {
        id: 'voucher.modify',
        title: '修改凭证',
        description: '按凭证号找到草稿凭证，替换摘要、金额、日期或科目',
        params: {
            voucherNo: {
                type: 'string',
                label: '凭证号',
                required: true,
                editable: true,
                resolve: 'voucher',
                description: '如「记-0012」',
            },
            period: { type: 'number', label: '会计期间', editable: false, description: 'YYYYMM，可选' },
            newSummary: { type: 'string', label: '新摘要', editable: true },
            newAmount: { type: 'number', label: '新金额', editable: true, min: 0.01 },
            newDate: { type: 'date', label: '新日期', editable: true },
            newDebitAccount: { type: 'string', label: '新借方科目', editable: true, resolve: 'account' },
            newCreditAccount: { type: 'string', label: '新贷方科目', editable: true, resolve: 'account' },
        },
        examples: ['把记-0012 的摘要改成差旅费', '记-12 金额记错了，应该是 1200'],
        permission: 'voucher:update',
        amountField: 'newAmount',
        landing: 'draft',
        group: 'bookkeeping',
        aliases: ['改凭证', '修改凭证', '凭证写错了', '金额记错了'],
    };
    constructor(support) {
        this.support = support;
    }
    async preview(args, ctx) {
        void ctx;
        return this.build(args);
    }
    async commit(args, ctx) {
        const { catalog } = this.support;
        const preview = await this.build(args);
        if (preview.missing.length) {
            throw new common_1.BadRequestException(`还缺：${preview.missing.map((m) => m.label).join('、')}`);
        }
        const period = args.period ? Number(args.period) : undefined;
        const found = await this.support.findVoucher((0, action_util_1.text)(args.voucherNo), period);
        if (!found)
            throw new common_1.BadRequestException('没找到这张凭证');
        if (found.voucher.status !== enums_1.VoucherStatus.DRAFT) {
            throw new common_1.BadRequestException(`凭证 ${this.support.formatNo(found.voucher)} 当前是${this.support.statusLabel(found.voucher.status)}状态，请先反审核再修改`);
        }
        if (found.entries.length !== 2) {
            throw new common_1.BadRequestException('多分录凭证请到「凭证列表」里改，这里只处理一借一贷');
        }
        const date = (0, action_util_1.text)(args.newDate) || found.voucher.voucherDate;
        const summary = (0, action_util_1.text)(args.newSummary) || found.entries[0].summary;
        const amount = args.newAmount !== undefined ? (0, action_util_1.round2)(args.newAmount) : undefined;
        const debitEntry = found.entries.find((e) => Number(e.debit) > 0) ?? found.entries[0];
        const creditEntry = found.entries.find((e) => Number(e.credit) > 0) ?? found.entries[1];
        const debitAccount = (0, action_util_1.text)(args.newDebitAccount)
            ? (await catalog.resolveAccount((0, action_util_1.text)(args.newDebitAccount))).hit
            : null;
        const creditAccount = (0, action_util_1.text)(args.newCreditAccount)
            ? (await catalog.resolveAccount((0, action_util_1.text)(args.newCreditAccount))).hit
            : null;
        const debitId = debitAccount?.id ?? debitEntry.accountId;
        const creditId = creditAccount?.id ?? creditEntry.accountId;
        const debitAmount = amount ?? Number(debitEntry.debit);
        const creditAmount = amount ?? Number(creditEntry.credit);
        if (Math.round(debitAmount * 100) !== Math.round(creditAmount * 100)) {
            throw new common_1.BadRequestException('修改后借贷不平衡，已中止');
        }
        const saved = await this.support.vouchers.update(found.voucher.id, {
            word: found.voucher.word,
            voucherDate: date,
            entries: [
                {
                    summary,
                    accountId: debitId,
                    debit: debitAmount,
                    credit: 0,
                    partnerId: debitEntry.partnerId || undefined,
                    departmentId: debitEntry.departmentId || undefined,
                    employeeId: debitEntry.employeeId || undefined,
                },
                {
                    summary,
                    accountId: creditId,
                    debit: 0,
                    credit: creditAmount,
                    partnerId: creditEntry.partnerId || undefined,
                    departmentId: creditEntry.departmentId || undefined,
                    employeeId: creditEntry.employeeId || undefined,
                },
            ],
            remark: found.voucher.remark ?? undefined,
        }, ctx.operator, false);
        return {
            voucherId: saved.id,
            voucherNo: `${saved.word}-${String(saved.voucherNo).padStart(4, '0')}`,
            status: saved.status,
            period: saved.period,
            route: `/voucher/list?status=draft&period=${saved.period}`,
            routeText: '查看草稿凭证',
            message: '凭证已修改（仍为草稿），复核后请审核',
        };
    }
    async build(args) {
        const { statusLabel, formatNo } = this.support;
        const missing = [];
        const warnings = [];
        const rawNo = (0, action_util_1.text)(args.voucherNo);
        if (!rawNo)
            (0, action_util_1.flag)(missing, 'voucherNo', '凭证号', 'voucher');
        const changes = [
            (0, action_util_1.text)(args.newSummary) && '摘要',
            args.newAmount !== undefined && args.newAmount !== null && `金额 ${(0, action_util_1.money)(args.newAmount)}`,
            (0, action_util_1.text)(args.newDate) && '日期',
            (0, action_util_1.text)(args.newDebitAccount) && '借方科目',
            (0, action_util_1.text)(args.newCreditAccount) && '贷方科目',
        ].filter(Boolean);
        if (!changes.length && rawNo) {
            warnings.push('没说清要改什么：可以改摘要、金额、日期或科目');
        }
        const period = args.period ? Number(args.period) : undefined;
        const found = rawNo ? await this.support.findVoucher(rawNo, period) : null;
        if (rawNo && !found) {
            (0, action_util_1.flag)(missing, 'voucherNo', '凭证号', 'voucher');
            warnings.push(`没找到凭证「${rawNo}」，请核对凭证号（可在凭证列表查看）`);
        }
        const lines = [];
        if (found) {
            if (found.voucher.status !== enums_1.VoucherStatus.DRAFT) {
                warnings.push(`这张凭证已${statusLabel(found.voucher.status)}，必须先在凭证列表反审核才能修改`);
            }
            if (found.entries.length !== 2) {
                warnings.push('这张凭证是多分录凭证，请到「凭证列表」里修改');
            }
            for (const entry of found.entries) {
                lines.push((0, action_util_1.line)(`${entry.accountCode} ${entry.accountName}`, Number(entry.debit), Number(entry.credit)));
            }
        }
        return {
            title: found ? `修改凭证 · ${formatNo(found.voucher)}` : '修改凭证',
            summary: found
                ? `原：${found.entries[0]?.summary || '（无摘要）'} / 改：${changes.join('、') || '未说明'}`
                : '把凭证号补上才能改',
            fields: [
                (0, action_util_1.field)('voucherNo', '凭证号', found ? formatNo(found.voucher) : rawNo),
                (0, action_util_1.field)('voucherDate', '原日期', found?.voucher.voucherDate ?? '', false),
                (0, action_util_1.field)('newSummary', '新摘要', (0, action_util_1.text)(args.newSummary)),
                (0, action_util_1.field)('newAmount', '新金额', args.newAmount !== undefined && args.newAmount !== null ? (0, action_util_1.money)(args.newAmount) : '', true, { kind: 'amount' }),
                (0, action_util_1.field)('newDate', '新日期', (0, action_util_1.text)(args.newDate), true, { kind: 'date' }),
                (0, action_util_1.field)('newDebitAccount', '新借方科目', (0, action_util_1.text)(args.newDebitAccount), true, {
                    kind: 'account',
                    placeholder: '从科目表选择',
                }),
                (0, action_util_1.field)('newCreditAccount', '新贷方科目', (0, action_util_1.text)(args.newCreditAccount), true, {
                    kind: 'account',
                    placeholder: '从科目表选择',
                }),
            ],
            lines,
            missing,
            warnings,
            items: [],
        };
    }
};
exports.VoucherModifyAction = VoucherModifyAction;
exports.VoucherModifyAction = VoucherModifyAction = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [VoucherSupport])
], VoucherModifyAction);
/**
 * 一句话审核凭证（W9 起：只出待审清单，不代点）。
 *
 * 改造前这里会直接调用 vouchers 服务的审核方法——那是 AI 路径上唯一能推进状态的
 * 分支，也是「模型幻觉 + 一次误确认 = 已审核凭证」的入口。
 * 现在只做两件事：筛出符合条件的草稿、生成可跳转的待审清单，
 * 真正的审核动作永远由用户在凭证列表逐张点击。
 */
let VoucherApproveAction = class VoucherApproveAction {
    support;
    manifest = {
        id: 'voucher.approve',
        title: '审核凭证',
        description: '按凭证号或「期间 + 摘要关键词」筛出待审草稿凭证，生成待审清单由用户逐张审核',
        params: {
            voucherNo: { type: 'string', label: '凭证号', editable: false, resolve: 'voucher' },
            period: {
                type: 'number',
                label: '会计期间',
                editable: false,
                description: 'YYYYMM，不填则取全部未审核',
            },
            summaryKeyword: { type: 'string', label: '摘要关键词', editable: false, description: '如「差旅费」' },
        },
        examples: ['审核这个月所有差旅费凭证', '把记-0015 审了'],
        permission: 'voucher:approve',
        batch: true,
        landing: 'list',
        group: 'bookkeeping',
        aliases: ['审核', '过账', '审批凭证', '待审清单'],
    };
    constructor(support) {
        this.support = support;
    }
    async preview(args, ctx) {
        void ctx;
        const missing = [];
        const warnings = [];
        const rawNo = (0, action_util_1.text)(args.voucherNo);
        const period = args.period ? Number(args.period) : undefined;
        const keyword = (0, action_util_1.text)(args.summaryKeyword);
        // 只有「什么都没说」才算缺项：给了期间（这个月）就允许批量出清单。
        // 审核动作不推进任何状态，清单再长也只读，没必要逼用户补一个凭证号。
        if (!rawNo && !keyword && !period) {
            (0, action_util_1.flag)(missing, 'voucherNo', '凭证号或关键词', 'voucher');
            warnings.push('请说要审哪一张（记-0012），或者按关键词/期间批量审');
        }
        const targets = await this.collect(rawNo, period, keyword);
        if (!targets.length) {
            warnings.push(rawNo
                ? `凭证「${rawNo}」不存在或不是草稿状态，只有草稿凭证需要审核`
                : '没有符合条件的待审核草稿凭证');
        }
        const items = targets.map((voucher) => ({
            id: voucher.id,
            no: this.support.formatNo(voucher),
            date: String(voucher.voucherDate),
            summary: String(voucher.remark ?? ''),
            amount: (0, action_util_1.round2)(voucher.debitTotal),
            status: this.support.statusLabel(voucher.status),
        }));
        const unbalanced = targets.filter((voucher) => Math.round(Number(voucher.debitTotal) * 100) !==
            Math.round(Number(voucher.creditTotal) * 100));
        if (unbalanced.length) {
            warnings.push(`${unbalanced.length} 张凭证借贷不平，将被跳过`);
        }
        const total = items.reduce((sum, item) => sum + (item.amount ?? 0), 0);
        return {
            title: `待审清单 · ${items.length} 张`,
            summary: items.length
                ? `共 ${items.length} 张草稿凭证，合计 ${(0, action_util_1.money)(total)}；确认后只生成清单，审核仍需你逐张点`
                : '没有待审核的凭证',
            fields: [
                (0, action_util_1.field)('voucherNo', '凭证号', rawNo || '（按条件批量）', false),
                (0, action_util_1.field)('period', '会计期间', period ? String(period) : '不限', false),
                (0, action_util_1.field)('summaryKeyword', '关键词', keyword, false),
            ],
            lines: [],
            missing,
            warnings,
            items,
        };
    }
    async commit(args, ctx) {
        void ctx;
        const rawNo = (0, action_util_1.text)(args.voucherNo);
        const period = args.period ? Number(args.period) : undefined;
        const keyword = (0, action_util_1.text)(args.summaryKeyword);
        // 与 preview 的缺项判定保持同一口径：期间也能单独作为筛选条件
        if (!rawNo && !keyword && !period)
            throw new common_1.BadRequestException('没说清要审哪张凭证');
        const targets = await this.collect(rawNo, period, keyword);
        if (!targets.length)
            throw new common_1.BadRequestException('没有符合条件的待审核凭证');
        const filtered = targets.filter((voucher) => Math.round(Number(voucher.debitTotal) * 100) ===
            Math.round(Number(voucher.creditTotal) * 100));
        const skipped = targets.length - filtered.length;
        const total = filtered.reduce((sum, voucher) => sum + Number(voucher.debitTotal ?? 0), 0);
        const donePeriod = period ?? filtered[0]?.period;
        // 只产出清单，不调用 approve：审核动作由用户在凭证列表逐张点击（方案 §4 C 档）
        return {
            listing: true,
            count: filtered.length,
            total: (0, action_util_1.round2)(total),
            vouchers: filtered.map((voucher) => this.support.formatNo(voucher)),
            skipped,
            ...(donePeriod ? { period: donePeriod } : {}),
            route: `/voucher/list?status=draft${donePeriod ? `&period=${donePeriod}` : ''}`,
            routeText: '去凭证列表逐张审核',
            message: filtered.length > 0
                ? `已生成待审清单：${filtered.length} 张草稿，合计 ${(0, action_util_1.money)(total)}。请到「凭证列表」逐张点审核（AI 不代点）`
                : '清单里的凭证借贷不平，已全部跳过，请先修正凭证',
        };
    }
    /** 收集待审草稿：凭证号优先，其次期间 + 摘要关键词 */
    async collect(rawNo, period, keyword) {
        if (rawNo) {
            const found = await this.support.findVoucher(rawNo, period);
            return found && found.voucher.status === enums_1.VoucherStatus.DRAFT ? [found.voucher] : [];
        }
        const where = { status: enums_1.VoucherStatus.DRAFT };
        if (period)
            where.period = period;
        const drafts = (await this.support.voucherRepo.find({
            where: where,
            order: { period: 'DESC', voucherNo: 'ASC' },
            take: 200,
        }));
        if (!keyword)
            return drafts.slice(0, MAX_APPROVE_BATCH);
        const entries = drafts.length
            ? (await this.support.entryRepo.find({
                where: { voucherId: (0, typeorm_1.In)(drafts.map((voucher) => voucher.id)) },
            }))
            : [];
        const matched = new Set(entries.filter((entry) => String(entry.summary ?? '').includes(keyword)).map((e) => e.voucherId));
        return drafts.filter((voucher) => matched.has(voucher.id)).slice(0, MAX_APPROVE_BATCH);
    }
};
exports.VoucherApproveAction = VoucherApproveAction;
exports.VoucherApproveAction = VoucherApproveAction = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [VoucherSupport])
], VoucherApproveAction);
