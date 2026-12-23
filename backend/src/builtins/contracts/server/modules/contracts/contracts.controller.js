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
exports.ContractsController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const contracts_service_1 = require("./contracts.service");
const contract_dto_1 = require("./dto/contract.dto");
const permissions_decorator_1 = require("../../../../../common/decorators/permissions.decorator");
const operation_decorator_1 = require("../../../../../common/decorators/operation.decorator");
let ContractsController = class ContractsController {
    service;
    constructor(service) {
        this.service = service;
    }
    operator(req) {
        return { id: req.user?.id ?? 'system', nickname: req.user?.nickname ?? '系统' };
    }
    list(projectId, keyword, page, pageSize) {
        return this.service.list({ projectId, keyword, page, pageSize });
    }
    nextCode() {
        return this.service.getNextCode();
    }
    /** 新增合同（multipart：file 原件可选 + payload 字段 JSON） */
    create(payload, file, req) {
        const dto = this.parsePayload(payload);
        return this.service.create(dto, file, this.operator(req));
    }
    detail(id) {
        return this.service.detail(id);
    }
    update(id, dto) {
        return this.service.update(id, dto);
    }
    /** 替换合同原件 */
    replaceFile(id, file) {
        if (!file)
            throw new common_1.BadRequestException('请选择合同文件');
        return this.service.replaceFile(id, file);
    }
    /** 下载/预览合同原件 */
    async download(id, res) {
        const { entity, stream } = await this.service.openStream(id);
        res.setHeader('Content-Type', String(entity.mimeType ?? 'application/octet-stream'));
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(String(entity.fileName ?? 'contract'))}"`);
        stream.pipe(res);
    }
    remove(id) {
        return this.service.remove(id);
    }
    parsePayload(payload) {
        if (!payload)
            throw new common_1.BadRequestException('缺少合同信息');
        try {
            const parsed = JSON.parse(payload);
            return parsed;
        }
        catch {
            throw new common_1.BadRequestException('合同信息格式不正确');
        }
    }
};
exports.ContractsController = ContractsController;
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.RequirePermissions)('contracts'),
    (0, operation_decorator_1.Operation)('查询合同列表'),
    __param(0, (0, common_1.Query)('projectId')),
    __param(1, (0, common_1.Query)('keyword')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Query)('pageSize')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Number, Number]),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('next-code'),
    (0, permissions_decorator_1.RequirePermissions)('contracts'),
    (0, operation_decorator_1.Operation)('预览下一个合同编码'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "nextCode", null);
__decorate([
    (0, common_1.Post)(),
    (0, common_1.HttpCode)(common_1.HttpStatus.CREATED),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        defParamCharset: 'utf8',
        limits: { fileSize: contracts_service_1.CONTRACT_FILE_LIMIT },
    })),
    (0, permissions_decorator_1.RequirePermissions)('contracts:create'),
    (0, operation_decorator_1.Operation)('新增合同'),
    __param(0, (0, common_1.Body)('payload')),
    __param(1, (0, common_1.UploadedFile)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, permissions_decorator_1.RequirePermissions)('contracts'),
    (0, operation_decorator_1.Operation)('查询合同详情'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "detail", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, permissions_decorator_1.RequirePermissions)('contracts:update'),
    (0, operation_decorator_1.Operation)('编辑合同'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, contract_dto_1.SaveContractDto]),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/file'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', {
        storage: (0, multer_1.memoryStorage)(),
        defParamCharset: 'utf8',
        limits: { fileSize: contracts_service_1.CONTRACT_FILE_LIMIT },
    })),
    (0, permissions_decorator_1.RequirePermissions)('contracts:update'),
    (0, operation_decorator_1.Operation)('替换合同原件'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "replaceFile", null);
__decorate([
    (0, common_1.Get)(':id/download'),
    (0, permissions_decorator_1.RequirePermissions)('contracts'),
    (0, operation_decorator_1.Operation)('下载合同原件'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], ContractsController.prototype, "download", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('contracts:delete'),
    (0, operation_decorator_1.Operation)('删除合同'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ContractsController.prototype, "remove", null);
exports.ContractsController = ContractsController = __decorate([
    (0, common_1.Controller)('contracts'),
    __metadata("design:paramtypes", [contracts_service_1.ContractsService])
], ContractsController);
