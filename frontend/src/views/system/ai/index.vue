<template>
  <div class="page">
    <div v-loading="!loaded && !failed" class="page-card ai-settings">
      <div class="page-toolbar">
        <strong>AI 模型接入</strong>
        <span class="page-toolbar__spacer" />
        <el-tag v-if="loaded" :type="saved?.ready ? 'success' : 'info'">{{ savedLabel }}</el-tag>
      </div>
      <el-button v-if="failed" @click="load">重新加载</el-button>
      <el-form v-if="loaded" :model="form" label-width="110px" :disabled="!!busy">
        <el-form-item label="启用模型能力">
          <el-switch v-model="form.enabled" />
          <span class="hint">关闭后，语音助手等功能使用规则引擎</span>
        </el-form-item>
        <el-form-item label="厂商">
          <el-select v-model="form.provider" placeholder="选择厂商或自部署方式" @change="changeProvider">
            <el-option v-for="p in saved?.providers" :key="p.id" :value="p.id" :label="p.name" />
          </el-select>
          <div v-if="preset?.remark" class="note">{{ preset.remark }}</div>
        </el-form-item>

        <template v-if="subscription">
          <el-form-item label="ChatGPT 账号">
            <div class="account">
              <div class="status">
                <el-tag :type="status?.loggedIn ? 'success' : 'info'" effect="plain">
                  {{ status?.loggedIn ? '已登录' : '未连接' }}
                </el-tag>
                <span v-if="profile?.email" class="email">{{ profile.email }}</span>
                <span v-if="status?.version" class="version">Codex {{ status.version }}</span>
                <span v-if="progress || !profile?.email" role="status">{{ progress || status?.message }}</span>
              </div>
              <div class="actions">
                <template v-if="status?.local">
                  <el-button v-if="!status.installed && status.canDownload" type="primary"
                    :loading="busy === 'install'" @click="account('install')">下载 Codex 组件</el-button>
                  <el-button v-else-if="status.installed && !status.loggedIn" type="primary"
                    :loading="busy === 'login'" @click="account('login')">使用 ChatGPT 登录</el-button>
                  <el-button v-else-if="status.loggedIn" @click="account('logout')">断开连接</el-button>
                </template>
                <el-button :icon="Refresh" :loading="busy === 'status'" @click="account('status')">刷新状态</el-button>
              </div>
              <div class="note">用自己的 ChatGPT 账号在系统浏览器中授权，无需 API Key。登录仅供本机当前 BOKI 用户使用。</div>
            </div>
          </el-form-item>
          <el-form-item label="模型名称">
            <el-select v-model="selectedModel" :loading="loadingProfile" :disabled="!models.length"
              :placeholder="modelPlaceholder" aria-label="模型名称">
              <el-option v-for="model in models" :key="model.id" :value="model.id" :label="model.name">
                <span>{{ model.name }}</span>
                <el-tag v-if="model.isDefault" class="default-model" size="small" type="info">默认</el-tag>
              </el-option>
            </el-select>
            <div v-if="status?.loggedIn && !loadingProfile" class="note">
              <template v-if="!models.length">未获取到可选模型，请点击「刷新状态」重试。</template>
              <template v-else-if="!selectedModel && form.model && form.model !== 'auto'">
                当前账号的列表中没有已保存的模型 {{ form.model }}，请重新选择。
              </template>
              <template v-else>Codex 返回 {{ models.length }} 个可选模型。</template>
            </div>
          </el-form-item>
          <el-form-item>
            <el-alert type="warning" :closable="false" show-icon
              title="启用后，模型请求会把相关业务内容发送给 OpenAI，并消耗当前账号的 Codex 额度。测试连接只发送固定短句，不保存设置。" />
          </el-form-item>
        </template>

        <template v-else>
          <el-form-item label="接口地址">
            <el-input v-model.trim="form.baseURL" placeholder="OpenAI 兼容 Base URL，例如 https://api.openai.com/v1" />
            <div class="note">系统会自动追加 /chat/completions。</div>
          </el-form-item>
          <el-form-item label="API Key">
            <el-input v-model="form.apiKey" type="password" show-password autocomplete="new-password"
              :placeholder="keyHint" />
          </el-form-item>
          <el-form-item label="模型名称">
            <el-input v-model.trim="form.model" placeholder="填写厂商提供的模型名称" />
          </el-form-item>
          <el-form-item label="生成温度">
            <el-slider v-model="form.temperature" :min="0" :max="1" :step="0.05" show-input />
          </el-form-item>
        </template>

        <el-form-item label="请求超时">
          <el-input-number v-model="form.timeoutMs" :min="3000" :max="60000" :step="1000" />
          <span class="hint">毫秒</span>
        </el-form-item>
        <el-form-item>
          <el-button :icon="Connection" :loading="busy === 'test'" :disabled="subscription && !selectedModel"
            @click="submit(true)">{{ subscription ? '测试连接' : '保存并测试连接' }}</el-button>
          <el-button type="primary" :icon="Check" :loading="busy === 'save'"
            :disabled="subscription && form.enabled && !selectedModel" @click="submit(false)">保存</el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Check, Connection, Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { chatGptApi, systemApi, type SubscriptionProfile, type SubscriptionStatus } from '@/api'

