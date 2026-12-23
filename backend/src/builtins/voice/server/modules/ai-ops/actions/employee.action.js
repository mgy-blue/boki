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
exports.EmployeeCreateAction = void 0;
const common_1 = require("@nestjs/common");
const company_repo_decorator_1 = require("../../../../../../common/company/company-repo.decorator");
const hr_entity_1 = require("../../../../../../entities/hr.entity");
const enums_1 = require("../../../../../../common/enums");
const employees_service_1 = require("../../../../../hr/server/modules/employees/employees.service");
const catalog_service_1 = require("../bridge/catalog.service");
const action_util_1 = require("./action.util");
/**
 * 一句话添加人员。
 *
 * 工号由服务端生成（员工服务负责），部门按名称解析；
 * 确认即建档——档案类数据没有「草稿」状态，用户的确认就是人工审核。
 */
let EmployeeCreateAction = class EmployeeCreateAction {
    employees;
    catalog;
    employeeRepo;
    manifest = {
        id: 'employee.create',
        title: '添加人员',
        description: '新增一名员工档案，需要姓名；部门、岗位、月薪可选',
        params: {
            name: { type: 'string', label: '姓名', required: true, editable: true },
            departmentName: { type: 'string', label: '部门', editable: true, resolve: 'department' },
            position: { type: 'string', label: '岗位', editable: true },
            baseSalary: { type: 'number', label: '月薪', editable: true, min: 0 },
            phone: { type: 'string', label: '手机', editable: true },
            idCard: { type: 'string', label: '身份证号', editable: true },
            hireDate: { type: 'date', label: '入职日期', editable: true },
            employmentType: {
                type: 'enum',
                label: '用工性质',
                editable: true,
                enum: ['full_time', 'part_time'],
                description: 'full_time 全职 / part_time 兼职',
            },
        },
        examples: ['新增员工张三，销售部，月薪 8000', '加个人，李四，会计'],
        permission: 'hr:employee:create',
        amountField: 'baseSalary',
        // 档案类没有草稿态：以「确认卡片 + 审计留痕 + 可改可停用」等价替代（方案 §4.3）
        landing: 'archive',
        group: 'hr',
        aliases: ['加人', '新增员工', '入职', '建档', '录用'],
    };
    constructor(employees, catalog, employeeRepo) {
        this.employees = employees;
        this.catalog = catalog;
        this.employeeRepo = employeeRepo;
    }
    async preview(args) {
        const missing = [];
        const warnings = [];
        const name = (0, action_util_1.text)(args.name);
        if (!name)
            (0, action_util_1.flag)(missing, 'name', '姓名');
        const deptName = (0, action_util_1.normalizeDept)(args.departmentName);
        let deptLabel = '';
        let deptId;
        if (deptName) {
            const dept = await this.catalog.matchDepartment(deptName);
            if (dept.hit) {
                deptLabel = dept.hit.name;
                deptId = dept.hit.id;
                if (dept.hit.name !== deptName)
                    warnings.push(`部门按「${dept.hit.name}」处理`);
            }
            else {
                (0, action_util_1.flag)(missing, 'departmentName', '部门', 'department');
                warnings.push(`部门「${deptName}」不在档案里，请先在「基础资料 → 部门」新增`);
            }
        }
        const nextCode = await this.employees.getNextCode();
        if (name) {
            const sameName = await this.employeeRepo.find({ where: { name } });
            if (sameName.length) {
                warnings.push(`已存在同名员工「${name}」（工号 ${sameName[0].code}），请确认不是重复建档`);
            }
        }
        const salary = args.baseSalary !== undefined ? (0, action_util_1.round2)(args.baseSalary) : 0;
        if (!salary)
            warnings.push('没提月薪，将按 0 建档，之后可在员工档案里补');
        if ((0, action_util_1.text)(args.phone) && !/^1\d{10}$/.test((0, action_util_1.text)(args.phone))) {
            warnings.push('手机号格式看起来不对，请核对');
        }
        void deptId;
        return {
            title: `新增员工 · ${name || '待补姓名'}`,
            summary: `${name || '（待补）'}${deptLabel ? ` / ${deptLabel}` : ''}${salary ? ` / 月薪 ${(0, action_util_1.money)(salary)}` : ''}`,
            fields: [
                (0, action_util_1.field)('name', '姓名', name),
                (0, action_util_1.field)('code', '工号（自动）', nextCode, false),
                (0, action_util_1.field)('departmentName', '部门', deptLabel, true, {
                    kind: 'department',
                    placeholder: '不选则暂不归属部门',
                }),
                (0, action_util_1.field)('position', '岗位', (0, action_util_1.text)(args.position)),
                (0, action_util_1.field)('baseSalary', '月薪', salary ? (0, action_util_1.money)(salary) : '', true, { kind: 'amount' }),
                (0, action_util_1.field)('phone', '手机', (0, action_util_1.text)(args.phone)),
                (0, action_util_1.field)('idCard', '身份证号', (0, action_util_1.text)(args.idCard)),
                (0, action_util_1.field)('hireDate', '入职日期', (0, action_util_1.text)(args.hireDate) || (0, action_util_1.todayString)(), true, { kind: 'date' }),
            ],
            lines: [],
            missing,
            warnings,
            items: [],
        };
    }
    async commit(args, ctx) {
        const name = (0, action_util_1.text)(args.name);
        if (!name)
            throw new common_1.BadRequestException('还缺：姓名');
        let departmentId;
        const deptName = (0, action_util_1.normalizeDept)(args.departmentName);
        if (deptName) {
            const dept = await this.catalog.matchDepartment(deptName);
            if (!dept.hit) {
                throw new common_1.BadRequestException(`部门「${deptName}」不存在，请先新增部门`);
            }
            departmentId = dept.hit.id;
        }
        const saved = await this.employees.create({
            name,
            departmentId,
            position: (0, action_util_1.text)(args.position) || undefined,
            baseSalary: args.baseSalary !== undefined ? (0, action_util_1.round2)(args.baseSalary) : 0,
            phone: (0, action_util_1.text)(args.phone) || undefined,
            idCard: (0, action_util_1.text)(args.idCard) || undefined,
            hireDate: (0, action_util_1.text)(args.hireDate) || (0, action_util_1.todayString)(),
            employmentType: (0, action_util_1.text)(args.employmentType) || 'full_time',
            status: enums_1.EmployeeStatus.ON_JOB,
        });
        void ctx;
        return {
            employeeId: saved.id,
            code: saved.code,
            name: saved.name,
            route: '/hr/employees',
            routeText: '查看员工档案',
            message: `已建档：${saved.name}（工号 ${saved.code}）`,
        };
    }
};
exports.EmployeeCreateAction = EmployeeCreateAction;
exports.EmployeeCreateAction = EmployeeCreateAction = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(hr_entity_1.Employee)),
    __metadata("design:paramtypes", [employees_service_1.EmployeesService,
        catalog_service_1.CatalogService, Function])
], EmployeeCreateAction);
