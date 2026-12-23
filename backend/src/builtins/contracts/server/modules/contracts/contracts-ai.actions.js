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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContractsAiActions = void 0;
const common_1 = require("@nestjs/common");
const ai_action_registry_1 = require("../../../../../modules/ai-bridge/ai-action.registry");
const contract_action_1 = require("./contract.action");
/**
 * 合同插件的 AI 动作注册：把「新建合同」交给内核动作注册表，
 * 语音/文本通道即可召回执行（员工建档、工资发放同一模式）。
 */
let ContractsAiActions = class ContractsAiActions {
    registry;
    contractCreate;
    logger = new common_1.Logger('ContractsAiActions');
    constructor(registry, contractCreate) {
        this.registry = registry;
        this.contractCreate = contractCreate;
    }
    onModuleInit() {
        const adapters = [this.contractCreate];
        this.registry.registerAll(adapters);
        this.logger.log(`已向内核注册 ${adapters.length} 个合同 AI 动作`);
    }
};
exports.ContractsAiActions = ContractsAiActions;
exports.ContractsAiActions = ContractsAiActions = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [ai_action_registry_1.AiActionRegistry,
        contract_action_1.ContractCreateAction])
], ContractsAiActions);
