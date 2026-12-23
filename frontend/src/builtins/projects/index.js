/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI projects 1.0.4 implementation for built-in use.
 */
import { get, post, put, del, download, getBlob } from "@/api/http"
import { useBasicStore } from "@/stores/basic"
import * as vue from "vue"
import * as iconsVue from "@element-plus/icons-vue"
import * as elementPlus from "element-plus"
import dayjs2 from "dayjs"
import "./style.css"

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
function usePagedList(options) {
  const list = vue.ref([]);
  const total = vue.ref(0);
  const loading = vue.ref(false);
  const query = vue.ref({
    page: 1,
    pageSize: 20,
    ...options.defaultParams ?? {}
  });
  async function load() {
    loading.value = true;
    try {
      const res = await options.fetcher({ ...query.value });
      list.value = res.list ?? [];
      total.value = res.total ?? 0;
      return res;
    } catch (error) {
      console.warn("列表加载失败", error);
      list.value = [];
      total.value = 0;
      return null;
    } finally {
      loading.value = false;
    }
  }
  function search() {
    query.value.page = 1;
    return load();
  }
  function reset() {
    query.value = { page: 1, pageSize: query.value.pageSize, ...options.defaultParams ?? {} };
    return load();
  }
  function handlePage(page) {
    query.value.page = page;
    return load();
  }
  function handleSize(pageSize) {
    query.value.pageSize = pageSize;
    query.value.page = 1;
    return load();
  }
  if (options.immediate !== false) {
    load();
  }
  return { list, total, loading, query, load, search, reset, handlePage, handleSize };
}
async function confirmDelete(name = "该记录") {
  try {
    await elementPlus.ElMessageBox.confirm(`确定要删除${name}吗？此操作不可撤销。`, "提示", {
      type: "warning",
      confirmButtonText: "确定删除",
      cancelButtonText: "取消"
    });
    return true;
  } catch {
    return false;
  }
}
function ok(message = "操作成功") {
  elementPlus.ElMessage.success(message);
}
function formatAmount(value) {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0.00";
  return num.toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}