type Config = Awaited<ReturnType<typeof systemApi.aiConfig>>
type AccountAction = 'install' | 'login' | 'logout' | 'status'
const saved = ref<Config>()
const status = ref<SubscriptionStatus>()
const profile = ref<SubscriptionProfile>()
const loadingProfile = ref(false)
let profileRequest = 0
const loaded = computed(() => !!saved.value)
const failed = ref(false)
const busy = ref<AccountAction | 'save' | 'test' | ''>('')
const form = reactive({
  provider: '', enabled: false, baseURL: '', apiKey: '', model: '', temperature: 0.2, timeoutMs: 15000,
})
const preset = computed(() => saved.value?.providers.find(p => p.id === form.provider))
const subscription = computed(() => form.provider === 'chatgpt')
const models = computed(() => profile.value?.models ?? [])
const selectedModel = computed({
  get() {
    const useDefault = !form.model || form.model === 'auto'
    return models.value.find(m => useDefault ? m.isDefault : m.id === form.model)?.id ?? ''
  },
  set(id: string) { form.model = id },
})
const modelPlaceholder = computed(() => {
  if (!status.value?.loggedIn) return '请先登录 ChatGPT'
  if (loadingProfile.value) return '正在加载模型…'
  return models.value.length ? '请选择模型' : '暂无可选模型'
})
const savedLabel = computed(() => {
  const cfg = saved.value
  if (!cfg?.enabled) return '未启用'
  return (cfg.ready ? '已启用 · ' : '未就绪 · ') + (cfg.providers.find(p => p.id === cfg.provider)?.name || cfg.provider)
})
const progress = computed(() => {
  if (busy.value === 'install') return '正在下载并校验官方组件…'
  if (busy.value === 'login') return '请在系统浏览器完成登录，完成后自动更新…'
  if (busy.value === 'test') return '正在测试订阅连接…'
  if (loadingProfile.value) return '正在读取账号和模型…'
  return ''
})
const sameEndpoint = computed(() => form.provider === saved.value?.provider && form.baseURL === saved.value?.baseURL)
const keyHint = computed(() => sameEndpoint.value && saved.value?.apiKeyMasked
  ? '已保存（' + saved.value.apiKeyMasked + '），留空保持不变'
  : preset.value?.keyRequired ? '必填' : '可留空')

async function load() {
  failed.value = false
  try {
    const cfg = await systemApi.aiConfig()
    status.value = cfg.subscription
    saved.value = cfg
    form.enabled = cfg.enabled
    form.provider = cfg.provider
    form.temperature = cfg.temperature
    changeProvider()
  } catch {
    failed.value = true
  }
}

