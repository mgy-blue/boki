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
exports.CompilerService = void 0;
const common_1 = require("@nestjs/common");
const ai_service_1 = require("../../../../../ai/server/modules/ai/ai.service");
const ai_action_registry_1 = require("../../../../../../modules/ai-bridge/ai-action.registry");
const doc_type_resolver_1 = require("../../../../../../modules/ai-bridge/doc-type.resolver");
const catalog_service_1 = require("./catalog.service");
const loan_intent_1 = require("./loan-intent");
const skills_1 = require("../skills");
/** few-shot 条数：小模型上下文有限，只给最相关的几条 */
const MAX_EXAMPLES = 5;
/** 召回候选数：动作再多，进 prompt 的也只留这么多（方案 §2.4） */
const MAX_CANDIDATES = 5;
/** 候选下限：原话没命中任何关键词时，至少给几个常见动作 */
const MIN_CANDIDATES = 3;
/** 别名样本进 prompt 的行数上限：再多就挤占模型上下文 */
const MAX_ALIAS_LINES = 8;
/**
 * 指令编译器：自然语言 → {action, args}。
 *
 * 只做「听懂」，不做「做到」：
 * - 输出被约束为单个 JSON；
 * - 只喂**召回的 top-N** 动作、参数 schema、候选档案（W4）；
 * - 按用户权限过滤动作与单据类型，无权使用的动作不进 prompt；
 * - 任何不确定都要求模型省略参数，由服务端追问，禁止猜。
 */
