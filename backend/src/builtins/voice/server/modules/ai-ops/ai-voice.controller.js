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
exports.AiVoiceController = void 0;
const common_1 = require("@nestjs/common");
const company_context_1 = require("../../../../../common/company/company-context");
const permissions_decorator_1 = require("../../../../../common/decorators/permissions.decorator");
const operation_decorator_1 = require("../../../../../common/decorators/operation.decorator");
const request_util_1 = require("../../../../../common/utils/request.util");
const enums_1 = require("../../../../../common/enums");
const ai_service_1 = require("../../../../ai/server/modules/ai/ai.service");
const ai_voice_service_1 = require("./ai-voice.service");
/**
 * 语音助手的「一句话办事」接口（原 AI 智能记账的语音通道）。
 *
 * 读写严格分开：plan 只读，commit 是唯一写库入口且必须带 token + confirmed。
 * 录音与转写由同插件的 voice-assistant 模块提供，指令入口与查询入口
 * 共用同一个语音弹窗，不再需要跨插件插槽/版本兼容判断。
 */
let AiVoiceController = class AiVoiceController {
    service;
    ai;
    constructor(service, ai) {
        this.service = service;
        this.ai = ai;
    }
    async status() {
        const aiConfig = await this.ai.getConfig();
        return {
            ready: await this.service.aiReady(),
            ai: {
                ready: Boolean(aiConfig.enabled && aiConfig.baseURL && aiConfig.model),
                provider: aiConfig.provider,
                model: aiConfig.model,
            },
            actions: this.service.capabilities().length,
        };
    }
    capabilities() {
        return { actions: this.service.capabilities() };
    }
    plan(body, req) {
        const text = String(body?.text ?? '');
        if (!text.trim())
            throw new common_1.BadRequestException('请说一句话，或直接输入指令');
        return this.service.plan({ text, source: body?.source, today: body?.today }, (0, request_util_1.getCurrentUser)(req));
    }
    preview(body, req) {
        return this.service.refresh({ token: String(body?.token ?? ''), patch: body?.patch }, (0, request_util_1.getCurrentUser)(req));
    }
    commit(body, req) {
        return this.service.commit({ token: String(body?.token ?? ''), patch: body?.patch, confirmed: body?.confirmed === true }, (0, request_util_1.getCurrentUser)(req));
    }
    cancel(body, req) {
        return this.service.cancel(String(body?.token ?? ''), (0, request_util_1.getCurrentUser)(req));
    }
    records(limit) {
        return this.service.records(Number(limit) || 30);
    }
    /** 记账台右侧：待人工审核的草稿凭证（审核动作的候选来源） */
    pending(limit) {
        return this.service.pendingVouchers(Number(limit) || 20);
    }
    /** 供前端展示当前账套信息（调试/占位用，避免前端猜上下文） */
    context() {
        return { companyId: (0, company_context_1.requireCompanyId)(), voucherDraftStatus: enums_1.VoucherStatus.DRAFT };
    }
};
exports.AiVoiceController = AiVoiceController;
__decorate([
    (0, common_1.Get)('status'),
    (0, operation_decorator_1.Operation)('查询 AI 指令状态'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], AiVoiceController.prototype, "status", null);
__decorate([
    (0, common_1.Get)('capabilities'),
    (0, operation_decorator_1.Operation)('查询 AI 指令动作清单'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Post)('plan'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, operation_decorator_1.Operation)('AI 指令预演（只读，不写库）'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "plan", null);
__decorate([
    (0, common_1.Post)('preview'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, operation_decorator_1.Operation)('AI 指令重新预演（只读，不改令牌）'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "preview", null);
__decorate([
    (0, common_1.Post)('commit'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('AI 指令确认执行（人工确认后入账）'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "commit", null);
__decorate([
    (0, common_1.Post)('cancel'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('取消 AI 指令'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "cancel", null);
__decorate([
    (0, common_1.Get)('records'),
    (0, operation_decorator_1.Operation)('查询 AI 指令历史'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "records", null);
__decorate([
    (0, common_1.Get)('pending'),
    (0, permissions_decorator_1.RequirePermissions)('voucher:list'),
    (0, operation_decorator_1.Operation)('查询待审核草稿凭证'),
    __param(0, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "pending", null);
__decorate([
    (0, common_1.Get)('context'),
    (0, operation_decorator_1.Operation)('查询 AI 指令执行上下文'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AiVoiceController.prototype, "context", null);
exports.AiVoiceController = AiVoiceController = __decorate([
    (0, common_1.Controller)('voice/actions'),
    (0, permissions_decorator_1.RequirePermissions)('voice:use'),
    __metadata("design:paramtypes", [ai_voice_service_1.AiVoiceService,
        ai_service_1.AiService])
], AiVoiceController);
