<template>
  <el-dialog
    v-model="visible"
    title="辅助核算插件"
    width="min(460px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    :close-on-press-escape="!restarting"
    :show-close="!restarting"
  >
    <p class="intro">要加载「{{ page }}」的辅助资料，请配置以下插件。</p>
    <ul class="plugins">
      <li v-for="item in items" :key="item.id">
        <el-icon class="plugin-icon" :size="18">
          <component :is="plugins[item.id]?.icon ?? Box" />
        </el-icon>
        <span class="plugin-name">{{ item.name }}</span>
        <span v-if="item.action === '重启服务'" role="status" class="pending">待重启</span>
        <el-button
          v-else
          type="primary"
          :aria-label="item.action + item.name"
          :icon="item.action === '安装' ? Download : SwitchButton"
          :loading="busy === item.id"
          :disabled="!!busy || restarting"
          @click="apply(item)"
        >
          {{ item.action }}
        </el-button>
      </li>
    </ul>
    <template #footer>
      <div class="dialog-footer">
        <span role="status">
          {{ restarting ? '正在等待服务启动…' : needsRestart ? '重启完成后将自动刷新页面' : '安装或启用插件后可重启' }}
        </span>
        <div class="footer-actions">
          <el-button :disabled="restarting" @click="visible = false">关闭</el-button>
          <el-button
            type="primary"
            :icon="RefreshRight"
            :loading="restarting"
            :disabled="!needsRestart || !!busy"
            @click="restart"
          >
            {{ restarting ? '正在重启' : '重启服务' }}
          </el-button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, type Component } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Box, CreditCard, Download, FolderOpened, OfficeBuilding, RefreshRight, SwitchButton, User } from '@element-plus/icons-vue'
import { pluginApi } from '@/api'
import { getPluginRuntimeState } from '@/plugins/runtime'
import { useUserStore } from '@/stores/user'
import { waitForRestart } from '@/utils/serviceRestart'

interface AccountingPluginAction {
  id: string
  name: string
  action: '安装' | '启用' | '重启服务'
}

const plugins: Record<string, { name: string; icon: Component }> = {
  banks: { name: '资金账户', icon: CreditCard },
  departments: { name: '部门', icon: OfficeBuilding },
  projects: { name: '项目', icon: FolderOpened },
  hr: { name: '薪酬报销（员工档案）', icon: User },
  ocr: { name: 'OCR 识别', icon: Box },
  'ai-runtime': { name: 'AI 推理引擎', icon: Box },
}

const props = defineProps<{ page: '手动录入' | '期初余额' }>()
const user = useUserStore()
const visible = ref(false)
const items = ref<AccountingPluginAction[]>([])
const busy = ref('')
const restarting = ref(false)
const needsRestart = computed(() => items.value.some(item => item.action === '重启服务'))
const controller = new AbortController()
onBeforeUnmount(() => controller.abort())

// 只查询插件状态，页面原有的档案请求和错误提示保持独立。
async function refresh() {
  const installed = new Map((await pluginApi.installed()).map(row => [row.manifest.id, row]))
  const running = new Set(getPluginRuntimeState().manifests.map(row => row.id))
  // 两页都调用 basicStore.loadAll()，期初余额还单独请求员工档案。
  const ids = new Set(['banks', 'departments', 'projects'])
  if (props.page === '期初余额') ids.add('hr')
  const actions: AccountingPluginAction[] = []
  for (const id of ids) {
    const row = installed.get(id)
    const name = row?.manifest.name || plugins[id]?.name || id
    if (!row) actions.push({ id, name, action: '安装' })
    else if (!row.enabled) actions.push({ id, name, action: '启用' })
    else if (row.missingDependencies?.length) {
      for (const dep of row.missingDependencies) ids.add(dep)
    } else if (row.restartRequired ?? !running.has(id)) actions.push({ id, name, action: '重启服务' })
  }
  items.value = actions
  if (!actions.length) visible.value = false
}

onMounted(async () => {
  if (!user.hasPermission('system:plugin')) return
  try {
    await refresh()
    visible.value = items.value.length > 0
  } catch {
    // 清单读取失败由 HTTP 拦截器提示，不能把未知状态当作未安装。
  }
})

async function restart() {
  if (busy.value || restarting.value || !needsRestart.value) return
  const confirmed = await ElMessageBox.confirm(
    '重启期间所有用户将短暂断开连接。当前页面会自动刷新，请先保存未提交的内容。',
    '重启服务并加载插件？',
    { type: 'warning', confirmButtonText: '确认重启', cancelButtonText: '取消' },
  ).catch(() => false)
  if (!confirmed || controller.signal.aborted) return

  restarting.value = true
  try {
    const before = await pluginApi.restart()
    const ready = await waitForRestart(before, controller.signal)
    if (controller.signal.aborted) return
    if (ready) window.location.reload()
    else ElMessage.warning('两分钟内未检测到服务重新启动，请检查服务状态后手动刷新页面。')
  } catch {
    // 接口错误已由 HTTP 拦截器提示，保留弹窗供用户重试。
  } finally {
    restarting.value = false
  }
}

async function apply(item: AccountingPluginAction) {
  if (busy.value || restarting.value || item.action === '重启服务') return
  busy.value = item.id
  try {
    if (item.action === '启用') {
      await pluginApi.enable(item.id)
    } else {
      // 仅在点击时访问远程市场，安装沿用服务端的验签、依赖和授权流程。
      const catalog = await pluginApi.remoteCatalog()
      const row = catalog.plugins.find((plugin) => plugin.manifest.id === item.id)
      if (!row) {
        ElMessage.error(`插件市场中没有「${item.name}」`)
        return
      }
      if (row.installed) {
        await refresh()
        return
      }
      let license: string | undefined
      if (row.price && row.price > 0) {
        const answer = await ElMessageBox.prompt(
          `「${row.manifest.name}」是收费插件，请输入授权码。`,
          '安装插件',
          { inputType: 'password', confirmButtonText: '安装', cancelButtonText: '取消' },
        )
        license = answer.value?.trim()
        if (!license) return
      }
      await pluginApi.remoteInstall(item.id, license)
    }
    ElMessage.success(`${item.name}已${item.action}，请保存当前内容后重启服务`)
    await refresh()
  } catch {
    // 取消授权输入时不安装，接口错误由 HTTP 拦截器提示。
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.intro {
  margin: 0 0 12px;
  line-height: 1.6;
}

.plugins {
  margin: 0;
  padding: 0;
  list-style: none;
  max-height: 50vh;
  overflow: auto;
}

.plugins li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-top: 1px solid var(--app-border);
}

.plugin-icon {
  flex: none;
  width: 32px;
  height: 32px;
  color: var(--app-primary);
  background: #eef2ff;
  border-radius: 8px;
}

.plugin-name {
  flex: 1;
  overflow-wrap: anywhere;
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.pending {
  color: var(--el-color-success-dark-2);
}

.dialog-footer {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: 13px;
  color: var(--app-text-secondary);
  text-align: left;
}

.footer-actions {
  margin-left: auto;
  display: flex;
}
</style>