function changeProvider() {
  const original = saved.value?.provider === form.provider ? saved.value : undefined
  form.baseURL = original?.baseURL ?? preset.value?.baseURL ?? ''
  form.model = original?.model ?? preset.value?.model ?? ''
  form.timeoutMs = original?.timeoutMs ?? (subscription.value ? 60000 : 15000)
  form.apiKey = ''
  void loadProfile()
}

async function loadProfile() {
  // 切换厂商、断开连接或刷新时，丢弃上一次账号的迟到响应。
  const request = ++profileRequest
  profile.value = undefined
  loadingProfile.value = subscription.value && !!status.value?.loggedIn
  if (!loadingProfile.value) return
  try {
    const data = await chatGptApi.profile()
    if (request === profileRequest) profile.value = data
  } catch {
    // 接口已提示错误，保留刷新状态入口。
  } finally {
    if (request === profileRequest) loadingProfile.value = false
  }
}

async function account(action: AccountAction) {
  if (busy.value) return
  busy.value = action
  try {
    if (action === 'install') {
      await ElMessageBox.confirm('将从 OpenAI 官方 GitHub 下载约 99 MB 的 Codex 组件，安装后占用约 387 MB。', '下载 Codex 组件',
        { confirmButtonText: '下载', cancelButtonText: '取消' })
    } else if (action === 'logout') {
      await ElMessageBox.confirm('仅断开当前 BOKI 用户的 ChatGPT 登录，其他应用不受影响。', '断开连接',
        { confirmButtonText: '断开', cancelButtonText: '取消' })
    }
    status.value = await chatGptApi[action]()
    if (saved.value?.provider === 'chatgpt') saved.value.ready = saved.value.enabled && status.value.loggedIn
    void loadProfile()
  } catch {
    // 用户取消或接口已提示失败。
  } finally {
    busy.value = ''
  }
}

async function submit(test: boolean) {
  if (busy.value) return
  busy.value = test ? 'test' : 'save'
  try {
    if (subscription.value && test) {
      const result = await chatGptApi.test(selectedModel.value, form.timeoutMs)
      const name = models.value.find(m => m.id === result.model)?.name ?? result.model
      ElMessage.success('ChatGPT 连接成功，' + name + '，耗时 ' + result.latencyMs + ' ms')
      return
    }
    if (subscription.value && form.enabled && !status.value?.loggedIn) {
      ElMessage.warning('请先使用 ChatGPT 登录')
      return
    }
    const key = form.apiKey.trim()
    if (!sameEndpoint.value && saved.value?.apiKeyMasked) {
      await ElMessageBox.confirm('切换厂商或接口将清除已保存的旧 API Key，切回时需要重新填写。', '确认切换',
        { confirmButtonText: '清除并保存', cancelButtonText: '取消', type: 'warning' })
    }
    await systemApi.saveAiConfig({
      ...form, model: subscription.value ? selectedModel.value || form.model : form.model,
      apiKey: subscription.value ? '' : key || (sameEndpoint.value ? undefined : ''),
    })
    await load()
    if (test) {
      const result = await systemApi.testAi()
      ElMessage.success('连接成功，耗时 ' + result.latencyMs + ' ms')
    } else {
      ElMessage.success('模型接入设置已保存')
    }
  } catch {
    // 用户取消或接口已提示失败。
  } finally {
    busy.value = ''
  }
}

onMounted(load)
</script>

<style scoped>
.ai-settings { max-width: 740px; min-height: 180px; }
.page-toolbar { margin-bottom: 24px; }
.hint { margin-left: 12px; }
.hint, .note { color: var(--el-text-color-secondary); font-size: 13px; line-height: 1.6; }
.note { margin-top: 6px; }
.account { width: 100%; padding: 14px; border: 1px solid var(--el-border-color); border-radius: 6px; }
.status, .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; line-height: 1.6; }
.email { overflow-wrap: anywhere; }
.version { color: var(--el-text-color-secondary); font-size: 12px; margin-left: auto; }
.default-model { margin-left: 10px; vertical-align: middle; }
.actions { margin: 12px 0; }
.actions .el-button { margin: 0; }
</style>
