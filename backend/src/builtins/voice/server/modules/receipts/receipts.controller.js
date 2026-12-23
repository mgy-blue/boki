/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReceiptsController = void 0;
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const multer_1 = require("multer");
const node_fs_1 = require("node:fs");
const path = __importStar(require("node:path"));
const receipts_service_1 = require("./receipts.service");
const workbench_service_1 = require("./workbench.service");
const operation_decorator_1 = require("../../../../../common/decorators/operation.decorator");
const skip_wrap_decorator_1 = require("../../../../../common/decorators/skip-wrap.decorator");
const permissions_decorator_1 = require("../../../../../common/decorators/permissions.decorator");
const enums_1 = require("../../../../../common/enums");
const attachment_cipher_1 = require("../../../../../vault/attachment-cipher");
const workbench_dto_1 = require("./dto/workbench.dto");
const ALLOWED_MIME = /^(image\/(jpeg|png|webp|bmp|tiff)|application\/pdf)$/;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_FILES = 20;
/**
 * 语音助手的「文件记账」接口。
 *
 * 路由挂在 /voice/records 下：统一入口只有语音助手一个，
 * 不再有独立的票据工作台页面，也没有文件夹分类（前端多文件选择即可）。
 *
 * 权限：
 * - voice:use   查看/查询（列表、详情、原图）
 * - voice:commit 生成草稿、确认入账、驳回、删除（写入一律草稿，人工确认才入账）
 */
let ReceiptsController = class ReceiptsController {
    service;
    workbench;
    constructor(service, workbench) {
        this.service = service;
        this.workbench = workbench;
    }
    operator(req) {
        return { id: req.user?.id ?? 'system', nickname: req.user?.nickname ?? '系统' };
    }
    // ==================== 上传与列表 ====================
    upload(files, note, req) {
        if (!files || files.length === 0)
            throw new common_1.BadRequestException('请选择要上传的图片或 PDF 文件');
        for (const file of files) {
            if (!ALLOWED_MIME.test(file.mimetype)) {
                throw new common_1.BadRequestException(`不支持的文件类型: ${file.originalname}（${file.mimetype}）`);
            }
        }
        return this.service.processUpload(files, req.user ?? null, note);
    }
    list(receiptType, startDate, endDate, keyword, page, pageSize) {
        if (receiptType && !Object.values(enums_1.ReceiptType).includes(receiptType)) {
            throw new common_1.BadRequestException(`未知票据类型: ${receiptType}`);
        }
        return this.service.list({ receiptType, startDate, endDate, keyword, page, pageSize });
    }
    pending(page, pageSize) {
        return this.workbench.pendingList({ page, pageSize });
    }
    confirmBatch(dto, req) {
        return this.workbench.confirmBatch(dto.ids, this.operator(req));
    }
    // ==================== 文件与详情 ====================
    file(id, res) {
        void this.getReceiptFile(id, res);
    }
    async detail(id) {
        const receipt = await this.service.findOne(id);
        if (!receipt)
            throw new common_1.NotFoundException('票据不存在');
        return receipt;
    }
    update(id, dto) {
        return this.service.update(id, dto);
    }
    // ==================== 草稿与确认 ====================
    generateDraft(id, body, req) {
        return this.workbench.generateDraft(id, this.operator(req), body?.word);
    }
    updateDraft(id, dto, req) {
        return this.workbench.updateDraft(id, dto, this.operator(req));
    }
    confirm(id, req) {
        return this.workbench.confirm(id, this.operator(req));
    }
    reject(id, dto) {
        return this.workbench.reject(id, dto);
    }
    async remove(id) {
        await this.service.remove(id);
        return { success: true };
    }
    // ==================== 内部 ====================
    async getReceiptFile(id, res) {
        const receipt = await this.service.findOne(id);
        if (!receipt)
            throw new common_1.NotFoundException('票据不存在');
        const abs = path.join((0, receipts_service_1.resolveUploadDir)(), '..', String(receipt.storagePath ?? ''));
        if (!(0, node_fs_1.existsSync)(abs))
            throw new common_1.NotFoundException('文件不存在');
        res.setHeader('Content-Type', String(receipt.mimeType ?? 'application/octet-stream'));
        res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(String(receipt.fileName ?? 'file'))}"`);
        (0, attachment_cipher_1.createAttachmentReadStream)(abs).pipe(res);
    }
};
exports.ReceiptsController = ReceiptsController;
__decorate([
    (0, common_1.Post)('upload'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FilesInterceptor)('files', MAX_FILES, {
        storage: (0, multer_1.memoryStorage)(),
        // 中文文件名按 UTF-8 解码，避免默认 latin1 导致乱码
        defParamCharset: 'utf8',
        limits: { fileSize: MAX_FILE_BYTES, files: MAX_FILES },
    })),
    (0, operation_decorator_1.Operation)('上传并识别文件（语音助手记账）'),
    __param(0, (0, common_1.UploadedFiles)()),
    __param(1, (0, common_1.Body)('note')),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Array, String, Object]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "upload", null);
