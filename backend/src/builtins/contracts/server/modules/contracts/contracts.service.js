/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI contracts 1.1.6 implementation for built-in use.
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
exports.ContractsService = exports.CONTRACT_FILE_LIMIT = void 0;
exports.resolveUploadDir = resolveUploadDir;
const common_1 = require("@nestjs/common");
const node_fs_1 = require("node:fs");
const fs = __importStar(require("node:fs"));
const path = __importStar(require("node:path"));
const node_crypto_1 = require("node:crypto");
const typeorm_1 = require("typeorm");
const contract_entity_1 = require("./contract.entity");
const project_entity_1 = require("../../../../../entities/project.entity");
const voucher_entry_entity_1 = require("../../../../../entities/voucher-entry.entity");
const code_util_1 = require("../../../../../common/utils/code.util");
const attachment_cipher_1 = require("../../../../../vault/attachment-cipher");
const company_repository_1 = require("../../../../../common/company/company.repository");
const company_repo_decorator_1 = require("../../../../../common/company/company-repo.decorator");
exports.CONTRACT_FILE_LIMIT = 20 * 1024 * 1024;
const ALLOWED_EXT = /\.(pdf|doc|docx|png|jpe?g|webp|zip)$/i;
/** 上传根目录（相对 backend，与数据库同层；与票据附件共用 UPLOAD_DIR 约定） */
function resolveUploadDir() {
    const raw = process.env.UPLOAD_DIR || './data/uploads';
    return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}