let CompilerService = class CompilerService {
    ai;
    registry;
    docTypes;
    catalog;
    logger = new common_1.Logger('AiVoiceCompiler');
    constructor(ai, registry, docTypes, catalog) {
        this.ai = ai;
        this.registry = registry;
        this.docTypes = docTypes;
        this.catalog = catalog;
    }
    async ready() {
        return this.ai.isReady();
    }
    /** 编译一句口语；模型不可用/输出非法时抛人类可读错误 */
    async compile(text, today, user = {}) {
        if (!(await this.ai.isReady())) {
            throw new common_1.BadRequestException('AI 模型未接入，请先在「系统管理 → AI 模型接入」里配置');
        }
        // 公司级单据配置（标题/字段/别名）必须先落到当前请求的快照里
        await this.docTypes.warm();
        const catalog = await this.catalog.recall(text);
        const docTypes = this.permittedDocTypes(user);
        const permitted = this.permittedManifests(user, docTypes);
        /**
         * 借款类语句先把动作收缩到「借款单」，再让模型抽参数。
         *
         * 不这么做的话，模型会被「帮我记账」这四个字带走，选 voucher.create：
         * 凭证有了、借款单没有，员工往来台账从此不认这笔钱。
         * 用户没有借款权限时 loanType 为空，回退到正常召回。
         */
        const loanType = (0, loan_intent_1.isLoanIntent)(text) ? docTypes.find((def) => def.key === 'loan') : undefined;
        const activeDocTypes = loanType ? [loanType] : docTypes;
        const aliases = loanType ? [] : this.permittedAliases(user, docTypes);
        const actions = loanType
            ? permitted.filter((manifest) => manifest.id === 'doc.submit')
            : this.recall(text, permitted, aliases);
        const groups = [...new Set(actions.map((item) => item.group ?? 'bookkeeping'))];
        const system = this.buildSystemPrompt({
            today,
            catalog,
            text,
            actions,
            groups,
            docTypes: activeDocTypes,
            aliases,
            loanOnly: Boolean(loanType),
        });
        const messages = [
            { role: 'system', content: system },
            { role: 'user', content: `用户原话：${text}` },
        ];
        let content;
        try {
            content = await this.ai.chat(messages, { temperature: 0.1, maxTokens: 800, timeoutMs: 90000 });
        }
        catch (err) {
            throw new common_1.BadRequestException(`AI 解析失败：${err.message}`);
        }
        let parsed = extractJson(content);
        if (!parsed) {
            // 模型偶尔只回一句解释/拒绝而不是 JSON（小模型与部分在线 Flash 模型都会）：
            // 带上它的原回复严格纠正重试一次，两次都不是 JSON 才报「没听懂」。
            this.logger.warn(`模型返回非 JSON，重试一次: ${content.slice(0, 160)}`);
            const retry = await this.ai
                .chat([
                ...messages,
                { role: 'assistant', content: content.slice(0, 1000) },
                {
                    role: 'user',
                    content: '不要用文字解释，只输出一个 JSON 对象：{"action":"动作ID","args":{...}}；' +
                        '确实做不到就输出 {"unsupported":true,"ask":"一句原因"}',
                },
            ], { temperature: 0, maxTokens: 800, timeoutMs: 90000 })
                .catch(() => '');
            parsed = extractJson(retry);
            if (parsed)
                this.logger.log('模型非 JSON 回复，纠正重试后已返回合法 JSON');
        }
        if (!parsed) {
            this.logger.warn(`模型两次均未返回 JSON: ${content.slice(0, 160)}`);
            throw new common_1.BadRequestException('没听懂这句话，换个说法再说一次（例如「记一笔 5000 办公费，银行付的」）');
        }
        if (parsed.unsupported === true) {
            return {
                action: 'unsupported',
                args: {},
                ask: String(parsed.ask ?? '这个操作我还不会，可以试试记账、发工资、加人员、改凭证、审凭证、申请单据'),
            };
        }
        const action = String(parsed.action ?? '').trim();
        if (!action || !this.registry.has(action)) {
            this.logger.warn(`模型给了未注册动作: ${action || '(空)'}`);
            return {
                action: 'unsupported',
                args: {},
                ask: String(parsed.ask ?? '这个操作我还不会，可以试试记账、发工资、加人员、改凭证、审凭证、申请单据'),
            };
        }
        // 借款类语句的第二道闸：模型即便仍选了记账/别的动作，也强制落回借款单
        if (loanType && (action !== 'doc.submit' || String(parsed.args?.docType ?? '') !== 'loan')) {
            this.logger.warn(`「${text}」是借款类语句，模型给了 ${action}，已改走借款单`);
            const docSubmit = this.registry.get('doc.submit');
            if (docSubmit) {
                const args = this.normalizeArgs((0, loan_intent_1.loanArgsFrom)((parsed.args ?? {}), text), docSubmit.manifest.params);
                return { action: 'doc.submit', args };
            }
        }
        const adapter = this.registry.get(action);
        const args = this.normalizeArgs(parsed.args, adapter.manifest.params);
        return { action, args, ask: typeof parsed.ask === 'string' ? parsed.ask.trim() : undefined };
    }
    // ==================== 召回（W4） ====================
    /** 权限过滤：无权使用的动作连 prompt 都不进（避免「看得见点不动」） */
    permittedManifests(user, docTypes) {
        const isAdmin = (user.roles ?? []).includes('admin');
        const owned = new Set(user.permissions ?? []);
        return this.registry.manifests().filter((manifest) => {
            if (isAdmin)
                return true;
            if (manifest.permission === '@docType')
                return docTypes.length > 0;
            return owned.has(String(manifest.permission));
        });
    }
    permittedDocTypes(user) {
        const isAdmin = (user.roles ?? []).includes('admin');
        const all = this.docTypes.list();
        if (isAdmin)
            return all;
        const owned = new Set(user.permissions ?? []);
        return all.filter((def) => owned.has(def.permission));
    }
    /** 只带出「用户能提交的类型」下的别名与样本（W7） */
    permittedAliases(user, docTypes) {
        const allowed = new Set(docTypes.map((def) => def.key));
        return this.docTypes.aliases().filter((row) => allowed.has(row.docTypeKey));
    }
    /**
     * 动作召回：按原话与 title / aliases / examples 打分取 top-N。
     *
     * `AI_RECALL_MODE=all` 时退回全量（调试与准确率对比用），
     * 因为「动作多导致选错」与「召回漏了导致选不到」是两类不同的故障。
     *
     * 公司自己配的口语别名（W7）挂在单据类型上，但打分要算到承载它的动作
     * （doc.submit）身上 —— 否则「预支」这类词永远召不回单据入口。
     */
    recall(text, manifests, aliases = []) {
        if ((process.env.AI_RECALL_MODE || '').toLowerCase() === 'all')
            return manifests;
        // 别名挂在单据类型上，承载动作统一是 doc.submit
        const aliasCorpus = new Map();
        for (const row of aliases) {
            const list = aliasCorpus.get('doc.submit') ?? [];
            list.push(row.alias);
            if (row.sampleText)
                list.push(row.sampleText);
            aliasCorpus.set('doc.submit', list);
        }
        const scored = manifests
            .map((manifest) => ({
            manifest,
            score: (0, catalog_service_1.scoreValues)(normalizeForRecall(text), [
                manifest.title,
                manifest.description,
                ...(manifest.aliases ?? []),
                ...(aliasCorpus.get(manifest.id) ?? []),
                ...manifest.examples,
            ].map(normalizeForRecall)),
        }))
            .sort((a, b) => b.score - a.score);
        const picked = scored
            .filter((item) => item.score > 0)
            .slice(0, MAX_CANDIDATES)
            .map((item) => item.manifest);
        // 候选太少时补齐：优先确定性动作，避免用无关动作占满候选位
        if (picked.length < MIN_CANDIDATES) {
            const byPriority = [...manifests].sort((a, b) => priorityOf(a) - priorityOf(b));
            for (const manifest of byPriority) {
                if (picked.length >= MIN_CANDIDATES)
                    break;
                if (!picked.includes(manifest))
                    picked.push(manifest);
            }
        }
        // 单据入口是兜底：只要用户能用某类单据，就必须在候选里
        const docSubmit = manifests.find((manifest) => manifest.id === 'doc.submit');
        if (docSubmit && !picked.includes(docSubmit))
            picked.push(docSubmit);
        return picked;
    }
    // ==================== prompt ====================
    buildSystemPrompt(input) {
        const { today, catalog, text, actions, groups, docTypes, aliases = [], loanOnly = false } = input;
        const actionJson = actions.map((item) => ({
            action: item.id,
            title: item.title,
            description: item.description,
            params: Object.entries(item.params).map(([key, spec]) => ({
                key,
                type: spec.type,
                required: spec.required === true,
                ...(spec.enum ? { enum: this.allowedEnum(item, spec, docTypes) } : {}),
                ...(spec.description ? { hint: spec.description } : {}),
            })),
        }));
        return [
            ...skills_1.SKILL_RULES,
            '',
            ...(loanOnly
                ? [
                    '本句是借款/借支/备用金/预支类业务：必须用 action=doc.submit 且 args.docType=loan，',
                    '禁止用 voucher.create 记一张凭证代替借款单（借款要先出单据，审核时才生成凭证）。',
                    '',
                ]
                : []),
            `今天是 ${today}。`,
            '',
            `【可用动作（与本句话相关的候选，共 ${actionJson.length} 个）】`,
            JSON.stringify(actionJson),
            '',
            ...this.docTypeSection(docTypes),
            ...this.aliasSection(aliases, docTypes),
            '【输出结构】',
            skills_1.SKILL_SCHEMA,
            '',
            '【示例】',
            ...(0, skills_1.pickExamples)(text, groups, catalog_service_1.scoreValues, MAX_EXAMPLES),
            '',
            '【口径】',
            ...(0, skills_1.termsOf)(groups).map((line) => `- ${line}`),
            '',
            '【本账套候选档案（只能用这里的名字，不要编造）】',
            `会计科目：${catalog.accounts.map((a) => `${a.code} ${a.name}${a.aux ? `(辅助:${a.aux})` : ''}`).join('；') || '（无）'}`,
            `往来单位：${catalog.partners.join('、') || '（无）'}`,
            `员工：${catalog.employees.join('、') || '（无）'}`,
            `部门：${catalog.departments.join('、') || '（无）'}`,
            `资金账户：${catalog.bankAccounts.join('、') || '（无）'}`,
        ].join('\n');
    }
    /** doc.submit 的 docType 枚举只保留当前用户能提交的类型 */
    allowedEnum(manifest, spec, docTypes) {
        const values = spec.enum ?? [];
        if (manifest.id !== 'doc.submit')
            return values;
        const allowed = new Set(docTypes.map((def) => def.key));
        return values.filter((value) => allowed.has(value));
    }
    /**
     * 单据类型摘要（W3）：只列「有哪些单据、各要哪些字段」。
     *
     * 类型由插件注册表提供，没注册就不产出任何内容，
     * prompt 不会因为空注册表变长；同时按权限过滤，避免模型推荐用户用不了的类型。
     */
    docTypeSection(docTypes) {
        if (!docTypes.length)
            return [];
        const lines = docTypes.map((def) => {
            const fields = Object.entries(def.fields)
                .map(([key, spec]) => `${key}${spec.required ? '(必填)' : ''}`)
                .join('、');
            const hints = def.purposeHints?.length ? `；事由常见：${def.purposeHints.join('/')}` : '';
            return `- ${def.key}（${def.title}）：${fields}${hints}`;
        });
        return [
            '【单据类型】要「申请/提交/报销/借支」单据时用 action=doc.submit，args.docType 取下列值之一：',
            ...lines,
            '例：「给张三申请借款单，事由备用金，5000」→ {"action":"doc.submit","args":{"docType":"loan","employeeName":"张三","purpose":"备用金","amount":5000}}',
            '',
        ];
    }
    /**
     * 本账套自定义口语（W7）：公司配的别名与样本，直接以「原话 → 结果」形式
     * 给出，比让模型理解「别名」这个概念有效得多（小模型尤其如此）。
     */
    aliasSection(aliases, docTypes) {
        if (!aliases.length)
            return [];
        const known = new Set(docTypes.map((def) => def.key));
        const lines = aliases
            .filter((row) => known.has(row.docTypeKey) || row.docTypeKey === 'doc.submit')
            .slice(0, MAX_ALIAS_LINES)
            .map((row) => {
            const target = row.docTypeKey === 'doc.submit'
                ? '{"docType":"<按语义选>"}'
                : `{"docType":"${row.docTypeKey}"}`;
            const sample = row.sampleText ? `「${row.sampleText}」` : '';
            const args = row.sampleArgs ? `，args 形如 ${JSON.stringify(row.sampleArgs)}` : '';
            return `- 说「${row.alias}」${sample} → doc.submit，args 至少含 ${target}${args}`;
        });
        if (!lines.length)
            return [];
        return ['【本账套常用说法】（客户自己配的说法，遇到就按这个对应）', ...lines, ''];
    }
    // ==================== 参数规范化 ====================
    /**
     * 按 manifest 收口参数：
     * - 丢掉未声明字段（防模型夹带主键/SQL）
     * - 数字转 number、日期转 YYYY-MM-DD、枚举校验
     * - 金额保留两位小数
     */
    normalizeArgs(raw, params) {
        const source = (raw && typeof raw === 'object' ? raw : {});
        const out = {};
        for (const [key, spec] of Object.entries(params)) {
            const value = source[key];
            if (value === undefined || value === null || value === '')
                continue;
            if (spec.type === 'number') {
                const raw = String(value).trim();
                // 期间容错：模型偶尔给 2026-10 / 2026/10，统一成 YYYYMM
                const periodLike = raw.match(/^(\d{4})[-/年](\d{1,2})月?$/);
                const num = periodLike
                    ? Number(`${periodLike[1]}${periodLike[2].padStart(2, '0')}`)
                    : Number(raw.replace(/[,，元\s￥¥]/g, ''));
                if (!Number.isFinite(num))
                    continue;
                out[key] = Math.round(num * 100) / 100;
                continue;
            }
            if (spec.type === 'date') {
                const normalized = normalizeDate(String(value));
                if (normalized)
                    out[key] = normalized;
                continue;
            }
            if (spec.type === 'enum') {
                const text = String(value).trim();
                if (!spec.enum || spec.enum.includes(text))
                    out[key] = text;
                continue;
            }
            const text = String(value).trim();
            if (text)
                out[key] = text.slice(0, 200);
        }
        return out;
    }
};
exports.CompilerService = CompilerService;
exports.CompilerService = CompilerService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [ai_service_1.AiService,
        ai_action_registry_1.AiActionRegistry,
        doc_type_resolver_1.AiDocTypeResolver,
        catalog_service_1.CatalogService])
], CompilerService);
/**
 * 召回打分前的归一化：只留汉字与字母。
 *
 * 去掉数字与标点很关键 —— 否则「500 快递费」会和描述里的「第 0 个」通过
 * 「0 + 空格」这种双字片段误命中，无关动作反而挤掉真正相关的动作。
 */
