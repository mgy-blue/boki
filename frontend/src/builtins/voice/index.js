/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI voice 2.0.1 implementation for built-in use.
 */
import { getToken, get, post, put, del, download } from "@/api/http"
import { useBasicStore } from "@/stores/basic"
import { useUserStore } from "@/stores/user"
import * as vue from "vue"
import * as elementPlus from "element-plus"
import * as iconsVue from "@element-plus/icons-vue"
import * as vueRouter from "vue-router"
import dayjs2 from "dayjs"
import "./style.css"

const TARGET_RATE = 16e3;
const FINAL_TIMEOUT_MS = 3e3;
async function startStreamingVoice(opts) {
  const token = getToken();
  if (!token) throw new Error("未登录，无法使用语音识别");
  const proto = location.protocol === "https:" ? "wss" : "ws";
  const ws = new WebSocket(
    `${proto}://${location.host}/api/voice/stream?token=${encodeURIComponent(token)}`
  );
  const chunks = [];
  const startedAt = Date.now();
  let statusTimer;
  let wsReady = false;
  let stoppedSent = false;
  let cleanedUp = false;
  let finalResolve = () => {
  };
  const finalPromise = new Promise((resolve) => {
    finalResolve = resolve;
  });
  ws.onopen = () => {
    wsReady = true;
  };
  ws.onmessage = (ev) => {
    if (typeof ev.data !== "string") return;
    let msg = {};
    try {
      msg = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (msg.type === "ready") {
      wsReady = true;
    } else if (msg.type === "partial") {
      const text = (msg.text ?? "").trim();
      if (text) opts.onPartial?.(text);
    } else if (msg.type === "final") {
      finalResolve(msg.text ?? "");
    } else if (msg.type === "error") {
      opts.onError?.(msg.message || "流式识别不可用");
      wsReady = false;
    }
  };
  ws.onerror = () => {
    if (!cleanedUp) opts.onError?.("流式识别连接失败，松开后将整段识别");
    wsReady = false;
  };
  ws.onclose = () => {
    wsReady = false;
    finalResolve("");
  };
  const micStream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
  });
  const ctx = new AudioContext({ sampleRate: TARGET_RATE });
  if (ctx.state === "suspended") {
    await ctx.resume().catch(() => {
    });
  }
  const source = ctx.createMediaStreamSource(micStream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  processor.onaudioprocess = (e) => {
    if (cleanedUp) return;
    const input = e.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(input));
    if (ws.readyState === WebSocket.OPEN && wsReady) {
      ws.send(floatToInt16(input).buffer);
    }
  };
  source.connect(processor);
  processor.connect(ctx.destination);
  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    window.clearInterval(statusTimer);
    try {
      processor.disconnect();
      source.disconnect();
    } catch {
    }
    micStream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
  const closeWs = () => {
    try {
      ws.close(1e3);
    } catch {
    }
  };
  const buildWav = () => {
    const merged = mergeSamples(chunks);
    if (!merged.length) return new Blob([], { type: "audio/wav" });
    return new Blob([encodeWav(merged, TARGET_RATE)], { type: "audio/wav" });
  };
  let normalPromise = null;
  const maxTimer = window.setTimeout(() => {
    void session?.stop();
  }, opts.maxMs ?? 15e3);
  const stopNormal = () => {
    normalPromise ?? (normalPromise = (async () => {
      window.clearTimeout(maxTimer);
      cleanup();
      let text = "";
      if (ws.readyState === WebSocket.OPEN && wsReady && !stoppedSent) {
        stoppedSent = true;
        try {
          ws.send(JSON.stringify({ event: "stop" }));
          text = await Promise.race([
            finalPromise.then((t) => (t ?? "").trim()),
            new Promise((r) => window.setTimeout(() => r(""), FINAL_TIMEOUT_MS))
          ]);
        } catch {
        }
      }
      closeWs();
      return { text: text.trim(), wav: buildWav() };
    })());
    return normalPromise;
  };
  const session = {
    stop: (force = false) => {
      if (force) {
        window.clearTimeout(maxTimer);
        cleanup();
        finalResolve("");
        closeWs();
        return Promise.resolve({ text: "", wav: buildWav() });
      }
      return stopNormal();
    }
  };
  if (opts.onStatus) {
    statusTimer = window.setInterval(() => {
      if (!cleanedUp) opts.onStatus?.({ ms: Date.now() - startedAt });
    }, 200);
  }
  return session;
}
function mergeSamples(chunks) {
  const total = chunks.reduce((a, c) => a + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}
function floatToInt16(samples) {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 32768 : s * 32767;
  }
  return out;
}
function encodeWav(samples, sampleRate) {
  const pcm = floatToInt16(samples);
  const buffer = new ArrayBuffer(44 + pcm.byteLength);
  const view = new DataView(buffer);
  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, pcm.byteLength, true);
  new Int16Array(buffer, 44).set(pcm);
  return buffer;
}
let cached;
function findZhVoice() {
  if (cached !== void 0) return cached;
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  cached = voices.find((v) => /zh[-_]CN/i.test(v.lang) && !/Chinese\(Traditional\)|Taiwan|HK/i.test(v.lang)) ?? voices.find((v) => /zh/i.test(v.lang)) ?? null;
  return cached;
}
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      cached = void 0;
      findZhVoice();
    };
  } catch {
  }
}
function speak(text) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  try {
    const synth = window.speechSynthesis;
    const content = (text ?? "").trim();
    if (!content) return false;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(content);
    utterance.lang = "zh-CN";
    const voice = findZhVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1.05;
    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
    }
  }
}
const voiceApi = {
  status: () => get(
    "/voice/status"
  ),
  queryText: (text) => {
    const form = new FormData();
    form.append("text", text);
    return post("/voice/query", form, { timeout: 3e5 });
  },
  /** 只转写文字，不执行查询（WS 终稿为空时的 REST 兜底） */
  transcribe: (blob, filename = "recording.wav") => {
    const form = new FormData();
    form.append("audio", blob, filename);
    return post("/voice/transcribe", form, { timeout: 12e4 });
  },
  downloadExport: (exportId, filename) => download(`/voice/export/${exportId}`, void 0, filename)
};
function formatAmount(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}
const authApi = {
  login: (data) => post("/auth/login", data),
  profile: () => get("/auth/profile"),
  /** 可管理的公司列表 */
  companies: () => get("/auth/companies"),
  /** 切换公司：返回带新 companyId 的令牌 */
  switchCompany: (companyId) => post("/auth/switch-company", { companyId }),
  logout: () => post("/auth/logout"),
  changePassword: (data) => post("/auth/change-password", data)
};
const accountApi = {
  list: (params) => get("/accounts", params),
  tree: (params) => get("/accounts/tree", params),
  options: () => get("/accounts/options"),
  detail: (id) => get(`/accounts/${id}`),
  create: (data) => post("/accounts", data),
  update: (id, data) => put(`/accounts/${id}`, data),
  updateStatus: (id, status) => put(`/accounts/${id}/status`, { status }),
  remove: (id) => del(`/accounts/${id}`)
};
const partnerApi = {
  list: (params) => get("/partners", params),
  options: (type) => get("/partners/options", { type }),
  detail: (id) => get(`/partners/${id}`),
  create: (data) => post("/partners", data),
  batchCreate: (items) => post("/partners/batch", { items }),
  update: (id, data) => put(`/partners/${id}`, data),
  remove: (id) => del(`/partners/${id}`)
};
const bankApi = {
  list: (params) => get("/banks", params),
  options: (type) => get("/banks/options", { type }),
  detail: (id) => get(`/banks/${id}`),
  create: (data) => post("/banks", data),
  update: (id, data) => put(`/banks/${id}`, data),
  remove: (id) => del(`/banks/${id}`)
};
const departmentApi = {
  list: (params) => get("/departments", params),
  tree: (params) => get("/departments/tree", params),
  options: () => get("/departments/options"),
  create: (data) => post("/departments", data),
  update: (id, data) => put(`/departments/${id}`, data),
  remove: (id) => del(`/departments/${id}`)
};
const projectApi = {
  list: (params) => get("/projects", params),
  options: () => get("/projects/options"),
  ledger: () => get("/projects/ledger"),
  detail: (id) => get(`/projects/${id}`),
  /** 导入合同 PDF，自动识别合同编号/金额/客户 */
  parseContract: (file) => {
    const form = new FormData();
    form.append("file", file);
    return post("/projects/parse-contract", form);
  },
  create: (data) => post("/projects", data),
  update: (id, data) => put(`/projects/${id}`, data),
  remove: (id) => del(`/projects/${id}`)
};
const employeeApi = {
  list: (params) => get("/employees", params),
  options: (onlyOnJob) => get("/employees/options", { onlyOnJob }),
  detail: (id) => get(`/employees/${id}`),
  /** 员工欠款明细：借款单列表 + 核销流水 + 汇总 */
  debts: (id) => get(`/employees/${id}/loans`),
  create: (data) => post("/employees", data),
  batchCreate: (items) => post("/employees/batch", { items }),
  /** 导入员工花名册（Excel/CSV）→ 预览解析 */
  importPreview: (file) => {
    const form = new FormData();
    form.append("file", file);
    return post("/employees/import", form);
  },
  /** 确认导入预览行 → 批量新建员工（exists 行由后端自动跳过） */
  importCommit: (data) => post("/employees/import/commit", data),
  update: (id, data) => put(`/employees/${id}`, data),
  remove: (id) => del(`/employees/${id}`)
};
function localToday() {
  const now = /* @__PURE__ */ new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mm}-${dd}`;
}
const aiActionApi = {
  status: () => get("/voice/actions/status", void 0),
  plan: (text, source) => (
    // 在线大模型解析通常 3-15 秒，思考型模型更久；全局 30s 会误杀
    post("/voice/actions/plan", { text, source, today: localToday() }, { timeout: 12e4 })
  ),
  commit: (token, patch) => post("/voice/actions/commit", { token, patch, confirmed: true }, { timeout: 6e4 }),
  /** 改字段后重新预演（只读）：分录、缺项、警告跟着变 */
  preview: (token, patch) => post(
    "/voice/actions/preview",
    { token, patch },
    { timeout: 3e4 }
  ),
  cancel: (token) => post("/voice/actions/cancel", { token })
};
const recordApi = {
  upload: (files, note) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    if (note?.trim()) form.append("note", note.trim());
    return post("/voice/records/upload", form, { timeout: 3e5 });
  },
  confirm: (id) => post(`/voice/records/${id}/confirm`, {}, { timeout: 6e4 }),
  reject: (id, reason) => post(`/voice/records/${id}/reject`, { reason }),
  remove: (id) => del(`/voice/records/${id}`)
};
const _hoisted_1$2 = { class: "acc__label" };
const _hoisted_2$2 = {
  key: 0,
  class: "acc__hint"
};
const _sfc_main$2 = /* @__PURE__ */ vue.defineComponent({
  __name: "AccountSelect",
  props: {
    modelValue: {},
    valueKey: { default: "label" },
    suggest: {},
    placeholder: {},
    size: { default: "small" },
    clearable: { type: Boolean, default: true }
  },
  emits: ["update:modelValue"],
  setup(__props, { emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const basic = useBasicStore();
    const loading = vue.ref(false);
    function labelOf(acc) {
      return `${acc.code} ${acc.fullName || acc.name}`;
    }
    function valueOf(acc) {
      if (props.valueKey === "id") return acc.id;
      if (props.valueKey === "code") return acc.code;
      return labelOf(acc);
    }
    const recommendList = vue.computed(() => props.suggest ?? []);
    const restList = vue.computed(
      () => basic.accounts.filter((acc) => !recommendList.value.some((item) => item.value === valueOf(acc)))
    );
    function onChange(value) {
      emit("update:modelValue", value ?? "");
    }
    vue.onMounted(async () => {
      if (basic.loaded.accounts) return;
      loading.value = true;
      try {
        await basic.loadAccounts();
      } catch {
      } finally {
        loading.value = false;
      }
    });
    return (_ctx, _cache) => {
      const _component_el_option = vue.resolveComponent("el-option");
      const _component_el_option_group = vue.resolveComponent("el-option-group");
      const _component_el_select = vue.resolveComponent("el-select");
      return vue.openBlock(), vue.createBlock(_component_el_select, {
        "model-value": __props.modelValue,
        filterable: "",
        clearable: __props.clearable,
        size: __props.size,
        placeholder: __props.placeholder || "选择明细科目",
        loading: loading.value,
        style: { "width": "100%" },
        "onUpdate:modelValue": onChange
      }, {
        default: vue.withCtx(() => [
          recommendList.value.length ? (vue.openBlock(), vue.createBlock(_component_el_option_group, {
            key: 0,
            label: "推荐"
          }, {
            default: vue.withCtx(() => [
              (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(recommendList.value, (item) => {
                return vue.openBlock(), vue.createBlock(_component_el_option, {
                  key: `rec-${item.value}`,
                  label: item.label,
                  value: item.value
                }, {
                  default: vue.withCtx(() => [
                    vue.createElementVNode("span", _hoisted_1$2, vue.toDisplayString(item.label), 1),
                    item.hint ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_2$2, vue.toDisplayString(item.hint), 1)) : vue.createCommentVNode("", true)
                  ]),
                  _: 2
                }, 1032, ["label", "value"]);
              }), 128))
            ]),
            _: 1
          })) : vue.createCommentVNode("", true),
          vue.createVNode(_component_el_option_group, { label: "全部明细科目" }, {
            default: vue.withCtx(() => [
              (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(restList.value, (acc) => {
                return vue.openBlock(), vue.createBlock(_component_el_option, {
                  key: acc.id,
                  label: labelOf(acc),
                  value: valueOf(acc)
                }, null, 8, ["label", "value"]);
              }), 128))
            ]),
            _: 1
          })
        ]),
        _: 1
      }, 8, ["model-value", "clearable", "size", "placeholder", "loading"]);
    };
  }
});
const _export_sfc = (sfc, props) => {
  const target = sfc.__vccOpts || sfc;
  for (const [key, val] of props) {
    target[key] = val;
  }
  return target;
};
const AccountSelect = /* @__PURE__ */ _export_sfc(_sfc_main$2, [["__scopeId", "data-v-75ebea6a"]]);
const _hoisted_1$1 = { class: "aivp" };
const _hoisted_2$1 = { class: "aivp__head" };
const _hoisted_3$1 = {
  key: 0,
  class: "aivp__landing"
};
const _hoisted_4$1 = { class: "aivp__title" };
const _hoisted_5$1 = {
  key: 1,
  class: "aivp__loading"
};
const _hoisted_6$1 = {
  key: 0,
  class: "aivp__ask"
};
const _hoisted_7$1 = {
  key: 0,
  class: "aivp__missing"
};
const _hoisted_8$1 = ["onClick"];
const _hoisted_9$1 = {
  key: 1,
  class: "aivp__warn"
};
const _hoisted_10$1 = { class: "aivp__fields" };
const _hoisted_11$1 = { class: "aivp__flabel" };
const _hoisted_12$1 = {
  key: 0,
  class: "aivp__req"
};
const _hoisted_13$1 = {
  key: 3,
  class: "aivp__tools"
};
const _hoisted_14$1 = {
  key: 4,
  class: "aivp__items"
};
const _hoisted_15$1 = { class: "aivp__item-no" };
const _hoisted_16$1 = { class: "aivp__item-text" };
const _hoisted_17$1 = { class: "aivp__item-amount" };
const _hoisted_18$1 = {
  key: 2,
  class: "aivp__actions"
};
const _hoisted_19$1 = {
  key: 1,
  class: "aivp__tip"
};
const _hoisted_20$1 = {
  key: 2,
  class: "aivp__tip"
};
const _hoisted_21$1 = {
  key: 3,
  class: "aivp__tip is-ok"
};
const _sfc_main$1 = /* @__PURE__ */ vue.defineComponent({
  __name: "AiActionCard",
  props: {
    outcome: {},
    ask: {}
  },
  emits: ["close", "done"],
  setup(__props, { emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const userStore = useUserStore();
    const basic = useBasicStore();
    const canCommitPermission = vue.computed(() => userStore.hasPermission("voice:commit"));
    const loading = vue.ref(false);
    const refreshing = vue.ref(false);
    const preview = vue.ref(null);
    const actionTitle = vue.ref("");
    const token = vue.ref("");
    const landing = vue.ref("");
    const landingTag = vue.computed(() => {
      if (landing.value === "draft") return "草稿";
      if (landing.value === "list") return "待办清单";
      if (landing.value === "archive") return "档案";
      return "";
    });
    const landingTip = vue.computed(() => {
      if (landing.value === "list") return "只生成待办清单，状态由你逐条点击推进";
      if (landing.value === "archive") return "生成档案记录，可改可停用";
      return "一律生成草稿，复核后才生效";
    });
    const draft = vue.reactive({});
    const fieldRefs = /* @__PURE__ */ new Map();
    function setFieldRef(key, el) {
      const dom = el?.$el instanceof HTMLElement ? el.$el : el;
      if (dom instanceof HTMLElement) fieldRefs.set(key, dom);
      else fieldRefs.delete(key);
    }
    function focusField(key) {
      const el = fieldRefs.get(key);
      if (!el) return;
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
      const input = el.querySelector("input");
      input?.focus();
    }
    const editableFields = vue.computed(() => (preview.value?.fields ?? []).filter((f) => f.editable && f.key));
    const missingList = vue.computed(() => preview.value?.missing ?? []);
    const unresolved = vue.computed(
      () => missingList.value.filter((item) => {
        const target = editableFields.value.find((field) => field.key === item.field);
        if (!target) return true;
        return !String(draft[item.field] ?? "").trim();
      })
    );
    const ready = vue.computed(() => unresolved.value.length === 0);
    const canCommit = vue.computed(
      () => !!token.value && !loading.value && canCommitPermission.value && ready.value
    );
    const canSwap = vue.computed(() => {
      const debit = editableFields.value.find((field) => field.key === "debitAccount");
      const credit = editableFields.value.find((field) => field.key === "creditAccount");
      return !!debit && !!credit;
    });
    function isWide(key) {
      return key === "summary" || key === "remark";
    }
    function isUnresolved(key) {
      return unresolved.value.some((item) => item.field === key);
    }
    function toNumber(value) {
      const num = Number(String(value ?? "").replace(/[,，\s]/g, ""));
      return Number.isFinite(num) && num > 0 ? num : void 0;
    }
    const employees = vue.ref([]);
    let refsLoading = false;
    async function ensureRefs(fields) {
      if (refsLoading) return;
      const kinds = new Set(fields.map((f) => f.kind));
      const jobs = [];
      if (kinds.has("partner") && !basic.loaded.partners) jobs.push(basic.loadPartners());
      if (kinds.has("department") && !basic.loaded.departments) jobs.push(basic.loadDepartments());
      if (kinds.has("employee") && !employees.value.length) {
        jobs.push(employeeApi.options(true).then((rows) => employees.value = rows ?? []));
      }
      if (!jobs.length) return;
      refsLoading = true;
      try {
        await Promise.all(jobs);
      } catch {
      } finally {
        refsLoading = false;
      }
    }
    function refOptions(kind) {
      if (kind === "partner") return basic.partners;
      if (kind === "department") return basic.departments;
      if (kind === "employee") return employees.value;
      return [];
    }
    function money(value) {
      return Number(value ?? 0).toLocaleString("zh-CN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    }
    function collectPatch() {
      const patch = {};
      for (const item of preview.value?.fields ?? []) {
        if (!item.editable || !item.key) continue;
        patch[item.key] = String(draft[item.key] ?? "").trim();
      }
      return patch;
    }
    let lastPatch = "";
    function reset() {
      preview.value = null;
      actionTitle.value = "";
      token.value = "";
      landing.value = "";
      lastPatch = "";
      for (const key of Object.keys(draft)) delete draft[key];
    }
    function applyPreview(next) {
      preview.value = next;
      const keys = /* @__PURE__ */ new Set();
      for (const item of next.fields) {
        if (!item.editable || !item.key) continue;
        keys.add(item.key);
        if (item.key in draft) continue;
        draft[item.key] = item.value;
      }
      for (const key of Object.keys(draft)) {
        if (!keys.has(key)) delete draft[key];
      }
      void ensureRefs(next.fields);
    }
    vue.watch(
      () => props.outcome,
      (next) => {
        reset();
        if (!next) return;
        preview.value = next.preview ?? null;
        actionTitle.value = next.title || next.action;
        token.value = next.token;
        landing.value = next.landing ?? "draft";
        for (const item of next.preview?.fields ?? []) {
          if (item.editable && item.key) draft[item.key] = item.value;
        }
        lastPatch = JSON.stringify(collectPatch());
        void ensureRefs(next.preview?.fields ?? []);
      },
      { immediate: true }
    );
    async function refresh() {
      if (!token.value || !preview.value) return;
      const patch = collectPatch();
      lastPatch = JSON.stringify(patch);
      refreshing.value = true;
      try {
        const res = await aiActionApi.preview(token.value, patch);
        applyPreview(res.preview);
      } catch {
      } finally {
        refreshing.value = false;
      }
    }
    function swapAccounts() {
      const debit = draft.debitAccount ?? "";
      draft.debitAccount = draft.creditAccount ?? "";
      draft.creditAccount = debit;
    }
    let refreshTimer = null;
    vue.watch(
      draft,
      () => {
        if (!token.value || !preview.value) return;
        const payload = JSON.stringify(collectPatch());
        if (payload === lastPatch) return;
        if (refreshTimer) clearTimeout(refreshTimer);
        refreshTimer = setTimeout(() => void refresh(), 350);
      },
      { deep: true }
    );
    async function onCommit() {
      if (!token.value || !canCommit.value) return;
      if (!canCommitPermission.value) {
        elementPlus.ElMessage.warning("没有「确认入账」权限");
        return;
      }
      loading.value = true;
      const patch = collectPatch();
      try {
        const res = await aiActionApi.commit(token.value, patch);
        const payload = res.result ?? {};
        const message = String(payload.message ?? "已执行");
        const route = typeof payload.route === "string" ? payload.route : "";
        token.value = "";
        preview.value = null;
        lastPatch = "";
        for (const key of Object.keys(draft)) delete draft[key];
        emit("done", {
          message: res.idempotent ? `已处理过：${message}` : message,
          route,
          routeText: String(payload.routeText ?? "查看明细")
        });
      } catch (err) {
        elementPlus.ElMessage.error(err?.message || "执行失败");
        void refresh();
      } finally {
        loading.value = false;
      }
    }
    async function onCancel() {
      const stale = token.value;
      reset();
      emit("close");
      if (!stale) return;
      try {
        await aiActionApi.cancel(stale);
      } catch {
      }
    }
    return (_ctx, _cache) => {
      const _component_el_option = vue.resolveComponent("el-option");
      const _component_el_select = vue.resolveComponent("el-select");
      const _component_el_date_picker = vue.resolveComponent("el-date-picker");
      const _component_el_input_number = vue.resolveComponent("el-input-number");
      const _component_el_input = vue.resolveComponent("el-input");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_table = vue.resolveComponent("el-table");
      const _component_el_button = vue.resolveComponent("el-button");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$1, [
        vue.createElementVNode("div", _hoisted_2$1, [
          _cache[0] || (_cache[0] = vue.createElementVNode("span", { class: "aivp__badge" }, "AI 指令", -1)),
          landingTag.value ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_3$1, vue.toDisplayString(landingTag.value), 1)) : vue.createCommentVNode("", true),
          vue.createElementVNode("span", _hoisted_4$1, vue.toDisplayString(preview.value?.title || actionTitle.value || "指令预览"), 1),
          refreshing.value ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_5$1, "重新预演…")) : vue.createCommentVNode("", true)
        ]),
        __props.ask && !preview.value ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_6$1, vue.toDisplayString(__props.ask), 1)) : preview.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 1 }, [
          vue.createElementVNode("div", {
            class: vue.normalizeClass(["aivp__summary", { "is-pending": !ready.value }])
          }, vue.toDisplayString(preview.value.summary), 3),
          missingList.value.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_7$1, [
            _cache[1] || (_cache[1] = vue.createElementVNode("span", { class: "aivp__missing-label" }, "还需补充：", -1)),
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(missingList.value, (m) => {
              return vue.openBlock(), vue.createElementBlock("span", {
                key: m.field,
                class: vue.normalizeClass(["aivp__missing-item", { "is-done": !isUnresolved(m.field) }]),
                onClick: ($event) => focusField(m.field)
              }, vue.toDisplayString(m.label) + vue.toDisplayString(isUnresolved(m.field) ? "" : " ✓"), 11, _hoisted_8$1);
            }), 128))
          ])) : vue.createCommentVNode("", true),
          preview.value.warnings?.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_9$1, [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(preview.value.warnings, (w, i) => {
              return vue.openBlock(), vue.createElementBlock("div", { key: i }, "· " + vue.toDisplayString(w), 1);
            }), 128))
          ])) : vue.createCommentVNode("", true),
          vue.createElementVNode("div", _hoisted_10$1, [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(editableFields.value, (item) => {
              return vue.openBlock(), vue.createElementBlock("div", {
                key: item.key,
                ref_for: true,
                ref: (el) => setFieldRef(item.key, el),
                class: vue.normalizeClass(["aivp__field", { "is-wide": isWide(item.key) }])
              }, [
                vue.createElementVNode("label", _hoisted_11$1, [
                  vue.createTextVNode(vue.toDisplayString(item.label), 1),
                  isUnresolved(item.key) ? (vue.openBlock(), vue.createElementBlock("em", _hoisted_12$1, "*")) : vue.createCommentVNode("", true)
                ]),
                item.kind === "account" ? (vue.openBlock(), vue.createBlock(AccountSelect, {
                  key: 0,
                  modelValue: draft[item.key],
                  "onUpdate:modelValue": ($event) => draft[item.key] = $event,
                  "value-key": "label",
                  suggest: item.options,
                  placeholder: item.placeholder
                }, null, 8, ["modelValue", "onUpdate:modelValue", "suggest", "placeholder"])) : item.kind === "partner" || item.kind === "department" || item.kind === "employee" ? (vue.openBlock(), vue.createBlock(_component_el_select, {
                  key: 1,
                  modelValue: draft[item.key],
                  "onUpdate:modelValue": ($event) => draft[item.key] = $event,
                  filterable: "",
                  clearable: "",
                  size: "small",
                  style: { "width": "100%" },
                  placeholder: item.placeholder || "从档案里选择"
                }, {
                  default: vue.withCtx(() => [
                    item.emptyLabel ? (vue.openBlock(), vue.createBlock(_component_el_option, {
                      key: 0,
                      label: item.emptyLabel,
                      value: ""
                    }, null, 8, ["label"])) : vue.createCommentVNode("", true),
                    (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(refOptions(item.kind), (row) => {
                      return vue.openBlock(), vue.createBlock(_component_el_option, {
                        key: row.id,
                        label: row.name,
                        value: row.name
                      }, null, 8, ["label", "value"]);
                    }), 128))
                  ]),
                  _: 2
                }, 1032, ["modelValue", "onUpdate:modelValue", "placeholder"])) : item.kind === "enum" ? (vue.openBlock(), vue.createBlock(_component_el_select, {
                  key: 2,
                  modelValue: draft[item.key],
                  "onUpdate:modelValue": ($event) => draft[item.key] = $event,
                  size: "small",
                  style: { "width": "100%" },
                  placeholder: item.placeholder || "请选择"
                }, {
                  default: vue.withCtx(() => [
                    (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(item.options ?? [], (opt) => {
                      return vue.openBlock(), vue.createBlock(_component_el_option, {
                        key: opt.value,
                        label: opt.label,
                        value: opt.value
                      }, null, 8, ["label", "value"]);
                    }), 128))
                  ]),
                  _: 2
                }, 1032, ["modelValue", "onUpdate:modelValue", "placeholder"])) : item.kind === "date" ? (vue.openBlock(), vue.createBlock(_component_el_date_picker, {
                  key: 3,
                  modelValue: draft[item.key],
                  "onUpdate:modelValue": ($event) => draft[item.key] = $event,
                  type: "date",
                  "value-format": "YYYY-MM-DD",
                  size: "small",
                  style: { "width": "100%" },
                  placeholder: "选择日期"
                }, null, 8, ["modelValue", "onUpdate:modelValue"])) : item.kind === "amount" ? (vue.openBlock(), vue.createBlock(_component_el_input_number, {
                  key: 4,
                  "model-value": toNumber(draft[item.key]),
                  min: 0,
                  precision: 2,
                  controls: false,
                  size: "small",
                  style: { "width": "100%" },
                  "onUpdate:modelValue": (v) => draft[item.key] = v == null ? "" : String(v)
                }, null, 8, ["model-value", "onUpdate:modelValue"])) : (vue.openBlock(), vue.createBlock(_component_el_input, {
                  key: 5,
                  modelValue: draft[item.key],
                  "onUpdate:modelValue": ($event) => draft[item.key] = $event,
                  size: "small",
                  placeholder: item.placeholder || "可补充"
                }, null, 8, ["modelValue", "onUpdate:modelValue", "placeholder"]))
              ], 2);
            }), 128))
          ]),
          preview.value.lines?.length ? (vue.openBlock(), vue.createBlock(_component_el_table, {
            key: 2,
            data: preview.value.lines,
            size: "small",
            class: "aivp__table"
          }, {
            default: vue.withCtx(() => [
              vue.createVNode(_component_el_table_column, {
                prop: "account",
                label: "科目",
                "min-width": "150"
              }),
              vue.createVNode(_component_el_table_column, {
                prop: "aux",
                label: "辅助核算",
                "min-width": "110"
              }, {
                default: vue.withCtx(({ row }) => [
                  vue.createTextVNode(vue.toDisplayString(row.aux || "—"), 1)
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                label: "借方",
                width: "110",
                align: "right"
              }, {
                default: vue.withCtx(({ row }) => [
                  vue.createTextVNode(vue.toDisplayString(row.debit ? money(row.debit) : ""), 1)
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                label: "贷方",
                width: "110",
                align: "right"
              }, {
                default: vue.withCtx(({ row }) => [
                  vue.createTextVNode(vue.toDisplayString(row.credit ? money(row.credit) : ""), 1)
                ]),
                _: 1
              })
            ]),
            _: 1
          }, 8, ["data"])) : vue.createCommentVNode("", true),
          canSwap.value ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_13$1, [
            vue.createVNode(_component_el_button, {
              link: "",
              type: "primary",
              size: "small",
              onClick: swapAccounts
            }, {
              default: vue.withCtx(() => [..._cache[2] || (_cache[2] = [
                vue.createTextVNode("↔ 借贷对调", -1)
              ])]),
              _: 1
            }),
            _cache[3] || (_cache[3] = vue.createElementVNode("span", { class: "aivp__tools-tip" }, "方向不对时先对调，分录会立即重算", -1))
          ])) : vue.createCommentVNode("", true),
          preview.value.items?.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_14$1, [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(preview.value.items, (it, i) => {
              return vue.openBlock(), vue.createElementBlock("div", {
                key: it.id || i,
                class: "aivp__item"
              }, [
                vue.createElementVNode("span", _hoisted_15$1, vue.toDisplayString(it.no || it.id), 1),
                vue.createElementVNode("span", _hoisted_16$1, vue.toDisplayString(it.summary || ""), 1),
                vue.createElementVNode("span", _hoisted_17$1, vue.toDisplayString(it.amount ? money(it.amount) : ""), 1)
              ]);
            }), 128))
          ])) : vue.createCommentVNode("", true)
        ], 64)) : vue.createCommentVNode("", true),
        preview.value || __props.ask ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_18$1, [
          vue.createVNode(_component_el_button, {
            size: "small",
            onClick: onCancel
          }, {
            default: vue.withCtx(() => [..._cache[4] || (_cache[4] = [
              vue.createTextVNode("放弃", -1)
            ])]),
            _: 1
          }),
          preview.value ? (vue.openBlock(), vue.createBlock(_component_el_button, {
            key: 0,
            type: "primary",
            size: "small",
            loading: loading.value,
            disabled: !canCommit.value,
            onClick: onCommit
          }, {
            default: vue.withCtx(() => [..._cache[5] || (_cache[5] = [
              vue.createTextVNode(" 确认执行 ", -1)
            ])]),
            _: 1
          }, 8, ["loading", "disabled"])) : vue.createCommentVNode("", true),
          preview.value && !canCommitPermission.value ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_19$1, "无「确认入账」权限")) : preview.value && unresolved.value.length ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_20$1, " 先补全 " + vue.toDisplayString(unresolved.value.map((m) => m.label).join("、")), 1)) : preview.value ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_21$1, vue.toDisplayString(landingTip.value), 1)) : vue.createCommentVNode("", true)
        ])) : vue.createCommentVNode("", true)
      ]);
    };
  }
});
const AiActionCard = /* @__PURE__ */ _export_sfc(_sfc_main$1, [["__scopeId", "data-v-171bfe75"]]);
const _hoisted_1 = ["disabled"];
const _hoisted_2 = {
  key: 0,
  class: "voice-fab__icon"
};
const _hoisted_3 = {
  key: 1,
  class: "voice-fab__wave"
};
const _hoisted_4 = {
  key: 0,
  class: "voice-fab__tip"
};
const _hoisted_5 = { class: "voice-dialog" };
const _hoisted_6 = {
  key: 0,
  class: "voice-hero"
};
const _hoisted_7 = { class: "voice-hero__chips" };
const _hoisted_8 = { class: "voice-dialog__bubble" };
const _hoisted_9 = { class: "voice-dialog__who" };
const _hoisted_10 = { class: "voice-dialog__msgtext" };
const _hoisted_11 = {
  key: 1,
  class: "voice-dialog__dots"
};
const _hoisted_12 = {
  key: 1,
  class: "voice-records"
};
const _hoisted_13 = { class: "voice-records__head" };
const _hoisted_14 = { class: "suggest-line" };
const _hoisted_15 = { class: "text-muted" };
const _hoisted_16 = { class: "entry-line text-muted" };
const _hoisted_17 = {
  key: 1,
  class: "suggest-line"
};
const _hoisted_18 = { class: "text-muted" };
const _hoisted_19 = {
  key: 2,
  class: "text-muted"
};
const _hoisted_20 = {
  key: 2,
  class: "text-muted"
};
const _hoisted_21 = {
  key: 0,
  class: "voice-records__foot"
};
const _hoisted_22 = {
  key: 0,
  class: "voice-dialog__cardtitle"
};
const _hoisted_23 = { class: "voice-dialog__actions" };
const _hoisted_24 = {
  key: 4,
  class: "voice-dialog__actions"
};
const _hoisted_25 = { class: "voice-dialog__upload" };
const _hoisted_26 = { class: "voice-dialog__files" };
const _hoisted_27 = { class: "voice-dialog__text" };
const _hoisted_28 = { class: "voice-dialog__demo" };
const _hoisted_29 = { class: "voice-dialog__demolabel" };
const _hoisted_30 = { class: "voice-dialog__demohint" };
const TYPE_INTERVAL = 40;
const TYPE_STEP = 2;
const STAGE_PAUSE = 500;
const MAX_BATCH = 20;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const _sfc_main = /* @__PURE__ */ vue.defineComponent({
  __name: "VoiceAssistant",
  setup(__props) {
    const userStore = useUserStore();
    const allowed = vue.computed(() => userStore.hasPermission("voice:use"));
    const canCommit = vue.computed(() => userStore.hasPermission("voice:commit"));
    const router = vueRouter.useRouter();
    const CAPABILITIES = ["查账 / 统计", "导出 Excel", "上传文件记账", "一句话记账", "借款 · 报销", "发工资 · 加人员", "审凭证"];
    const SAMPLE_GROUPS = [
      {
        label: "记账",
        pass: true,
        tip: "生成凭证草稿",
        samples: ["记一笔 800 元的水电费，银行付的"]
      },
      {
        label: "借款",
        pass: true,
        tip: "生成借款单，审核后才出凭证",
        samples: ["岳鹏 11月14日 借备用金 2400 元，银行转账"]
      },
      {
        label: "报销",
        pass: true,
        tip: "生成报销单，可冲他的借款",
        samples: ["岳鹏报销差旅费 1600 元，冲他的借款"]
      },
      {
        label: "工资",
        pass: true,
        tip: "生成工资表草稿",
        samples: ["发一下 10 月工资"]
      },
      {
        label: "审核",
        pass: true,
        tip: "审核指定凭证",
        samples: ["把记-0015 审了"]
      },
      {
        label: "查账",
        tip: "直接出表格",
        samples: ["这个月收支怎么样", "谁还欠我钱", "账上还剩多少钱"]
      },
      {
        label: "导出",
        tip: "生成 Excel",
        samples: ["导出这个月的凭证"]
      }
    ];
    const THINK_STAGES = [
      "收到，正在理解你的问题…",
      "正在查询账务数据…",
      "正在汇总计算…",
      "正在生成回答，AI 查询一般需要几十秒…"
    ];
    const state = vue.reactive({
      phase: "idle",
      elapsedMs: 0
    });
    const chat = vue.reactive({ items: [] });
    const chatRef = vue.ref(null);
    let streamSession = null;
    const textInputRef = vue.ref(null);
    const dialog = vue.reactive({
      visible: false,
      loading: false,
      title: "语音助手",
      transcript: "",
      card: null,
      exportId: void 0,
      textContent: "",
      /** 回答是否已输出完（打完后才亮出表格与导出按钮） */
      revealed: false
    });
    let turnSeq = 0;
    const UPLOAD_EXT = /\.(jpe?g|png|webp|bmp|tiff|pdf)$/i;
    const pickedFiles = vue.ref([]);
    const dragOver = vue.ref(false);
    const fileInput = vue.ref(null);
    const records = vue.ref([]);
    const confirmingAll = vue.ref(false);
    const draftedRecords = vue.computed(() => records.value.filter((r) => r.drafted && !r.confirmed));
    const failedRecords = vue.computed(() => records.value.filter((r) => !r.drafted));
    const composePlaceholder = vue.computed(
      () => pickedFiles.value.length ? "补充说明（可选）：这批文件是什么单据、想怎么记" : "不方便说话就打字，例：岳鹏 11月14日 借备用金 2400 元，银行转账"
    );
    const sendLabel = vue.computed(
      () => pickedFiles.value.length ? `识别并记账（${pickedFiles.value.length}）` : "发送"
    );
    function pickFiles() {
      fileInput.value?.click();
    }
    function acceptFiles(list) {
      const next = [...pickedFiles.value];
      for (const file of list) {
        if (!UPLOAD_EXT.test(file.name)) {
          elementPlus.ElMessage.warning(`「${file.name}」不是支持的票据类型（jpg/png/webp/bmp/tiff/pdf）`);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          elementPlus.ElMessage.warning(`「${file.name}」超过 20MB，请压缩后再上传`);
          continue;
        }
        if (next.some((f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) continue;
        next.push(file);
      }
      if (next.length > MAX_BATCH) {
        elementPlus.ElMessage.info(`单次最多识别 ${MAX_BATCH} 个文件，已保留前 ${MAX_BATCH} 个`);
      }
      pickedFiles.value = next.slice(0, MAX_BATCH);
    }
    function onFilesPicked(e) {
      const input = e.target;
      acceptFiles(Array.from(input.files ?? []));
      input.value = "";
    }
    function onDrop(e) {
      dragOver.value = false;
      if (!allowed.value) return;
      const dropped = Array.from(e.dataTransfer?.files ?? []);
      if (!dropped.length) return;
      acceptFiles(dropped);
    }
    function removeFile(index) {
      pickedFiles.value = pickedFiles.value.filter((_, i) => i !== index);
    }
    function clearRecords() {
      records.value = [];
    }
    function normalizeRecord(r) {
      const pick = (key) => {
        const f = (r.fields || []).find((x) => x.key === key);
        return f?.value === void 0 || f?.value === null || f?.value === "" ? null : f.value;
      };
      const total = pick("total_amount") ?? pick("amount");
      return {
        ...r,
        amount: r.amount ?? (total === null ? null : Number(total)),
        issueDate: r.issueDate ?? pick("issue_date")
      };
    }
    const actionOutcome = vue.ref(null);
    const actionAsk = vue.ref("");
    const actionLink = vue.ref(null);
    const QUERY_HINTS = /(多少|几笔|几张|怎么样|哪些|哪笔|看看|查一下|查询|统计|导出|余额|还剩|报表|欠)/;
    const WRITE_RULES = [
      {
        action: "voucher.create",
        // 「元」不是必需的：口语常说「收了客户 12000」「付了供应商 3000」，
        // 只要「收/付类动词 + 附近有金额」就按记账处理，问句会在这之后被排除
        re: /(记一笔|记一下|记个账|记账|挂账|挂一笔|走一笔|入账|入帐|做一笔|做张凭证|开一张|帮我记|帮忙记|垫付|收到|收了|收款|回款|付了|付给|付款|支付|花了|交了|报销).{0,15}\d/
      },
      { action: "voucher.modify", re: /(改|修改|调整).{0,10}(凭证|摘要|金额|科目|日期)/ },
      {
        action: "voucher.approve",
        // 凭证号和「审核」两个词的先后顺序都不固定：「审核一下记-12」「把记-0015 审了」
        re: /(审核|审批|批一下|批了|审了|过账|通过).{0,10}(凭证|单据|记-|记\d)|(凭证|单据|记-|记\d).{0,10}(审核|审批|批一下|批了|审了|过账|通过)/
      },
      {
        action: "employee.create",
        re: /(新增员工|添加员工|新增人员|加个员工|加员工|加个人|加了个人|加一个人|新员工|入职|招一个|录一个|录用)/
      },
      { action: "payroll.run", re: /(发工资|发薪|算工资|做工资表|工资表|发.{0,8}工资)/ }
    ];
    function detectAction(text) {
      const t = text.replace(/\s/g, "");
      if (!t || t.length < 3) return "";
      if (QUERY_HINTS.test(t) || /(吗|呢)$/.test(t) || /(有没有|是否|发了没|做了没|记了没)/.test(t)) return "";
      const hint = WRITE_RULES.find((r) => r.re.test(t));
      if (!hint) return "doc.submit";
      if (hint.action === "voucher.create" && !/\d/.test(t)) return "doc.submit";
      return hint.action;
    }
    const recordingHint = vue.computed(() => {
      const seconds = Math.floor(state.elapsedMs / 1e3);
      return `正在录音 ${seconds}s`;
    });
    let typeTimer = null;
    let stageTimer = null;
    function clearTypeTimers() {
      if (typeTimer) {
        clearInterval(typeTimer);
        typeTimer = null;
      }
      if (stageTimer) {
        clearTimeout(stageTimer);
        stageTimer = null;
      }
    }
    function scrollToBottom() {
      void vue.nextTick(() => {
        const el = chatRef.value;
        if (el) el.scrollTop = el.scrollHeight;
      });
    }
    function typeText(msg, full, onDone) {
      if (typeTimer) clearInterval(typeTimer);
      let i = 0;
      typeTimer = setInterval(() => {
        i += TYPE_STEP;
        msg.text = full.slice(0, i);
        scrollToBottom();
        if (i >= full.length) {
          if (typeTimer) clearInterval(typeTimer);
          typeTimer = null;
          onDone?.();
        }
      }, TYPE_INTERVAL);
    }
    function startThinking(msg) {
      let stage = 0;
      const next = () => {
        stage++;
        if (stage >= THINK_STAGES.length) return;
        stageTimer = setTimeout(() => typeText(msg, THINK_STAGES[stage], next), STAGE_PAUSE);
      };
      typeText(msg, THINK_STAGES[0], next);
    }
    function appendAssistant(text, done = true) {
      const msg = vue.reactive({ role: "assistant", text: "", done: false });
      chat.items.push(msg);
      scrollToBottom();
      typeText(msg, text, () => {
        msg.done = done;
      });
    }
    function finishThinking() {
      clearTypeTimers();
      const idx = chat.items.findIndex((m) => m.role === "assistant" && !m.done);
      if (idx >= 0) chat.items.splice(idx, 1);
      scrollToBottom();
    }
    function onFabClick() {
      openVoiceDialog();
    }
    function openVoiceDialog() {
      stopSpeaking();
      clearTypeTimers();
      state.phase = "idle";
      state.elapsedMs = 0;
      chat.items = [];
      dialog.visible = true;
      dialog.title = "语音助手";
      dialog.transcript = "";
      dialog.card = null;
      dialog.exportId = void 0;
      dialog.revealed = false;
      dialog.loading = false;
      dialog.textContent = "";
      resetAction();
      pickedFiles.value = [];
      records.value = [];
    }
    function onExternalOpen() {
      openVoiceDialog();
    }
    async function startVoice() {
      stopSpeaking();
      state.phase = "recording";
      state.elapsedMs = 0;
      dialog.visible = true;
      streamSession = await startStreamingVoice({
        onStatus: (s) => {
          state.elapsedMs = s.ms;
        },
        onPartial: (text) => {
          dialog.textContent = text;
        },
        onError: (message) => {
          elementPlus.ElMessage.warning(message);
        }
      });
    }
    async function stopVoice() {
      const s = streamSession;
      streamSession = null;
      if (!s) return;
      const { text, wav } = await s.stop();
      state.phase = "idle";
      const final = text.trim();
      if (final) {
        dialog.textContent = final;
        void submitCurrent();
        return;
      }
      if (wav.size) {
        try {
          const { text: rest } = await voiceApi.transcribe(wav);
          if (rest.trim()) {
            dialog.textContent = rest.trim();
            void submitCurrent();
            return;
          }
        } catch {
          elementPlus.ElMessage.error("语音识别失败，请稍后重试，或直接打字查询");
          return;
        }
      }
      elementPlus.ElMessage.info("没有听清内容，可以按住 Alt 重试，或直接打字");
    }
    async function submitQuery(text) {
      const turn = ++turnSeq;
      dialog.loading = true;
      dialog.revealed = false;
      dialog.card = null;
      dialog.exportId = void 0;
      const think = vue.reactive({ role: "assistant", text: "", done: false });
      chat.items.push(think);
      scrollToBottom();
      startThinking(think);
      try {
        const result = await voiceApi.queryText(text);
        if (turn !== turnSeq) return;
        showResult(result);
        speak(result.reply);
      } catch {
        if (turn !== turnSeq) return;
        finishThinking();
        appendAssistant("查询失败，请稍后重试，或换个说法试试");
        elementPlus.ElMessage.error("查询失败，请稍后重试");
      } finally {
        if (turn === turnSeq) dialog.loading = false;
      }
    }
    function showResult(result) {
      finishThinking();
      dialog.title = "语音助手";
      dialog.transcript = result.transcript ?? "";
      dialog.card = result.intentId === "fallback" ? null : result.card ?? null;
      dialog.exportId = result.exportId;
      const msg = vue.reactive({ role: "assistant", text: "", done: false });
      chat.items.push(msg);
      scrollToBottom();
      typeText(msg, result.reply, () => {
        msg.done = true;
        dialog.revealed = true;
      });
    }
    function resetAction() {
      actionOutcome.value = null;
      actionAsk.value = "";
      actionLink.value = null;
    }
    async function uploadRecords(files, note) {
      const turn = ++turnSeq;
      resetAction();
      dialog.loading = true;
      const think = vue.reactive({
        role: "assistant",
        text: `正在识别 ${files.length} 个文件，并生成凭证草稿…`,
        done: false
      });
      chat.items.push(think);
      scrollToBottom();
      try {
        const results = await recordApi.upload(files, note);
        if (turn !== turnSeq) return;
        finishThinking();
        records.value = (results ?? []).map(normalizeRecord);
        const drafted = records.value.filter((r) => r.drafted).length;
        const failed = records.value.length - drafted;
        if (drafted > 0) {
          appendAssistant(
            `已识别 ${records.value.length} 个文件，生成 ${drafted} 份草稿${failed ? `，${failed} 个需人工处理` : ""}。核对后点「确认入账」才会计入账簿。`
          );
        } else {
          appendAssistant(
            records.value.length ? "文件已识别，但没有可自动生成的草稿，原因见下方列表。" : "没有新增可记账的文件。"
          );
        }
      } catch (err) {
        if (turn !== turnSeq) return;
        finishThinking();
        appendAssistant(`上传失败：${err?.message || "请稍后重试"}`);
      } finally {
        if (turn === turnSeq) dialog.loading = false;
      }
    }
    async function planAction(text) {
      const turn = ++turnSeq;
      resetAction();
      dialog.loading = true;
      const think = vue.reactive({
        role: "assistant",
        text: "正在理解这句话并生成草稿预览…",
        done: false
      });
      chat.items.push(think);
      scrollToBottom();
      try {
        const outcome = await aiActionApi.plan(text, "text");
        if (turn !== turnSeq) return;
        finishThinking();
        if (outcome.unsupported) {
          actionAsk.value = outcome.ask || "这个操作我还不会，可以换个说法试试";
          return;
        }
        const plan = outcome;
        actionOutcome.value = plan;
        actionAsk.value = plan.ask || "";
      } catch (err) {
        if (turn !== turnSeq) return;
        finishThinking();
        appendAssistant(err?.message || "没听懂这句话，换个说法试试");
      } finally {
        if (turn === turnSeq) dialog.loading = false;
      }
    }
    async function submitCurrent() {
      if (dialog.loading) {
        elementPlus.ElMessage.info("上一条还在处理，稍等一两秒");
        return;
      }
      const text = dialog.textContent.trim();
      const files = pickedFiles.value.slice();
      if (!text && !files.length) return;
      if (stageTimer) {
        clearTimeout(stageTimer);
        stageTimer = null;
      }
      dialog.textContent = "";
      dialog.transcript = text;
      chat.items.push({
        role: "user",
        text: files.length ? `${text ? `${text}（` : "（"}上传 ${files.length} 个文件${text ? "）" : ""}` : text,
        done: true
      });
      scrollToBottom();
      if (files.length) {
        pickedFiles.value = [];
        await uploadRecords(files, text);
        return;
      }
      if (!detectAction(text)) {
        await submitQuery(text);
        return;
      }
      await planAction(text);
    }
    function onSubmit() {
      void submitCurrent();
    }
    function onSampleCmd(cmd) {
      dialog.textContent = cmd;
      vue.nextTick(() => textInputRef.value?.focus());
    }
    function onConfirmRecord(row) {
      void (async () => {
        if (!row.receiptId) return;
        row.confirming = true;
        try {
          await recordApi.confirm(row.receiptId);
          row.confirmed = true;
          elementPlus.ElMessage.success("已确认入账");
        } catch (err) {
          elementPlus.ElMessage.error(err?.message || "确认失败");
        } finally {
          row.confirming = false;
        }
      })();
    }
    function onConfirmAll() {
      void (async () => {
        const targets = draftedRecords.value.filter((r) => r.receiptId);
        if (!targets.length) return;
        confirmingAll.value = true;
        let ok = 0;
        for (const row of targets) {
          try {
            await recordApi.confirm(row.receiptId);
            row.confirmed = true;
            ok++;
          } catch (err) {
            elementPlus.ElMessage.error(`${row.fileName}：${err?.message || "确认失败"}`);
          }
        }
        confirmingAll.value = false;
        if (ok) elementPlus.ElMessage.success(`已确认入账 ${ok} 个文件`);
      })();
    }
    function onActionClose() {
      resetAction();
    }
    function onActionDone(payload) {
      resetAction();
      appendAssistant(payload.message);
      elementPlus.ElMessage.success(payload.message);
      if (payload.route) actionLink.value = { text: payload.routeText || "查看明细", to: payload.route };
    }
    function gotoActionLink() {
      const link = actionLink.value;
      if (!link) return;
      actionLink.value = null;
      dialog.visible = false;
      void router.push(link.to);
    }
    function onDownload() {
      if (!dialog.exportId) return;
      voiceApi.downloadExport(dialog.exportId, `${dialog.card?.title ?? "语音查询"}_${Date.now()}.xlsx`);
    }
    function summaryMethod({ columns }) {
      const totals = dialog.card?.totals ?? {};
      return columns.map((col) => {
        const key = col.property;
        if (!key) return "合计";
        const v = totals[key];
        if (typeof v === "number") return formatAmount(v);
        return v == null ? "" : String(v);
      });
    }
    function onAskAgain() {
      openVoiceDialog();
    }
    function onDialogClosed() {
      stopSpeaking();
      clearTypeTimers();
      const s = streamSession;
      streamSession = null;
      void s?.stop(true).then(() => {
        state.phase = "idle";
      });
    }
    function onKeyDown(e) {
      if (e.key !== "Alt") return;
      if (e.ctrlKey || e.shiftKey || e.metaKey) return;
      if (!dialog.visible) return;
      e.preventDefault();
      if (e.repeat || state.phase !== "idle") return;
      startVoice().catch(() => {
        state.phase = "idle";
        elementPlus.ElMessage.warning("无法访问麦克风，可以直接在弹窗里打字查询");
      });
    }
    function onKeyUp(e) {
      if (e.key !== "Alt") return;
      if (state.phase !== "recording") return;
      e.preventDefault();
      void stopVoice();
    }
    function onBlur() {
      if (state.phase === "recording") void stopVoice();
    }
    vue.onMounted(() => {
      window.addEventListener("keydown", onKeyDown);
      window.addEventListener("keyup", onKeyUp);
      window.addEventListener("blur", onBlur);
      window.addEventListener("boki:open-voice", onExternalOpen);
    });
    vue.onUnmounted(() => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("boki:open-voice", onExternalOpen);
      clearTypeTimers();
      void streamSession?.stop(true);
      streamSession = null;
    });
    return (_ctx, _cache) => {
      const _component_el_tooltip = vue.resolveComponent("el-tooltip");
      const _component_el_tag = vue.resolveComponent("el-tag");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_table = vue.resolveComponent("el-table");
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_input = vue.resolveComponent("el-input");
      const _component_el_dialog = vue.resolveComponent("el-dialog");
      return vue.openBlock(), vue.createElementBlock(vue.Fragment, null, [
        allowed.value ? (vue.openBlock(), vue.createElementBlock("div", {
          key: 0,
          class: vue.normalizeClass(["voice-fab", { "is-recording": state.phase === "recording" }])
        }, [
          vue.createVNode(_component_el_tooltip, {
            content: "语音助手：按住 Alt 说一句话，或上传票据文件 —— 查账、导出 Excel、记账、借款、报销、发工资都能办",
            placement: "left"
          }, {
            default: vue.withCtx(() => [
              vue.createElementVNode("button", {
                class: "voice-fab__btn",
                disabled: dialog.loading,
                onClick: onFabClick
              }, [
                state.phase !== "recording" ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_2, "🎙️")) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_3, [..._cache[4] || (_cache[4] = [
                  vue.createElementVNode("i", null, null, -1),
                  vue.createElementVNode("i", null, null, -1),
                  vue.createElementVNode("i", null, null, -1),
                  vue.createElementVNode("i", null, null, -1)
                ])]))
              ], 8, _hoisted_1)
            ]),
            _: 1
          }),
          state.phase === "recording" ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_4, vue.toDisplayString(recordingHint.value) + "，松开 Alt 自动查询 ", 1)) : vue.createCommentVNode("", true)
        ], 2)) : vue.createCommentVNode("", true),
        allowed.value ? (vue.openBlock(), vue.createBlock(_component_el_dialog, {
          key: 1,
          modelValue: dialog.visible,
          "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => dialog.visible = $event),
          title: dialog.title,
          width: "780px",
          "append-to-body": "",
          "destroy-on-close": "",
          "close-on-click-modal": false,
          onClosed: onDialogClosed
        }, {
          default: vue.withCtx(() => [
            vue.createElementVNode("div", _hoisted_5, [
              !chat.items.length && !records.value.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_6, [
                _cache[5] || (_cache[5] = vue.createElementVNode("div", { class: "voice-hero__title" }, [
                  vue.createTextVNode(" 按住 "),
                  vue.createElementVNode("kbd", null, "Alt"),
                  vue.createTextVNode(" 说一句话，或上传文件，助手自动处理 ")
                ], -1)),
                vue.createElementVNode("div", _hoisted_7, [
                  (vue.openBlock(), vue.createElementBlock(vue.Fragment, null, vue.renderList(CAPABILITIES, (chip) => {
                    return vue.createElementVNode("span", {
                      key: chip,
                      class: "voice-hero__chip"
                    }, vue.toDisplayString(chip), 1);
                  }), 64))
                ]),
                _cache[6] || (_cache[6] = vue.createElementVNode("div", { class: "voice-hero__tip" }, " 查账、统计、导出直接出结果；上传票据（可多选）或说一句「记一笔 800 元水电费」， 助手会把识别结果填进确认卡片，核对后点「确认」才入账，且一律只生成草稿。 ", -1))
              ])) : vue.createCommentVNode("", true),
              vue.createElementVNode("div", {
                ref_key: "chatRef",
                ref: chatRef,
                class: "voice-dialog__chat"
              }, [
                (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(chat.items, (msg, idx) => {
                  return vue.openBlock(), vue.createElementBlock("div", {
                    key: idx,
                    class: vue.normalizeClass(["voice-dialog__row", msg.role === "user" ? "is-user" : "is-assistant"])
                  }, [
                    vue.createElementVNode("div", _hoisted_8, [
                      vue.createElementVNode("span", _hoisted_9, vue.toDisplayString(msg.role === "user" ? "我" : "助手"), 1),
                      vue.createElementVNode("span", _hoisted_10, vue.toDisplayString(msg.text), 1),
                      !msg.done ? (vue.openBlock(), vue.createElementBlock("span", {
                        key: 0,
                        class: vue.normalizeClass(["voice-dialog__caret", { "is-thinking": msg.role === "assistant" && dialog.loading }])
                      }, null, 2)) : vue.createCommentVNode("", true),
                      msg.role === "assistant" && !msg.done && dialog.loading ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_11, [..._cache[7] || (_cache[7] = [
                        vue.createElementVNode("i", null, null, -1),
                        vue.createElementVNode("i", null, null, -1),
                        vue.createElementVNode("i", null, null, -1)
                      ])])) : vue.createCommentVNode("", true)
                    ])
                  ], 2);
                }), 128))
              ], 512),
              records.value.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_12, [
                vue.createElementVNode("div", _hoisted_13, [
                  _cache[9] || (_cache[9] = vue.createElementVNode("strong", null, "文件识别结果", -1)),
                  draftedRecords.value.length ? (vue.openBlock(), vue.createBlock(_component_el_tag, {
                    key: 0,
                    type: "success",
                    size: "small"
                  }, {
                    default: vue.withCtx(() => [
                      vue.createTextVNode(" 待确认 " + vue.toDisplayString(draftedRecords.value.length), 1)
                    ]),
                    _: 1
                  })) : vue.createCommentVNode("", true),
                  failedRecords.value.length ? (vue.openBlock(), vue.createBlock(_component_el_tag, {
                    key: 1,
                    type: "warning",
                    size: "small"
                  }, {
                    default: vue.withCtx(() => [
                      vue.createTextVNode(" 需人工 " + vue.toDisplayString(failedRecords.value.length), 1)
                    ]),
                    _: 1
                  })) : vue.createCommentVNode("", true),
                  vue.createVNode(_component_el_button, {
                    link: "",
                    size: "small",
                    onClick: clearRecords
                  }, {
                    default: vue.withCtx(() => [..._cache[8] || (_cache[8] = [
                      vue.createTextVNode("收起", -1)
                    ])]),
                    _: 1
                  })
                ]),
                vue.createVNode(_component_el_table, {
                  data: records.value,
                  size: "small",
                  "max-height": "240"
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_table_column, {
                      prop: "fileName",
                      label: "文件",
                      "min-width": "150",
                      "show-overflow-tooltip": ""
                    }),
                    vue.createVNode(_component_el_table_column, {
                      width: "100",
                      label: "识别"
                    }, {
                      default: vue.withCtx(({ row }) => [
                        vue.createVNode(_component_el_tag, {
                          size: "small",
                          type: row.drafted ? "success" : row.status === "duplicate" ? "info" : "warning"
                        }, {
                          default: vue.withCtx(() => [
                            vue.createTextVNode(vue.toDisplayString(row.receiptTypeName || "未识别"), 1)
                          ]),
                          _: 2
                        }, 1032, ["type"])
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_table_column, {
                      label: "AI 判断",
                      "min-width": "240"
                    }, {
                      default: vue.withCtx(({ row }) => [
                        row.drafted && row.draft ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
                          vue.createElementVNode("div", _hoisted_14, [
                            vue.createVNode(_component_el_tag, {
                              size: "small",
                              type: "success"
                            }, {
                              default: vue.withCtx(() => [..._cache[10] || (_cache[10] = [
                                vue.createTextVNode("草稿已生成", -1)
                              ])]),
                              _: 1
                            }),
                            vue.createElementVNode("span", _hoisted_15, "记" + vue.toDisplayString(row.draft.voucherNo) + " · " + vue.toDisplayString(row.draft.voucherDate), 1)
                          ]),
                          vue.createElementVNode("div", _hoisted_16, vue.toDisplayString(row.draft.entries.map((e) => `${Number(e.debit) ? "借" : "贷"} ${e.accountName} ${Number(e.debit || e.credit)}`).join("；")), 1)
                        ], 64)) : row.drafted && row.claims && row.claims.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_17, [
                          vue.createVNode(_component_el_tag, {
                            size: "small",
                            type: "success"
                          }, {
                            default: vue.withCtx(() => [..._cache[11] || (_cache[11] = [
                              vue.createTextVNode("报销单已生成", -1)
                            ])]),
                            _: 1
                          }),
                          vue.createElementVNode("span", _hoisted_18, vue.toDisplayString(row.claims.map((c) => `${c.claimNo}（${c.claimTypeLabel} ${Number(c.totalAmount)}）`).join("、")), 1)
                        ])) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_19, vue.toDisplayString(row.blockReason || row.draftMessage || row.message || "需人工处理"), 1))
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_table_column, {
                      label: "金额",
                      width: "110",
                      align: "right"
                    }, {
                      default: vue.withCtx(({ row }) => [
                        vue.createTextVNode(vue.toDisplayString(row.amount != null ? vue.unref(formatAmount)(row.amount) : "—"), 1)
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_table_column, {
                      label: "操作",
                      width: "120",
                      fixed: "right"
                    }, {
                      default: vue.withCtx(({ row }) => [
                        row.confirmed ? (vue.openBlock(), vue.createBlock(_component_el_tag, {
                          key: 0,
                          type: "success",
                          size: "small"
                        }, {
                          default: vue.withCtx(() => [..._cache[12] || (_cache[12] = [
                            vue.createTextVNode("已入账", -1)
                          ])]),
                          _: 1
                        })) : row.drafted && row.receiptId ? (vue.openBlock(), vue.createBlock(_component_el_button, {
                          key: 1,
                          link: "",
                          type: "primary",
                          loading: row.confirming,
                          disabled: !canCommit.value,
                          onClick: ($event) => onConfirmRecord(row)
                        }, {
                          default: vue.withCtx(() => [..._cache[13] || (_cache[13] = [
                            vue.createTextVNode("确认入账", -1)
                          ])]),
                          _: 1
                        }, 8, ["loading", "disabled", "onClick"])) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_20, "—"))
                      ]),
                      _: 1
                    })
                  ]),
                  _: 1
                }, 8, ["data"]),
                draftedRecords.value.length > 1 ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_21, [
                  vue.createVNode(_component_el_button, {
                    size: "small",
                    type: "primary",
                    plain: "",
                    loading: confirmingAll.value,
                    disabled: !canCommit.value,
                    onClick: onConfirmAll
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_icon, null, {
                        default: vue.withCtx(() => [
                          vue.createVNode(vue.unref(iconsVue.Select))
                        ]),
                        _: 1
                      }),
                      vue.createTextVNode("全部确认入账（" + vue.toDisplayString(draftedRecords.value.length) + "） ", 1)
                    ]),
                    _: 1
                  }, 8, ["loading", "disabled"])
                ])) : vue.createCommentVNode("", true)
              ])) : vue.createCommentVNode("", true),
              dialog.revealed && dialog.card?.columns?.length ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 2 }, [
                dialog.card.title ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_22, vue.toDisplayString(dialog.card.title), 1)) : vue.createCommentVNode("", true),
                vue.createVNode(_component_el_table, {
                  data: dialog.card.rows,
                  "show-summary": !!dialog.card.totals,
                  "summary-method": summaryMethod,
                  size: "small",
                  "max-height": "300",
                  class: "voice-dialog__table"
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_table_column, {
                      type: "index",
                      label: "#",
                      width: "46"
                    }),
                    (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(dialog.card.columns, (col) => {
                      return vue.openBlock(), vue.createBlock(_component_el_table_column, {
                        key: col.key,
                        prop: col.key,
                        label: col.label,
                        "min-width": col.width ? col.width : void 0,
                        align: col.numeric ? "right" : "left"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createTextVNode(vue.toDisplayString(col.numeric ? vue.unref(formatAmount)(Number(row[col.key] ?? 0)) : row[col.key] ?? ""), 1)
                        ]),
                        _: 2
                      }, 1032, ["prop", "label", "min-width", "align"]);
                    }), 128))
                  ]),
                  _: 1
                }, 8, ["data", "show-summary"]),
                vue.createElementVNode("div", _hoisted_23, [
                  vue.createVNode(_component_el_button, {
                    type: "primary",
                    disabled: !dialog.exportId,
                    onClick: onDownload
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_icon, null, {
                        default: vue.withCtx(() => [
                          vue.createVNode(vue.unref(iconsVue.Download))
                        ]),
                        _: 1
                      }),
                      _cache[14] || (_cache[14] = vue.createTextVNode("下载 Excel ", -1))
                    ]),
                    _: 1
                  }, 8, ["disabled"]),
                  vue.createVNode(_component_el_button, { onClick: onAskAgain }, {
                    default: vue.withCtx(() => [..._cache[15] || (_cache[15] = [
                      vue.createTextVNode("重新说", -1)
                    ])]),
                    _: 1
                  })
                ])
              ], 64)) : vue.createCommentVNode("", true),
              actionOutcome.value || actionAsk.value ? (vue.openBlock(), vue.createBlock(AiActionCard, {
                key: 3,
                outcome: actionOutcome.value,
                ask: actionAsk.value,
                onClose: onActionClose,
                onDone: onActionDone
              }, null, 8, ["outcome", "ask"])) : vue.createCommentVNode("", true),
              actionLink.value ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_24, [
                vue.createVNode(_component_el_button, {
                  type: "primary",
                  link: "",
                  onClick: gotoActionLink
                }, {
                  default: vue.withCtx(() => [
                    vue.createTextVNode(vue.toDisplayString(actionLink.value.text) + " →", 1)
                  ]),
                  _: 1
                })
              ])) : vue.createCommentVNode("", true),
              vue.createElementVNode("div", {
                class: vue.normalizeClass(["voice-dialog__compose", { "is-dragover": dragOver.value }]),
                onDragover: _cache[1] || (_cache[1] = vue.withModifiers(($event) => dragOver.value = true, ["prevent"])),
                onDragleave: _cache[2] || (_cache[2] = vue.withModifiers(($event) => dragOver.value = false, ["prevent"])),
                onDrop: vue.withModifiers(onDrop, ["prevent"])
              }, [
                vue.createElementVNode("div", _hoisted_25, [
                  vue.createVNode(_component_el_button, {
                    size: "small",
                    disabled: !canCommit.value,
                    onClick: pickFiles
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_icon, null, {
                        default: vue.withCtx(() => [
                          vue.createVNode(vue.unref(iconsVue.UploadFilled))
                        ]),
                        _: 1
                      }),
                      _cache[16] || (_cache[16] = vue.createTextVNode("添加文件 ", -1))
                    ]),
                    _: 1
                  }, 8, ["disabled"]),
                  vue.createElementVNode("span", { class: "voice-dialog__upload-tip" }, " jpg/png/webp/bmp/tiff/pdf，可多选或直接拖进来，单次最多 " + vue.toDisplayString(MAX_BATCH) + " 个 ")
                ]),
                vue.createElementVNode("div", _hoisted_26, [
                  (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(pickedFiles.value, (f, i) => {
                    return vue.openBlock(), vue.createBlock(_component_el_tag, {
                      key: `${f.name}-${i}`,
                      size: "small",
                      closable: "",
                      onClose: ($event) => removeFile(i)
                    }, {
                      default: vue.withCtx(() => [
                        vue.createTextVNode(vue.toDisplayString(f.name), 1)
                      ]),
                      _: 2
                    }, 1032, ["onClose"]);
                  }), 128))
                ]),
                vue.createElementVNode("input", {
                  ref_key: "fileInput",
                  ref: fileInput,
                  type: "file",
                  multiple: "",
                  accept: ".jpg,.jpeg,.png,.webp,.bmp,.tiff,.pdf",
                  class: "voice-dialog__fileinput",
                  onChange: onFilesPicked
                }, null, 544),
                vue.createElementVNode("div", _hoisted_27, [
                  vue.createVNode(_component_el_input, {
                    ref_key: "textInputRef",
                    ref: textInputRef,
                    modelValue: dialog.textContent,
                    "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => dialog.textContent = $event),
                    placeholder: composePlaceholder.value,
                    clearable: true,
                    onKeyup: vue.withKeys(onSubmit, ["enter"])
                  }, null, 8, ["modelValue", "placeholder"]),
                  vue.createVNode(_component_el_button, {
                    type: "primary",
                    plain: "",
                    loading: dialog.loading,
                    onClick: onSubmit
                  }, {
                    default: vue.withCtx(() => [
                      vue.createTextVNode(vue.toDisplayString(sendLabel.value), 1)
                    ]),
                    _: 1
                  }, 8, ["loading"])
                ])
              ], 34),
              vue.createElementVNode("div", _hoisted_28, [
                _cache[17] || (_cache[17] = vue.createElementVNode("div", { class: "voice-dialog__demohead" }, [
                  vue.createElementVNode("span", { class: "voice-dialog__demotitle" }, "照着这样说"),
                  vue.createElementVNode("span", { class: "voice-dialog__demopattern" }, [
                    vue.createElementVNode("em", null, "时间"),
                    vue.createTextVNode(" + "),
                    vue.createElementVNode("em", null, "谁"),
                    vue.createTextVNode(" + "),
                    vue.createElementVNode("em", null, "什么事"),
                    vue.createTextVNode(" + "),
                    vue.createElementVNode("em", null, "多少钱"),
                    vue.createTextVNode("（怎么付、走什么科目可加可不加） ")
                  ])
                ], -1)),
                (vue.openBlock(), vue.createElementBlock(vue.Fragment, null, vue.renderList(SAMPLE_GROUPS, (group) => {
                  return vue.createElementVNode("div", {
                    key: group.label,
                    class: "voice-dialog__demorow"
                  }, [
                    vue.createElementVNode("span", _hoisted_29, vue.toDisplayString(group.label), 1),
                    (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(group.samples, (cmd) => {
                      return vue.openBlock(), vue.createBlock(_component_el_tag, {
                        key: cmd,
                        class: "voice-dialog__cmd",
                        type: group.pass ? "success" : "primary",
                        effect: group.pass ? "light" : "plain",
                        onClick: ($event) => onSampleCmd(cmd)
                      }, {
                        default: vue.withCtx(() => [
                          vue.createTextVNode(vue.toDisplayString(cmd), 1)
                        ]),
                        _: 2
                      }, 1032, ["type", "effect", "onClick"]);
                    }), 128)),
                    vue.createElementVNode("span", _hoisted_30, vue.toDisplayString(group.tip), 1)
                  ]);
                }), 64)),
                _cache[18] || (_cache[18] = vue.createElementVNode("div", { class: "voice-dialog__demofoot" }, " 点示例只填入输入框，数字、日期、人名可以直接改，改完回车发送；说漏了助手会追问补上。 也可以先点「添加文件」选一批票据，助手会逐个识别并生成草稿。 ", -1))
              ])
            ])
          ]),
          _: 1
        }, 8, ["modelValue", "title"])) : vue.createCommentVNode("", true)
      ], 64);
    };
  }
});
const VoiceAssistant = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-ad037476"]]);

export {
  VoiceAssistant,
  AiActionCard,
}