__decorate([
    (0, common_1.Get)(),
    (0, permissions_decorator_1.RequirePermissions)('voice:use'),
    (0, operation_decorator_1.Operation)('查询已上传文件记录'),
    __param(0, (0, common_1.Query)('receiptType')),
    __param(1, (0, common_1.Query)('startDate')),
    __param(2, (0, common_1.Query)('endDate')),
    __param(3, (0, common_1.Query)('keyword')),
    __param(4, (0, common_1.Query)('page')),
    __param(5, (0, common_1.Query)('pageSize')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String, Number, Number]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('pending'),
    (0, permissions_decorator_1.RequirePermissions)('voice:use'),
    (0, operation_decorator_1.Operation)('查询待确认票据'),
    __param(0, (0, common_1.Query)('page')),
    __param(1, (0, common_1.Query)('pageSize')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "pending", null);
__decorate([
    (0, common_1.Post)('confirm-batch'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('批量确认入账'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [workbench_dto_1.ConfirmBatchDto, Object]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "confirmBatch", null);
__decorate([
    (0, common_1.Get)(':id/file'),
    (0, skip_wrap_decorator_1.SkipWrap)(),
    (0, permissions_decorator_1.RequirePermissions)('voice:use'),
    (0, operation_decorator_1.Operation)('查看原始文件'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "file", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, permissions_decorator_1.RequirePermissions)('voice:use'),
    (0, operation_decorator_1.Operation)('查询记录详情'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ReceiptsController.prototype, "detail", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('修正识别结果（文件类型/进销项方向）'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, workbench_dto_1.UpdateReceiptDto]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "update", null);
__decorate([
    (0, common_1.Post)(':id/draft'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('生成凭证草稿'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object, Object]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "generateDraft", null);
__decorate([
    (0, common_1.Put)(':id/draft'),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('修改凭证草稿'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, workbench_dto_1.UpdateDraftDto, Object]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "updateDraft", null);
__decorate([
    (0, common_1.Post)(':id/confirm'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('确认入账'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "confirm", null);
__decorate([
    (0, common_1.Post)(':id/reject'),
    (0, common_1.HttpCode)(common_1.HttpStatus.OK),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('驳回记录'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, workbench_dto_1.RejectReceiptDto]),
    __metadata("design:returntype", void 0)
], ReceiptsController.prototype, "reject", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, permissions_decorator_1.RequirePermissions)('voice:commit'),
    (0, operation_decorator_1.Operation)('删除记录'),
    __param(0, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], ReceiptsController.prototype, "remove", null);
exports.ReceiptsController = ReceiptsController = __decorate([
    (0, common_1.Controller)('voice/records'),
    __metadata("design:paramtypes", [receipts_service_1.ReceiptsService,
        workbench_service_1.ReceiptWorkbenchService])
], ReceiptsController);
