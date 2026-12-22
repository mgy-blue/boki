import { onBeforeUnmount, ref } from 'vue'
import { ElLoading, ElMessage, ElMessageBox } from 'element-plus'
import { pluginApi, systemApi } from '@/api'
import { waitForRestart } from '@/utils/serviceRestart'

export function useServiceRestart(source: 'system' | 'plugins') {
  const restarting = ref(false)
  const controller = new AbortController()
  onBeforeUnmount(() => controller.abort())

  async function restart() {
    if (restarting.value) return
    const confirmed = await ElMessageBox.confirm(
      '重启期间所有用户将短暂断开连接。当前页面会自动刷新，请先保存未提交的内容。',
      source === 'system' ? '重启服务？' : '重启服务并加载插件？',
      { type: 'warning', confirmButtonText: '确认重启', cancelButtonText: '取消' },
    ).catch(() => false)
    if (!confirmed || controller.signal.aborted || restarting.value) return

    restarting.value = true
    let loading: ReturnType<typeof ElLoading.service> | undefined
    try {
      if (source === 'system') {
        loading = ElLoading.service({ lock: true, text: '正在重启服务，完成后将自动刷新页面…' })
      }
      const before = await (source === 'system' ? systemApi.restart() : pluginApi.restart())
      const ready = await waitForRestart(before, controller.signal)
      if (controller.signal.aborted) return
      if (ready) window.location.reload()
      else ElMessage.warning('两分钟内未检测到服务重新启动，请检查服务状态后手动刷新页面。')
    } catch {
      // 请求失败时由 HTTP 拦截器显示服务端错误。
    } finally {
      loading?.close()
      restarting.value = false
    }
  }

  return { restart, restarting }
}
