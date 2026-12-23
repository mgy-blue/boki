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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ContractsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const contract_entity_1 = require("./contract.entity");
const project_entity_1 = require("../../../../../entities/project.entity");
const voucher_entry_entity_1 = require("../../../../../entities/voucher-entry.entity");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
const contracts_controller_1 = require("./contracts.controller");
const contracts_service_1 = require("./contracts.service");
const contract_action_1 = require("./contract.action");
const contracts_ai_actions_1 = require("./contracts-ai.actions");
let ContractsModule = class ContractsModule {
};
exports.ContractsModule = ContractsModule;
exports.ContractsModule = ContractsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([contract_entity_1.Contract, project_entity_1.Project, voucher_entry_entity_1.VoucherEntry])],
        controllers: [contracts_controller_1.ContractsController],
        providers: [
            contracts_service_1.ContractsService,
            contract_action_1.ContractCreateAction,
            contracts_ai_actions_1.ContractsAiActions,
            ...(0, company_repo_decorator_1.companyRepoProviders)(contract_entity_1.Contract, project_entity_1.Project, voucher_entry_entity_1.VoucherEntry),
        ],
        exports: [contracts_service_1.ContractsService],
    })
], ContractsModule);
