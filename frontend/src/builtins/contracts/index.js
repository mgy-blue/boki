/* SPDX-License-Identifier: Apache-2.0
 * Adapted from the official BOKI contracts 1.1.6 implementation for built-in use.
 */
import { get, post, put, del, download, getBlob } from "@/api/http"
import * as vue from "vue"
import * as iconsVue from "@element-plus/icons-vue"
import * as elementPlus from "element-plus"
import "./style.css"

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
const _hoisted_4 = { key: 0 };
const _hoisted_5 = {
  key: 1,
  class: "muted"
};
const _hoisted_6 = {
  key: 0,
  class: "amt amt--advance"
};
const _hoisted_7 = {
  key: 1,
  class: "muted"
};
const _hoisted_8 = {
  key: 0,
  class: "amt amt--receivable"
};
const _hoisted_9 = {
  key: 1,
  class: "muted"
};
const _hoisted_10 = {
  key: 1,
  class: "muted"
};
const _hoisted_11 = {
  key: 1,
  class: "muted"
};
const _hoisted_12 = { class: "page-pagination" };
const _hoisted_13 = { class: "pay-summary" };
const _hoisted_14 = { class: "amt amt--advance" };
const _hoisted_15 = { class: "amt amt--receivable" };
const _hoisted_16 = {
  key: 0,
  class: "muted"
};
const _hoisted_17 = {
  key: 1,
  class: "muted"
};
const _hoisted_18 = { class: "preview-body" };
const _hoisted_19 = {
  key: 0,
  class: "preview-loading",
  "element-loading-text": "正在解密加载原件…"
};
const _hoisted_20 = ["src"];
const _hoisted_21 = ["src", "alt"];
const _sfc_main = /* @__PURE__ */ vue.defineComponent({
  __name: "index",
  setup(__props) {
    const projects = vue.ref([]);
    const editRow = vue.ref(null);
    const formFile = vue.ref(null);
    const replacing = vue.ref(false);
    const { list, total, loading, query, load, search, handleSize, reset } = usePagedList({
      fetcher: (params) => get("/contracts", params),
      defaultParams: { page: 1, pageSize: 20, keyword: "", projectId: "" }
    });
    const dialogVisible = vue.ref(false);
    const saving = vue.ref(false);
    const formRef = vue.ref();
    const initialForm = {
      id: "",
      name: "",
      contractNo: "",
      contractAmount: void 0,
      projectId: "",
      signedDate: "",
      startDate: "",
      endDate: "",
      remark: ""
    };
    const form = vue.reactive({ ...initialForm });
    const rules = {
      name: [{ required: true, message: "请输入合同名称", trigger: "blur" }]
    };
    function restAmount(row) {
      if (!row.summary) return 0;
      const s = row.summary;
      return Math.round((Number(row.contractAmount ?? 0) - s.advanceReceived + s.receivable - s.recognizedRevenue - (s.outputTax ?? 0)) * 100) / 100;
    }
    const editSummary = vue.computed(() => editRow.value?.summary ?? null);
    const editRest = vue.computed(() => {
      const s = editSummary.value;
      if (!s) return 0;
      return Math.round((Number(form.contractAmount ?? 0) - s.advanceReceived + s.receivable - s.recognizedRevenue - (s.outputTax ?? 0)) * 100) / 100;
    });
    async function loadProjects() {
      try {
        projects.value = await projectApi.options();
      } catch {
      }
    }
    function onCreate() {
      Object.assign(form, { ...initialForm });
      formFile.value = null;
      editRow.value = null;
      dialogVisible.value = true;
      formRef.value?.clearValidate();
    }
    function onEdit(row) {
      editRow.value = row;
      Object.assign(form, {
        id: row.id,
        name: row.name,
        contractNo: row.contractNo ?? "",
        contractAmount: row.contractAmount != null ? Number(row.contractAmount) : void 0,
        projectId: row.projectId ?? "",
        signedDate: row.signedDate ?? "",
        startDate: row.startDate ?? "",
        endDate: row.endDate ?? "",
        remark: row.remark ?? ""
      });
      dialogVisible.value = true;
      formRef.value?.clearValidate();
    }
    function onFilePicked(file) {
      const raw = file.raw;
      if (raw) formFile.value = raw;
    }
    async function onReplaceFile(file) {
      const raw = file.raw;
      if (!raw || !editRow.value) return;
      replacing.value = true;
      try {
        const fd = new FormData();
        fd.append("file", raw);
        await post(`/contracts/${editRow.value.id}/file`, fd);
        ok("原件已更新");
        load();
        dialogVisible.value = false;
      } catch {
      } finally {
        replacing.value = false;
      }
    }
    async function onDownload(row) {
      await download(`/contracts/${row.id}/download`, void 0, row.fileName || `${row.code}.pdf`);
    }
    const previewVisible = vue.ref(false);
    const previewLoading = vue.ref(false);
    const previewUrl = vue.ref("");
    const previewTitle = vue.ref("");
    const previewIsImage = vue.ref(false);
    const previewRow = vue.ref(null);
    let previewObjectUrl = "";
    const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i;
    function revokePreviewUrl() {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
        previewObjectUrl = "";
      }
      previewUrl.value = "";
    }
    async function onPreview(row) {
      if (!row?.hasFile) return;
      previewRow.value = row;
      previewTitle.value = `${row.code} ${row.name}${row.fileName ? ` — ${row.fileName}` : ""}`;
      previewVisible.value = true;
      previewLoading.value = true;
      try {
        const blob = await getBlob(`/contracts/${row.id}/download`);
        const name = String(row.fileName || "");
        const mime = String(blob.type || "");
        const isImage = mime.startsWith("image/") || IMAGE_EXT.test(name);
        const isPdf = mime.includes("pdf") || /\.pdf$/i.test(name);
        if (!isPdf && !isImage) {
          previewVisible.value = false;
          await download(`/contracts/${row.id}/download`, void 0, name || `${row.code}.pdf`);
          ok("该格式暂不支持在线预览，已为您下载原件");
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
    vue.watch(previewVisible, (visible) => {
      if (!visible) revokePreviewUrl();
    });
    async function onRemove(row) {
      if (!await confirmDelete(`合同「${row.name}」`)) return;
      try {
        await del(`/contracts/${row.id}`);
        ok("删除成功");
        load();
      } catch {
      }
    }
    async function onSubmit() {
      const valid = await formRef.value?.validate().catch(() => false);
      if (!valid) return;
      saving.value = true;
      try {
        const payload = {
          name: form.name,
          contractNo: form.contractNo,
          contractAmount: form.contractAmount ?? 0,
          projectId: form.projectId || void 0,
          signedDate: form.signedDate || void 0,
          startDate: form.startDate || void 0,
          endDate: form.endDate || void 0,
          remark: form.remark
        };
        if (form.id) {
          await put(`/contracts/${form.id}`, payload);
          ok("修改成功");
        } else {
          const fd = new FormData();
          fd.append("payload", JSON.stringify(payload));
          if (formFile.value) fd.append("file", formFile.value);
          await post("/contracts", fd);
          ok("新增成功");
        }
        dialogVisible.value = false;
        load();
      } catch {
      } finally {
        saving.value = false;
      }
    }
    vue.onMounted(() => {
      load();
      loadProjects();
    });
    return (_ctx, _cache) => {
      const _component_el_input = vue.resolveComponent("el-input");
      const _component_el_option = vue.resolveComponent("el-option");
      const _component_el_select = vue.resolveComponent("el-select");
      const _component_el_icon = vue.resolveComponent("el-icon");
      const _component_el_button = vue.resolveComponent("el-button");
      const _component_el_table_column = vue.resolveComponent("el-table-column");
      const _component_el_tooltip = vue.resolveComponent("el-tooltip");
      const _component_el_table = vue.resolveComponent("el-table");
      const _component_el_pagination = vue.resolveComponent("el-pagination");
      const _component_el_form_item = vue.resolveComponent("el-form-item");
      const _component_el_col = vue.resolveComponent("el-col");
      const _component_el_input_number = vue.resolveComponent("el-input-number");
      const _component_el_row = vue.resolveComponent("el-row");
      const _component_el_date_picker = vue.resolveComponent("el-date-picker");
      const _component_el_upload = vue.resolveComponent("el-upload");
      const _component_el_form = vue.resolveComponent("el-form");
      const _component_el_dialog = vue.resolveComponent("el-dialog");
      const _directive_permission = vue.resolveDirective("permission");
      const _directive_loading = vue.resolveDirective("loading");
      return vue.openBlock(), vue.createElementBlock("div", _hoisted_1, [
        vue.createElementVNode("div", _hoisted_2, [
          vue.createElementVNode("div", _hoisted_3, [
            vue.createVNode(_component_el_input, {
              modelValue: vue.unref(query).keyword,
              "onUpdate:modelValue": _cache[0] || (_cache[0] = ($event) => vue.unref(query).keyword = $event),
              placeholder: "搜索合同编码 / 名称 / 编号",
              clearable: "",
              style: { "width": "220px" },
              onKeyup: vue.withKeys(vue.unref(search), ["enter"]),
              onClear: vue.unref(search)
            }, null, 8, ["modelValue", "onKeyup", "onClear"]),
            vue.createVNode(_component_el_select, {
              modelValue: vue.unref(query).projectId,
              "onUpdate:modelValue": _cache[1] || (_cache[1] = ($event) => vue.unref(query).projectId = $event),
              clearable: "",
              filterable: "",
              placeholder: "按项目筛选",
              style: { "width": "200px" },
              onChange: vue.unref(search)
            }, {
              default: vue.withCtx(() => [
                (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(projects.value, (p) => {
                  return vue.openBlock(), vue.createBlock(_component_el_option, {
                    key: p.id,
                    label: `${p.code} ${p.name}`,
                    value: p.id
                  }, null, 8, ["label", "value"]);
                }), 128))
              ]),
              _: 1
            }, 8, ["modelValue", "onChange"]),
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
                _cache[18] || (_cache[18] = vue.createTextVNode("查询", -1))
              ]),
              _: 1
            }, 8, ["onClick"]),
            vue.createVNode(_component_el_button, { onClick: vue.unref(reset) }, {
              default: vue.withCtx(() => [..._cache[19] || (_cache[19] = [
                vue.createTextVNode("重置", -1)
              ])]),
              _: 1
            }, 8, ["onClick"]),
            _cache[21] || (_cache[21] = vue.createElementVNode("div", { class: "page-toolbar__spacer" }, null, -1)),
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
                _cache[20] || (_cache[20] = vue.createTextVNode("新增合同 ", -1))
              ]),
              _: 1
            })), [
              [_directive_permission, "contracts:create"]
            ])
          ]),
          vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_table, {
            data: vue.unref(list),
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
                prop: "contractNo",
                label: "合同编号",
                width: "120",
                "show-overflow-tooltip": ""
              }),
              vue.createVNode(_component_el_table_column, {
                label: "合同金额",
                width: "110",
                align: "right"
              }, {
                default: vue.withCtx(({ row }) => [
                  vue.createTextVNode(vue.toDisplayString(vue.unref(formatAmount)(row.contractAmount)), 1)
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                label: "关联项目",
                "min-width": "150",
                "show-overflow-tooltip": ""
              }, {
                default: vue.withCtx(({ row }) => [
                  row.projectCode ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_4, vue.toDisplayString(row.projectCode) + " " + vue.toDisplayString(row.projectName), 1)) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_5, "未关联"))
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                label: "预收已收",
                width: "110",
                align: "right"
              }, {
                default: vue.withCtx(({ row }) => [
                  row.summary ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_6, vue.toDisplayString(vue.unref(formatAmount)(row.summary.advanceReceived)), 1)) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_7, "-"))
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                label: "应收",
                width: "100",
                align: "right"
              }, {
                default: vue.withCtx(({ row }) => [
                  row.summary ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_8, vue.toDisplayString(vue.unref(formatAmount)(row.summary.receivable)), 1)) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_9, "-"))
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                label: "待收尾款",
                width: "110",
                align: "right"
              }, {
                default: vue.withCtx(({ row }) => [
                  row.summary ? (vue.openBlock(), vue.createElementBlock("span", {
                    key: 0,
                    class: vue.normalizeClass(["amt", restAmount(row) > 0 ? "amt--rest" : ""])
                  }, vue.toDisplayString(vue.unref(formatAmount)(restAmount(row))), 3)) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_10, "-"))
                ]),
                _: 1
              }),
              vue.createVNode(_component_el_table_column, {
                prop: "signedDate",
                label: "签订日期",
                width: "110"
              }),
              vue.createVNode(_component_el_table_column, {
                label: "原件",
                width: "130"
              }, {
                default: vue.withCtx(({ row }) => [
                  row.hasFile ? (vue.openBlock(), vue.createElementBlock(vue.Fragment, { key: 0 }, [
                    vue.createVNode(_component_el_button, {
                      link: "",
                      type: "primary",
                      onClick: ($event) => onPreview(row)
                    }, {
                      default: vue.withCtx(() => [..._cache[22] || (_cache[22] = [
                        vue.createTextVNode("预览", -1)
                      ])]),
                      _: 1
                    }, 8, ["onClick"]),
                    vue.createVNode(_component_el_tooltip, {
                      content: row.fileName,
                      placement: "top"
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_button, {
                          link: "",
                          type: "primary",
                          onClick: ($event) => onDownload(row)
                        }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_icon, null, {
                              default: vue.withCtx(() => [
                                vue.createVNode(vue.unref(iconsVue.Download))
                              ]),
                              _: 1
                            }),
                            _cache[23] || (_cache[23] = vue.createTextVNode("下载 ", -1))
                          ]),
                          _: 1
                        }, 8, ["onClick"])
                      ]),
                      _: 2
                    }, 1032, ["content"])
                  ], 64)) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_11, "未上传"))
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
                    default: vue.withCtx(() => [..._cache[24] || (_cache[24] = [
                      vue.createTextVNode("编辑", -1)
                    ])]),
                    _: 1
                  }, 8, ["onClick"])), [
                    [_directive_permission, "contracts:update"]
                  ]),
                  vue.withDirectives((vue.openBlock(), vue.createBlock(_component_el_button, {
                    link: "",
                    type: "danger",
                    onClick: ($event) => onRemove(row)
                  }, {
                    default: vue.withCtx(() => [..._cache[25] || (_cache[25] = [
                      vue.createTextVNode("删除", -1)
                    ])]),
                    _: 1
                  }, 8, ["onClick"])), [
                    [_directive_permission, "contracts:delete"]
                  ])
                ]),
                _: 1
              })
            ]),
            _: 1
          }, 8, ["data"])), [
            [_directive_loading, vue.unref(loading)]
          ]),
          vue.createElementVNode("div", _hoisted_12, [
            vue.createVNode(_component_el_pagination, {
              "current-page": vue.unref(query).page,
              "onUpdate:currentPage": _cache[2] || (_cache[2] = ($event) => vue.unref(query).page = $event),
              "page-size": vue.unref(query).pageSize,
              "onUpdate:pageSize": _cache[3] || (_cache[3] = ($event) => vue.unref(query).pageSize = $event),
              "page-sizes": [10, 20, 50, 100],
              total: vue.unref(total),
              layout: "total, sizes, prev, pager, next, jumper",
              onCurrentChange: vue.unref(load),
              onSizeChange: vue.unref(handleSize)
            }, null, 8, ["current-page", "page-size", "total", "onCurrentChange", "onSizeChange"])
          ])
        ]),
        vue.createVNode(_component_el_dialog, {
          modelValue: dialogVisible.value,
          "onUpdate:modelValue": _cache[14] || (_cache[14] = ($event) => dialogVisible.value = $event),
          title: form.id ? "编辑合同" : "新增合同",
          width: "780px",
          "destroy-on-close": ""
        }, {
          footer: vue.withCtx(() => [
            vue.createVNode(_component_el_button, {
              onClick: _cache[13] || (_cache[13] = ($event) => dialogVisible.value = false)
            }, {
              default: vue.withCtx(() => [..._cache[30] || (_cache[30] = [
                vue.createTextVNode("取消", -1)
              ])]),
              _: 1
            }),
            vue.createVNode(_component_el_button, {
              type: "primary",
              loading: saving.value,
              onClick: onSubmit
            }, {
              default: vue.withCtx(() => [..._cache[31] || (_cache[31] = [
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
                  label: "合同名称",
                  prop: "name"
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_input, {
                      modelValue: form.name,
                      "onUpdate:modelValue": _cache[4] || (_cache[4] = ($event) => form.name = $event),
                      placeholder: "如：软件开发合同-智慧公厕项目"
                    }, null, 8, ["modelValue"])
                  ]),
                  _: 1
                }),
                vue.createVNode(_component_el_row, { gutter: 12 }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_col, { span: 12 }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_form_item, { label: "合同编号" }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_input, {
                              modelValue: form.contractNo,
                              "onUpdate:modelValue": _cache[5] || (_cache[5] = ($event) => form.contractNo = $event),
                              placeholder: "选填"
                            }, null, 8, ["modelValue"])
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_col, { span: 12 }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_form_item, { label: "合同金额" }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_input_number, {
                              modelValue: form.contractAmount,
                              "onUpdate:modelValue": _cache[6] || (_cache[6] = ($event) => form.contractAmount = $event),
                              min: 0,
                              precision: 2,
                              controls: false,
                              placeholder: "含税总价",
                              style: { "width": "100%" }
                            }, null, 8, ["modelValue"])
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    })
                  ]),
                  _: 1
                }),
                vue.createVNode(_component_el_form_item, { label: "关联项目" }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_select, {
                      modelValue: form.projectId,
                      "onUpdate:modelValue": _cache[7] || (_cache[7] = ($event) => form.projectId = $event),
                      clearable: "",
                      filterable: "",
                      placeholder: "选择项目（项目关联账目）",
                      style: { "width": "100%" }
                    }, {
                      default: vue.withCtx(() => [
                        (vue.openBlock(true), vue.createElementBlock(vue.Fragment, null, vue.renderList(projects.value, (p) => {
                          return vue.openBlock(), vue.createBlock(_component_el_option, {
                            key: p.id,
                            label: `${p.code} ${p.name}`,
                            value: p.id
                          }, null, 8, ["label", "value"]);
                        }), 128))
                      ]),
                      _: 1
                    }, 8, ["modelValue"])
                  ]),
                  _: 1
                }),
                vue.createVNode(_component_el_row, { gutter: 12 }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_col, { span: 8 }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_form_item, { label: "签订日期" }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_date_picker, {
                              modelValue: form.signedDate,
                              "onUpdate:modelValue": _cache[8] || (_cache[8] = ($event) => form.signedDate = $event),
                              type: "date",
                              "value-format": "YYYY-MM-DD",
                              style: { "width": "100%" }
                            }, null, 8, ["modelValue"])
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_col, { span: 8 }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_form_item, { label: "开始日期" }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_date_picker, {
                              modelValue: form.startDate,
                              "onUpdate:modelValue": _cache[9] || (_cache[9] = ($event) => form.startDate = $event),
                              type: "date",
                              "value-format": "YYYY-MM-DD",
                              style: { "width": "100%" }
                            }, null, 8, ["modelValue"])
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    }),
                    vue.createVNode(_component_el_col, { span: 8 }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_form_item, { label: "结束日期" }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_date_picker, {
                              modelValue: form.endDate,
                              "onUpdate:modelValue": _cache[10] || (_cache[10] = ($event) => form.endDate = $event),
                              type: "date",
                              "value-format": "YYYY-MM-DD",
                              style: { "width": "100%" }
                            }, null, 8, ["modelValue"])
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    })
                  ]),
                  _: 1
                }),
                form.id ? (vue.openBlock(), vue.createBlock(_component_el_form_item, {
                  key: 0,
                  label: "收款情况"
                }, {
                  default: vue.withCtx(() => [
                    vue.createElementVNode("div", _hoisted_13, [
                      vue.createElementVNode("span", null, [
                        _cache[26] || (_cache[26] = vue.createTextVNode(" 预收已收 ", -1)),
                        vue.createElementVNode("b", _hoisted_14, vue.toDisplayString(editSummary.value ? vue.unref(formatAmount)(editSummary.value.advanceReceived) : "-"), 1)
                      ]),
                      vue.createElementVNode("span", null, [
                        _cache[27] || (_cache[27] = vue.createTextVNode(" 应收 ", -1)),
                        vue.createElementVNode("b", _hoisted_15, vue.toDisplayString(editSummary.value ? vue.unref(formatAmount)(editSummary.value.receivable) : "-"), 1)
                      ]),
                      vue.createElementVNode("span", null, [
                        _cache[28] || (_cache[28] = vue.createTextVNode(" 待收尾款 ", -1)),
                        vue.createElementVNode("b", {
                          class: vue.normalizeClass(["amt", editRest.value > 0 ? "amt--rest" : ""])
                        }, vue.toDisplayString(editSummary.value ? vue.unref(formatAmount)(editRest.value) : "-"), 3)
                      ])
                    ])
                  ]),
                  _: 1
                })) : vue.createCommentVNode("", true),
                !form.id ? (vue.openBlock(), vue.createBlock(_component_el_form_item, {
                  key: 1,
                  label: "合同原件"
                }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_upload, {
                      "show-file-list": false,
                      "auto-upload": false,
                      accept: ".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.zip",
                      "on-change": onFilePicked
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_button, {
                          type: "warning",
                          plain: ""
                        }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_icon, null, {
                              default: vue.withCtx(() => [
                                vue.createVNode(vue.unref(iconsVue.Upload))
                              ]),
                              _: 1
                            }),
                            vue.createTextVNode(vue.toDisplayString(formFile.value ? formFile.value.name : "选择文件（PDF / Word / 图片 / ZIP，≤20MB）"), 1)
                          ]),
                          _: 1
                        })
                      ]),
                      _: 1
                    })
                  ]),
                  _: 1
                })) : (vue.openBlock(), vue.createBlock(_component_el_form_item, {
                  key: 2,
                  label: "原件"
                }, {
                  default: vue.withCtx(() => [
                    editRow.value?.hasFile ? (vue.openBlock(), vue.createElementBlock("span", _hoisted_16, vue.toDisplayString(editRow.value.fileName), 1)) : (vue.openBlock(), vue.createElementBlock("span", _hoisted_17, "未上传")),
                    editRow.value?.hasFile ? (vue.openBlock(), vue.createBlock(_component_el_button, {
                      key: 2,
                      size: "small",
                      link: "",
                      type: "primary",
                      onClick: _cache[11] || (_cache[11] = ($event) => onPreview(editRow.value))
                    }, {
                      default: vue.withCtx(() => [..._cache[29] || (_cache[29] = [
                        vue.createTextVNode("预览", -1)
                      ])]),
                      _: 1
                    })) : vue.createCommentVNode("", true),
                    vue.createVNode(_component_el_upload, {
                      "show-file-list": false,
                      "auto-upload": false,
                      accept: ".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.zip",
                      "on-change": onReplaceFile
                    }, {
                      default: vue.withCtx(() => [
                        vue.createVNode(_component_el_button, {
                          size: "small",
                          type: "warning",
                          plain: "",
                          loading: replacing.value
                        }, {
                          default: vue.withCtx(() => [
                            vue.createVNode(_component_el_icon, null, {
                              default: vue.withCtx(() => [
                                vue.createVNode(vue.unref(iconsVue.Upload))
                              ]),
                              _: 1
                            }),
                            vue.createTextVNode(vue.toDisplayString(editRow.value?.hasFile ? "替换原件" : "上传原件"), 1)
                          ]),
                          _: 1
                        }, 8, ["loading"])
                      ]),
                      _: 1
                    })
                  ]),
                  _: 1
                })),
                vue.createVNode(_component_el_form_item, { label: "备注" }, {
                  default: vue.withCtx(() => [
                    vue.createVNode(_component_el_input, {
                      modelValue: form.remark,
                      "onUpdate:modelValue": _cache[12] || (_cache[12] = ($event) => form.remark = $event),
                      type: "textarea",
                      rows: 3,
                      placeholder: "分期付款条款等，如：首付50%已收 / 进度30% / 尾款20%"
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
          modelValue: previewVisible.value,
          "onUpdate:modelValue": _cache[17] || (_cache[17] = ($event) => previewVisible.value = $event),
          title: previewTitle.value,
          width: "92%",
          top: "2vh",
          "destroy-on-close": "",
          class: "contract-preview-dialog"
        }, {
          footer: vue.withCtx(() => [
            vue.createVNode(_component_el_button, {
              onClick: _cache[15] || (_cache[15] = ($event) => previewVisible.value = false)
            }, {
              default: vue.withCtx(() => [..._cache[32] || (_cache[32] = [
                vue.createTextVNode("关闭", -1)
              ])]),
              _: 1
            }),
            previewRow.value ? (vue.openBlock(), vue.createBlock(_component_el_button, {
              key: 0,
              type: "primary",
              onClick: _cache[16] || (_cache[16] = ($event) => onDownload(previewRow.value))
            }, {
              default: vue.withCtx(() => [
                vue.createVNode(_component_el_icon, null, {
                  default: vue.withCtx(() => [
                    vue.createVNode(vue.unref(iconsVue.Download))
                  ]),
                  _: 1
                }),
                _cache[33] || (_cache[33] = vue.createTextVNode("下载原件 ", -1))
              ]),
              _: 1
            })) : vue.createCommentVNode("", true)
          ]),
          default: vue.withCtx(() => [
            vue.createElementVNode("div", _hoisted_18, [
              previewLoading.value ? vue.withDirectives((vue.openBlock(), vue.createElementBlock("div", _hoisted_19, null, 512)), [
                [_directive_loading, true]
              ]) : previewUrl.value && !previewIsImage.value ? (vue.openBlock(), vue.createElementBlock("iframe", {
                key: 1,
                src: previewUrl.value,
                class: "preview-frame",
                title: "合同原件预览"
              }, null, 8, _hoisted_20)) : previewUrl.value ? (vue.openBlock(), vue.createElementBlock("img", {
                key: 2,
                src: previewUrl.value,
                class: "preview-img",
                alt: previewTitle.value
              }, null, 8, _hoisted_21)) : vue.createCommentVNode("", true)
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
const ContractsPage = /* @__PURE__ */ _export_sfc(_sfc_main, [["__scopeId", "data-v-af8360a5"]]);

export {
  ContractsPage,
}
