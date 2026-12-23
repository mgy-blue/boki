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
Object.defineProperty(exports, "__esModule", { value: true });
exports.VoiceModule = void 0;
const common_1 = require("@nestjs/common");
const voice_assistant_module_1 = require("./voice-assistant/voice-assistant.module");
const receipts_module_1 = require("./receipts/receipts.module");
const ai_voice_module_1 = require("./ai-ops/ai-voice.module");
/**
 * 语音助手插件根模块（统一 AI 入口）。
 *
 * - voice-assistant：语音/文字查询、ASR、导出 Excel（只读）
 * - receipts：多文件上传 → OCR 解析 → 归类 → 凭证草稿 → 人工确认
 * - ai-ops：一句话写操作（记账/借款/报销/工资/审凭证）的预演与确认
 *
 * 三块共用同一个前端弹窗，不再有独立「AI 智能记账」菜单与插槽接管协议。
 */
let VoiceModule = class VoiceModule {
};
exports.VoiceModule = VoiceModule;
exports.VoiceModule = VoiceModule = __decorate([
    (0, common_1.Module)({
        imports: [voice_assistant_module_1.VoiceAssistantModule, receipts_module_1.ReceiptsModule, ai_voice_module_1.AiVoiceModule],
    })
], VoiceModule);
