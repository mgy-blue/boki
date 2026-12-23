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
Object.defineProperty(exports, "__esModule", { value: true });
exports.AiVoiceAudit = void 0;
const typeorm_1 = require("typeorm");
const base_entity_1 = require("../../../../../../../entities/base.entity");
/**
 * AI 指令审计（唯一新增表）。
 *
 * 只做留痕，不承载业务：凭证/工资单/员工仍落在各自业务表与状态机里。
 * 方案 §8 要求记录：原话、动作、参数、预览 hash、执行结果、操作人、时间。
 */
let AiVoiceAudit = class AiVoiceAudit extends base_entity_1.BaseEntity {
    companyId;
    userId;
    userName;
    /** 入口来源：voice 语音 / text 文字 */
    source;
    /** 用户原话（按数据处理，不拼进 system prompt） */
    transcript;
    action;
    argsJson;
    previewHash;
    /** planned / committed / cancelled / failed */
    status;
    resultJson;
    message;
    token;
};
exports.AiVoiceAudit = AiVoiceAudit;
__decorate([
    (0, typeorm_1.Index)('idx_ai_voice_audit_company'),
    (0, typeorm_1.Column)({ name: 'company_id', type: 'varchar', length: 36, default: '' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "companyId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_id', type: 'varchar', length: 36, default: '' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "userId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'user_name', type: 'varchar', length: 50, default: '' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "userName", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 10, default: 'text' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "source", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text', nullable: true }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "transcript", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 50, default: '' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "action", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'args_json', type: 'text', nullable: true }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "argsJson", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'preview_hash', type: 'varchar', length: 64, default: '' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "previewHash", void 0);
__decorate([
    (0, typeorm_1.Index)('idx_ai_voice_audit_status'),
    (0, typeorm_1.Column)({ type: 'varchar', length: 20, default: 'planned' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'result_json', type: 'text', nullable: true }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "resultJson", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 500, nullable: true }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "message", void 0);
__decorate([
    (0, typeorm_1.Index)('idx_ai_voice_audit_token'),
    (0, typeorm_1.Column)({ type: 'varchar', length: 64, default: '' }),
    __metadata("design:type", String)
], AiVoiceAudit.prototype, "token", void 0);
exports.AiVoiceAudit = AiVoiceAudit = __decorate([
    (0, typeorm_1.Entity)('fin_ai_voice_audit')
], AiVoiceAudit);
