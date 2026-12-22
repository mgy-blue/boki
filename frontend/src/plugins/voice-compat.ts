import * as Vue from 'vue'
import type { PluginClientDefinition, PluginManifest } from './types'

const cards = new WeakSet<Vue.Component>()

export function registerVoiceCompatibility(manifest: PluginManifest, definition: PluginClientDefinition): void {
  if (manifest.id !== 'voice' || manifest.version !== '2.0.1' || manifest.trust !== 'official') return
  const card = definition.components?.AiActionCard
  if (card) cards.add(card)
}

function watchPluginState(source: object, callback: Vue.WatchCallback, options?: Vue.WatchOptions) {
  const owner = Vue.getCurrentInstance()
  if (!owner || owner.isMounted || !cards.has(owner.type) || !options?.immediate) {
    return Vue.watch(source, callback, options)
  }

  // voice 2.0.1 的预演卡片在 setup 尚未初始化 lastPatch 时就执行了首次回调。
  // 等卡片初始化完成再应用首个预演结果，后续的字段监听维持原有时机。
  let initial = true
  return Vue.watch(source, (value, previous, onCleanup) => {
    if (initial) {
      initial = false
      Vue.onBeforeMount(() => callback(value, previous, onCleanup), owner)
      return
    }
    return callback(value, previous, onCleanup)
  }, options)
}

export const pluginVue = { ...Vue, watch: watchPluginState as typeof Vue.watch }
