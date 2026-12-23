/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DOC_EXAMPLES = exports.DOC_TERMS = void 0;
/**
 * 单据域（doc）：走 `doc.submit` 的业务单据口语。
 *
 * 这一域的存在意义是「没注册过的说法也能出草稿」——
 * 用户说「申请借款单」「报销差旅费」，不必背固定话术，
 * 由 docType 承载单据种类，动作数不随单据种类增长。
 */
exports.DOC_TERMS = [
    '借款 = 借支 = 备用金 = 差旅预支 = 预支 = 垫付备用金 → doc.submit，docType=loan',
    '报销 = 费用报销 = 自己先垫的 = 报一笔 → doc.submit，docType=expense_claim',
    '「申请/提交/办一张 + 单据名」→ doc.submit，不能拆成记账动作',
    '哪怕句子里有「记账/记一笔/帮我记」，只要钱是员工借走的，就是借款单，不要出凭证',
];
exports.DOC_EXAMPLES = [
    {
        text: '给张三申请借款单，事由备用金，5000',
        action: 'doc.submit',
        args: { docType: 'loan', employeeName: '张三', purpose: '备用金', amount: 5000 },
    },
    {
        // 原句带「帮我记账」，但业务本质是借款：落借款单，不是一张凭证
        text: '帮我记账：员工岳鹏 11月14日 借款 2400 元，用处为备用金',
        action: 'doc.submit',
        args: { docType: 'loan', employeeName: '岳鹏', purpose: '备用金', amount: 2400, docDate: '2026-11-14' },
    },
    {
        text: '李四要预支差旅费 3000，走银行',
        action: 'doc.submit',
        args: { docType: 'loan', employeeName: '李四', purpose: '差旅预支', amount: 3000, payMethod: 'bank' },
    },
    {
        text: '张亚飞报销差旅费 1200',
        action: 'doc.submit',
        args: { docType: 'expense_claim', employeeName: '张亚飞', purpose: '差旅费', amount: 1200 },
    },
    {
        text: '帮王五提交一张办公用品报销，380 块',
        action: 'doc.submit',
        args: { docType: 'expense_claim', employeeName: '王五', purpose: '办公用品', amount: 380 },
    },
];
