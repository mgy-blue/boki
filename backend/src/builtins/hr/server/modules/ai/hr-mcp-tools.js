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
Object.defineProperty(exports, "__esModule", { value: true });
exports.HrMcpTools = void 0;
const common_1 = require("@nestjs/common");
const mcp_tool_registry_1 = require("../../../../../modules/mcp/mcp-tool.registry");
const expense_claims_service_1 = require("../expense-claims/expense-claims.service");
const loans_service_1 = require("../loans/loans.service");
const MAX_ROWS = 100;
/**
 * 人事单据的只读 MCP 工具（W8）。
 *
 * 单据查询属于业务插件自己的知识：内核不认识借款单/报销单，
 * 由本插件把查询注册进内核的只读注册表（与 AI 动作注册表同一套方向）。
 */
let HrMcpTools = class HrMcpTools {
    registry;
    loans;
    claims;
    logger = new common_1.Logger('HrMcpTools');
    constructor(registry, loans, claims) {
        this.registry = registry;
        this.loans = loans;
        this.claims = claims;
    }
    onModuleInit() {
        this.registry.registerAll([this.loanSearch(), this.claimSearch()]);
        this.logger.log('已注册只读工具 hr.loan.search、hr.expense_claim.search');
    }
    loanSearch() {
        return {
            readOnly: true,
            name: 'hr.loan.search',
            title: '查询借款单',
            description: '按状态/员工/日期范围查询员工借款单（单号、员工、金额、已还、未还、状态）。只读，不会审核或放款。',
            permission: 'hr:loan',
            inputSchema: {
                type: 'object',
                properties: {
                    status: { type: 'string', enum: ['draft', 'approved', 'repaying', 'settled', 'rejected'] },
                    employeeId: { type: 'string', description: '员工 ID' },
                    startDate: { type: 'string', description: '起始日期 YYYY-MM-DD' },
                    endDate: { type: 'string', description: '结束日期 YYYY-MM-DD' },
                    page: { type: 'integer', minimum: 1 },
                    pageSize: { type: 'integer', minimum: 1, maximum: MAX_ROWS },
                },
                additionalProperties: false,
            },
            call: async (args) => {
                const page = await this.loans.findAll({
                    page: int(args.page, 1),
                    pageSize: Math.min(int(args.pageSize, 20), MAX_ROWS),
                    ...(str(args.status) ? { status: str(args.status) } : {}),
                    ...(str(args.employeeId) ? { employeeId: str(args.employeeId) } : {}),
                    ...(str(args.startDate) ? { startDate: str(args.startDate) } : {}),
                    ...(str(args.endDate) ? { endDate: str(args.endDate) } : {}),
                });
                return ok(`共 ${page.total} 张借款单，本页 ${page.list.length} 张`, {
                    total: page.total,
                    page: page.page,
                    pageSize: page.pageSize,
                    items: (page.list ?? []).map((l) => ({
                        id: l.id,
                        loanNo: l.loanNo,
                        employeeName: l.employeeName ?? l.employee?.name,
                        loanDate: l.loanDate,
                        amount: l.amount,
                        repaidAmount: l.repaidAmount,
                        balance: l.balance,
                        status: l.status,
                    })),
                });
            },
        };
    }
    claimSearch() {
        return {
            readOnly: true,
            name: 'hr.expense_claim.search',
            title: '查询报销单',
            description: '按状态/员工/日期范围查询费用报销单（单号、报销人、金额、状态）。只读，不会审批或付款。',
            permission: 'hr:expense-claim',
            inputSchema: {
                type: 'object',
                properties: {
                    status: { type: 'string', enum: ['draft', 'approved', 'paid', 'rejected'] },
                    employeeId: { type: 'string', description: '员工 ID' },
                    startDate: { type: 'string', description: '起始日期 YYYY-MM-DD' },
                    endDate: { type: 'string', description: '结束日期 YYYY-MM-DD' },
                    page: { type: 'integer', minimum: 1 },
                    pageSize: { type: 'integer', minimum: 1, maximum: MAX_ROWS },
                },
                additionalProperties: false,
            },
            call: async (args) => {
                const page = await this.claims.findAll({
                    page: int(args.page, 1),
                    pageSize: Math.min(int(args.pageSize, 20), MAX_ROWS),
                    ...(str(args.status) ? { status: str(args.status) } : {}),
                    ...(str(args.employeeId) ? { employeeId: str(args.employeeId) } : {}),
                    ...(str(args.startDate) ? { startDate: str(args.startDate) } : {}),
                    ...(str(args.endDate) ? { endDate: str(args.endDate) } : {}),
                });
                return ok(`共 ${page.total} 张报销单，本页 ${page.list.length} 张`, {
                    total: page.total,
                    page: page.page,
                    pageSize: page.pageSize,
                    items: (page.list ?? []).map((c) => ({
                        id: c.id,
                        claimNo: c.claimNo,
                        employeeName: c.employeeName ?? c.employee?.name,
                        claimDate: c.claimDate,
                        amount: c.amount,
                        status: c.status,
                    })),
                });
            },
        };
    }
};
exports.HrMcpTools = HrMcpTools;
exports.HrMcpTools = HrMcpTools = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [mcp_tool_registry_1.McpToolRegistry,
        loans_service_1.LoansService,
        expense_claims_service_1.ExpenseClaimsService])
], HrMcpTools);
function str(value) {
    return value === undefined || value === null ? '' : String(value).trim();
}
function int(value, fallback = 0) {
    const num = Number(str(value));
    return Number.isFinite(num) && num > 0 ? Math.trunc(num) : fallback;
}
function ok(summary, data) {
    return {
        content: [{ type: 'text', text: `${summary}\n${JSON.stringify(data)}` }],
        structuredContent: { summary, data },
    };
}