function normalizeForRecall(value) {
    return String(value ?? '').replace(/[^\u4e00-\u9fa5A-Za-z]/g, '');
}
/** 补齐候选时的优先级：确定性动作在前，通用入口最后 */
const CORE_PRIORITY = [
    'voucher.create',
    'voucher.modify',
    'voucher.approve',
    'employee.create',
    'payroll.run',
    'doc.submit',
];
function priorityOf(manifest) {
    const index = CORE_PRIORITY.indexOf(manifest.id);
    return index < 0 ? CORE_PRIORITY.length : index;
}
/** 从模型返回里抠 JSON（容忍代码块、前后废话、被截断） */ function extractJson(content) {
    const trimmed = String(content ?? '').trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1] : trimmed;
    const match = candidate.match(/\{[\s\S]*\}/);
    if (!match)
        return null;
    try {
        const parsed = JSON.parse(match[0]);
        return parsed && typeof parsed === 'object' ? parsed : null;
    }
    catch {
        return null;
    }
}
/** 日期规范化：只接受 YYYY-MM-DD（模型必须已换算好），其余一律丢弃 */
function normalizeDate(value) {
    const text = value.trim();
    const direct = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (direct) {
        const [, y, m, d] = direct;
        return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    const cn = text.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日?$/);
    if (cn) {
        const [, y, m, d] = cn;
        return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    }
    return null;
}
