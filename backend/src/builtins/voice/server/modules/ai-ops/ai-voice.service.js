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
exports.AiVoiceService = void 0;
const common_1 = require("@nestjs/common");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const voucher_entity_1 = require("../../../../../entities/voucher.entity");
const enums_1 = require("../../../../../common/enums");
const ai_action_registry_1 = require("../../../../../modules/ai-bridge/ai-action.registry");
const compiler_service_1 = require("./bridge/compiler.service");
const gateway_service_1 = require("./bridge/gateway.service");
const audit_service_1 = require("../../../../../modules/ai-bridge/audit.service");
/**
 * 插件门面：给 Controller 一个薄壳，内部全部委托给 bridge 层。
 *
 * 这样「协议内核」与「插件装配」解耦，将来把 bridge 抽成独立包/服务时
 * （方案 §9），只换这里的装配即可。
 */
let AiVoiceService = class AiVoiceService {
    gateway;
    compiler;
    registry;
    audit;
    voucherRepo;
    constructor(gateway, compiler, registry, audit, voucherRepo) {
        this.gateway = gateway;
        this.compiler = compiler;
        this.registry = registry;
        this.audit = audit;
        this.voucherRepo = voucherRepo;
    }
    capabilities() {
        return this.registry.manifests();
    }
    aiReady() {
        return this.compiler.ready();
    }
    plan(input, user) {
        return this.gateway.plan(input, user);
    }
    commit(input, user) {
        return this.gateway.commit(input, user);
    }
    /** 改字段后重新预演（只读）：卡片上的分录/缺项要跟着变 */
    refresh(input, user) {
        return this.gateway.refresh(input, user);
    }
    cancel(token, user) {
        return this.gateway.cancel(token, user);
    }
    records(limit) {
        return this.audit.recent(limit);
    }
    /** 待人工审核的草稿凭证（只读，供记账台展示与审核动作挑选） */
    async pendingVouchers(limit) {
        const take = Math.min(Math.max(limit, 1), 50);
        const [rows, total] = await this.voucherRepo.findAndCount({
            where: { status: enums_1.VoucherStatus.DRAFT },
            order: { period: 'DESC', voucherNo: 'ASC' },
            take,
        });
        return {
            total,
            items: rows.map((voucher) => ({
                id: voucher.id,
                no: `${voucher.word}-${String(voucher.voucherNo).padStart(4, '0')}`,
                date: String(voucher.voucherDate),
                amount: Number(voucher.debitTotal ?? 0),
                remark: voucher.remark ?? '',
            })),
        };
    }
};
exports.AiVoiceService = AiVoiceService;
exports.AiVoiceService = AiVoiceService = __decorate([
    (0, common_1.Injectable)(),
    __param(4, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entity_1.Voucher)),
    __metadata("design:paramtypes", [gateway_service_1.GatewayService,
        compiler_service_1.CompilerService,
        ai_action_registry_1.AiActionRegistry,
        audit_service_1.AiAuditService, Function])
], AiVoiceService);
