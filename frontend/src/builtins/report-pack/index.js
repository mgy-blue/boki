/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI report-pack 1.1.3 implementation for built-in use.
 */
import { get, post, put, del, download } from "@/api/http"
import { useUserStore } from "@/stores/user"
import * as vue from "vue"
import * as vueRouter from "vue-router"
import dayjs2 from "dayjs"
import * as elementPlus from "element-plus"
import * as iconsVue from "@element-plus/icons-vue"
import * as XLSX2 from "xlsx"
import "./style.css"

function _interopNamespaceDefault(e) {
  const n = Object.create(null, { [Symbol.toStringTag]: { value: "Module" } });
  if (e) {
    for (const k in e) {
      if (k !== "default") {
        const d = Object.getOwnPropertyDescriptor(e, k);
        Object.defineProperty(n, k, d.get ? d : {
          enumerable: true,
          get: () => e[k]
        });
      }
    }
  }
  n.default = e;
  return Object.freeze(n);
}
const XLSX__namespace = /* @__PURE__ */ _interopNamespaceDefault(XLSX2);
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
const systemApi = {
  dashboard: () => get("/system/dashboard"),
  info: () => get("/system/info"),
  company: () => get("/system/company"),
  saveCompany: (data) => put("/system/company", data),
  logs: (params) => get("/system/logs", params),
  cleanLogs: (data) => post("/system/logs/clean", data),
  backups: () => get("/system/backups"),
  createBackup: () => post("/system/backups"),
  restore: (data) => post("/system/backups/restore", data),
  /** 上传明文数据库：服务端用当前 vault.key 重新加密后暂存，随后自动重启换库 */
  restorePlain: (file) => {
    const form = new FormData();
    form.append("file", file);
    form.append("confirm", "true");
    return post(
      "/system/backups/restore-plain",
      form,
      { timeout: 3e5 }
    );
  },
  removeBackup: (filename) => del(`/system/backups/${encodeURIComponent(filename)}`),
  downloadBackup: (filename) => download("/system/backups/download", { filename }, filename),
  /** 明文导出：前端须二次确认，导出的文件无需密钥即可打开 */
  downloadBackupPlain: (filename) => download(
    "/system/backups/download",
    { filename, format: "plain" },
    filename.replace(/\.db$/, "-plain.db")
  ),
  // ============ AI 模型设置 ============
  aiConfig: () => get("/ai/config"),
  saveAiConfig: (data) => put("/ai/config", data),
  testAi: () => post("/ai/test"),
  aiStatus: () => get("/ai/status")
};
const reportApi = {
  balanceSheet: (params) => get("/reports/balance-sheet", params),
  profitLoss: (params) => get("/reports/profit-loss", params),
  ledger: (params) => get("/reports/ledger", params),
  cashFlow: (params) => get("/reports/cash-flow", params),
  expenseAnalysis: (params) => get("/reports/expense-analysis", params),
  monthlyClose: (params) => get("/reports/monthly-close", params),
  overview: (params) => get("/reports/overview", params),
  cockpit: (params) => get("/reports/cockpit", params)
};
function formatAmount(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}
function formatDate(value, pattern = "YYYY-MM-DD") {
  if (!value) return "";
  const d = dayjs2(value);
  return d.isValid() ? d.format(pattern) : "";
}
function periodToYearMonth(period) {
  const p = Number(period ?? 0);
  if (!p) {
    const now = dayjs2();
    return [now.year(), now.month() + 1];
  }
  return [Math.floor(p / 100), p % 100];
}
function yearMonthToPeriod(year, month) {
  return Number(`${year}${String(month).padStart(2, "0")}`);
}
function currentPeriod() {
  return yearMonthToPeriod(dayjs2().year(), dayjs2().month() + 1);
}
function periodLabel(period) {
  const [y, m] = periodToYearMonth(period);
  return `${y} 年 ${m} 月`;
}
const _hoisted_1$6 = { class: "page" };
const _hoisted_2$6 = { class: "welcome__inner" };
const _hoisted_3$6 = { class: "welcome__hello" };
const _hoisted_4$6 = { class: "welcome__sub" };
const _hoisted_5$6 = { class: "welcome__quick" };
const _hoisted_6$6 = { class: "kpi-section" };
const _hoisted_7$6 = { class: "kpi-section__title" };
const _hoisted_8$6 = { class: "kpi-section__sub" };
const _hoisted_9$6 = { class: "kpi-grid" };
const _hoisted_10$5 = ["onClick"];
const _hoisted_11$4 = { class: "kpi-card__label" };
const _hoisted_12$3 = {
  key: 0,
  class: "kpi-card__sub"
};
const _hoisted_13$3 = { class: "kpi-section" };
const _hoisted_14$2 = { class: "kpi-section__title" };
const _hoisted_15$1 = { class: "kpi-section__sub" };
const _hoisted_16$1 = { class: "kpi-grid" };
const _hoisted_17$1 = ["onClick"];
const _hoisted_18$1 = { class: "kpi-card__label" };
const _hoisted_19$1 = {
  key: 0,
  class: "kpi-card__sub"
};
const _hoisted_20$1 = {
  key: 0,
  class: "chart-wrap"
};
const _hoisted_21$1 = ["viewBox"];
const _hoisted_22$1 = ["x1", "x2", "y1", "y2"];
const _hoisted_23$1 = ["x", "y"];
const _hoisted_24$1 = ["x", "y", "width", "height"];
const _hoisted_25$1 = ["x", "y", "height"];
const _hoisted_26$1 = ["x", "y", "height"];
const _hoisted_27$1 = ["x", "y"];
const _hoisted_28 = {
  key: 0,
  class: "rank-list"
};
const _hoisted_29 = { class: "rank-item__head" };
const _hoisted_30 = { class: "rank-item__name" };
const _hoisted_31 = { class: "rank-item__value" };
const _hoisted_32 = { class: "rank-item__bar" };
const _hoisted_33 = { class: "card-head" };
const _hoisted_34 = {
  key: 0,
  class: "rank-list"
};
const _hoisted_35 = { class: "rank-item__head" };
const _hoisted_36 = { class: "rank-item__name" };
const _hoisted_37 = { class: "rank-item__value" };
const _hoisted_38 = { class: "rank-item__bar" };
const _hoisted_39 = { class: "card-head" };
const _hoisted_40 = {
  key: 0,
  class: "rank-list"
};
const _hoisted_41 = { class: "rank-item__head" };
const _hoisted_42 = { class: "rank-item__name" };
const _hoisted_43 = { class: "rank-item__value" };
const _hoisted_44 = { class: "rank-item__bar" };
const _hoisted_45 = { class: "todo-list" };
const _hoisted_46 = { key: 0 };
const _hoisted_47 = { class: "todo-item__value" };
const _hoisted_48 = { key: 0 };
const _hoisted_49 = { class: "quick-grid" };
const _hoisted_50 = ["onClick"];
const _hoisted_51 = { class: "quick-item__text" };
const chartW = 680;
const chartH = 260;
const barW = 14;
const barGap = 4;
const _sfc_main$7 = /* @__PURE__ */ vue.defineComponent({
  __name: "dashboard",
  setup(__props) {
    const router = vueRouter.useRouter();
    const userStore = useUserStore();
    const period = vue.ref(currentPeriod());
    const stats = vue.ref({
      accountCount: 0,
      partnerCount: 0,
      voucherCount: 0,
      draftCount: 0,
      todayVoucherCount: 0,
      monthVoucherCount: 0,
      companyCount: 0
    });
    const cockpit = vue.ref(null);
    const greeting = vue.computed(() => {
      const hour = dayjs2().hour();
      if (hour < 6) return "夜深了";
      if (hour < 12) return "早上好";
      if (hour < 14) return "中午好";
      if (hour < 18) return "下午好";
      return "晚上好";
    });
    const yearLabel = vue.computed(() => `${periodLabel(period.value).slice(0, 5)}年`);
    const num = (v) => Number(v ?? 0);
    const yearKpis = vue.computed(() => {
      const y = cockpit.value?.year ?? {};
      const m = cockpit.value?.month ?? {};
      return [
        {
          key: "income",
          label: "本年销售收入",
          value: formatAmount(num(y.income)),
          sub: `本月 ${formatAmount(num(m.income))}`,
          tone: "kpi-card__value--income",
          to: "/reports/profit-loss"
        },
        {
          key: "netProfit",
          label: "本年净利润",
          value: formatAmount(num(y.netProfit)),
          sub: `本月 ${formatAmount(num(m.netProfit))}`,
          tone: num(y.netProfit) >= 0 ? "kpi-card__value--income" : "kpi-card__value--expense",
          to: "/reports/profit-loss"
        },
        {
          key: "grossProfit",
          label: "本年毛利",
          value: formatAmount(num(y.grossProfit)),
          sub: `营业成本 ${formatAmount(num(y.cost))}`,
          tone: "",
          to: "/reports/profit-loss"
        },
        {
          key: "tax",
          label: "本年实缴税额",
          value: formatAmount(num(y.taxPaid)),
          sub: num(y.taxAccrued) > 0 ? `已计提 ${formatAmount(num(y.taxAccrued))}` : "",
          tone: "",
          to: "/reports/profit-loss"
        }
      ];
    });
    const balanceKpis = vue.computed(() => {
      const b = cockpit.value?.balance ?? {};
      const cashAccounts = b.cashAccounts ?? [];
      const cashTop = cashAccounts.slice(0, 2).map((a) => `${a.name} ${formatAmount(a.balance)}`).join(" · ");
      return [
        {
          key: "cash",
          label: "现金及银行余额",
          value: formatAmount(num(b.cash)),
          sub: cashTop,
          tone: num(b.cash) < 0 ? "kpi-card__value--expense" : "kpi-card__value--income",
          to: "/cash-bank"
        },
        {
          key: "ar",
          label: "应收账款（未收款）",
          value: formatAmount(num(b.receivable)),
          sub: "已确认收入尚未收到款项",
          tone: num(b.receivable) > 0 ? "kpi-card__value--expense" : "",
          to: "/ar-ap"
        },
        {
          key: "ap",
          label: "应付账款（未付款）",
          value: formatAmount(num(b.payable)),
          sub: "已确认支出尚未支付款项",
          tone: num(b.payable) > 0 ? "kpi-card__value--expense" : "",
          to: "/ar-ap"
        },
        {
          key: "loan",
          label: "员工欠款",
          value: formatAmount(num(cockpit.value?.employeeLoans?.total)),
          sub: num(cockpit.value?.employeeLoans?.count) > 0 ? `借款 ${cockpit.value.employeeLoans.count} 笔未还清` : "",
          tone: num(cockpit.value?.employeeLoans?.total) > 0 ? "kpi-card__value--expense" : "",
          to: "/hr/loans"
        }
      ];
    });
    const trend = vue.computed(() => cockpit.value?.trend ?? []);
    const hasTrendData = vue.computed(() => trend.value.some((t) => num(t.income) > 0 || num(t.expense) > 0));
    const chartPad = { top: 16, right: 16, bottom: 28, left: 64 };
    const barSlot = vue.computed(() => (chartW - chartPad.left - chartPad.right) / Math.max(trend.value.length, 1));
    const gridMax = vue.computed(() => {
      const max = Math.max(...trend.value.map((t) => Math.max(num(t.income), num(t.expense))), 0);
      if (max <= 0) return 1;
      const unit = 1e4;
      return Math.ceil(max / unit) * unit;
    });
    const plotH = vue.computed(() => chartH - chartPad.top - chartPad.bottom);
    const gridY = (i) => chartPad.top + plotH.value * (i - 1) / 4;
    const barX = (i) => chartPad.left + i * barSlot.value + barSlot.value / 2 - barW - barGap / 2;
    const barY = (v) => chartPad.top + plotH.value * (1 - v / gridMax.value);
    const barH = (v) => Math.max(plotH.value * (v / gridMax.value), 1);
    const monthLabel = (p) => `${p % 100}月`;
    const shortAmount = (v) => {
      if (v >= 1e8) return `${(v / 1e8).toFixed(1)}亿`;
      if (v >= 1e4) return `${Math.round(v / 1e4)}万`;
      return `${Math.round(v)}`;
    };
    const expenseStructure = vue.computed(() => cockpit.value?.expenseStructure ?? []);
    const arTop = vue.computed(() => cockpit.value?.arTop ?? []);
    const apTop = vue.computed(() => cockpit.value?.apTop ?? []);
    const employeeLoans = vue.computed(() => cockpit.value?.employeeLoans ?? { total: 0, count: 0, rows: [] });
    const todos = vue.computed(() => ({
      pendingReceipts: num(cockpit.value?.todos?.pendingReceipts),
      draftVouchers: num(cockpit.value?.todos?.draftVouchers),
      openPayrolls: num(cockpit.value?.todos?.openPayrolls),
      draftExpenseClaims: num(cockpit.value?.todos?.draftExpenseClaims),
      draftExpenseClaimAmount: num(cockpit.value?.todos?.draftExpenseClaimAmount)
    }));
    const rankWidth = (value, max) => {
      if (max <= 0 || value <= 0) return "0%";
      return `${Math.max(value / max * 100, 2)}%`;
    };
    const quickLinks = vue.computed(() => {
      const all = [
        { title: "AI 语音记账", path: "#voice", icon: "MagicStick", permission: "voice:use" },
        { title: "手动录入凭证", path: "/voucher/create", icon: "EditPen", permission: "voucher:create" },
        { title: "凭证列表", path: "/voucher/list", icon: "Tickets", permission: "voucher:list" },
        { title: "现金银行", path: "/cash-bank", icon: "Money", permission: "cash-bank" },
        { title: "应收应付", path: "/ar-ap", icon: "Connection", permission: "ar-ap" },
        { title: "科目余额表", path: "/books/balance", icon: "Notebook", permission: "books:balance" },
        { title: "资产负债表", path: "/reports/balance-sheet", icon: "DataAnalysis", permission: "reports:balance-sheet" },
        { title: "利润表", path: "/reports/profit-loss", icon: "TrendCharts", permission: "reports:profit-loss" },
        { title: "会计科目", path: "/settings/accounts", icon: "FolderOpened", permission: "settings:account" }
      ];
      const perms = userStore.profile?.permissions ?? [];
      return all.filter((item) => perms.includes(item.permission));
    });
    function openVoiceAssistant() {
      window.dispatchEvent(new CustomEvent("boki:open-voice"));
    }
    function onQuickClick(item) {
      if (item.path === "#voice") {
        openVoiceAssistant();
        return;
      }
      void router.push(item.path);
    }
    vue.onMounted(async () => {
      try {
        stats.value = await systemApi.dashboard();
      } catch (error) {
        console.warn("加载工作台数据失败", error);
      }
      try {
        cockpit.value = await reportApi.cockpit({ endPeriod: period.value });
      } catch (error) {
        console.warn("加载数据驾驶舱失败", error);
      }
    });
    return (_ctx, _cache) => {
      const _component_EditPen = vue.resolveComponent("EditPen");
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_MagicStick = vue.resolveComponent("MagicStick");
      const _component_el_card = vue.resolveComponent("el-card");
      const _component_el_empty = vue.resolveComponent("el-empty");
      const _component_el_col = vue.resolveComponent("el-col");
      const _component_el_row = vue.resolveComponent("el-row");
      const _component_el_link = vue.resolveComponent("el-link");
      const _directive_permission = vue.resolveDirective("permission");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$6, [
        vue.createVNode(_component_el_card, {
          shadow: "never",
          class: "welcome"
        }, {
          default: vue.withCtx(() => [
            vue.createElementVNode("div", _hoisted_2$6, [
              vue.createElementVNode("div", null, [
                vue.createElementVNode("div", _hoisted_3$6, vue.toDisplayString(greeting.value) + "，" + vue.toDisplayString(vue.unref(userStore).nickname), 1),
                vue.createElementVNode("div", _hoisted_4$6, " 当前公司：" + vue.toDisplayString(vue.unref(userStore).companyName || "未选择公司") + " · " + vue.toDisplayString(vue.unref(periodLabel)(period.value)) + " · 共 " + vue.toDisplayString(stats.value.voucherCount) + " 张凭证 ", 1)
              ]),
              vue.createElementVNode("div", _hoisted_5$6, [
                vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_button, {
                  type: "primary",
                  onClick: _cache[0] || (_cache[0] = ($event) => vue.unref(router).push("/voucher/create"))
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_icon, null, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_EditPen)
                      ]),
                      _: 1
                    }),
                    _cache[7] || (_cache[7] = vue.createTextVNode("录入凭证 ", -1))
                  ]),
                  _: 1
                })), [
                  [_directive_permission, "voucher:create"]
                ]),
                vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_button, { onClick: openVoiceAssistant }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_icon, null, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_MagicStick)
                      ]),
                      _: 1
                    }),
                    _cache[8] || (_cache[8] = vue.createTextVNode("AI 记账 ", -1))
                  ]),
                  _: 1
                })), [
                  [_directive_permission, "voice:use"]
                ])
              ])
            ])
          ]),
          _: 1
        }),
        vue.createElementVNode("div", _hoisted_6$6, [
          vue.createElementVNode("div", _hoisted_7$6, [
            _cache[9] || (_cache[9] = vue.createElementVNode("span", null, "本年经营", -1)),
            vue.createElementVNode("span", _hoisted_8$6, vue.toDisplayString(yearLabel.value) + "累计", 1)
          ]),
          vue.createElementVNode("div", _hoisted_9$6, [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(yearKpis.value, (k) => {
              return vue.openBlock(), vue.createElementBlock("div", {
                key: k.key,
                class: vue.normalizeClass(["kpi-card", { "kpi-card--clickable": !!k.to }]),
                onClick: ($event) => k.to && vue.unref(router).push(k.to)
              }, [
                vue.createElementVNode("div", _hoisted_11$4, vue.toDisplayString(k.label), 1),
                vue.createElementVNode("div", {
                  class: vue.normalizeClass(["kpi-card__value", k.tone])
                }, vue.toDisplayString(k.value), 3),
                k.sub ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_12$3, vue.toDisplayString(k.sub), 1)) : vue.createCommentVNode("", true)
              ], 10, _hoisted_10$5);
            }), 128))
          ])
        ]),
        vue.createElementVNode("div", _hoisted_13$3, [
          vue.createElementVNode("div", _hoisted_14$2, [
            _cache[10] || (_cache[10] = vue.createElementVNode("span", null, "资金与往来", -1)),
            vue.createElementVNode("span", _hoisted_15$1, "截至 " + vue.toDisplayString(vue.unref(periodLabel)(period.value)) + " 期末", 1)
          ]),
          vue.createElementVNode("div", _hoisted_16$1, [
            (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(balanceKpis.value, (k) => {
              return vue.openBlock(), vue.createElementBlock("div", {
                key: k.key,
                class: vue.normalizeClass(["kpi-card", { "kpi-card--clickable": !!k.to }]),
                onClick: ($event) => k.to && vue.unref(router).push(k.to)
              }, [
                vue.createElementVNode("div", _hoisted_18$1, vue.toDisplayString(k.label), 1),
                vue.createElementVNode("div", {
                  class: vue.normalizeClass(["kpi-card__value", k.tone])
                }, vue.toDisplayString(k.value), 3),
                k.sub ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_19$1, vue.toDisplayString(k.sub), 1)) : vue.createCommentVNode("", true)
              ], 10, _hoisted_17$1);
            }), 128))
          ])
        ]),
        vue.createVNode(_component_el_row, {
          gutter: 12,
          class: "mt12"
        }, {
          default: vue.withCtx(() => [
            vue.createVNode(_component_el_col, {
              xs: 24,
              md: 16
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_card, {
                  shadow: "never",
                  header: "近 12 个月收入 / 支出趋势"
                }, {
                  default: vue.withCtx(() => [
                    hasTrendData.value ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_20$1, [
                      (vue.openBlock(), vue.createElementBlock("svg", {
                        viewBox: `0 0 ${chartW} ${chartH}`,
                        class: "trend-chart",
                        preserveAspectRatio: "xMidYMid meet"
                      }, [
                        (vue.openBlock(), vue.createElementBlock(vue.Fragment, null, vue.renderList(4, (i) => {
                          return vue.createElementVNode("g", {
                            key: "grid" + i
                          }, [
                            vue.createElementVNode("line", {
                              x1: chartPad.left,
                              x2: chartW - chartPad.right,
                              y1: gridY(i),
                              y2: gridY(i),
                              class: "chart-grid"
                            }, null, 8, _hoisted_22$1),
                            vue.createElementVNode("text", {
                              x: chartPad.left - 6,
                              y: gridY(i) + 3,
                              class: "chart-tick",
                              "text-anchor": "end"
                            }, vue.toDisplayString(shortAmount(gridMax.value * (4 - i) / 4)), 9, _hoisted_23$1)
                          ]);
                        }), 64)),
                        (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(trend.value, (t, i) => {
                          return vue.openBlock(), vue.createElementBlock("g", {
                            key: "bar" + i
                          }, [
                            vue.createElementVNode("rect", {
                              class: "chart-tip",
                              x: barX(i),
                              y: chartPad.top,
                              width: barSlot.value,
                              height: chartH - chartPad.top - chartPad.bottom,
                              fill: "transparent"
                            }, [
                              vue.createElementVNode("title", null, vue.toDisplayString(monthLabel(t.period)) + "：收入 " + vue.toDisplayString(vue.unref(formatAmount)(t.income)) + " / 支出 " + vue.toDisplayString(vue.unref(formatAmount)(t.expense)) + " / 净利 " + vue.toDisplayString(vue.unref(formatAmount)(t.net)), 1)
                            ], 8, _hoisted_24$1),
                            t.income > 0 ? (vue.openBlock(), vue.createElementBlock("rect", {
                              key: 0,
                              x: barX(i),
                              y: barY(t.income),
                              width: barW,
                              height: barH(t.income),
                              rx: "2",
                              fill: "#10b981"
                            }, null, 8, _hoisted_25$1)) : vue.createCommentVNode("", true),
                            t.expense > 0 ? (vue.openBlock(), vue.createElementBlock("rect", {
                              key: 1,
                              x: barX(i) + barW + barGap,
                              y: barY(t.expense),
                              width: barW,
                              height: barH(t.expense),
                              rx: "2",
                              fill: "#ef4444"
                            }, null, 8, _hoisted_26$1)) : vue.createCommentVNode("", true),
                            vue.createElementVNode("text", {
                              x: barX(i) + barSlot.value / 2,
                              y: chartH - chartPad.bottom + 14,
                              class: "chart-tick",
                              "text-anchor": "middle"
                            }, vue.toDisplayString(monthLabel(t.period)), 9, _hoisted_27$1)
                          ]);
                        }), 128))
                      ], 8, _hoisted_21$1)),
                      _cache[11] || (_cache[11] = vue.createElementVNode("div", { class: "chart-legend" }, [
                        vue.createElementVNode("span", { class: "chart-legend__item" }, [
                          vue.createElementVNode("i", { class: "dot dot--income" }),
                          vue.createTextVNode("收入")
                        ]),
                        vue.createElementVNode("span", { class: "chart-legend__item" }, [
                          vue.createElementVNode("i", { class: "dot dot--expense" }),
                          vue.createTextVNode("支出")
                        ])
                      ], -1))
                    ])) : (vue.openBlock(), vue.createBlock(_component_el_empty, {
                      key: 1,
                      description: "暂无已审核凭证数据",
                      "image-size": 60
                    }))
                  ]),
                  _: 1
                })
              ]),
              _: 1
            }),
            vue.createVNode(_component_el_col, {
              xs: 24,
              md: 8
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_card, {
                  shadow: "never",
                  header: "本年费用构成"
                }, {
                  default: vue.withCtx(() => [
                    expenseStructure.value.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_28, [
                      (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(expenseStructure.value, (e) => {
                        return vue.openBlock(), vue.createElementBlock("div", {
                          key: e.code,
                          class: "rank-item"
                        }, [
                          vue.createElementVNode("div", _hoisted_29, [
                            vue.createElementVNode("span", _hoisted_30, vue.toDisplayString(e.name), 1),
                            vue.createElementVNode("span", _hoisted_31, vue.toDisplayString(vue.unref(formatAmount)(e.amount)), 1)
                          ]),
                          vue.createElementVNode("div", _hoisted_32, [
                            vue.createElementVNode("div", {
                              class: "rank-item__fill rank-item__fill--expense",
                              style: vue.normalizeStyle({ width: rankWidth(e.amount, expenseStructure.value[0].amount) })
                            }, null, 4)
                          ])
                        ]);
                      }), 128))
                    ])) : (vue.openBlock(), vue.createBlock(_component_el_empty, {
                      key: 1,
                      description: "本年暂无费用",
                      "image-size": 60
                    }))
                  ]),
                  _: 1
                })
              ]),
              _: 1
            })
          ]),
          _: 1
        }),
        vue.createVNode(_component_el_row, {
          gutter: 12,
          class: "mt12"
        }, {
          default: vue.withCtx(() => [
            vue.createVNode(_component_el_col, {
              xs: 24,
              md: 8
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_card, { shadow: "never" }, {
                  header: vue.withCtx(() => [
                    vue.createElementVNode("div", _hoisted_33, [
                      _cache[13] || (_cache[13] = vue.createElementVNode("span", null, "应收 TOP5 客户", -1)),
                      vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_link, {
                        type: "primary",
                        underline: false,
                        onClick: _cache[1] || (_cache[1] = ($event) => vue.unref(router).push("/ar-ap"))
                      }, {
                        default: vue.withCtx(() => [..._cache[12] || (_cache[12] = [
                          vue.createTextVNode("应收应付", -1)
                        ])]),
                        _: 1
                      })), [
                        [_directive_permission, "ar-ap"]
                      ])
                    ])
                  ]),
                  default: vue.withCtx(() => [
                    arTop.value.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_34, [
                      (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(arTop.value, (p) => {
                        return vue.openBlock(), vue.createElementBlock("div", {
                          key: p.partnerName,
                          class: "rank-item"
                        }, [
                          vue.createElementVNode("div", _hoisted_35, [
                            vue.createElementVNode("span", _hoisted_36, vue.toDisplayString(p.partnerName), 1),
                            vue.createElementVNode("span", _hoisted_37, vue.toDisplayString(vue.unref(formatAmount)(p.balance)), 1)
                          ]),
                          vue.createElementVNode("div", _hoisted_38, [
                            vue.createElementVNode("div", {
                              class: "rank-item__fill rank-item__fill--ar",
                              style: vue.normalizeStyle({ width: rankWidth(p.balance, arTop.value[0].balance) })
                            }, null, 4)
                          ])
                        ]);
                      }), 128))
                    ])) : (vue.openBlock(), vue.createBlock(_component_el_empty, {
                      key: 1,
                      description: "暂无应收余额",
                      "image-size": 60
                    }))
                  ]),
                  _: 1
                })
              ]),
              _: 1
            }),
            vue.createVNode(_component_el_col, {
              xs: 24,
              md: 8
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_card, { shadow: "never" }, {
                  header: vue.withCtx(() => [
                    vue.createElementVNode("div", _hoisted_39, [
                      _cache[15] || (_cache[15] = vue.createElementVNode("span", null, "应付 TOP5 供应商", -1)),
                      vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_link, {
                        type: "primary",
                        underline: false,
                        onClick: _cache[2] || (_cache[2] = ($event) => vue.unref(router).push("/ar-ap"))
                      }, {
                        default: vue.withCtx(() => [..._cache[14] || (_cache[14] = [
                          vue.createTextVNode("应收应付", -1)
                        ])]),
                        _: 1
                      })), [
                        [_directive_permission, "ar-ap"]
                      ])
                    ])
                  ]),
                  default: vue.withCtx(() => [
                    apTop.value.length ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_40, [
                      (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(apTop.value, (p) => {
                        return vue.openBlock(), vue.createElementBlock("div", {
                          key: p.partnerName,
                          class: "rank-item"
                        }, [
                          vue.createElementVNode("div", _hoisted_41, [
                            vue.createElementVNode("span", _hoisted_42, vue.toDisplayString(p.partnerName), 1),
                            vue.createElementVNode("span", _hoisted_43, vue.toDisplayString(vue.unref(formatAmount)(p.balance)), 1)
                          ]),
                          vue.createElementVNode("div", _hoisted_44, [
                            vue.createElementVNode("div", {
                              class: "rank-item__fill rank-item__fill--ap",
                              style: vue.normalizeStyle({ width: rankWidth(p.balance, apTop.value[0].balance) })
                            }, null, 4)
                          ])
                        ]);
                      }), 128))
                    ])) : (vue.openBlock(), vue.createBlock(_component_el_empty, {
                      key: 1,
                      description: "暂无应付余额",
                      "image-size": 60
                    }))
                  ]),
                  _: 1
                })
              ]),
              _: 1
            }),
            vue.createVNode(_component_el_col, {
              xs: 24,
              md: 8
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_card, {
                  shadow: "never",
                  header: "待办事项"
                }, {
                  default: vue.withCtx(() => [
                    vue.createElementVNode("div", _hoisted_45, [
                      vue.createElementVNode("div", {
                        class: "todo-item",
                        onClick: openVoiceAssistant
                      }, [
                        _cache[16] || (_cache[16] = vue.createElementVNode("span", { class: "todo-item__label" }, "待确认票据（语音助手）", -1)),
                        vue.createElementVNode("span", {
                          class: vue.normalizeClass(["todo-item__value", { "todo-item__value--warn": todos.value.pendingReceipts > 0 }])
                        }, vue.toDisplayString(todos.value.pendingReceipts) + " 张 ", 3)
                      ]),
                      vue.createElementVNode("div", {
                        class: "todo-item",
                        onClick: _cache[3] || (_cache[3] = ($event) => vue.unref(router).push("/voucher/list"))
                      }, [
                        _cache[17] || (_cache[17] = vue.createElementVNode("span", { class: "todo-item__label" }, "待审核凭证", -1)),
                        vue.createElementVNode("span", {
                          class: vue.normalizeClass(["todo-item__value", { "todo-item__value--warn": todos.value.draftVouchers > 0 }])
                        }, vue.toDisplayString(todos.value.draftVouchers) + " 张 ", 3)
                      ]),
                      vue.createElementVNode("div", {
                        class: "todo-item",
                        onClick: _cache[4] || (_cache[4] = ($event) => vue.unref(router).push("/hr/expense-claims"))
                      }, [
                        _cache[18] || (_cache[18] = vue.createElementVNode("span", { class: "todo-item__label" }, "待审核报销单", -1)),
                        vue.createElementVNode("span", {
                          class: vue.normalizeClass(["todo-item__value", { "todo-item__value--warn": todos.value.draftExpenseClaims > 0 }])
                        }, [
                          vue.createTextVNode(vue.toDisplayString(todos.value.draftExpenseClaims) + " 张 ", 1),
                          todos.value.draftExpenseClaimAmount > 0 ? (vue.openBlock(), vue.createElementBlock("small", _hoisted_46, "（" + vue.toDisplayString(vue.unref(formatAmount)(todos.value.draftExpenseClaimAmount)) + " 元）", 1)) : vue.createCommentVNode("", true)
                        ], 2)
                      ]),
                      vue.createElementVNode("div", {
                        class: "todo-item",
                        onClick: _cache[5] || (_cache[5] = ($event) => vue.unref(router).push("/hr/payrolls"))
                      }, [
                        _cache[19] || (_cache[19] = vue.createElementVNode("span", { class: "todo-item__label" }, "未发放工资表", -1)),
                        vue.createElementVNode("span", {
                          class: vue.normalizeClass(["todo-item__value", { "todo-item__value--warn": todos.value.openPayrolls > 0 }])
                        }, vue.toDisplayString(todos.value.openPayrolls) + " 张 ", 3)
                      ]),
                      vue.createElementVNode("div", {
                        class: "todo-item",
                        onClick: _cache[6] || (_cache[6] = ($event) => vue.unref(router).push("/hr/loans"))
                      }, [
                        _cache[20] || (_cache[20] = vue.createElementVNode("span", { class: "todo-item__label" }, "员工未还借款", -1)),
                        vue.createElementVNode("span", _hoisted_47, [
                          vue.createTextVNode(vue.toDisplayString(vue.unref(formatAmount)(employeeLoans.value.total)) + " 元 ", 1),
                          employeeLoans.value.count > 0 ? (vue.openBlock(), vue.createElementBlock("small", _hoisted_48, "（" + vue.toDisplayString(employeeLoans.value.count) + " 笔）", 1)) : vue.createCommentVNode("", true)
                        ])
                      ])
                    ])
                  ]),
                  _: 1
                })
              ]),
              _: 1
            })
          ]),
          _: 1
        }),
        vue.createVNode(_component_el_row, {
          gutter: 12,
          class: "mt12"
        }, {
          default: vue.withCtx(() => [
            vue.createVNode(_component_el_col, { span: 24 }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_card, {
                  shadow: "never",
                  header: "快捷入口"
                }, {
                  default: vue.withCtx(() => [
                    vue.createElementVNode("div", _hoisted_49, [
                      (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(quickLinks.value, (item) => {
                        return vue.openBlock(), vue.createElementBlock("div", {
                          key: item.path,
                          class: "quick-item",
                          onClick: ($event) => onQuickClick(item)
                        }, [
                          vue.createVNode(_component_el_icon, { class: "quick-item__icon" }, {
                            default: vue.withCtx(() => [
                              (vue.openBlock(), vue.createBlock(vue.resolveDynamicComponent(item.icon)))
                            ]),
                            _: 2
                          }, 1024),
                          vue.createElementVNode("span", _hoisted_51, vue.toDisplayString(item.title), 1)
                        ], 8, _hoisted_50);
                      }), 128))
                    ])
                  ]),
                  _: 1
                })
              ]),
              _: 1
            })
          ]),
          _: 1
        })
      ]);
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
const DashboardPage = /* @__PURE__ */ _export_sfc(_sfc_main$7, [["__scopeId", "data-v-0fea6022"]]);
function exportExcel(options) {
  const { filename, sheetName = "Sheet1", columns, rows, summary, title, subtitle } = options;
  const aoa = [];
  if (title) aoa.push([title]);
  if (subtitle) aoa.push([subtitle]);
  if (title || subtitle) aoa.push([]);
  aoa.push(columns.map((c) => c.title));
  rows.forEach((row, index) => {
    aoa.push(
      columns.map((col) => {
        if (col.format) return col.format(row, index);
        const raw = getByPath(row, col.prop);
        if (col.amount) return Number(raw ?? 0);
        return raw ?? "";
      })
    );
  });
  if (summary) {
    aoa.push([]);
    aoa.push(
      columns.map((col) => {
        if (col.prop === "__label") return "合计";
        const v = summary[col.prop];
        if (v === void 0) return "";
        return v;
      })
    );
  }
  const ws = XLSX__namespace.utils.aoa_to_sheet(aoa);
  ws["!cols"] = columns.map((c) => ({ wch: c.width ?? 14 }));
  const wb = XLSX__namespace.utils.book_new();
  XLSX__namespace.utils.book_append_sheet(wb, ws, sheetName);
  XLSX__namespace.writeFile(wb, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}
function getByPath(obj, path) {
  if (!obj || !path) return void 0;
  return path.split(".").reduce((acc, key) => acc == null ? acc : acc[key], obj);
}
const _sfc_main$6 = /* @__PURE__ */ vue.defineComponent({
  __name: "PeriodPicker",
  props: {
    modelValue: { default: void 0 },
    clearable: { type: Boolean, default: false },
    width: { default: "150px" }
  },
  emits: ["update:modelValue", "change"],
  setup(__props, { emit: __emit }) {
    const props = __props;
    const emit = __emit;
    const period = vue.computed({
      get: () => {
        const v = props.modelValue;
        if (!v) return "";
        return String(v);
      },
      set: (val) => {
        const next = val ? Number(val) : null;
        emit("update:modelValue", next);
        emit("change", next);
      }
    });
    return (_ctx, _cache) => {
      const _component_el_date_picker = vue.resolveComponent("el-date-picker");
      return vue.openBlock(), vue.createBlock(_component_el_date_picker, {
        modelValue: period.value,
        "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => period.value = $event),
        type: "month",
        "value-format": "YYYYMM",
        placeholder: "选择会计期间",
        format: "YYYY 年 MM 月",
        clearable: __props.clearable,
        style: vue.normalizeStyle({ width: __props.width })
      }, null, 8, ["modelValue", "clearable", "style"]);
    };
  }
});
const _hoisted_1$5 = { class: "page" };
const _hoisted_2$5 = { class: "page-card" };
const _hoisted_3$5 = { class: "page-toolbar" };
const _hoisted_4$5 = { class: "report-title" };
const _hoisted_5$5 = { class: "report-title__meta" };
const _hoisted_6$5 = { class: "report-table" };
const _hoisted_7$5 = { class: "amount text-right" };
const _hoisted_8$5 = { class: "amount text-right" };
const _hoisted_9$5 = { class: "report-table__total" };
const _hoisted_10$4 = { class: "amount text-right" };
const _hoisted_11$3 = { class: "amount text-right" };
const _sfc_main$5 = /* @__PURE__ */ vue.defineComponent({
  __name: "balance-sheet",
  setup(__props) {
    const period = vue.ref(currentPeriod());
    const loading = vue.ref(false);
    const data = vue.ref(null);
    const assetRows = vue.computed(() => {
      const section = data.value?.sections?.find((s) => s.key === "asset");
      if (!section) return [];
      return [
        ...section.lines.map((l) => ({ label: l.name, amount: l.amount, level: l.level })),
        { label: "资产总计", amount: section.total, level: 0, bold: true }
      ];
    });
    const rightRows = vue.computed(() => {
      const liability = data.value?.sections?.find((s) => s.key === "liability");
      const equity = data.value?.sections?.find((s) => s.key === "equity");
      const rows = [];
      if (liability) {
        rows.push({ label: "流动负债：", amount: null, level: 0, group: true });
        rows.push(...liability.lines.map((l) => ({ label: l.name, amount: l.amount, level: l.level })));
        rows.push({ label: "负债合计", amount: liability.total, level: 0, bold: true });
      }
      if (equity) {
        rows.push({ label: "所有者权益：", amount: null, level: 0, group: true });
        rows.push(...equity.lines.map((l) => ({ label: l.name, amount: l.amount, level: l.level })));
        rows.push({ label: "所有者权益合计", amount: equity.total, level: 0, bold: true });
      }
      rows.push({
        label: "负债和所有者权益总计",
        amount: data.value?.totals?.totalLiabilityEquity,
        level: 0,
        bold: true
      });
      return rows;
    });
    function indentClass(row) {
      if (!row) return "";
      if (row.bold) return "report-table__total";
      if (row.group) return "";
      return row.level === 2 ? "report-table__indent-2" : "report-table__indent-1";
    }
    function amountCell(row) {
      if (!row || row.amount === null || row.amount === void 0) return "";
      return row.amount ? formatAmount(row.amount) : "";
    }
    async function load() {
      loading.value = true;
      try {
        const [year] = [Math.floor(period.value / 100)];
        data.value = await reportApi.balanceSheet({ endPeriod: period.value, fiscalYear: year });
      } finally {
        loading.value = false;
      }
    }
    vue.watch(period, load);
    function onExport() {
      if (!data.value) {
        elementPlus.ElMessage.warning("请先查询数据");
        return;
      }
      const rows = [];
      for (const s of data.value.sections) {
        for (const l of s.lines) {
          rows.push({ section: s.title, code: l.code, name: l.name, amount: l.amount });
        }
        rows.push({ section: s.title, code: "", name: `${s.title}合计`, amount: s.total, bold: true });
      }
      exportExcel({
        filename: `资产负债表_${period.value}.xlsx`,
        sheetName: "资产负债表",
        title: `资产负债表（${formatDate(data.value.date)}）`,
        columns: [
          { title: "类别", prop: "section", width: 14 },
          { title: "编码", prop: "code", width: 12 },
          { title: "项目", prop: "name", width: 30 },
          { title: "期末余额", prop: "amount", width: 18, amount: true }
        ],
        rows
      });
      elementPlus.ElMessage.success("导出成功");
    }
    vue.onMounted(load);
    return (_ctx, _cache) => {
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_tag = vue.resolveComponent("el-tag");
      const _component_el_alert = vue.resolveComponent("el-alert");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$5, [
        vue.createElementVNode("div", _hoisted_2$5, [
          vue.createElementVNode("div", _hoisted_3$5, [
            _cache[3] || (_cache[3] = vue.createElementVNode("span", { class: "label" }, "资产负债表日", -1)),
            vue.createVNode(_sfc_main$6, {
              modelValue: period.value,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => period.value = $event),
              width: "150px"
            }, null, 8, ["modelValue"]),
            vue.createVNode(_component_el_button, {
              type: "primary",
              onClick: load
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Search))
                  ]),
                  _: 1
                }),
                _cache[1] || (_cache[1] = vue.createTextVNode("查询", -1))
              ]),
              _: 1
            }),
            _cache[4] || (_cache[4] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
            data.value ? (vue.openBlock(), vue.createBlock(_component_el_tag, {
              key: 0,
              type: data.value.balanced ? "success" : "warning",
              size: "default"
            }, {
              default: vue.withCtx(() => [
                vue.createTextVNode(vue.toDisplayString(data.value.balanced ? "已平衡" : `差额 ${vue.unref(formatAmount)(data.value.difference)}（未结转损益）`), 1)
              ]),
              _: 1
            }, 8, ["type"])) : vue.createCommentVNode("", true),
            vue.createVNode(_component_el_button, { onClick: onExport }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[2] || (_cache[2] = vue.createTextVNode("导出", -1))
              ]),
              _: 1
            })
          ]),
          vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", null, [
            data.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
              vue.createElementVNode("div", _hoisted_4$5, [
                _cache[5] || (_cache[5] = vue.createElementVNode("h2", null, "资产负债表", -1)),
                vue.createElementVNode("div", _hoisted_5$5, " 编制单位：—    " + vue.toDisplayString(vue.unref(formatDate)(data.value.date)), 1),
                _cache[6] || (_cache[6] = vue.createElementVNode("div", { class: "report-title__unit" }, "单位：元", -1))
              ]),
              vue.createElementVNode("table", _hoisted_6$5, [
                _cache[9] || (_cache[9] = vue.createElementVNode("thead", null, [
                  vue.createElementVNode("tr", null, [
                    vue.createElementVNode("th", { style: { "width": "38%" } }, "资产"),
                    vue.createElementVNode("th", { style: { "width": "12%" } }, "期末余额"),
                    vue.createElementVNode("th", { style: { "width": "38%" } }, "负债和所有者权益"),
                    vue.createElementVNode("th", { style: { "width": "12%" } }, "期末余额")
                  ])
                ], -1)),
                vue.createElementVNode("tbody", null, [
                  (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(Math.max(assetRows.value.length, rightRows.value.length), (index) => {
                    return vue.openBlock(), vue.createElementBlock("tr", { key: index }, [
                      vue.createElementVNode("td", {
                        class: vue.normalizeClass(indentClass(assetRows.value[index - 1]))
                      }, vue.toDisplayString(assetRows.value[index - 1]?.label ?? ""), 3),
                      vue.createElementVNode("td", _hoisted_7$5, vue.toDisplayString(amountCell(assetRows.value[index - 1])), 1),
                      vue.createElementVNode("td", {
                        class: vue.normalizeClass(indentClass(rightRows.value[index - 1]))
                      }, vue.toDisplayString(rightRows.value[index - 1]?.label ?? ""), 3),
                      vue.createElementVNode("td", _hoisted_8$5, vue.toDisplayString(amountCell(rightRows.value[index - 1])), 1)
                    ]);
                  }), 128)),
                  vue.createElementVNode("tr", _hoisted_9$5, [
                    _cache[7] || (_cache[7] = vue.createElementVNode("td", null, "资产总计", -1)),
                    vue.createElementVNode("td", _hoisted_10$4, vue.toDisplayString(vue.unref(formatAmount)(data.value.totals.totalAssets)), 1),
                    _cache[8] || (_cache[8] = vue.createElementVNode("td", null, "负债和所有者权益总计", -1)),
                    vue.createElementVNode("td", _hoisted_11$3, vue.toDisplayString(vue.unref(formatAmount)(data.value.totals.totalLiabilityEquity)), 1)
                  ])
                ])
              ]),
              vue.createVNode(_component_el_alert, {
                type: "info",
                closable: false,
                "show-icon": "",
                class: "mt12",
                title: data.value.note
              }, null, 8, ["title"])
            ], 64)) : vue.createCommentVNode("", true)
          ])), [
            [_directive_loading, loading.value]
          ])
        ])
      ]);
    };
  }
});
const ReportBalanceSheetPage = /* @__PURE__ */ _export_sfc(_sfc_main$5, [["__scopeId", "data-v-dc9f3d89"]]);
const _hoisted_1$4 = { class: "page" };
const _hoisted_2$4 = { class: "page-card" };
const _hoisted_3$4 = { class: "page-toolbar" };
const _hoisted_4$4 = { class: "report-title" };
const _hoisted_5$4 = { class: "report-title__meta" };
const _hoisted_6$4 = { class: "report-table" };
const _hoisted_7$4 = { class: "amount text-right" };
const _hoisted_8$4 = { class: "amount text-right" };
const _hoisted_9$4 = { class: "text-muted" };
const _sfc_main$4 = /* @__PURE__ */ vue.defineComponent({
  __name: "profit-loss",
  setup(__props) {
    const startPeriod = vue.ref(currentPeriod());
    const endPeriod = vue.ref(currentPeriod());
    const loading = vue.ref(false);
    const data = vue.ref(null);
    const SUMMARY_KEYS = [
      { key: "operatingRevenue", title: "一、营业收入", bold: true },
      { key: "operatingCost", title: "减：营业成本" },
      { key: "taxAndSurcharge", title: "减：税金及附加" },
      { key: "sellingExpense", title: "减：销售费用" },
      { key: "adminExpense", title: "减：管理费用" },
      { key: "rdExpense", title: "减：研发费用" },
      { key: "financialExpense", title: "减：财务费用" },
      { key: "investmentIncome", title: "加：投资收益" },
      { key: "operatingProfit", title: "二、营业利润", bold: true },
      { key: "nonOperatingIncome", title: "加：营业外收入" },
      { key: "nonOperatingExpense", title: "减：营业外支出" },
      { key: "totalProfit", title: "三、利润总额", bold: true },
      { key: "incomeTax", title: "减：所得税费用" },
      { key: "netProfit", title: "四、净利润", bold: true }
    ];
    const displayRows = vue.computed(() => {
      if (!data.value) return [];
      const cur = data.value.currentPeriod?.totals ?? {};
      const ytd = data.value.yearToDate?.totals ?? {};
      const rows = [];
      for (const item of SUMMARY_KEYS) {
        const curVal = Number(cur[item.key] ?? 0);
        const ytdVal = Number(ytd[item.key] ?? 0);
        if (!curVal && !ytdVal && !item.bold) continue;
        rows.push({
          key: item.key,
          title: item.title,
          current: curVal,
          ytd: ytdVal,
          bold: item.bold,
          indent: !item.bold,
          remark: ""
        });
      }
      const detail = (data.value.sections ?? []).filter((s) => s.lines.length).flatMap((s) => s.lines.map((l) => ({ ...l, section: s.title })));
      rows.unshift({
        key: "__detail__",
        title: "明细科目",
        bold: true,
        current: 0,
        ytd: 0,
        indent: false,
        children: detail
      });
      return rows;
    });
    async function load() {
      loading.value = true;
      try {
        const [year] = [Math.floor(endPeriod.value / 100)];
        data.value = await reportApi.profitLoss({
          startPeriod: startPeriod.value,
          endPeriod: endPeriod.value,
          fiscalYear: year
        });
      } finally {
        loading.value = false;
      }
    }
    vue.watch([startPeriod, endPeriod], load);
    function onExport() {
      if (!data.value) {
        elementPlus.ElMessage.warning("请先查询数据");
        return;
      }
      const rows = [];
      for (const s of data.value.sections ?? []) {
        for (const l of s.lines ?? []) {
          rows.push({ section: s.title, name: l.name, code: l.code, amount: l.amount });
        }
      }
      for (const item of SUMMARY_KEYS) {
        rows.push({
          section: "汇总",
          name: item.title,
          code: "",
          current: Number(data.value.currentPeriod?.totals?.[item.key] ?? 0),
          ytd: Number(data.value.yearToDate?.totals?.[item.key] ?? 0),
          bold: true
        });
      }
      exportExcel({
        filename: `利润表_${endPeriod.value}.xlsx`,
        sheetName: "利润表",
        title: `利润表（${periodLabel(startPeriod.value)} 至 ${periodLabel(endPeriod.value)}）`,
        columns: [
          { title: "类别", prop: "section", width: 20 },
          { title: "编码", prop: "code", width: 12 },
          { title: "项目", prop: "name", width: 30 },
          { title: "本期金额", prop: "current", width: 16, amount: true },
          { title: "本年累计", prop: "ytd", width: 16, amount: true }
        ],
        rows
      });
      elementPlus.ElMessage.success("导出成功");
    }
    vue.onMounted(load);
    return (_ctx, _cache) => {
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$4, [
        vue.createElementVNode("div", _hoisted_2$4, [
          vue.createElementVNode("div", _hoisted_3$4, [
            vue.createVNode(_sfc_main$6, {
              modelValue: startPeriod.value,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => startPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            _cache[4] || (_cache[4] = vue.createElementVNode("span", { class: "sep" }, "至", -1)),
            vue.createVNode(_sfc_main$6, {
              modelValue: endPeriod.value,
              "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => endPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            vue.createVNode(_component_el_button, {
              type: "primary",
              onClick: load
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Search))
                  ]),
                  _: 1
                }),
                _cache[2] || (_cache[2] = vue.createTextVNode("查询", -1))
              ]),
              _: 1
            }),
            _cache[5] || (_cache[5] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
            vue.createVNode(_component_el_button, { onClick: onExport }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[3] || (_cache[3] = vue.createTextVNode("导出", -1))
              ]),
              _: 1
            })
          ]),
          vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", null, [
            data.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
              vue.createElementVNode("div", _hoisted_4$4, [
                _cache[6] || (_cache[6] = vue.createElementVNode("h2", null, "利润表", -1)),
                vue.createElementVNode("div", _hoisted_5$4, vue.toDisplayString(vue.unref(periodLabel)(startPeriod.value)) + " 至 " + vue.toDisplayString(vue.unref(periodLabel)(endPeriod.value)), 1),
                _cache[7] || (_cache[7] = vue.createElementVNode("div", { class: "report-title__unit" }, "单位：元", -1))
              ]),
              vue.createElementVNode("table", _hoisted_6$4, [
                _cache[8] || (_cache[8] = vue.createElementVNode("thead", null, [
                  vue.createElementVNode("tr", null, [
                    vue.createElementVNode("th", { style: { "width": "38%" } }, "项目"),
                    vue.createElementVNode("th", { style: { "width": "15%" } }, "本期金额"),
                    vue.createElementVNode("th", { style: { "width": "15%" } }, "本年累计金额"),
                    vue.createElementVNode("th", { style: { "width": "32%" } }, "备注")
                  ])
                ], -1)),
                vue.createElementVNode("tbody", null, [
                  (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(displayRows.value, (row) => {
                    return vue.openBlock(), vue.createElementBlock("tr", {
                      key: row.key,
                      class: vue.normalizeClass({ "report-table__total": row.bold })
                    }, [
                      vue.createElementVNode("td", {
                        class: vue.normalizeClass(row.indent ? "report-table__indent-1" : "")
                      }, vue.toDisplayString(row.title), 3),
                      vue.createElementVNode("td", _hoisted_7$4, vue.toDisplayString(row.current ? vue.unref(formatAmount)(row.current) : ""), 1),
                      vue.createElementVNode("td", _hoisted_8$4, vue.toDisplayString(row.ytd ? vue.unref(formatAmount)(row.ytd) : ""), 1),
                      vue.createElementVNode("td", _hoisted_9$4, vue.toDisplayString(row.remark), 1)
                    ], 2);
                  }), 128))
                ])
              ])
            ], 64)) : vue.createCommentVNode("", true)
          ])), [
            [_directive_loading, loading.value]
          ])
        ])
      ]);
    };
  }
});
const ReportProfitLossPage = /* @__PURE__ */ _export_sfc(_sfc_main$4, [["__scopeId", "data-v-98a00bb9"]]);
const _hoisted_1$3 = { class: "page" };
const _hoisted_2$3 = { class: "page-card" };
const _hoisted_3$3 = { class: "page-toolbar" };
const _hoisted_4$3 = { class: "summary-card__value" };
const _hoisted_5$3 = { class: "summary-card__value amount amount--total" };
const _hoisted_6$3 = { class: "summary-card__value amount amount--credit" };
const _hoisted_7$3 = { class: "amount" };
const _hoisted_8$3 = { class: "amount" };
const _hoisted_9$3 = { class: "amount" };
const _hoisted_10$3 = { class: "amount" };
const _sfc_main$3 = /* @__PURE__ */ vue.defineComponent({
  __name: "ledger",
  setup(__props) {
    const STATUS_TAG = {
      parsed: "info",
      drafted: "warning",
      confirmed: "success",
      rejected: "danger"
    };
    const typeOptions = [
      { label: "增值税发票", value: "invoice" },
      { label: "身份证", value: "id_card" },
      { label: "营业执照", value: "business_license" },
      { label: "火车票/行程单", value: "train_ticket" },
      { label: "通用收据", value: "receipt" },
      { label: "未识别", value: "unknown" }
    ];
    const startPeriod = vue.ref(currentPeriod());
    const endPeriod = vue.ref(currentPeriod());
    const receiptType = vue.ref("");
    const loading = vue.ref(false);
    const data = vue.ref(null);
    function percentOf(amount) {
      if (!data.value || data.value.summary.amount <= 0) return 0;
      return Math.round(amount / data.value.summary.amount * 1e3) / 10;
    }
    async function load() {
      loading.value = true;
      try {
        data.value = await reportApi.ledger({
          startPeriod: startPeriod.value,
          endPeriod: endPeriod.value,
          receiptType: receiptType.value || void 0
        });
      } finally {
        loading.value = false;
      }
    }
    function onExport() {
      if (!data.value) return;
      const { summary, rows } = data.value;
      exportExcel({
        filename: `票据台账_${startPeriod.value}-${endPeriod.value}.xlsx`,
        sheetName: "票据台账",
        title: "票据台账",
        subtitle: `${startPeriod.value / 100} 年 ${startPeriod.value % 100} 月 至 ${endPeriod.value / 100} 年 ${endPeriod.value % 100} 月  单位：元`,
        columns: [
          { title: "开票日期", prop: "issueDate", width: 12 },
          { title: "票据类型", prop: "receiptTypeName", width: 12 },
          { title: "文件名", prop: "fileName", width: 30 },
          { title: "销售方", prop: "sellerName", width: 22 },
          { title: "购买方", prop: "buyerName", width: 22 },
          { title: "价税合计", prop: "amount", width: 14, amount: true },
          { title: "税额", prop: "taxAmount", width: 12, amount: true },
          { title: "状态", prop: "statusLabel", width: 10 }
        ],
        rows,
        summary: {
          count: summary.count,
          amount: summary.amount,
          taxAmount: summary.taxAmount
        }
      });
      elementPlus.ElMessage.success("导出成功");
    }
    vue.onMounted(load);
    return (_ctx, _cache) => {
      const _component_el_option = vue.resolveComponent("el-option");
      const _component_el_select = vue.resolveComponent("el-select");
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_card = vue.resolveComponent("el-card");
      const _component_el_col = vue.resolveComponent("el-col");
      const _component_el_row = vue.resolveComponent("el-row");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_progress = vue.resolveComponent("el-progress");
      const _component_el_table = vue.resolveComponent("el-table");
      const _component_el_tag = vue.resolveComponent("el-tag");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$3, [
        vue.createElementVNode("div", _hoisted_2$3, [
          vue.createElementVNode("div", _hoisted_3$3, [
            vue.createVNode(_sfc_main$6, {
              modelValue: startPeriod.value,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => startPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            _cache[5] || (_cache[5] = vue.createElementVNode("span", { class: "sep" }, "至", -1)),
            vue.createVNode(_sfc_main$6, {
              modelValue: endPeriod.value,
              "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => endPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            vue.createVNode(_component_el_select, {
              modelValue: receiptType.value,
              "onUpdate:modelValue": _cache[2] || (_cache[2] = ($event) => receiptType.value = $event),
              placeholder: "票据类型",
              clearable: "",
              style: { "width": "150px" }
            }, {
              default: vue.withCtx(() => [
                (vue.openBlock(), vue.createElementBlock(vue.Fragment, null, vue.renderList(typeOptions, (t) => {
                  return vue.createVNode(_component_el_option, {
                    key: t.value,
                    label: t.label,
                    value: t.value
                  }, null, 8, ["label", "value"]);
                }), 64))
              ]),
              _: 1
            }, 8, ["modelValue"]),
            vue.createVNode(_component_el_button, {
              type: "primary",
              onClick: load
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Search))
                  ]),
                  _: 1
                }),
                _cache[3] || (_cache[3] = vue.createTextVNode("查询", -1))
              ]),
              _: 1
            }),
            _cache[6] || (_cache[6] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
            vue.createVNode(_component_el_button, { onClick: onExport }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[4] || (_cache[4] = vue.createTextVNode("导出", -1))
              ]),
              _: 1
            })
          ]),
          vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", null, [
            data.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
              vue.createVNode(_component_el_row, {
                gutter: 12,
                class: "summary-row"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_col, {
                    xs: 8,
                    sm: 8,
                    md: 8
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_4$3, vue.toDisplayString(data.value.summary.count), 1),
                          _cache[7] || (_cache[7] = vue.createElementVNode("div", { class: "summary-card__label" }, "票据张数", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 8,
                    sm: 8,
                    md: 8
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_5$3, vue.toDisplayString(vue.unref(formatAmount)(data.value.summary.amount)), 1),
                          _cache[8] || (_cache[8] = vue.createElementVNode("div", { class: "summary-card__label" }, "价税合计（元）", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 8,
                    sm: 8,
                    md: 8
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_6$3, vue.toDisplayString(vue.unref(formatAmount)(data.value.summary.taxAmount)), 1),
                          _cache[9] || (_cache[9] = vue.createElementVNode("div", { class: "summary-card__label" }, "税额合计（元）", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table, {
                data: data.value.summary.byType,
                size: "small",
                border: "",
                class: "mb12"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_table_column, {
                    prop: "typeName",
                    label: "票据类型",
                    "min-width": "120"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "count",
                    label: "张数",
                    width: "90",
                    align: "center"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "价税合计",
                    width: "140",
                    align: "right"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createElementVNode("span", _hoisted_7$3, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 1)
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "税额",
                    width: "120",
                    align: "right"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createElementVNode("span", _hoisted_8$3, vue.toDisplayString(vue.unref(formatAmount)(row.taxAmount)), 1)
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "占比",
                    width: "120"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createVNode(_component_el_progress, {
                        percentage: percentOf(row.amount),
                        "stroke-width": 10
                      }, null, 8, ["percentage"])
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }, 8, ["data"]),
              vue.createVNode(_component_el_table, {
                data: data.value.rows,
                size: "small",
                "max-height": "480px"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_table_column, {
                    prop: "issueDate",
                    label: "开票日期",
                    width: "110"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "receiptTypeName",
                    label: "类型",
                    width: "110"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "fileName",
                    label: "文件名",
                    "min-width": "180",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "sellerName",
                    label: "销售方",
                    "min-width": "160",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "buyerName",
                    label: "购买方",
                    "min-width": "160",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "价税合计",
                    width: "130",
                    align: "right"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createElementVNode("span", _hoisted_9$3, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 1)
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "税额",
                    width: "110",
                    align: "right"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createElementVNode("span", _hoisted_10$3, vue.toDisplayString(vue.unref(formatAmount)(row.taxAmount)), 1)
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "状态",
                    width: "100",
                    align: "center"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createVNode(_component_el_tag, {
                        type: STATUS_TAG[row.status] ?? "info",
                        size: "small"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createTextVNode(vue.toDisplayString(row.statusLabel), 1)
                        ]),
                        _: 2
                      }, 1032, ["type"])
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }, 8, ["data"])
            ], 64)) : vue.createCommentVNode("", true)
          ])), [
            [_directive_loading, loading.value]
          ])
        ])
      ]);
    };
  }
});
const ReportLedgerPage = /* @__PURE__ */ _export_sfc(_sfc_main$3, [["__scopeId", "data-v-f7ecb4a9"]]);
const _hoisted_1$2 = { class: "page" };
const _hoisted_2$2 = { class: "page-card" };
const _hoisted_3$2 = { class: "page-toolbar" };
const _hoisted_4$2 = { class: "report-title" };
const _hoisted_5$2 = { class: "report-title__meta" };
const _hoisted_6$2 = { class: "report-table" };
const _hoisted_7$2 = { class: "amount text-right" };
const _hoisted_8$2 = { class: "amount text-right" };
const _hoisted_9$2 = { class: "amount text-right" };
const _hoisted_10$2 = { class: "amount text-right" };
const _hoisted_11$2 = { class: "report-table__total" };
const _hoisted_12$2 = { class: "amount text-right" };
const _hoisted_13$2 = { class: "amount text-right" };
const _sfc_main$2 = /* @__PURE__ */ vue.defineComponent({
  __name: "cash-flow",
  setup(__props) {
    const startPeriod = vue.ref(currentPeriod());
    const endPeriod = vue.ref(currentPeriod());
    const loading = vue.ref(false);
    const data = vue.ref(null);
    async function load() {
      loading.value = true;
      try {
        data.value = await reportApi.cashFlow({
          startPeriod: startPeriod.value,
          endPeriod: endPeriod.value
        });
      } finally {
        loading.value = false;
      }
    }
    function onExport() {
      if (!data.value) return;
      const categories = (data.value.categories ?? []).map((c) => ({
        category: c.title,
        inflow: c.inflow,
        outflow: c.outflow,
        net: c.net
      }));
      exportExcel({
        filename: `现金流量简表_${startPeriod.value}-${endPeriod.value}.xlsx`,
        sheetName: "现金流量简表",
        title: "现金流量简表",
        subtitle: `${periodLabel(startPeriod.value)} 至 ${periodLabel(endPeriod.value)}  单位：元`,
        columns: [
          { title: "项目", prop: "category", width: 16 },
          { title: "流入", prop: "inflow", width: 14, amount: true },
          { title: "流出", prop: "outflow", width: 14, amount: true },
          { title: "净额", prop: "net", width: 14, amount: true }
        ],
        rows: categories
      });
      elementPlus.ElMessage.success("导出成功");
    }
    vue.onMounted(load);
    return (_ctx, _cache) => {
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_alert = vue.resolveComponent("el-alert");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_tag = vue.resolveComponent("el-tag");
      const _component_el_table = vue.resolveComponent("el-table");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$2, [
        vue.createElementVNode("div", _hoisted_2$2, [
          vue.createElementVNode("div", _hoisted_3$2, [
            vue.createVNode(_sfc_main$6, {
              modelValue: startPeriod.value,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => startPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            _cache[4] || (_cache[4] = vue.createElementVNode("span", { class: "sep" }, "至", -1)),
            vue.createVNode(_sfc_main$6, {
              modelValue: endPeriod.value,
              "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => endPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            vue.createVNode(_component_el_button, {
              type: "primary",
              onClick: load
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Search))
                  ]),
                  _: 1
                }),
                _cache[2] || (_cache[2] = vue.createTextVNode("查询", -1))
              ]),
              _: 1
            }),
            _cache[5] || (_cache[5] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
            vue.createVNode(_component_el_button, { onClick: onExport }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[3] || (_cache[3] = vue.createTextVNode("导出", -1))
              ]),
              _: 1
            })
          ]),
          vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", null, [
            data.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
              vue.createElementVNode("div", _hoisted_4$2, [
                _cache[6] || (_cache[6] = vue.createElementVNode("h2", null, "现金流量简表", -1)),
                vue.createElementVNode("div", _hoisted_5$2, vue.toDisplayString(vue.unref(periodLabel)(startPeriod.value)) + " 至 " + vue.toDisplayString(vue.unref(periodLabel)(endPeriod.value)), 1),
                _cache[7] || (_cache[7] = vue.createElementVNode("div", { class: "report-title__unit" }, "单位：元", -1))
              ]),
              vue.createElementVNode("table", _hoisted_6$2, [
                _cache[17] || (_cache[17] = vue.createElementVNode("thead", null, [
                  vue.createElementVNode("tr", null, [
                    vue.createElementVNode("th", { style: { "width": "40%" } }, "项目"),
                    vue.createElementVNode("th", { style: { "width": "20%" } }, "流入"),
                    vue.createElementVNode("th", { style: { "width": "20%" } }, "流出"),
                    vue.createElementVNode("th", { style: { "width": "20%" } }, "净额")
                  ])
                ], -1)),
                vue.createElementVNode("tbody", null, [
                  vue.createElementVNode("tr", null, [
                    _cache[8] || (_cache[8] = vue.createElementVNode("td", { class: "report-table__indent-0" }, "期初现金及现金等价物余额", -1)),
                    vue.createElementVNode("td", _hoisted_7$2, vue.toDisplayString(vue.unref(formatAmount)(data.value.openingBalance)), 1),
                    _cache[9] || (_cache[9] = vue.createElementVNode("td", null, null, -1)),
                    _cache[10] || (_cache[10] = vue.createElementVNode("td", null, null, -1))
                  ]),
                  (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(data.value.categories, (c) => {
                    return vue.openBlock(), vue.createElementBlock("tr", {
                      key: c.key,
                      class: "report-table__total"
                    }, [
                      vue.createElementVNode("td", null, vue.toDisplayString(c.title), 1),
                      vue.createElementVNode("td", _hoisted_8$2, vue.toDisplayString(vue.unref(formatAmount)(c.inflow)), 1),
                      vue.createElementVNode("td", _hoisted_9$2, vue.toDisplayString(vue.unref(formatAmount)(c.outflow)), 1),
                      vue.createElementVNode("td", _hoisted_10$2, vue.toDisplayString(vue.unref(formatAmount)(c.net)), 1)
                    ]);
                  }), 128)),
                  vue.createElementVNode("tr", _hoisted_11$2, [
                    _cache[11] || (_cache[11] = vue.createElementVNode("td", null, "现金净增加额", -1)),
                    _cache[12] || (_cache[12] = vue.createElementVNode("td", null, null, -1)),
                    _cache[13] || (_cache[13] = vue.createElementVNode("td", null, null, -1)),
                    vue.createElementVNode("td", _hoisted_12$2, vue.toDisplayString(vue.unref(formatAmount)(data.value.netIncrease)), 1)
                  ]),
                  vue.createElementVNode("tr", null, [
                    _cache[14] || (_cache[14] = vue.createElementVNode("td", { class: "report-table__indent-0" }, "期末现金及现金等价物余额", -1)),
                    vue.createElementVNode("td", _hoisted_13$2, vue.toDisplayString(vue.unref(formatAmount)(data.value.closingBalance)), 1),
                    _cache[15] || (_cache[15] = vue.createElementVNode("td", null, null, -1)),
                    _cache[16] || (_cache[16] = vue.createElementVNode("td", null, null, -1))
                  ])
                ])
              ]),
              !data.value.balanced ? (vue.openBlock(), vue.createBlock(_component_el_alert, {
                key: 0,
                type: "warning",
                closable: false,
                "show-icon": "",
                class: "mb12",
                title: "三分法净额合计与现金净增加额存在差异（差异金额见明细，通常由现金科目间互转或未分类收支引起）"
              })) : vue.createCommentVNode("", true),
              vue.createVNode(_component_el_table, {
                data: data.value.detail,
                size: "small",
                "max-height": "360px"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_table_column, {
                    prop: "voucherDate",
                    label: "日期",
                    width: "100"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "voucherNo",
                    label: "凭证号",
                    width: "120"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "summary",
                    label: "摘要",
                    "min-width": "180",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "accountName",
                    label: "现金科目",
                    width: "140",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "方向",
                    width: "80",
                    align: "center"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createVNode(_component_el_tag, {
                        type: row.direction === "inflow" ? "success" : "danger",
                        size: "small"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createTextVNode(vue.toDisplayString(row.direction === "inflow" ? "流入" : "流出"), 1)
                        ]),
                        _: 2
                      }, 1032, ["type"])
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "金额",
                    width: "130",
                    align: "right"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createElementVNode("span", {
                        class: vue.normalizeClass(["amount", row.direction === "inflow" ? "amount--debit" : "amount--credit"])
                      }, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 3)
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }, 8, ["data"])
            ], 64)) : vue.createCommentVNode("", true)
          ])), [
            [_directive_loading, loading.value]
          ])
        ])
      ]);
    };
  }
});
const ReportCashFlowPage = /* @__PURE__ */ _export_sfc(_sfc_main$2, [["__scopeId", "data-v-84ff55c3"]]);
const _hoisted_1$1 = { class: "page" };
const _hoisted_2$1 = { class: "page-card" };
const _hoisted_3$1 = { class: "page-toolbar" };
const _hoisted_4$1 = { class: "report-title" };
const _hoisted_5$1 = { class: "report-title__meta" };
const _hoisted_6$1 = { class: "summary-card__value amount amount--total" };
const _hoisted_7$1 = { class: "summary-card__value" };
const _hoisted_8$1 = { class: "summary-card__value" };
const _hoisted_9$1 = { class: "summary-card__value" };
const _hoisted_10$1 = { class: "amount" };
const _hoisted_11$1 = { class: "text-muted" };
const _hoisted_12$1 = { class: "amount" };
const _hoisted_13$1 = { class: "text-muted" };
const _hoisted_14$1 = { class: "amount amount--credit" };
const _sfc_main$1 = /* @__PURE__ */ vue.defineComponent({
  __name: "expense-analysis",
  setup(__props) {
    const startPeriod = vue.ref(currentPeriod());
    const endPeriod = vue.ref(currentPeriod());
    const loading = vue.ref(false);
    const data = vue.ref(null);
    async function load() {
      loading.value = true;
      try {
        data.value = await reportApi.expenseAnalysis({
          startPeriod: startPeriod.value,
          endPeriod: endPeriod.value
        });
      } finally {
        loading.value = false;
      }
    }
    function onExport() {
      if (!data.value) return;
      exportExcel({
        filename: `费用结构分析_${startPeriod.value}-${endPeriod.value}.xlsx`,
        sheetName: "明细",
        title: "费用结构分析",
        subtitle: `${periodLabel(startPeriod.value)} 至 ${periodLabel(endPeriod.value)}  单位：元`,
        columns: [
          { title: "日期", prop: "voucherDate", width: 12 },
          { title: "凭证号", prop: "voucherNo", width: 12 },
          { title: "摘要", prop: "summary", width: 28 },
          { title: "费用科目", prop: "accountName", width: 18 },
          { title: "交易对手", prop: "partnerName", width: 18 },
          { title: "金额", prop: "amount", width: 14, amount: true }
        ],
        rows: data.value.rows,
        summary: { amount: data.value.total }
      });
      elementPlus.ElMessage.success("导出成功");
    }
    vue.onMounted(load);
    return (_ctx, _cache) => {
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_card = vue.resolveComponent("el-card");
      const _component_el_col = vue.resolveComponent("el-col");
      const _component_el_row = vue.resolveComponent("el-row");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_progress = vue.resolveComponent("el-progress");
      const _component_el_table = vue.resolveComponent("el-table");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1$1, [
        vue.createElementVNode("div", _hoisted_2$1, [
          vue.createElementVNode("div", _hoisted_3$1, [
            vue.createVNode(_sfc_main$6, {
              modelValue: startPeriod.value,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => startPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            _cache[4] || (_cache[4] = vue.createElementVNode("span", { class: "sep" }, "至", -1)),
            vue.createVNode(_sfc_main$6, {
              modelValue: endPeriod.value,
              "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => endPeriod.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            vue.createVNode(_component_el_button, {
              type: "primary",
              onClick: load
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Search))
                  ]),
                  _: 1
                }),
                _cache[2] || (_cache[2] = vue.createTextVNode("查询", -1))
              ]),
              _: 1
            }),
            _cache[5] || (_cache[5] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
            vue.createVNode(_component_el_button, { onClick: onExport }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[3] || (_cache[3] = vue.createTextVNode("导出", -1))
              ]),
              _: 1
            })
          ]),
          vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", null, [
            data.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
              vue.createElementVNode("div", _hoisted_4$1, [
                _cache[6] || (_cache[6] = vue.createElementVNode("h2", null, "费用结构分析", -1)),
                vue.createElementVNode("div", _hoisted_5$1, vue.toDisplayString(vue.unref(periodLabel)(startPeriod.value)) + " 至 " + vue.toDisplayString(vue.unref(periodLabel)(endPeriod.value)), 1),
                _cache[7] || (_cache[7] = vue.createElementVNode("div", { class: "report-title__unit" }, "单位：元", -1))
              ]),
              vue.createVNode(_component_el_row, {
                gutter: 12,
                class: "mb12"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_6$1, vue.toDisplayString(vue.unref(formatAmount)(data.value.total)), 1),
                          _cache[8] || (_cache[8] = vue.createElementVNode("div", { class: "summary-card__label" }, "费用总额", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_7$1, vue.toDisplayString(data.value.byAccount.length), 1),
                          _cache[9] || (_cache[9] = vue.createElementVNode("div", { class: "summary-card__label" }, "涉及科目（一级）", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_8$1, vue.toDisplayString(data.value.byPartner.length), 1),
                          _cache[10] || (_cache[10] = vue.createElementVNode("div", { class: "summary-card__label" }, "交易对手数", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: "summary-card"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_9$1, vue.toDisplayString(data.value.rows.length), 1),
                          _cache[11] || (_cache[11] = vue.createElementVNode("div", { class: "summary-card__label" }, "明细笔数", -1))
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_row, {
                gutter: 12,
                class: "mb12"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_col, {
                    xs: 24,
                    md: 12
                  }, {
                    default: vue.withCtx(() => [
                      _cache[12] || (_cache[12] = vue.createElementVNode("div", { class: "block-title" }, "按费用科目", -1)),
                      vue.createVNode(_component_el_table, {
                        data: data.value.byAccount,
                        size: "small",
                        border: "",
                        "max-height": "320px"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createVNode(_component_el_table_column, {
                            prop: "name",
                            label: "科目",
                            "min-width": "130",
                            "show-overflow-tooltip": ""
                          }),
                          vue.createVNode(_component_el_table_column, {
                            label: "金额",
                            width: "120",
                            align: "right"
                          }, {
                            default: vue.withCtx(({ row }) => [
                              vue.createElementVNode("span", _hoisted_10$1, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 1)
                            ]),
                            _: 1
                          }),
                          vue.createVNode(_component_el_table_column, {
                            label: "占比",
                            "min-width": "130"
                          }, {
                            default: vue.withCtx(({ row }) => [
                              vue.createVNode(_component_el_progress, {
                                percentage: row.percent,
                                "stroke-width": 10
                              }, null, 8, ["percentage"])
                            ]),
                            _: 1
                          }),
                          vue.createVNode(_component_el_table_column, {
                            label: "占比%",
                            width: "70",
                            align: "center"
                          }, {
                            default: vue.withCtx(({ row }) => [
                              vue.createElementVNode("span", _hoisted_11$1, vue.toDisplayString(row.percent.toFixed(2)), 1)
                            ]),
                            _: 1
                          })
                        ]),
                        _: 1
                      }, 8, ["data"])
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 24,
                    md: 12
                  }, {
                    default: vue.withCtx(() => [
                      _cache[13] || (_cache[13] = vue.createElementVNode("div", { class: "block-title" }, "按交易对手", -1)),
                      vue.createVNode(_component_el_table, {
                        data: data.value.byPartner,
                        size: "small",
                        border: "",
                        "max-height": "320px"
                      }, {
                        default: vue.withCtx(() => [
                          vue.createVNode(_component_el_table_column, {
                            prop: "partnerName",
                            label: "交易对手",
                            "min-width": "130",
                            "show-overflow-tooltip": ""
                          }),
                          vue.createVNode(_component_el_table_column, {
                            label: "金额",
                            width: "120",
                            align: "right"
                          }, {
                            default: vue.withCtx(({ row }) => [
                              vue.createElementVNode("span", _hoisted_12$1, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 1)
                            ]),
                            _: 1
                          }),
                          vue.createVNode(_component_el_table_column, {
                            label: "占比",
                            "min-width": "130"
                          }, {
                            default: vue.withCtx(({ row }) => [
                              vue.createVNode(_component_el_progress, {
                                percentage: row.percent,
                                "stroke-width": 10
                              }, null, 8, ["percentage"])
                            ]),
                            _: 1
                          }),
                          vue.createVNode(_component_el_table_column, {
                            label: "占比%",
                            width: "70",
                            align: "center"
                          }, {
                            default: vue.withCtx(({ row }) => [
                              vue.createElementVNode("span", _hoisted_13$1, vue.toDisplayString(row.percent.toFixed(2)), 1)
                            ]),
                            _: 1
                          })
                        ]),
                        _: 1
                      }, 8, ["data"])
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table, {
                data: data.value.rows,
                size: "small",
                "max-height": "360px"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_table_column, {
                    prop: "voucherDate",
                    label: "日期",
                    width: "100"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "voucherNo",
                    label: "凭证号",
                    width: "120"
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "summary",
                    label: "摘要",
                    "min-width": "180",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "accountName",
                    label: "费用科目",
                    width: "140",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    prop: "partnerName",
                    label: "交易对手",
                    width: "140",
                    "show-overflow-tooltip": ""
                  }),
                  vue.createVNode(_component_el_table_column, {
                    label: "金额",
                    width: "130",
                    align: "right"
                  }, {
                    default: vue.withCtx(({ row }) => [
                      vue.createElementVNode("span", _hoisted_14$1, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 1)
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }, 8, ["data"])
            ], 64)) : vue.createCommentVNode("", true)
          ])), [
            [_directive_loading, loading.value]
          ])
        ])
      ]);
    };
  }
});
const ReportExpenseAnalysisPage = /* @__PURE__ */ _export_sfc(_sfc_main$1, [["__scopeId", "data-v-b5abe58c"]]);
const _hoisted_1 = { class: "page" };
const _hoisted_2 = { class: "page-card" };
const _hoisted_3 = { class: "page-toolbar" };
const _hoisted_4 = { class: "summary-card__value" };
const _hoisted_5 = { class: "summary-card__value" };
const _hoisted_6 = { class: "summary-card__value" };
const _hoisted_7 = { class: "summary-card__value" };
const _hoisted_8 = { class: "summary-card__value" };
const _hoisted_9 = {
  key: 0,
  class: "summary-card__hint"
};
const _hoisted_10 = { class: "issue-list" };
const _hoisted_11 = { key: 2 };
const _hoisted_12 = { class: "block-title" };
const _hoisted_13 = { class: "amount amount--total" };
const _hoisted_14 = { class: "amount" };
const _hoisted_15 = { class: "amount" };
const _hoisted_16 = { class: "amount" };
const _hoisted_17 = { class: "amount" };
const _hoisted_18 = { class: "amount amount--total" };
const _hoisted_19 = { class: "mini-table" };
const _hoisted_20 = { class: "amount text-right" };
const _hoisted_21 = { class: "amount text-right" };
const _hoisted_22 = { class: "mini-table__total" };
const _hoisted_23 = { class: "amount text-right" };
const _hoisted_24 = { class: "amount text-right" };
const _hoisted_25 = { class: "amount amount--total" };
const _hoisted_26 = { class: "amount" };
const _hoisted_27 = { class: "amount" };
const _sfc_main = /* @__PURE__ */ vue.defineComponent({
  __name: "monthly-close",
  setup(__props) {
    const period = vue.ref(currentPeriod());
    const loading = vue.ref(false);
    const data = vue.ref(null);
    async function load() {
      loading.value = true;
      try {
        data.value = await reportApi.monthlyClose({ endPeriod: period.value });
      } finally {
        loading.value = false;
      }
    }
    function onExport() {
      if (!data.value || !data.value.ready) {
        elementPlus.ElMessage.warning("请先通过月结检查");
        return;
      }
      const d = data.value;
      const wb = XLSX__namespace.utils.book_new();
      const subtitle = `会计期间：${periodLabel(period.value)}  单位：元`;
      const appendSheet = (name, title, aoa) => {
        const rows = [[title], [subtitle], [], ...aoa];
        const ws = XLSX__namespace.utils.aoa_to_sheet(rows);
        ws["!cols"] = (aoa[0] ?? []).map(() => ({ wch: 20 }));
        XLSX__namespace.utils.book_append_sheet(wb, ws, name);
      };
      const bs = d.report.balanceSheet;
      appendSheet("资产负债表", "资产负债表", [
        ["项目", "金额", "说明"],
        ["资产总计", bs.totalAssets, ""],
        ["负债总计", bs.totalLiabilities, ""],
        ["所有者权益合计", bs.totalEquity, ""],
        ["平衡校验", bs.balanced ? "平衡" : "不平衡", ""]
      ]);
      const pl = d.report.profitLoss;
      appendSheet("利润表", "利润表", [
        ["项目", "本期金额"],
        ["营业收入", pl.operatingRevenue],
        ["营业利润", pl.operatingProfit],
        ["净利润", pl.netProfit]
      ]);
      const cf = d.report.cashFlow;
      appendSheet("现金流量简表", "现金流量简表", [
        ["项目", "金额"],
        ["期初现金及现金等价物余额", cf.openingBalance],
        ...(cf.categories ?? []).map((c) => [`${c.title}净额`, c.net]),
        ["现金净增加额", cf.netIncrease],
        ["期末现金及现金等价物余额", cf.closingBalance]
      ]);
      const rs = d.report.receiptSummary;
      appendSheet("票据台账", "票据台账汇总", [
        ["类型", "张数", "价税合计", "税额"],
        ...(rs.byType ?? []).map((t) => [t.typeName, t.count, t.amount, t.taxAmount]),
        ["合计", rs.count, rs.amount, rs.taxAmount]
      ]);
      XLSX__namespace.writeFile(wb, `月度报表包_${period.value}.xlsx`);
      elementPlus.ElMessage.success("月度报表包已生成");
    }
    vue.onMounted(load);
    return (_ctx, _cache) => {
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_card = vue.resolveComponent("el-card");
      const _component_el_col = vue.resolveComponent("el-col");
      const _component_el_row = vue.resolveComponent("el-row");
      const _component_el_alert = vue.resolveComponent("el-alert");
      const _component_el_descriptions_item = vue.resolveComponent("el-descriptions-item");
      const _component_el_tag = vue.resolveComponent("el-tag");
      const _component_el_descriptions = vue.resolveComponent("el-descriptions");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_table = vue.resolveComponent("el-table");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1, [
        vue.createElementVNode("div", _hoisted_2, [
          vue.createElementVNode("div", _hoisted_3, [
            _cache[4] || (_cache[4] = vue.createElementVNode("span", { class: "label" }, "结账期间", -1)),
            vue.createVNode(_sfc_main$6, {
              modelValue: period.value,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => period.value = $event),
              width: "140px"
            }, null, 8, ["modelValue"]),
            vue.createVNode(_component_el_button, {
              type: "primary",
              onClick: load
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Search))
                  ]),
                  _: 1
                }),
                _cache[2] || (_cache[2] = vue.createTextVNode("检查月结", -1))
              ]),
              _: 1
            }),
            _cache[5] || (_cache[5] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
            vue.createVNode(_component_el_button, {
              disabled: !data.value || !data.value.ready,
              type: "success",
              onClick: onExport
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[3] || (_cache[3] = vue.createTextVNode("生成月度报表包 ", -1))
              ]),
              _: 1
            }, 8, ["disabled"])
          ]),
          vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", null, [
            data.value ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
              vue.createVNode(_component_el_row, {
                gutter: 12,
                class: "mb12"
              }, {
                default: vue.withCtx(() => [
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: vue.normalizeClass(["summary-card", { "summary-card--warn": data.value.checks.pendingReceipts > 0 }])
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_4, vue.toDisplayString(data.value.checks.pendingReceipts), 1),
                          _cache[6] || (_cache[6] = vue.createElementVNode("div", { class: "summary-card__label" }, "待确认票据", -1))
                        ]),
                        _: 1
                      }, 8, ["class"])
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: vue.normalizeClass(["summary-card", { "summary-card--warn": data.value.checks.unapprovedVouchers > 0 }])
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_5, vue.toDisplayString(data.value.checks.unapprovedVouchers), 1),
                          _cache[7] || (_cache[7] = vue.createElementVNode("div", { class: "summary-card__label" }, "未审核凭证", -1))
                        ]),
                        _: 1
                      }, 8, ["class"])
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: vue.normalizeClass(["summary-card", { "summary-card--warn": data.value.checks.openPayrolls > 0 }])
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_6, vue.toDisplayString(data.value.checks.openPayrolls), 1),
                          _cache[8] || (_cache[8] = vue.createElementVNode("div", { class: "summary-card__label" }, "未发放工资单", -1))
                        ]),
                        _: 1
                      }, 8, ["class"])
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: vue.normalizeClass(["summary-card", { "summary-card--warn": data.value.checks.unapprovedExpenseClaims > 0 }])
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_7, vue.toDisplayString(data.value.checks.unapprovedExpenseClaims), 1),
                          _cache[9] || (_cache[9] = vue.createElementVNode("div", { class: "summary-card__label" }, "未审核报销单", -1))
                        ]),
                        _: 1
                      }, 8, ["class"])
                    ]),
                    _: 1
                  }),
                  vue.createVNode(_component_el_col, {
                    xs: 12,
                    sm: 8,
                    md: 6
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_card, {
                        shadow: "hover",
                        class: vue.normalizeClass(["summary-card summary-card--link", { "summary-card--warn": data.value.checks.pendingFixedExpenses > 0 }]),
                        onClick: _cache[1] || (_cache[1] = ($event) => data.value.checks.pendingFixedExpenses > 0 && _ctx.$router.push("/cash/fixed-expense"))
                      }, {
                        default: vue.withCtx(() => [
                          vue.createElementVNode("div", _hoisted_8, vue.toDisplayString(data.value.checks.pendingFixedExpenses ?? 0), 1),
                          _cache[10] || (_cache[10] = vue.createElementVNode("div", { class: "summary-card__label" }, "固定费用待生成", -1)),
                          data.value.checks.pendingFixedExpenses > 0 ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_9, " 预计 " + vue.toDisplayString(vue.unref(formatAmount)(data.value.checks.pendingFixedExpenseAmount ?? 0)) + "，点击去生成 ", 1)) : vue.createCommentVNode("", true)
                        ]),
                        _: 1
                      }, 8, ["class"])
                    ]),
                    _: 1
                  })
                ]),
                _: 1
              }),
              data.value.issues.length ? (vue.openBlock(), vue.createBlock(_component_el_alert, {
                key: 0,
                type: "warning",
                closable: false,
                "show-icon": "",
                class: "mb12",
                title: `存在 ${data.value.issues.length} 项未结账事项`
              }, {
                default: vue.withCtx(() => [
                  vue.createElementVNode("ul", _hoisted_10, [
                    (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(data.value.issues, (issue, i) => {
                      return vue.openBlock(), vue.createElementBlock("li", { key: i }, vue.toDisplayString(issue), 1);
                    }), 128))
                  ])
                ]),
                _: 1
              }, 8, ["title"])) : (vue.openBlock(), vue.createBlock(_component_el_alert, {
                key: 1,
                type: "success",
                closable: false,
                "show-icon": "",
                class: "mb12",
                title: "检查通过，可生成月度报表包"
              })),
              data.value.report ? (vue.openBlock(), vue.createElementBlock("div", _hoisted_11, [
                vue.createElementVNode("div", _hoisted_12, "月度报表预览（" + vue.toDisplayString(vue.unref(periodLabel)(period.value)) + "）", 1),
                vue.createVNode(_component_el_row, { gutter: 12 }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_col, {
                      xs: 24,
                      md: 12
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_card, {
                          shadow: "never",
                          class: "report-card"
                        }, {
                          header: vue.withCtx(() => [..._cache[11] || (_cache[11] = [
                            vue.createTextVNode("资产负债表", -1)
                          ])]),
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_descriptions, {
                              column: 1,
                              size: "small"
                            }, {
                              default: vue.withCtx(() => [
                                vue.createVNode(_component_el_descriptions_item, { label: "资产总计" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_13, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.balanceSheet.totalAssets)), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "负债总计" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_14, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.balanceSheet.totalLiabilities)), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "所有者权益" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_15, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.balanceSheet.totalEquity)), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "平衡校验" }, {
                                  default: vue.withCtx(() => [
                                    vue.createVNode(_component_el_tag, {
                                      type: data.value.report.balanceSheet.balanced ? "success" : "danger",
                                      size: "small"
                                    }, {
                                      default: vue.withCtx(() => [
                                        vue.createTextVNode(vue.toDisplayString(data.value.report.balanceSheet.balanced ? "平衡" : "不平衡"), 1)
                                      ]),
                                      _: 1
                                    }, 8, ["type"])
                                  ]),
                                  _: 1
                                })
                              ]),
                              _: 1
                            })
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_col, {
                      xs: 24,
                      md: 12
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_card, {
                          shadow: "never",
                          class: "report-card"
                        }, {
                          header: vue.withCtx(() => [..._cache[12] || (_cache[12] = [
                            vue.createTextVNode("利润表", -1)
                          ])]),
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_descriptions, {
                              column: 1,
                              size: "small"
                            }, {
                              default: vue.withCtx(() => [
                                vue.createVNode(_component_el_descriptions_item, { label: "营业收入" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_16, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.profitLoss.operatingRevenue)), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "营业利润" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_17, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.profitLoss.operatingProfit)), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "净利润" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_18, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.profitLoss.netProfit)), 1)
                                  ]),
                                  _: 1
                                })
                              ]),
                              _: 1
                            })
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_col, {
                      xs: 24,
                      md: 12
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_card, {
                          shadow: "never",
                          class: "report-card"
                        }, {
                          header: vue.withCtx(() => [..._cache[13] || (_cache[13] = [
                            vue.createTextVNode("现金流量简表", -1)
                          ])]),
                          default: vue.withCtx(() => [
                            vue.createElementVNode("table", _hoisted_19, [
                              _cache[17] || (_cache[17] = vue.createElementVNode("thead", null, [
                                vue.createElementVNode("tr", null, [
                                  vue.createElementVNode("th", null, "项目"),
                                  vue.createElementVNode("th", null, "金额")
                                ])
                              ], -1)),
                              vue.createElementVNode("tbody", null, [
                                vue.createElementVNode("tr", null, [
                                  _cache[14] || (_cache[14] = vue.createElementVNode("td", null, "期初现金余额", -1)),
                                  vue.createElementVNode("td", _hoisted_20, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.cashFlow.openingBalance)), 1)
                                ]),
                                (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(data.value.report.cashFlow.categories, (c) => {
                                  return vue.openBlock(), vue.createElementBlock("tr", {
                                    key: c.key
                                  }, [
                                    vue.createElementVNode("td", null, vue.toDisplayString(c.title) + "净额", 1),
                                    vue.createElementVNode("td", _hoisted_21, vue.toDisplayString(vue.unref(formatAmount)(c.net)), 1)
                                  ]);
                                }), 128)),
                                vue.createElementVNode("tr", _hoisted_22, [
                                  _cache[15] || (_cache[15] = vue.createElementVNode("td", null, "现金净增加额", -1)),
                                  vue.createElementVNode("td", _hoisted_23, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.cashFlow.netIncrease)), 1)
                                ]),
                                vue.createElementVNode("tr", null, [
                                  _cache[16] || (_cache[16] = vue.createElementVNode("td", null, "期末现金余额", -1)),
                                  vue.createElementVNode("td", _hoisted_24, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.cashFlow.closingBalance)), 1)
                                ])
                              ])
                            ])
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_col, {
                      xs: 24,
                      md: 12
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_card, {
                          shadow: "never",
                          class: "report-card"
                        }, {
                          header: vue.withCtx(() => [..._cache[18] || (_cache[18] = [
                            vue.createTextVNode("票据台账汇总", -1)
                          ])]),
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_descriptions, {
                              column: 1,
                              size: "small"
                            }, {
                              default: vue.withCtx(() => [
                                vue.createVNode(_component_el_descriptions_item, { label: "票据张数" }, {
                                  default: vue.withCtx(() => [
                                    vue.createTextVNode(vue.toDisplayString(data.value.report.receiptSummary.count), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "价税合计" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_25, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.receiptSummary.amount)), 1)
                                  ]),
                                  _: 1
                                }),
                                vue.createVNode(_component_el_descriptions_item, { label: "税额合计" }, {
                                  default: vue.withCtx(() => [
                                    vue.createElementVNode("span", _hoisted_26, vue.toDisplayString(vue.unref(formatAmount)(data.value.report.receiptSummary.taxAmount)), 1)
                                  ]),
                                  _: 1
                                })
                              ]),
                              _: 1
                            }),
                            data.value.report.receiptSummary.byType?.length ? (vue.openBlock(), vue.createBlock(_component_el_table, {
                              key: 0,
                              data: data.value.report.receiptSummary.byType,
                              size: "small",
                              class: "mt8"
                            }, {
                              default: vue.withCtx(() => [
                                vue.createVNode(_component_el_table_column, {
                                  prop: "typeName",
                                  label: "类型",
                                  "min-width": "90"
                                }),
                                vue.createVNode(_component_el_table_column, {
                                  prop: "count",
                                  label: "张数",
                                  width: "60",
                                  align: "center"
                                }),
                                vue.createVNode(_component_el_table_column, {
                                  label: "金额",
                                  width: "110",
                                  align: "right"
                                }, {
                                  default: vue.withCtx(({ row }) => [
                                    vue.createElementVNode("span", _hoisted_27, vue.toDisplayString(vue.unref(formatAmount)(row.amount)), 1)
                                  ]),
                                  _: 1
                                })
                              ]),
                              _: 1
                            }, 8, ["data"])) : vue.createCommentVNode("", true)
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    })
                  ]),
                  _: 1
                })
              ])) : vue.createCommentVNode("", true)
            ], 64)) : vue.createCommentVNode("", true)
          ])), [
            [_directive_loading, loading.value]
          ])
        ])
      ]);
    };
  }
});
const ReportMonthlyClosePage = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-d1a4dbf6"]]);

export {
  DashboardPage,
  ReportBalanceSheetPage,
  ReportProfitLossPage,
  ReportLedgerPage,
  ReportCashFlowPage,
  ReportExpenseAnalysisPage,
  ReportMonthlyClosePage,
}
