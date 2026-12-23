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
exports.HrAiLookupService = void 0;
const common_1 = require("@nestjs/common");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const hr_entity_1 = require("../../../../../entities/hr.entity");
const department_entity_1 = require("../../../../../entities/department.entity");
const bank_account_entity_1 = require("../../../../../entities/bank-account.entity");
/**
 * 单据类 AI 动作的档案解析（名称 → 档案）。
 *
 * 为什么放在 hr 而不是复用 receipts 的 CatalogService：
 * 反向 import 另一个插件会让依赖方向变味（方案 §1.2 的根因之一）。
 * 这里只用 hr 自己的仓储，规则也更克制：宁可不匹配，也不要把「李四」
 * 错认成「李四川」写进借款单。
 */
let HrAiLookupService = class HrAiLookupService {
    employees;
    departments;
    banks;
    constructor(employees, departments, banks) {
        this.employees = employees;
        this.departments = departments;
        this.banks = banks;
    }
    /** 按姓名解析员工：全名优先，其次唯一前缀/包含；多义一律返回候选，不猜 */
    async resolveEmployee(name) {
        const keyword = String(name ?? '').trim();
        if (!keyword)
            return { candidates: [] };
        const all = (await this.employees.find({ take: 500 }));
        const exact = all.filter((row) => row.name === keyword);
        if (exact.length === 1)
            return this.withDepartment(exact[0], all, keyword);
        const fuzzy = all.filter((row) => row.name.includes(keyword) ||
            (keyword.length >= 2 && keyword.includes(row.name)));
        if (fuzzy.length === 1)
            return this.withDepartment(fuzzy[0], all, keyword);
        return {
            candidates: fuzzy.slice(0, 5).map((row) => row.name),
        };
    }
    async defaultBankAccount() {
        const rows = (await this.banks.find({ take: 20 }));
        if (!rows.length)
            return undefined;
        // 默认取第一个可用账户；具体账户允许在卡片上改（fields 里给候选）
        return rows[0];
    }
    async bankOptions() {
        return (await this.banks.find({ take: 20 }));
    }
    async departmentNameOf(employee) {
        if (!employee.departmentId)
            return undefined;
        const dept = await this.departments.findOne({ where: { id: employee.departmentId } });
        return dept?.name;
    }
    async withDepartment(employee, all, keyword) {
        const departmentName = await this.departmentNameOf(employee);
        void all;
        void keyword;
        return { employee, candidates: [], departmentName };
    }
};
exports.HrAiLookupService = HrAiLookupService;
exports.HrAiLookupService = HrAiLookupService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.Employee)),
    __param(1, (0, company_repo_decorator_1.InjectCompanyRepo)(department_entity_1.Department)),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(bank_account_entity_1.BankAccount)),
    __metadata("design:paramtypes", [Function, Function, Function])
], HrAiLookupService);
