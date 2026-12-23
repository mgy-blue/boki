/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SKILL_DOMAINS = exports.SKILL_SCHEMA = exports.SKILL_RULES = void 0;
exports.termsOf = termsOf;
exports.pickExamples = pickExamples;
const bookkeeping_skill_1 = require("./bookkeeping.skill");
const hr_skill_1 = require("./hr.skill");
const doc_skill_1 = require("./doc.skill");
var common_skill_1 = require("./common.skill");
Object.defineProperty(exports, "SKILL_RULES", { enumerable: true, get: function () { return common_skill_1.SKILL_RULES; } });
Object.defineProperty(exports, "SKILL_SCHEMA", { enumerable: true, get: function () { return common_skill_1.SKILL_SCHEMA; } });
/**
 * 技能包按域拆分（W6）。
 *
 * 规则（schema / 怎么听懂）留在 common，跨域共用；
 * 口语样本与同义词按域下沉，注入 prompt 时只取本次召回涉及的域，
 * 避免「加个人」被记账样本挤掉、记账被单据样本挤掉。
 */
exports.SKILL_DOMAINS = [
    { group: 'bookkeeping', terms: bookkeeping_skill_1.BOOKKEEPING_TERMS, examples: bookkeeping_skill_1.BOOKKEEPING_EXAMPLES },
    { group: 'hr', terms: hr_skill_1.HR_TERMS, examples: hr_skill_1.HR_EXAMPLES },
    { group: 'doc', terms: doc_skill_1.DOC_TERMS, examples: doc_skill_1.DOC_EXAMPLES },
];
/** 域过滤：未指定则全量（AI_RECALL_MODE=all 与首次调试用） */
function domainsOf(groups) {
    if (!groups?.length)
        return exports.SKILL_DOMAINS;
    const wanted = new Set(groups);
    const picked = exports.SKILL_DOMAINS.filter((domain) => wanted.has(domain.group));
    return picked.length ? picked : exports.SKILL_DOMAINS;
}
function termsOf(groups) {
    return domainsOf(groups).flatMap((domain) => domain.terms);
}
/** 按域取最相关的若干条 few-shot（原话与示例文本双字重合度） */
function pickExamples(text, groups, score, limit = 5) {
    const pool = domainsOf(groups).flatMap((domain) => domain.examples);
    return pool
        .map((item) => ({ item, score: score(text, [item.text]) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map(({ item }) => `用户：${item.text}\n输出：${JSON.stringify({ action: item.action, args: item.args })}`);
}
