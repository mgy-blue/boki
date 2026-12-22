<template>
  <div class="page">
    <div class="page-card">
      <h1 class="page-title">纳税申报记录</h1>
      <div class="page-toolbar">
        <el-input
          v-model="keyword"
          aria-label="按税种或回执编号搜索"
          placeholder="税种或回执编号"
          clearable
          class="search-input"
          @keyup.enter="search"
          @clear="search"
        />
        <el-button @click="search">查询</el-button>
        <div class="page-toolbar__spacer" />
        <el-button v-if="user.hasPermission('tax-filing:create')" type="primary" @click="openForm">
          补录申报
        </el-button>
      </div>

      <el-table v-loading="loading" :data="records" row-key="id" empty-text="暂无纳税申报记录">
        <el-table-column label="税种" prop="taxType" min-width="170" />
        <el-table-column label="税款属期" min-width="218">
          <template #default="{ row }">{{ row.periodStart }} 至 {{ row.periodEnd }}</template>
        </el-table-column>
        <el-table-column label="申报日期" prop="filedOn" min-width="110">
          <template #default="{ row }">{{ row.filedOn || '—' }}</template>
        </el-table-column>
        <el-table-column label="申报状态" width="110">
          <template #default="{ row }">
            <el-tag :type="row.filingKind === 'zero' ? 'success' : 'info'" effect="plain">
              {{ row.filingKind === 'zero' ? '零申报' : '已申报' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="应补退税额" header-align="right" align="right" min-width="120">
          <template #default="{ row }">{{ formatAmount(row.taxAmount) }}</template>
        </el-table-column>
        <el-table-column label="回执编号" prop="receiptNo" min-width="150" show-overflow-tooltip>
          <template #default="{ row }">{{ row.receiptNo || '—' }}</template>
        </el-table-column>
        <el-table-column label="申报附件" width="104">
          <template #default="{ row }">
            <el-button v-if="row.receiptName" link type="primary" @click="downloadReceipt(row)">下载附件</el-button>
            <span v-else>—</span>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-if="total > PAGE_SIZE"
        class="filing-pagination"
        :current-page="page"
        :page-size="PAGE_SIZE"
        :total="total"
        layout="total, prev, pager, next"
        @current-change="load"
      />
    </div>

    <el-dialog v-model="dialogOpen" title="补录已完成的纳税申报" width="min(560px, 94vw)" destroy-on-close
      :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="save">
        <el-form-item label="记账公司"><span>{{ targetCompany.name }}</span></el-form-item>
        <el-form-item label="税种" prop="taxType">
          <el-input v-model="form.taxType" maxlength="100" placeholder="按回执填写税种名称" />
        </el-form-item>
        <el-form-item label="税款属期" prop="period">
          <el-date-picker v-model="form.period" type="daterange" value-format="YYYY-MM-DD"
            range-separator="至" start-placeholder="属期起始日" end-placeholder="属期截止日" style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="申报日期">
          <el-date-picker v-model="form.filedOn" type="date" value-format="YYYY-MM-DD" placeholder="回执未注明时可留空" />
        </el-form-item>
        <el-form-item label="申报类型">
          <el-radio-group v-model="form.filingKind">
            <el-radio value="filed">普通申报</el-radio>
            <el-radio value="zero">零申报</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.filingKind === 'filed'" label="应补退税额（元）" prop="taxAmount">
          <el-input-number v-model="form.taxAmount" :min="-9999999999.99" :max="9999999999.99" :precision="2"
            :controls="false" placeholder="应退填写负数"
          />
        </el-form-item>
        <el-form-item label="回执编号">
          <el-input v-model="form.receiptNo" maxlength="100" placeholder="回执未注明时可留空" />
        </el-form-item>
        <el-form-item label="申报表或回执">
          <input type="file" aria-label="申报表或回执" accept=".pdf,.png,.jpg,.jpeg" @change="selectReceipt" />
          <div class="file-hint">PDF、PNG 或 JPEG，最大 10 MB</div>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="saving" @click="dialogOpen = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存记录</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { download, get, post } from '@/api/http'
import { useUserStore } from '@/stores/user'

interface FilingRow {
  id: string
  taxType: string
  periodStart: string
  periodEnd: string
  filedOn: string | null
  filingKind: 'filed' | 'zero'
  taxAmount: number
  receiptNo: string | null
  receiptName: string | null
}

const ENDPOINT = '/tax-filings'
const PAGE_SIZE = 20
const user = useUserStore()
const records = ref<FilingRow[]>([])
const page = ref(1)
const total = ref(0)
const keyword = ref('')
const activeKeyword = ref('')
const loading = ref(false)
const saving = ref(false)
const dialogOpen = ref(false)
const formRef = ref<FormInstance>()
const receipt = ref<File>()
const targetCompany = reactive({ id: '', name: '' })
const form = reactive({
  taxType: '', period: null as [string, string] | null, filedOn: '', receiptNo: '',
  filingKind: 'filed' as FilingRow['filingKind'], taxAmount: undefined as number | undefined,
})
const rules: FormRules = {
  taxType: [{ required: true, whitespace: true, message: '请填写税种', trigger: 'blur' }],
  period: [{ required: true, type: 'array', len: 2, message: '请选择税款所属起止日期', trigger: 'change' }],
  taxAmount: [{ required: true, type: 'number', message: '请填写税务局显示的应补退税额', trigger: 'change' }],
}
const amountFormat = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function formatAmount(amount: number) {
  return amountFormat.format(amount)
}

let requestId = 0
async function load(nextPage = 1) {
  const id = ++requestId
  loading.value = true
  try {
    const data = await get<{ list: FilingRow[]; total: number }>(ENDPOINT, {
      page: nextPage, pageSize: PAGE_SIZE, keyword: activeKeyword.value || undefined,
    })
    if (id === requestId) {
      records.value = data.list
      total.value = data.total
      page.value = nextPage
    }
  } catch {
    // 请求错误由统一拦截器提示。
  } finally {
    if (id === requestId) loading.value = false
  }
}

function search() {
  activeKeyword.value = keyword.value.trim()
  void load()
}

function openForm() {
  targetCompany.id = user.companyId
  targetCompany.name = user.companyName
  Object.assign(form, { taxType: '', period: null, filedOn: '', receiptNo: '', filingKind: 'filed', taxAmount: undefined })
  receipt.value = undefined
  dialogOpen.value = true
}

function selectReceipt(event: Event) {
  const control = event.currentTarget as HTMLInputElement
  receipt.value = control.files?.[0]
  if (receipt.value && receipt.value.size > 10 * 1024 * 1024) {
    ElMessage.warning('回执文件不能超过 10 MB')
    receipt.value = undefined
    control.value = ''
  }
}

async function save() {
  if (saving.value || !formRef.value) return
  saving.value = true
  try {
    if (!(await formRef.value.validate()) || !form.period) return
    const data = new FormData()
    data.append('companyId', targetCompany.id)
    data.append('taxType', form.taxType.trim())
    data.append('periodStart', form.period[0])
    data.append('periodEnd', form.period[1])
    data.append('filingKind', form.filingKind)
    data.append('taxAmount', String(form.filingKind === 'zero' ? 0 : form.taxAmount))
    if (form.filedOn) data.append('filedOn', form.filedOn)
    if (form.receiptNo.trim()) data.append('receiptNo', form.receiptNo.trim())
    if (receipt.value) data.append('receipt', receipt.value)
    await post(ENDPOINT, data)
    dialogOpen.value = false
    ElMessage.success('申报记录已保存')
    keyword.value = ''
    search()
  } catch {
    // 保留表单以便纠正错误后重新提交。
  } finally {
    saving.value = false
  }
}

function downloadReceipt(row: FilingRow) {
  if (row.receiptName) void download(`${ENDPOINT}/${row.id}/receipt`, undefined, row.receiptName).catch(() => undefined)
}

onMounted(() => void load())
</script>

<style scoped>
.search-input { width: min(240px, 100%); }
.filing-pagination { justify-content: flex-end; margin-top: 16px; }
.file-hint { color: var(--el-text-color-secondary); font-size: 12px; width: 100%; }
</style>
