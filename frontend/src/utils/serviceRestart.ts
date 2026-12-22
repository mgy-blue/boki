/** 轮询期间服务会短暂离线，直接请求公开探活接口，避免触发全局错误提示。 */
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const RESTART_TIMEOUT = 120_000

export interface HealthInfo {
  pid: number
  startedAt: string
}

export async function probeHealth(): Promise<HealthInfo | null> {
  try {
    const res = await fetch(`${API_BASE}/health?_=${Date.now()}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    })
    if (!res.ok) return null
    const { data } = await res.json()
    return data?.status === 'ok' && typeof data.pid === 'number' ? data : null
  } catch {
    return null
  }
}

/** 旧进程在退出前仍可响应。只有重启前探活失败时，才以先离线再上线为准。 */
export async function waitForRestart(before: HealthInfo | null, signal?: AbortSignal): Promise<boolean> {
  const deadline = Date.now() + RESTART_TIMEOUT
  let downSeen = false
  while (Date.now() < deadline && !signal?.aborted) {
    await new Promise(resolve => setTimeout(resolve, 1000))
    if (signal?.aborted) return false
    const health = await probeHealth()
    if (!health) downSeen = true
    else if (before ? health.pid !== before.pid || health.startedAt !== before.startedAt : downSeen) {
      return true
    }
  }
  return false
}
