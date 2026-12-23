/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
/**
 * 借款意图判定（确定性前置，不依赖模型）。
 *
 * 缘起：用户说「帮我记账：员工岳鹏 11月14日 借款 2400，用处备用金」，
 * 小模型看到「记账」就选 `voucher.create`，于是只出了一张凭证，
 * 借款单列表里没有这张单子 —— 台账与账务从此脱节（员工还款、报销抵充都认不到）。
 *
 * 结论：借款/借支/备用金/预支/垫付这类话，必须是「借款单」而不是「一张凭证」。
 * 单据在前、凭证在后（审核借款单才出凭证），这是财务口径，不能由模型临场取舍。
 * 所以这里用规则先判一次：命中就把候选动作收缩到 doc.submit(docType=loan)，
 * 模型只负责抽取「谁 / 多少钱 / 什么用 / 哪天」，不再负责选动作。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.isLoanIntent = isLoanIntent;
exports.loanArgsFrom = loanArgsFrom;
/** 借款语义关键词 */
const LOAN_WORDS = ['借款', '借支', '备用金', '预支', '垫付', '暂借'];
/**
 * 还款语义：出现这些词说明是「还钱」，不是新借款。
 *
 * 名词侧必须带上「借款/借支/备用金」这类宾语：口语最常说「归还借款 2400」，
 * 这里「还」后面跟的是「借」而不是「款」，只按「还+款/钱/了」判会漏掉，
 * 结果是用户说还款、系统给了一张新借款单（反向错误，比漏建单更危险）。
 */
const REPAY_PATTERN = /(归还|偿还|还|冲抵|核销)(借款|借支|备用金|预支|垫付|款|钱|了|给|掉|清)/;
/** 查询/查看语义：问句、列表、余额查询一律不当作新建借款 */
const QUERY_PATTERN = /(多少|几张|几笔|列表|明细|查询|查一下|查看|看看|还剩|剩余|余额|记录|有没有|哪些|怎么|如何|为什么|[?？]|吗)/;
/** 报销语义：报销里的「借款抵充」是报销单，不是新借款单 */
const CLAIM_PATTERN = /(报销|发票|费用单)/;
/**
 * 法人/老板/股东垫付：公司欠老板的往来款，走「法人垫付款」科目记账，不是员工借款单。
 *
 * 「垫付」在员工场景是借款单（LOAN_WORDS），但法人垫付是公司对老板的负债：
 * 归还时 借 法人垫付款 / 贷 银行存款；老板替公司付费用时 借 费用 / 贷 法人垫付款。
 * 若被误判为借款意图，动作会被收缩到 doc.submit(loan)，模型看到「记一笔」与
 * 「法人垫付款」对不上，往往只回一句「没有匹配的动作」——用户看到的就是「不识别」。
 */
const OWNER_ADVANCE_PATTERN = /(法人|老板|股东|合伙人|实际控制人|总经理|负责人|公司).{0,2}(代垫|代付|垫付|垫款|垫资)|(代垫|代付|垫付|垫款|垫资).{0,2}(法人|老板|股东|合伙人|公司)/;
function isLoanIntent(raw) {
    const text = String(raw ?? '').trim();
    if (!text)
        return false;
    if (!LOAN_WORDS.some((word) => text.includes(word)))
        return false;
    if (QUERY_PATTERN.test(text))
        return false;
    if (REPAY_PATTERN.test(text))
        return false;
    if (CLAIM_PATTERN.test(text))
        return false;
    if (OWNER_ADVANCE_PATTERN.test(text))
        return false;
    return true;
}
/**
 * 把模型按「凭证」理解时给出的参数，翻译成借款单字段。
 *
 * 只是换字段名，不新增任何推断：金额取原样，摘要当事由，
 * 付款方式只在原话明确提到现金/银行时才给，其余留空由单据默认值兜底。
 */
function loanArgsFrom(args, rawText) {
    const out = { docType: 'loan' };
    const amount = args?.amount;
    if (amount !== undefined && amount !== null && amount !== '')
        out.amount = amount;
    const employeeName = args?.employeeName ?? args?.borrowerName;
    if (employeeName)
        out.employeeName = employeeName;
    const purpose = args?.purpose ?? args?.summary;
    if (purpose)
        out.purpose = purpose;
    const date = args?.docDate ?? args?.date ?? args?.voucherDate;
    if (date)
        out.docDate = date;
    const text = String(rawText ?? '');
    if (/现金/.test(text))
        out.payMethod = 'cash';
    else if (/(银行|转账|打卡|对公)/.test(text))
        out.payMethod = 'bank';
    return out;
}
