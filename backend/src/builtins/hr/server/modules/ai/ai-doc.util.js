/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI hr 1.0.4 implementation for built-in use.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HIGH_AMOUNT = void 0;
exports.text = text;
exports.round2 = round2;
exports.yuan = yuan;
exports.money = money;
exports.todayString = todayString;
exports.field = field;
exports.flag = flag;
/** 高风险金额阈值：超过则在卡片上标红提示（方案 §4.4） */
exports.HIGH_AMOUNT = 50000;
function text(value) {
    return String(value ?? '').trim();
}
function round2(value) {
    return Math.round((Number(value) || 0) * 100) / 100;
}
/** 分 → 元 */
function yuan(cents) {
    return round2((Number(cents) || 0) / 100);
}
function money(value) {
    return round2(value).toLocaleString('zh-CN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}
function todayString() {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${mm}-${dd}`;
}
function field(key, label, value, editable = true, extra = {}) {
    return { key, label, value: value ?? '', editable, ...extra };
}
function flag(list, key, label, type) {
    if (list.some((item) => item.field === key))
        return;
    list.push({ field: key, label, ...(type ? { type } : {}) });
}
