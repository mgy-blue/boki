/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI contracts 1.1.6 implementation for built-in use.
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
exports.ContractCreateAction = void 0;
const common_1 = require("@nestjs/common");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const project_entity_1 = require("../../../../../entities/project.entity");
const contracts_service_1 = require("./contracts.service");
/* ---------- 轻量取值/展示工具（与 receipts 的 action.util 同语义，本地实现避免跨插件依赖） ---------- */
function text(v) {
    return typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
}
function money(v) {
    return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function round2(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
function field(key, label, value, editable = false, extra = {}) {
    return { key, label, value, editable, ...extra };
}
/**
 * 一句话新建合同档案。
 *
 * 合同是档案类数据（无草稿态、无资金影响）：确认即建档，与员工建档同一安全模型。
 * 合同原件（扫描件）无法通过语音通道上传，建档后在「合同管理」页补传；
 * 编码由服务端自动生成（HT 起）。
 */
let ContractCreateAction = class ContractCreateAction {
    contracts;
    projectRepo;
    manifest = {
        id: 'contract.create',
        title: '新建合同',
        description: '登记一份合同档案：合同名称必须；金额、关联项目、签订日期可选',
        params: {
            name: { type: 'string', label: '合同名称', required: true, editable: true },
            contractAmount: { type: 'number', label: '合同金额', editable: true, min: 0 },
            projectName: { type: 'string', label: '关联项目', editable: true },
            contractNo: { type: 'string', label: '合同编号', editable: true },
            signedDate: { type: 'date', label: '签订日期', editable: true },
            remark: { type: 'string', label: '备注', editable: true },
        },
        examples: [
            '新建合同 智慧公厕系统软件开发合同，金额6000，项目智慧公厕',
            '登记一份合同，商场3D智慧导航一期，32000块，项目3D导航一期',
            '签了个合同，进销存ERP开发，金额45000',
        ],
        permission: 'contracts:create',
        amountField: 'contractAmount',
        landing: 'archive',
        group: 'doc',
        aliases: ['新建合同', '登记合同', '签合同', '合同登记', '合同建档', '录合同'],
    };
    constructor(contracts, projectRepo) {
        this.contracts = contracts;
        this.projectRepo = projectRepo;
    }
    /** 项目名 → 项目档案（先精确后模糊；找不到不阻断，仅提示后补挂） */
    async matchProject(name) {
        if (!name)
            return undefined;
        const exact = await this.projectRepo.find({ where: { name } });
        if (exact.length)
            return { id: exact[0].id, name: exact[0].name, fuzzy: false };
        const fuzzy = await this.projectRepo.find({ where: { name: `%${name}%` } });
        if (fuzzy.length === 1)
            return { id: fuzzy[0].id, name: fuzzy[0].name, fuzzy: true };
        if (fuzzy.length > 1) {
            return { id: fuzzy[0].id, name: fuzzy[0].name, fuzzy: true, ambiguous: fuzzy.length };
        }
        return undefined;
    }
    async preview(args) {
        const missing = [];
        const warnings = [];
        const name = text(args.name);
        if (!name)
            missing.push({ field: 'name', label: '合同名称' });
        const amount = args.contractAmount !== undefined ? round2(args.contractAmount) : 0;
        if (!amount)
            warnings.push('没提合同金额，将按 0 建档，之后可在合同管理页补');
        let projectLabel = '';
        if (text(args.projectName)) {
            const hit = await this.matchProject(text(args.projectName));
            if (hit) {
                projectLabel = hit.name;
                if (hit.fuzzy)
                    warnings.push(`项目按「${hit.name}」处理`);
                if (hit.ambiguous && hit.ambiguous > 1) {
                    warnings.push(`匹配到 ${hit.ambiguous} 个含「${text(args.projectName)}」的项目，默认取第一个，请核对`);
                }
            }
            else {
                warnings.push(`项目「${text(args.projectName)}」不在项目档案里，可先建档，或在合同管理页手动补挂`);
            }
        }
        else {
            warnings.push('未关联项目；合同关联项目后才能在台账里归集预收/应收/收入');
        }
        if (name) {
            const sameName = await this.contracts.list({ keyword: name, pageSize: 5 });
            const rows = sameName.list ?? sameName.items ?? [];
            if (rows.some((r) => r.name === name)) {
                warnings.push(`已存在同名合同「${name}」，请确认不是重复登记`);
            }
        }
        const nextCode = await this.contracts.getNextCode();
        return {
            title: `新建合同 · ${name || '待补名称'}`,
            summary: `${nextCode}${projectLabel ? ` / ${projectLabel}` : ''}${amount ? ` / ${money(amount)} 元` : ''}`,
            fields: [
                field('name', '合同名称', name, true),
                field('code', '编码（自动）', nextCode, false),
                field('contractNo', '合同编号', text(args.contractNo), true),
                field('contractAmount', '合同金额（元）', amount ? money(amount) : '', true, { kind: 'amount' }),
                field('projectName', '关联项目', projectLabel, true, { kind: 'project', placeholder: '选项目后台账才能归集' }),
                field('signedDate', '签订日期', text(args.signedDate), true, { kind: 'date' }),
                field('remark', '备注', text(args.remark), true),
            ],
            lines: [],
            missing,
            warnings: [
                ...warnings,
                '合同原件请在建档后到「基础资料 → 合同管理」上传（语音通道不支持传文件）',
            ],
            items: [],
        };
    }
    async commit(args, ctx) {
        const name = text(args.name);
        if (!name)
            throw new common_1.BadRequestException('还缺：合同名称');
        let projectId;
        if (text(args.projectName)) {
            const hit = await this.matchProject(text(args.projectName));
            if (!hit)
                throw new common_1.BadRequestException(`项目「${text(args.projectName)}」不存在，请先在项目管理里建档`);
            projectId = hit.id;
        }
        const dto = {
            name,
            contractNo: text(args.contractNo) || undefined,
            contractAmount: args.contractAmount !== undefined ? round2(args.contractAmount) : 0,
            projectId,
            signedDate: text(args.signedDate) || undefined,
            remark: text(args.remark) || undefined,
        };
        const saved = await this.contracts.create(dto, null, ctx.operator);
        return {
            contractId: saved.id,
            code: saved.code,
            name: saved.name,
            route: '/contracts',
            routeText: '查看合同管理',
            message: `已建档：${saved.name}（${saved.code}），合同原件可到合同管理页上传`,
        };
    }
};
exports.ContractCreateAction = ContractCreateAction;
exports.ContractCreateAction = ContractCreateAction = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, company_repo_decorator_1.InjectCompanyRepo)(project_entity_1.Project)),
    __metadata("design:paramtypes", [contracts_service_1.ContractsService, Function])
], ContractCreateAction);
