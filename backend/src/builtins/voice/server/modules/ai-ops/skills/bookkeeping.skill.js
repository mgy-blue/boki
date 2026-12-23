/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BOOKKEEPING_EXAMPLES = exports.BOOKKEEPING_TERMS = void 0;
/**
 * 记账域（bookkeeping）：凭证类口语样本与科目口径。
 *
 * 与人事域分开后，两边的口语样本互不污染 ——
 * 「加个人」不会把记账的示例挤掉，「记一笔快递费」也不会召回人事样本。
 */
exports.BOOKKEEPING_TERMS = [
    '记账 = 记一笔 = 记一下 = 帮我记 = 入账 = 挂账 = 做张凭证 = 走一笔 → voucher.create',
    '改凭证 = 修改凭证 = 把记-12 的金额改成 = 这张凭证写错了 → voucher.modify',
    '审核 = 过账 = 审一下 = 批一下 = 审了（限草稿凭证） → voucher.approve',
    '应收 = 挂应收 = 还没开票 = 未开票收入 → 借 应收账款 / 贷 主营业务收入',
    '收钱 = 到账 = 收款 = 回款 = 客户打款 → 借 银行存款 / 贷 应收账款',
    '付钱 = 付款 = 打款 = 付了 = 交了 → 借 费用或成本（按用途）/ 贷 银行存款或库存现金',
    '花在办公上 = 办公用品 = 办公费 → 管理费用',
    '水电费 = 水费 = 电费 = 物业费 → 管理费用',
    '快递费 = 运费 = 物流费 → 销售费用',
    '利息 = 手续费 = 银行手续费 → 财务费用',
    '税金 = 交税 = 增值税 = 个税 → 应交税费',
    '员工借款 = 借支 = 备用金 = 预支 → 不是记账动作，走借款单（doc.submit，docType=loan）',
    '法人垫付 = 老板垫付 = 股东垫付 → 公司欠老板的往来款，不是借款单，走 voucher.create：借 法人垫付款 / 贷 银行存款（归还老板垫款）',
    '法人替公司垫钱付费用 → voucher.create：借 费用（按用途）/ 贷 法人垫付款',
];
exports.BOOKKEEPING_EXAMPLES = [
    {
        // 收入类必须一正一反给出：「收入」记贷方，「借方」是钱到账还是挂应收
        text: '记一笔 6000 元收入，对方是光影空间',
        action: 'voucher.create',
        args: {
            summary: '收入',
            amount: 6000,
            debitAccount: '银行存款',
            creditAccount: '营业收入',
            partnerName: '光影空间',
        },
    },
    {
        text: '记一笔 8000 应收，客户是某某公司，还没开票',
        action: 'voucher.create',
        args: {
            summary: '未开票收入',
            amount: 8000,
            debitAccount: '应收账款',
            creditAccount: '主营业务收入',
            partnerName: '某某公司',
            remark: '未开票，待补发票',
        },
    },
    {
        text: '今天收到客户回款 12000，工行到账',
        action: 'voucher.create',
        args: {
            summary: '收到货款',
            amount: 12000,
            debitAccount: '银行存款',
            creditAccount: '应收账款',
        },
    },
    {
        text: '买了一台电脑 6000，从工行付的钱',
        action: 'voucher.create',
        args: {
            summary: '购买电脑',
            amount: 6000,
            debitAccount: '固定资产',
            creditAccount: '银行存款',
        },
    },
    {
        text: '付了办公室房租 5000',
        action: 'voucher.create',
        args: { summary: '办公室房租', amount: 5000, debitAccount: '管理费用', creditAccount: '银行存款' },
    },
    {
        text: '交了一笔物业费 1200，银行付的',
        action: 'voucher.create',
        args: { summary: '物业费', amount: 1200, debitAccount: '管理费用', creditAccount: '银行存款' },
    },
    {
        text: '记一笔 500 的快递费，现金付的',
        action: 'voucher.create',
        args: { summary: '快递费', amount: 500, debitAccount: '销售费用', creditAccount: '库存现金' },
    },
    {
        text: '记一笔收入，客户是某某公司',
        action: 'voucher.create',
        args: { debitAccount: '应收账款', creditAccount: '主营业务收入', partnerName: '某某公司' },
    },
    {
        text: '把记-0012 的摘要改成差旅费',
        action: 'voucher.modify',
        args: { voucherNo: '记-0012', newSummary: '差旅费' },
    },
    {
        text: '记-12 那张凭证金额记错了，应该是 1200',
        action: 'voucher.modify',
        args: { voucherNo: '记-0012', newAmount: 1200 },
    },
    {
        text: '审核一下这个月所有差旅费的凭证',
        action: 'voucher.approve',
        args: { summaryKeyword: '差旅费' },
    },
    {
        text: '把记-0015 审了',
        action: 'voucher.approve',
        args: { voucherNo: '记-0015' },
    },
    {
        text: '记一笔 法人垫付款 6000 银行存款',
        action: 'voucher.create',
        args: {
            summary: '归还法人垫付款',
            amount: 6000,
            debitAccount: '法人垫付款',
            creditAccount: '银行存款',
        },
    },
    {
        text: '法人替公司垫付了办公室房租 2000',
        action: 'voucher.create',
        args: {
            summary: '法人垫付房租',
            amount: 2000,
            debitAccount: '管理费用',
            creditAccount: '法人垫付款',
        },
    },
    {
        text: '买了点东西',
        action: 'voucher.create',
        args: {},
    },
    {
        text: '帮我做一下这个月的报表',
        action: 'unsupported',
        args: {},
    },
];
