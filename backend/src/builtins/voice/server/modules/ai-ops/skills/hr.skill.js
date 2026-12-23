/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HR_EXAMPLES = exports.HR_TERMS = void 0;
/** 人事域（hr）：员工档案与工资。 */
exports.HR_TERMS = [
    '加人 = 新增员工 = 入职 = 招个人 = 建档 = 录用 = 录一个人 → employee.create',
    '发工资 = 发薪 = 打工资 = 做工资表 = 计提工资 = 发奖金 → payroll.run',
    '工资条上的「五险一金」指个人承担部分',
];
exports.HR_EXAMPLES = [
    {
        text: '新增员工张三，销售部，月薪 8000，手机 13800001111',
        action: 'employee.create',
        args: {
            name: '张三',
            departmentName: '销售部',
            position: '销售',
            baseSalary: 8000,
            phone: '13800001111',
        },
    },
    {
        text: '加个人，李四，会计',
        action: 'employee.create',
        args: { name: '李四', position: '会计' },
    },
    {
        text: '发一下 10 月工资，11 月 10 号发',
        action: 'payroll.run',
        args: { period: 202610, payDate: '2026-11-10' },
    },
    {
        text: '把这个月工资发了',
        action: 'payroll.run',
        args: { period: 202611 },
    },
    {
        text: '给销售部发上个月工资',
        action: 'payroll.run',
        args: { period: 202610, departmentName: '销售部' },
    },
];
