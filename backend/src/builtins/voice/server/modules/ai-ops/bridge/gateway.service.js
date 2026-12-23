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
exports.GatewayService = void 0;
const common_1 = require("@nestjs/common");
const company_context_1 = require("../../../../../../common/company/company-context");
const ai_action_registry_1 = require("../../../../../../modules/ai-bridge/ai-action.registry");
const doc_type_resolver_1 = require("../../../../../../modules/ai-bridge/doc-type.resolver");
const compiler_service_1 = require("./compiler.service");
const token_store_1 = require("../../../../../../modules/ai-bridge/token.store");
const audit_service_1 = require("../../../../../../modules/ai-bridge/audit.service");
const landing_1 = require("../../../../../../modules/ai-bridge/landing");
const action_util_1 = require("../actions/action.util");
/**
 * 指令网关（方案 §3 / §8）。
 *
 * 唯一允许写库的入口，负责：白名单、权限、补 ID、预演、一次性 token、
 * 幂等、审计。业务规则一律不在这里——在 actions/ 适配器。
 */
let GatewayService = class GatewayService {
    compiler;
    registry;
    docTypes;
    tokens;
    audit;
    logger = new common_1.Logger('AiVoiceGateway');
    constructor(compiler, registry, docTypes, tokens, audit) {
        this.compiler = compiler;
        this.registry = registry;
        this.docTypes = docTypes;
        this.tokens = tokens;
        this.audit = audit;
    }
    // ==================== plan（只读） ====================
    async plan(input, user) {
        const text = String(input.text ?? '').trim();
        if (!text)
            throw new common_1.BadRequestException('请说一句话，或直接输入指令');
        if (text.length > 300)
            throw new common_1.BadRequestException('这句话太长了，请精简到 300 字以内');
        const source = input.source === 'voice' ? 'voice' : 'text';
        // 公司级单据配置先落到本次请求的快照（W7），编译与预演共用同一份
        await this.docTypes.warm();
        // 「今天」以用户本地日期为准（浏览器传），服务端只做 ±2 天合理性校验：
        // 服务器多为 UTC，直接用服务器日期会让「今天」在跨零点时段差一天
        const today = this.normalizeToday(input.today);
        const compiled = await this.compiler.compile(text, today, {
            roles: user.roles,
            permissions: user.permissions,
        });
        if (compiled.action === 'unsupported') {
            return {
                unsupported: true,
                action: 'unsupported',
                ask: compiled.ask || '这个操作我还不会，可以试试记账、发工资、加人员、改凭证、审凭证',
                title: '暂不支持',
            };
        }
        const adapter = this.registry.get(compiled.action);
        const ctx = this.contextOf(user, text, source, today);
        const preview = await adapter.preview(compiled.args, ctx);
        const companyId = (0, company_context_1.requireCompanyId)();
        const previewHash = this.tokens.hash({ action: compiled.action, args: compiled.args, preview });
        // 先落审计（planned），再发令牌：令牌里带 auditId，commit 时回写结果
        const token = this.tokens.issue({
            planId: '',
            action: compiled.action,
            args: compiled.args,
            previewHash,
            companyId,
            userId: user.id,
            source,
            text,
            today,
        });
        const record = await this.audit.planned({ ...token }, ctx.operator, this.auditActionOf(compiled.action, compiled.args), compiled.args, previewHash);
        token.planId = `p_${record.id.slice(0, 8)}`;
        token.auditId = record.id;
        this.logger.log(`plan ${compiled.action} "${text}" missing=${preview.missing.length}`);
        return {
            planId: token.planId,
            action: compiled.action,
            title: adapter.manifest.title,
            landing: adapter.manifest.landing,
            args: compiled.args,
            missing: preview.missing,
            preview,
            token: token.token,
            expiresAt: new Date(token.expiresAt).toISOString(),
            ask: compiled.ask,
        };
    }
    // ==================== refresh（只读，交互用） ====================
    /**
     * 用户改了卡片上的字段后重新预演：只读，不发新令牌、不写审计。
     *
     * 卡片是活的——改了借方科目，分录、缺项、警告都得跟着变，
     * 否则会出现「部门明明填了，按钮还是灰的」这种对不上的状态。
     */
    async refresh(input, user) {
        const payload = this.tokens.require(String(input.token ?? ''), (0, company_context_1.requireCompanyId)(), user.id);
        await this.docTypes.warm();
        const adapter = this.registry.get(payload.action);
        if (!adapter)
            throw new common_1.BadRequestException(`不支持的操作：${payload.action}`);
        const merged = this.mergePatch(payload.args, input.patch, adapter.manifest);
        const ctx = this.contextOf(user, payload.text, payload.source, payload.today || (0, action_util_1.todayString)());
        const preview = await adapter.preview(merged, ctx);
        return { action: payload.action, args: merged, preview };
    }
    // ==================== commit（唯一写库入口） ====================
    async commit(input, user) {
        const companyId = (0, company_context_1.requireCompanyId)();
        const payload = this.tokens.require(String(input.token ?? ''), companyId, user.id);
        if (!input.confirmed) {
            throw new common_1.BadRequestException('请先在卡片上确认，再执行');
        }
        // 幂等：同一 token 重复提交返回首次结果
        if (payload.committed) {
            return {
                ok: true,
                result: payload.committed,
                auditId: payload.auditId ?? '',
                idempotent: true,
            };
        }
        const adapter = this.registry.get(payload.action);
        if (!adapter)
            throw new common_1.BadRequestException(`不支持的操作：${payload.action}`);
        await this.docTypes.warm();
        const merged = this.mergePatch(payload.args, input.patch, adapter.manifest);
        // 权限必须在合并 patch 之后判：`@docType` 的权限码取决于最终 docType
        this.assertPermission(user, adapter.manifest, merged);
        // 沿用 plan 阶段的「今天」，保证预览里的默认日期与实际入账一致
        const ctx = this.contextOf(user, payload.text, payload.source, payload.today || (0, action_util_1.todayString)());
        // 改动后重跑一次预演：服务端不接受「用户看到的预览」与「实际入账」不一致
        const preview = await adapter.preview(merged, ctx);
        if (preview.missing.length) {
            throw new common_1.BadRequestException(`还缺：${preview.missing.map((item) => item.label).join('、')}`);
        }
        try {
            const actionLabel = this.auditActionOf(payload.action, merged);
            const result = await adapter.commit(merged, ctx);
            // 草稿闸门第二道（运行期兜底）：AI 路径不允许产生已生效数据
            (0, landing_1.assertDraftOnly)(result, actionLabel);
            this.tokens.markCommitted(payload.token, result);
            if (payload.auditId)
                await this.audit.committed(payload.auditId, result);
            this.logger.log(`commit ${actionLabel} ok`);
            return { ok: true, result, auditId: payload.auditId ?? '' };
        }
        catch (err) {
            const message = err.message ?? '执行失败';
            if (payload.auditId)
                await this.audit.failed(payload.auditId, message);
            this.logger.warn(`commit ${payload.action} 失败：${message}`);
            throw err;
        }
    }
    // ==================== cancel ====================
    async cancel(token, user) {
        const payload = this.tokens.require(String(token ?? ''), (0, company_context_1.requireCompanyId)(), user.id);
        this.tokens.cancel(payload.token);
        if (payload.auditId)
            await this.audit.cancelled(payload.auditId);
        return { ok: true };
    }
    // ==================== 内部 ====================
    /** 客户端传入的本地日期：格式合法且与服务器日期相差 ≤2 天才采纳 */
    normalizeToday(input) {
        const server = (0, action_util_1.todayString)();
        const text = String(input ?? '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(text))
            return server;
        const diff = Math.abs(Date.parse(text) - Date.parse(server));
        if (!Number.isFinite(diff) || diff > 2 * 86400000)
            return server;
        return text;
    }
    contextOf(user, text, source, today) {
        return {
            operator: { id: user.id, nickname: user.nickname || user.username || '未知用户' },
            permissions: user.permissions ?? [],
            today,
            text,
            source,
        };
    }
    /**
     * 动作级二次权限：不能用「能用 AI」代替底层业务权限（W5）。
     *
     * `permission: '@docType'` 表示权限码随单据类型走：由 `args.docType`
     * 查单据类型定义取 `permission`（如 hr:loan:create）。类型未注册时直接拒绝，
     * 不做「先放行再算」的猜测。
     */
    assertPermission(user, manifest, args) {
        const code = this.permissionCodeOf(manifest, args);
        const roles = user.roles ?? [];
        if (roles.includes('admin'))
            return;
        const owned = user.permissions ?? [];
        if (!owned.includes(code)) {
            throw new common_1.ForbiddenException(`无权限执行「${manifest.title}」，需要权限：${code}`);
        }
    }
    /** 解析动作实际需要的权限码 */
    permissionCodeOf(manifest, args) {
        if (manifest.permission !== '@docType')
            return manifest.permission;
        const key = String(args?.docType ?? '').trim();
        if (!key)
            throw new common_1.BadRequestException('缺少单据类型，无法校验执行权限');
        const def = this.docTypes.get(key);
        if (!def)
            throw new common_1.BadRequestException(`不认识的单据类型：${key}`);
        return def.permission;
    }
    /** 审计里的动作名：doc.submit 记成 doc.submit:loan，便于按类型统计与追责（W5） */
    auditActionOf(action, args) {
        if (action !== 'doc.submit')
            return action;
        const key = String(args?.docType ?? '').trim();
        return key ? `doc.submit:${key}` : 'doc.submit';
    }
    /**
     * 合并用户改动：只承认 manifest 里 editable 的字段，其余静默忽略。
     * 类型按 ParamSpec 收口，避免前端传字符串把金额写坏。
     */
    mergePatch(args, patch, manifest) {
        const merged = { ...args };
        if (!patch || typeof patch !== 'object')
            return merged;
        for (const [key, value] of Object.entries(patch)) {
            const spec = manifest.params[key];
            if (!spec?.editable)
                continue;
            if (value === undefined || value === null || value === '') {
                delete merged[key];
                continue;
            }
            if (spec.type === 'number') {
                const num = Number(String(value).replace(/[,，元\s￥¥]/g, ''));
                if (Number.isFinite(num))
                    merged[key] = Math.round(num * 100) / 100;
                continue;
            }
            merged[key] = String(value).trim().slice(0, 200);
        }
        return merged;
    }
};
exports.GatewayService = GatewayService;
exports.GatewayService = GatewayService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [compiler_service_1.CompilerService,
        ai_action_registry_1.AiActionRegistry,
        doc_type_resolver_1.AiDocTypeResolver,
        token_store_1.TokenStore,
        audit_service_1.AiAuditService])
], GatewayService);