const _hoisted_1 = { class: "page" };
const _hoisted_2 = { class: "page-card" };
const _hoisted_3 = { class: "page-toolbar" };
const _hoisted_4 = { class: "page-pagination" };
const _hoisted_5 = { class: "page-card" };
const _hoisted_6 = { class: "page-toolbar" };
const _hoisted_7 = { class: "amt amt--advance" };
const _hoisted_8 = { class: "amt amt--receivable" };
const _hoisted_9 = { class: "preview-body" };
const _hoisted_10 = {
  key: 0,
  class: "preview-loading",
  "element-loading-text": "正在解密加载原件…"
};
const _hoisted_11 = ["src"];
const _hoisted_12 = ["src", "alt"];
const _sfc_main = /* @__PURE__ */ vue.defineComponent({
  __name: "index",
  setup(__props) {
    const basicStore = useBasicStore();
    const activeTab = vue.ref("list");
    const ledger = vue.ref([]);
    const ledgerLoading = vue.ref(false);
    async function loadLedger() {
      ledgerLoading.value = true;
      try {
        ledger.value = await projectApi.ledger();
      } finally {
        ledgerLoading.value = false;
      }
    }
    const { list, total, loading, query, load, search, handleSize, reset } = usePagedList({
      fetcher: (params) => projectApi.list(params),
      defaultParams: { page: 1, pageSize: 20, keyword: "" }
    });
    const dialogVisible = vue.ref(false);
    const saving = vue.ref(false);
    const formRef = vue.ref();
    const initialForm = {
      id: "",
      name: "",
      partnerId: "",
      remark: "",
      status: 1
    };
    const form = vue.reactive({ ...initialForm });
    const rules = {
      name: [{ required: true, message: "请输入项目名称", trigger: "blur" }]
    };
    function onCreate() {
      Object.assign(form, { ...initialForm });
      dialogVisible.value = true;
      vue.nextTick(() => formRef.value?.clearValidate());
    }
    function onEdit(row) {
      Object.assign(form, {
        id: row.id,
        name: row.name,
        partnerId: row.partnerId ?? "",
        remark: row.remark ?? "",
        status: row.status
      });
      dialogVisible.value = true;
      vue.nextTick(() => formRef.value?.clearValidate());
    }
    async function onRemove(row) {
      if (!await confirmDelete(`项目「${row.name}」`)) return;
      try {
        await projectApi.remove(row.id);
        ok("删除成功");
        load();
        basicStore.refresh("projects");
      } catch {
      }
    }
    async function onSubmit() {
      const valid = await formRef.value?.validate().catch(() => false);
      if (!valid) return;
      saving.value = true;
      try {
        const payload = { ...form };
        delete payload.id;
        if (form.id) await projectApi.update(form.id, payload);
        else await projectApi.create(payload);
        ok(form.id ? "修改成功" : "新增成功");
        dialogVisible.value = false;
        load();
        basicStore.refresh("projects");
      } finally {
        saving.value = false;
      }
    }
    const pickVisible = vue.ref(false);
    const pickList = vue.ref([]);
    const previewVisible = vue.ref(false);
    const previewLoading = vue.ref(false);
    const previewUrl = vue.ref("");
    const previewTitle = vue.ref("");
    const previewIsImage = vue.ref(false);
    const previewContract = vue.ref(null);
    let previewObjectUrl = "";
    const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;
    function revokePreviewUrl() {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = "";
      }
      previewUrl.value = "";
    }
    async function onPreviewContract(row) {
      try {
        const res = await get("/contracts", { projectId: row.id, page: 1, pageSize: 100 });
        const contracts = res?.list ?? [];
        if (!contracts.length) {
          elementPlus.ElMessage.warning("该项目未关联合同，请到「合同管理」新增合同并关联此项目");
          return;
        }
        const withFile = contracts.filter((c) => c.hasFile);
        if (!withFile.length) {
          elementPlus.ElMessage.warning("关联合同未上传原件，请到「合同管理」上传");
          return;
        }
        if (withFile.length === 1) {
          await openContractPreview(withFile[0]);
          return;
        }
        pickList.value = withFile;
        pickVisible.value = true;
      } catch {
      }
    }
    function onPickPreview(contract) {
      pickVisible.value = false;
      openContractPreview(contract);
    }
    async function openContractPreview(contract) {
      previewContract.value = contract;
      previewTitle.value = `${contract.code} ${contract.name}${contract.fileName ? ` — ${contract.fileName}` : ""}`;
      previewVisible.value = true;
      previewLoading.value = true;
      try {
        const blob = await getBlob(`/contracts/${contract.id}/download`);
        const name = String(contract.fileName || "");
        const mime = String(blob.type || "");
        const isImage = mime.startsWith("image/") || IMAGE_EXT.test(name);
        const isPdf = mime.includes("pdf") || /\.pdf$/i.test(name);
        if (!isPdf && !isImage) {
          previewVisible.value = false;
          await download(`/contracts/${contract.id}/download`, void 0, name || `${contract.code}.pdf`);
          elementPlus.ElMessage.info("该格式暂不支持在线预览，已为您下载原件");
          return;
        }
        revokePreviewUrl();
        const typed = isPdf ? new Blob([blob], { type: "application/pdf" }) : blob;
        previewObjectUrl = URL.createObjectURL(typed);
        previewUrl.value = previewObjectUrl;
        previewIsImage.value = isImage;
      } catch {
        previewVisible.value = false;
      } finally {
        previewLoading.value = false;
      }
    }
    function onDownloadContract(contract) {
      download(`/contracts/${contract.id}/download`, void 0, contract.fileName || `${contract.code}.pdf`);
    }
    vue.watch(previewVisible, (visible) => {
      if (!visible) revokePreviewUrl();
    });
    vue.onMounted(() => {
      load();
      loadLedger();
      basicStore.loadPartners();
    });
    return (_ctx, _cache) => {
      const _component_el_input = vue.resolveComponent("el-input");
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_tag = vue.resolveComponent("el-tag");
      const _component_el_table = vue.resolveComponent("el-table");
      const _component_el_pagination = vue.resolveComponent("el-pagination");
      const _component_el_tab_pane = vue.resolveComponent("el-tab-pane");
      const _component_el_tabs = vue.resolveComponent("el-tabs");
      const _component_el_form_item = vue.resolveComponent("el-form-item");
      const _component_el_option = vue.resolveComponent("el-option");
      const _component_el_select = vue.resolveComponent("el-select");
      const _component_el_switch = vue.resolveComponent("el-switch");
      const _component_el_form = vue.resolveComponent("el-form");
      const _component_el_dialog = vue.resolveComponent("el-dialog");
      const _directive_permission = vue.resolveDirective("permission");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1, [
        vue.createVNode(_component_el_tabs, {
          modelValue: activeTab.value,
          "onUpdate:modelValue": _cache[3] || (_cache[3] = ($event) => activeTab.value = $event)
        }, {
          default: vue.withCtx(() => [
            vue.createVNode(_component_el_tab_pane, {
              label: "项目档案",
              name: "list"
            }, {
              default: vue.withCtx(() => [
                vue.createElementVNode("div", _hoisted_2, [
                  vue.createElementVNode("div", _hoisted_3, [
                    vue.createVNode(_component_el_input, {
                      modelValue: vue.unref(query).keyword,
                      "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => vue.unref(query).keyword = $event),
                      placeholder: "搜索项目编码 / 名称",
                      clearable: "",
                      style: { "width": "220px" },
                      onKeyup: vue.withKeys(vue.unref(search), ["enter"]),
                      onClear: vue.unref(search)
                    }, null, 8, ["modelValue", "onKeyup", "onClear"]),
                    vue.createVNode(_component_el_button, {
                      type: "primary",
                      onClick: vue.unref(search)
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_icon, null, {
                          default: vue.withCtx(() => [
                            vue.createVNode(vue.unref(iconsVue.Search))
                          ]),
                          _: 1
                        }),
                        _cache[14] || (_cache[14] = vue.createTextVNode("查询", -1))
                      ]),
                      _: 1
                    }, 8, ["onClick"]),
                    vue.createVNode(_component_el_button, { onClick: vue.unref(reset) }, {
                      default: vue.withCtx(() => [..._cache[15] || (_cache[15] = [
                        vue.createTextVNode("重置", -1)
                      ])]),
                      _: 1
                    }, 8, ["onClick"]),
                    _cache[17] || (_cache[17] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
                    vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_button, {
                      type: "primary",
                      onClick: onCreate
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_icon, null, {
                          default: vue.withCtx(() => [
                            vue.createVNode(vue.unref(iconsVue.Plus))
                          ]),
                          _: 1
                        }),
                        _cache[16] || (_cache[16] = vue.createTextVNode("新增项目 ", -1))
                      ]),
                      _: 1
                    })), [
                      [_directive_permission, "project:create"]
                    ])
                  ]),
                  vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_table, {
                    data: vue.unref(list),
                    "empty-text": "暂无项目"
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_table_column, {
                        prop: "code",
                        label: "项目编码",
                        width: "140"
                      }),
                      vue.createVNode(_component_el_table_column, {
                        prop: "name",
                        label: "项目名称",
                        "min-width": "200"
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "合同原件",
                        width: "110",
                        align: "center"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createVNode(_component_el_button, {
                            link: "",
                            type: "primary",
                            onClick: ($event) => onPreviewContract(row)
                          }, {
                            default: vue.withCtx(() => [
                              vue.createVNode(_component_el_icon, null, {
                                default: vue.withCtx(() => [
                                  vue.createVNode(vue.unref(iconsVue.Document))
                                ]),
                                _: 1
                              }),
                              _cache[18] || (_cache[18] = vue.createTextVNode("预览 ", -1))
                            ]),
                            _: 1
                          }, 8, ["onClick"])
                        ]),
                        _: 1
                      }),
                      vue.createVNode(_component_el_table_column, {
                        prop: "remark",
                        label: "备注",
                        "min-width": "160",
                        "show-overflow-tooltip": ""
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "状态",
                        width: "80",
                        align: "center"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createVNode(_component_el_tag, {
                            type: row.status === 1 ? "success" : "info",
                            size: "small"
                          }, {
                            default: vue.withCtx(() => [
                              vue.createTextVNode(vue.toDisplayString(row.status === 1 ? "启用" : "禁用"), 1)
                            ]),
                            _: 2
                          }, 1032, ["type"])
                        ]),
                        _: 1
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "操作",
                        width: "140",
                        fixed: "right"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_button, {
                            link: "",
                            type: "primary",
                            onClick: ($event) => onEdit(row)
                          }, {
                            default: vue.withCtx(() => [..._cache[19] || (_cache[19] = [
                              vue.createTextVNode("编辑", -1)
                            ])]),
                            _: 1
                          }, 8, ["onClick"])), [
                            [_directive_permission, "project:update"]
                          ]),
                          vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_button, {
                            link: "",
                            type: "danger",
                            onClick: ($event) => onRemove(row)
                          }, {
                            default: vue.withCtx(() => [..._cache[20] || (_cache[20] = [
                              vue.createTextVNode("删除", -1)
                            ])]),
                            _: 1
                          }, 8, ["onClick"])), [
                            [_directive_permission, "project:delete"]
                          ])
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }, 8, ["data"])), [
                    [_directive_loading, vue.unref(loading)]
                  ]),
                  vue.createElementVNode("div", _hoisted_4, [
                    vue.createVNode(_component_el_pagination, {
                      "current-page": vue.unref(query).page,
                      "onUpdate:currentPage": _cache[1] || (_cache[1] = ($event) => vue.unref(query).page = $event),
                      "page-size": vue.unref(query).pageSize,
                      "onUpdate:pageSize": _cache[2] || (_cache[2] = ($event) => vue.unref(query).pageSize = $event),
                      "page-sizes": [10, 20, 50, 100],
                      total: vue.unref(total),
                      layout: "total, sizes, prev, pager, next, jumper",
                      onCurrentChange: vue.unref(load),
                      onSizeChange: vue.unref(handleSize)
                    }, null, 8, ["current-page", "page-size", "total", "onCurrentChange", "onSizeChange"])
                  ])
                ])
              ]),
              _: 1
            }),
            vue.createVNode(_component_el_tab_pane, {
              label: "项目经营台账",
              name: "ledger"
            }, {
              default: vue.withCtx(() => [
                vue.createElementVNode("div", _hoisted_5, [
                  vue.createElementVNode("div", _hoisted_6, [
                    _cache[22] || (_cache[22] = vue.createElementVNode("span", { class: "ledger-tip" }, " 合同金额/编号取自「合同管理」；预收 2203 / 应收 1122 / 已确认收入 6001 按凭证项目辅助核算聚合 ", -1)),
                    _cache[23] || (_cache[23] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
                    vue.createVNode(_component_el_button, { onClick: loadLedger }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_icon, null, {
                          default: vue.withCtx(() => [
                            vue.createVNode(vue.unref(iconsVue.Refresh))
                          ]),
                          _: 1
                        }),
                        _cache[21] || (_cache[21] = vue.createTextVNode("刷新", -1))
                      ]),
                      _: 1
                    })
                  ]),
                  vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_table, {
                    data: ledger.value,
                    "empty-text": "暂无项目"
                  }, {
                    default: vue.withCtx(() => [
                      vue.createVNode(_component_el_table_column, {
                        prop: "code",
                        label: "项目编码",
                        width: "110"
                      }),
                      vue.createVNode(_component_el_table_column, {
                        prop: "name",
                        label: "项目名称",
                        "min-width": "160",
                        "show-overflow-tooltip": ""
                      }),
                      vue.createVNode(_component_el_table_column, {
                        prop: "partnerName",
                        label: "客户",
                        "min-width": "140",
                        "show-overflow-tooltip": ""
                      }),
                      vue.createVNode(_component_el_table_column, {
                        prop: "contractNo",
                        label: "合同编号",
                        width: "130",
                        "show-overflow-tooltip": ""
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "合同金额",
                        width: "120",
                        align: "right"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createTextVNode(vue.toDisplayString(vue.unref(formatAmount)(row.contractAmount)), 1)
                        ]),
                        _: 1
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "预收(未开票已收)",
                        width: "150",
                        align: "right"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createElementVNode("span", _hoisted_7, vue.toDisplayString(vue.unref(formatAmount)(row.advanceReceived)), 1)
                        ]),
                        _: 1
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "应收(已开票未收)",
                        width: "150",
                        align: "right"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createElementVNode("span", _hoisted_8, vue.toDisplayString(vue.unref(formatAmount)(row.receivable)), 1)
                        ]),
                        _: 1
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "已确认收入",
                        width: "120",
                        align: "right"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createTextVNode(vue.toDisplayString(vue.unref(formatAmount)(row.recognizedRevenue)), 1)
                        ]),
                        _: 1
                      }),
                      vue.createVNode(_component_el_table_column, {
                        label: "尾款(合同额-上述)",
                        width: "150",
                        align: "right"
                      }, {
                        default: vue.withCtx(({ row }) => [
                          vue.createElementVNode("span", {
                            class: vue.normalizeClass(["amt", row.restAmount > 0 ? "amt--rest" : ""])
                          }, vue.toDisplayString(vue.unref(formatAmount)(row.restAmount)), 3)
                        ]),
                        _: 1
                      })
                    ]),
                    _: 1
                  }, 8, ["data"])), [
                    [_directive_loading, ledgerLoading.value]
                  ])
                ])
              ]),
              _: 1
            })
          ]),
          _: 1
        }, 8, ["modelValue"]),
        vue.createVNode(_component_el_dialog, {
          modelValue: dialogVisible.value,
          "onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => dialogVisible.value = $event),
          title: form.id ? "编辑项目" : "新增项目",
          width: "560px",
          "destroy-on-close": ""
        }, {
          footer: vue.withCtx(() => [
            vue.createVNode(_component_el_button, {
              onClick: _cache[8] || (_cache[8] = ($event) => dialogVisible.value = false)
            }, {
              default: vue.withCtx(() => [..._cache[24] || (_cache[24] = [
                vue.createTextVNode("取消", -1)
              ])]),
              _: 1
            }),
            vue.createVNode(_component_el_button, {
              type: "primary",
              loading: saving.value,
              onClick: onSubmit
            }, {
              default: vue.withCtx(() => [..._cache[25] || (_cache[25] = [
                vue.createTextVNode("保存", -1)
              ])]),
              _: 1
            }, 8, ["loading"])
          ]),
          default: vue.withCtx(() => [
            vue.createVNode(_component_el_form, {
              ref_key: "formRef",
              ref: formRef,
              model: form,
              rules,
              "label-width": "100px"
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_form_item, {
                  label: "项目名称",
                  prop: "name"
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_input, {
                      modelValue: form.name,
                      "onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => form.name = $event)
                    }, null, 8, ["modelValue"])
                  ]),
                  _: 1
                }),
                vue.createVNode(_component_el_form_item, { label: "客户" }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_select, {
                      modelValue: form.partnerId,
                      "onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => form.partnerId = $event),
                      clearable: "",
                      filterable: "",
                      placeholder: "选择往来单位（客户）",
                      style: { "width": "100%" }
                    }, {
                      default: vue.withCtx(() => [
                        (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(vue.unref(basicStore).partners, (pt) => {
                          return vue.openBlock(), vue.createBlock(_component_el_option, {
                            key: pt.id,
                            label: pt.name,
                            value: pt.id
                          }, null, 8, ["label", "value"]);
                        }), 128))
                      ]),
                      _: 1
                    }, 8, ["modelValue"])
                  ]),
                  _: 1
                }),
                vue.createVNode(_component_el_form_item, { label: "状态" }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_switch, {
                      modelValue: form.status,
                      "onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => form.status = $event),
                      "active-value": 1,
                      "inactive-value": 0,
                      "active-text": "启用",
                      "inactive-text": "禁用"
                    }, null, 8, ["modelValue"])
                  ]),
                  _: 1
                }),
                vue.createVNode(_component_el_form_item, { label: "备注" }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_input, {
                      modelValue: form.remark,
                      "onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => form.remark = $event),
                      type: "textarea",
                      rows: 2
                    }, null, 8, ["modelValue"])
                  ]),
                  _: 1
                })
              ]),
              _: 1
            }, 8, ["model"])
          ]),
          _: 1
        }, 8, ["modelValue", "title"]),
        vue.createVNode(_component_el_dialog, {
          modelValue: pickVisible.value,
          "onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => pickVisible.value = $event),
          title: "选择要预览的合同",
          width: "560px",
          "destroy-on-close": ""
        }, {
          default: vue.withCtx(() => [
            vue.createVNode(_component_el_table, {
              data: pickList.value,
              size: "small",
              "empty-text": "暂无合同"
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_table_column, {
                  prop: "code",
                  label: "编码",
                  width: "100"
                }),
                vue.createVNode(_component_el_table_column, {
                  prop: "name",
                  label: "合同名称",
                  "min-width": "180",
                  "show-overflow-tooltip": ""
                }),
                vue.createVNode(_component_el_table_column, {
                  prop: "fileName",
                  label: "原件",
                  "min-width": "140",
                  "show-overflow-tooltip": ""
                }),
                vue.createVNode(_component_el_table_column, {
                  label: "操作",
                  width: "90",
                  align: "center"
                }, {
                  default: vue.withCtx(({ row }) => [
                    vue.createVNode(_component_el_button, {
                      link: "",
                      type: "primary",
                      onClick: ($event) => onPickPreview(row)
                    }, {
                      default: vue.withCtx(() => [..._cache[26] || (_cache[26] = [
                        vue.createTextVNode("预览", -1)
                      ])]),
                      _: 1
                    }, 8, ["onClick"])
                  ]),
                  _: 1
                })
              ]),
              _: 1
            }, 8, ["data"])
          ]),
          _: 1
        }, 8, ["modelValue"]),
        vue.createVNode(_component_el_dialog, {
          modelValue: previewVisible.value,
          "onUpdate:modelValue": _cache[13] || (_cache[13] = ($event) => previewVisible.value = $event),
          title: previewTitle.value,
          width: "92%",
          top: "2vh",
          "destroy-on-close": "",
          class: "contract-preview-dialog"
        }, {
          footer: vue.withCtx(() => [
            vue.createVNode(_component_el_button, {
              onClick: _cache[11] || (_cache[11] = ($event) => previewVisible.value = false)
            }, {
              default: vue.withCtx(() => [..._cache[27] || (_cache[27] = [
                vue.createTextVNode("关闭", -1)
              ])]),
              _: 1
            }),
            previewContract.value ? (vue.openBlock(), vue.createBlock(_component_el_button, {
              key: 0,
              type: "primary",
              onClick: _cache[12] || (_cache[12] = ($event) => onDownloadContract(previewContract.value))
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[28] || (_cache[28] = vue.createTextVNode("下载原件 ", -1))
              ]),
              _: 1
            })) : vue.createCommentVNode("", true)
          ]),
          default: vue.withCtx(() => [
            vue.createElementVNode("div", _hoisted_9, [
              previewLoading.value ? vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", _hoisted_10, null, 512)), [
                [_directive_loading, true]
              ]) : previewUrl.value && !previewIsImage.value ? (vue.openBlock(), vue.createElementBlock("iframe", {
                key: 1,
                src: previewUrl.value,
                class: "preview-frame",
                title: "合同原件预览"
              }, null, 8, _hoisted_11)) : previewUrl.value ? (vue.openBlock(), vue.createElementBlock("img", {
                key: 2,
                src: previewUrl.value,
                class: "preview-img",
                alt: previewTitle.value
              }, null, 8, _hoisted_12)) : vue.createCommentVNode("", true)
            ])
          ]),
          _: 1
        }, 8, ["modelValue", "title"])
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
const ProjectsPage = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-7f1aae11"]]);

export {
  ProjectsPage,
}