const toNumber = (v) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
};
let ContractsService = class ContractsService {
    repo;
    projectRepo;
    entryRepo;
    constructor(repo, projectRepo, entryRepo) {
        this.repo = repo;
        this.projectRepo = projectRepo;
        this.entryRepo = entryRepo;
    }
    async list(query) {
        const page = Math.max(1, query.page ?? 1);
        const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
        const qb = this.repo.createQueryBuilder('c');
        if (query.projectId)
            qb.andWhere('c.project_id = :projectId', { projectId: query.projectId });
        if (query.keyword) {
            qb.andWhere('(c.code LIKE :kw OR c.name LIKE :kw OR c.contract_no LIKE :kw)', {
                kw: `%${query.keyword}%`,
            });
        }
        const [rows, total] = await qb
            .orderBy('c.code', 'ASC')
            .skip((page - 1) * pageSize)
            .take(pageSize)
            .getManyAndCount();
        const projectIds = [...new Set(rows.map((r) => r.projectId).filter(Boolean))];
        const projectMap = await this.projectMap(projectIds);
        const summaries = await this.projectSummaries(projectIds);
        return {
            list: rows.map((r) => this.toVo(r, projectMap.get(r.projectId ?? ''), summaries.get(r.projectId ?? ''))),
            total,
            page,
            pageSize,
        };
    }
    async findOne(id) {
        const entity = await this.repo.findOne({ where: { id } });
        if (!entity)
            throw new common_1.NotFoundException('合同不存在');
        return entity;
    }
    async detail(id) {
        const entity = await this.findOne(id);
        const projectIds = entity.projectId ? [entity.projectId] : [];
        const projectMap = await this.projectMap(projectIds);
        const summaries = await this.projectSummaries(projectIds);
        return this.toVo(entity, projectMap.get(entity.projectId ?? ''), summaries.get(entity.projectId ?? ''));
    }
    /** 预览下一个合同编码（HT0001 起） */
    async getNextCode() {
        return (0, code_util_1.nextCode)(this.repo, 'HT');
    }
    async create(dto, file, operator) {
        if (!dto.name?.trim())
            throw new common_1.BadRequestException('请填写合同名称');
        if (file)
            this.assertFile(file);
        const code = await (0, code_util_1.nextCode)(this.repo, 'HT');
        let storagePath = null;
        try {
            if (file)
                storagePath = await this.saveFile(file);
            const entity = this.repo.create({
                code,
                name: dto.name.trim(),
                contractNo: dto.contractNo?.trim() || null,
                contractAmount: dto.contractAmount ?? 0,
                projectId: dto.projectId || null,
                signedDate: dto.signedDate || null,
                startDate: dto.startDate || null,
                endDate: dto.endDate || null,
                fileName: file?.originalname ?? null,
                storagePath,
                fileSize: file?.size ?? 0,
                mimeType: file?.mimetype ?? null,
                remark: dto.remark?.trim() || null,
                status: dto.status ?? 1,
                createdByName: operator.nickname || null,
            });
            return await this.repo.save(entity);
        }
        catch (err) {
            if (storagePath)
                this.unlinkStorage(storagePath);
            throw err;
        }
    }
    async update(id, dto) {
        const entity = await this.findOne(id);
        if (dto.name !== undefined)
            entity.name = dto.name.trim();
        if (dto.contractNo !== undefined)
            entity.contractNo = dto.contractNo?.trim() || null;
        if (dto.contractAmount !== undefined)
            entity.contractAmount = dto.contractAmount ?? 0;
        if (dto.projectId !== undefined)
            entity.projectId = dto.projectId || null;
        if (dto.signedDate !== undefined)
            entity.signedDate = dto.signedDate || null;
        if (dto.startDate !== undefined)
            entity.startDate = dto.startDate || null;
        if (dto.endDate !== undefined)
            entity.endDate = dto.endDate || null;
        if (dto.remark !== undefined)
            entity.remark = dto.remark?.trim() || null;
        if (dto.status !== undefined)
            entity.status = dto.status;
        return this.repo.save(entity);
    }
    /** 替换合同原件（旧文件 best-effort 删除） */
    async replaceFile(id, file) {
        this.assertFile(file);
        const entity = await this.findOne(id);
        const old = entity.storagePath;
        entity.storagePath = await this.saveFile(file);
        entity.fileName = file.originalname;
        entity.fileSize = file.size;
        entity.mimeType = file.mimetype;
        const saved = await this.repo.save(entity);
        if (old && old !== saved.storagePath)
            this.unlinkStorage(old);
        return saved;
    }
    async remove(id) {
        const entity = await this.findOne(id);
        await this.repo.delete({ id });
        if (entity.storagePath)
            this.unlinkStorage(entity.storagePath);
        return { message: '删除成功' };
    }
    /** 下载合同原件（自动解密流） */
    async openStream(id) {
        const entity = await this.findOne(id);
        if (!entity.storagePath)
            throw new common_1.NotFoundException('该合同未上传原件');
        const abs = path.join(resolveUploadDir(), '..', entity.storagePath);
        if (!(0, node_fs_1.existsSync)(abs))
            throw new common_1.NotFoundException('合同文件不存在');
        return {
            entity,
            stream: (0, attachment_cipher_1.createAttachmentReadStream)(abs),
        };
    }
    // ==================== 内部 ====================
    assertFile(file) {
        if (!ALLOWED_EXT.test(file.originalname)) {
            throw new common_1.BadRequestException('合同原件仅支持 PDF / Word / 图片 / ZIP');
        }
        if (file.size > exports.CONTRACT_FILE_LIMIT) {
            throw new common_1.BadRequestException('合同文件不能超过 20MB');
        }
    }
    async saveFile(file) {
        const ext = path.extname(file.originalname) || '';
        const fileName = `${(0, node_crypto_1.randomUUID)()}${ext}`;
        const dir = path.join(resolveUploadDir(), 'contracts');
        const abs = path.join(dir, fileName);
        await (0, attachment_cipher_1.writeAttachment)(abs, file.buffer);
        return `uploads/contracts/${fileName}`;
    }
    unlinkStorage(storagePath) {
        const abs = path.join(resolveUploadDir(), '..', storagePath);
        fs.promises.unlink(abs).catch(() => undefined);
    }
    async projectMap(ids) {
        if (!ids.length)
            return new Map();
        const rows = await this.projectRepo.find({ where: { id: (0, typeorm_1.In)(ids) } });
        return new Map(rows.map((p) => [p.id, { id: p.id, code: p.code, name: p.name }]));
    }
    /** 项目维度的账目归集（与项目管理合同台账同口径：2203 预收 / 1122 应收 / 6001 收入，仅已记账凭证） */
    async projectSummaries(projectIds) {
        if (!projectIds.length)
            return new Map();
        const rows = await this.entryRepo
            .createQueryBuilder('e')
            .innerJoin('fin_voucher', 'v', 'v.id = e.voucher_id')
            .select('e.project_id', 'projectId')
            .addSelect('e.account_code', 'code')
            .addSelect(`CASE WHEN e.account_code IN ('2203','6001') OR e.account_code LIKE '2221%' THEN SUM(e.credit - e.debit) ELSE SUM(e.debit - e.credit) END`, 'bal')
            .where('e.project_id IN (:...ids)', { ids: projectIds })
            .andWhere("(e.account_code IN (:...codes) OR e.account_code LIKE '2221%')", {
            codes: ['2203', '1122', '6001'],
        })
            .andWhere('v.status = :st', { st: 'approved' })
            .groupBy('e.project_id')
            .addGroupBy('e.account_code')
            .getRawMany();
        const amounts = new Map();
        for (const r of rows) {
            const m = amounts.get(r.projectId) ?? new Map();
            // 2221 为明细科目（2221.01 等），统一归并到 2221 销项税
            const key = String(r.code).startsWith('2221') ? '2221' : r.code;
            m.set(key, toNumber((m.get(key) ?? 0) + toNumber(r.bal)));
            amounts.set(r.projectId, m);
        }
        const out = new Map();
        for (const [projectId, m] of amounts) {
            out.set(projectId, {
                advanceReceived: m.get('2203') ?? 0,
                receivable: m.get('1122') ?? 0,
                recognizedRevenue: m.get('6001') ?? 0,
                outputTax: m.get('2221') ?? 0,
            });
        }
        return out;
    }
    toVo(entity, project, summary) {
        return {
            id: entity.id,
            code: entity.code,
            name: entity.name,
            contractNo: entity.contractNo,
            contractAmount: entity.contractAmount,
            projectId: entity.projectId,
            projectCode: project?.code ?? null,
            projectName: project?.name ?? null,
            signedDate: entity.signedDate,
            startDate: entity.startDate,
            endDate: entity.endDate,
            fileName: entity.fileName,
            fileSize: entity.fileSize,
            hasFile: !!entity.storagePath,
            remark: entity.remark,
            status: entity.status,
            createdByName: entity.createdByName,
            createdAt: entity.createdAt,
            summary: summary ?? null,
        };
    }
};
exports.ContractsService = ContractsService;
exports.ContractsService = ContractsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, company_repo_decorator_1.InjectCompanyRepo)(contract_entity_1.Contract)),
    __param(1, (0, company_repo_decorator_1.InjectCompanyRepo)(project_entity_1.Project)),
    __param(2, (0, company_repo_decorator_1.InjectCompanyRepo)(voucher_entry_entity_1.VoucherEntry)),
    __metadata("design:paramtypes", [company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository,
        company_repository_1.CompanyScopedRepository])
], ContractsService);
