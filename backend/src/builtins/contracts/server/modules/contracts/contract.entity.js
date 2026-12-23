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
exports.Contract = void 0;
const typeorm_1 = require("typeorm");
const base_entity_1 = require("../../../../../entities/base.entity");
const decimal_transformer_1 = require("../../../../../common/transformers/decimal.transformer");
/**
 * 合同档案（合同本体）。
 *
 * 合同关联项目（project_id），项目通过凭证分录的 project_id 关联账目，
 * 形成 合同 → 项目 → 凭证 的追溯链路。
 * 合同原件落盘 data/uploads/contracts/（按需 AES-GCM 加密，与票据附件同机制）。
 */
let Contract = class Contract extends base_entity_1.BaseEntity {
    companyId;
    code;
    name;
    contractNo;
    contractAmount;
    projectId;
    signedDate;
    startDate;
    endDate;
    fileName;
    storagePath;
    fileSize;
    mimeType;
    remark;
    status;
    createdByName;
};
exports.Contract = Contract;
__decorate([
    (0, typeorm_1.Index)('idx_contract_company'),
    (0, typeorm_1.Column)({ name: 'company_id', type: 'varchar', length: 36, default: '' }),
    __metadata("design:type", String)
], Contract.prototype, "companyId", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 30, comment: '编码（HT0001 起自动生成）' }),
    __metadata("design:type", String)
], Contract.prototype, "code", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 200, comment: '合同名称' }),
    __metadata("design:type", String)
], Contract.prototype, "name", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'contract_no', length: 50, nullable: true, comment: '合同编号（甲乙方编号）' }),
    __metadata("design:type", String)
], Contract.prototype, "contractNo", void 0);
__decorate([
    (0, typeorm_1.Column)({
        name: 'contract_amount',
        type: 'decimal',
        precision: 18,
        scale: 2,
        default: 0,
        transformer: decimal_transformer_1.decimalTransformer,
        comment: '合同金额（含税）',
    }),
    __metadata("design:type", Number)
], Contract.prototype, "contractAmount", void 0);
__decorate([
    (0, typeorm_1.Index)('idx_contract_project'),
    (0, typeorm_1.Column)({ name: 'project_id', type: 'varchar', length: 36, nullable: true, comment: '关联项目ID' }),
    __metadata("design:type", String)
], Contract.prototype, "projectId", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'signed_date', type: 'date', nullable: true, comment: '签订日期' }),
    __metadata("design:type", String)
], Contract.prototype, "signedDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'start_date', type: 'date', nullable: true, comment: '约定开始日期' }),
    __metadata("design:type", String)
], Contract.prototype, "startDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'end_date', type: 'date', nullable: true, comment: '约定结束日期' }),
    __metadata("design:type", String)
], Contract.prototype, "endDate", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'file_name', length: 200, nullable: true, comment: '原件文件名' }),
    __metadata("design:type", String)
], Contract.prototype, "fileName", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'storage_path', length: 300, nullable: true, comment: '落盘相对路径（uploads/contracts/…）' }),
    __metadata("design:type", String)
], Contract.prototype, "storagePath", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'file_size', type: 'int', default: 0, comment: '文件字节数' }),
    __metadata("design:type", Number)
], Contract.prototype, "fileSize", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'mime_type', length: 100, nullable: true, comment: 'MIME 类型' }),
    __metadata("design:type", String)
], Contract.prototype, "mimeType", void 0);
__decorate([
    (0, typeorm_1.Column)({ length: 500, nullable: true, comment: '备注（分期条款等）' }),
    __metadata("design:type", String)
], Contract.prototype, "remark", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 1, comment: '1 在履约 / 0 已归档停用' }),
    __metadata("design:type", Number)
], Contract.prototype, "status", void 0);
__decorate([
    (0, typeorm_1.Column)({ name: 'created_by_name', length: 50, nullable: true, comment: '录入人' }),
    __metadata("design:type", String)
], Contract.prototype, "createdByName", void 0);
exports.Contract = Contract = __decorate([
    (0, typeorm_1.Entity)('fin_contract'),
    (0, typeorm_1.Index)('uk_contract_code', ['companyId', 'code'], { unique: true })
], Contract);
