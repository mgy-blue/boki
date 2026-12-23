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
exports.VoiceAiActions = void 0;
const common_1 = require("@nestjs/common");
const ai_action_registry_1 = require("../../../../../modules/ai-bridge/ai-action.registry");
const voucher_action_1 = require("./actions/voucher.action");
const employee_action_1 = require("./actions/employee.action");
const payroll_action_1 = require("./actions/payroll.action");
/**
 * 语音通道的动作注册（W2：注册表动态化）。
 *
 * 改造前：`ActionRegistry` 的构造器写死 5 个具体类，新增动作必须改插件源码。
 * 改造后：本插件在 `onModuleInit` 里把自己的适配器交给内核注册表，
 * 其它插件（hr / ar-ap / income-expense）用同样三行代码注册自己的动作，
 * 彼此不需要 import。
 */
let VoiceAiActions = class VoiceAiActions {
    registry;
    voucherCreate;
    voucherModify;
    voucherApprove;
    employeeCreate;
    payrollRun;
    logger = new common_1.Logger('VoiceAiActions');
    constructor(registry, voucherCreate, voucherModify, voucherApprove, employeeCreate, payrollRun) {
        this.registry = registry;
        this.voucherCreate = voucherCreate;
        this.voucherModify = voucherModify;
        this.voucherApprove = voucherApprove;
        this.employeeCreate = employeeCreate;
        this.payrollRun = payrollRun;
    }
    onModuleInit() {
        const adapters = [
            this.voucherCreate,
            this.voucherModify,
            this.voucherApprove,
            this.employeeCreate,
            this.payrollRun,
        ];
        this.registry.registerAll(adapters);
        this.logger.log(`已向内核注册 ${adapters.length} 个 AI 动作`);
    }
};
exports.VoiceAiActions = VoiceAiActions;
exports.VoiceAiActions = VoiceAiActions = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [ai_action_registry_1.AiActionRegistry,
        voucher_action_1.VoucherCreateAction,
        voucher_action_1.VoucherModifyAction,
        voucher_action_1.VoucherApproveAction,
        employee_action_1.EmployeeCreateAction,
        payroll_action_1.PayrollRunAction])
], VoiceAiActions);
