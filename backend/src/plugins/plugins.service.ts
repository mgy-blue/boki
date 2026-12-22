import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { InjectDataSource } from '@nestjs/typeorm'
import { DataSource, getMetadataArgsStorage } from 'typeorm'
import * as fs from 'node:fs'
import * as path from 'node:path'
import { pluginsRootDir } from './plugin.paths'
import {
  readState,
  removeEntry,
  setEntry,
} from './plugin.state'
import { readInstalledManifest, resolveEnabledIds } from './plugin.loader'
import { readPendingRestore } from '../vault/pending-restore'
import { isRestartScheduled, processStartedAt, scheduleSelfRestart } from '../vault/self-restart'
import type {
  InstalledPluginInfo,
  PluginManifest,
} from './plugin.types'

const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9-]*$/

/**
 * 已安装插件的运行时管理（启停 / 卸载 / 清单）。
 *
 * 安装只走远程插件市场（RemoteMarketService）——内核与客户端都不再携带
 * 任何本地插件目录，所以这里没有「市场目录」概念，也没有从本地目录复制安装的路径。
 */
@Injectable()
export class PluginsService {
  private readonly logger = new Logger(PluginsService.name)
  // 清单随安装和启用即时变化，页面刷新后仍要能区分正在运行的版本和待加载的版本。
  private readonly startupVersions = new Map(this.enabledManifests().map(m => [m.id, m.version]))

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  // ==================== 查询 ====================

  private snapshot() {
    const state = readState()
    const manifests = new Map<string, PluginManifest>()
    for (const id of Object.keys(state.plugins)) {
      if (state.plugins[id].pendingRemoval) continue
      const manifest = readInstalledManifest(id)
      if (manifest) manifests.set(id, manifest)
    }
    return { state, manifests, ready: resolveEnabledIds(state, manifests) }
  }

  installed(): InstalledPluginInfo[] {
    const { state, manifests, ready } = this.snapshot()
    const result: InstalledPluginInfo[] = []
    for (const [id, manifest] of manifests) {
      const entry = state.plugins[id]
      result.push({
        manifest,
        enabled: entry.enabled,
        restartRequired: ready.has(id) && this.startupVersions.get(id) !== manifest.version,
        installedAt: entry.installedAt,
        dir: path.join(pluginsRootDir(), id),
        /** 是否有更新由前端拿远程市场索引比对（catalogVersion 已随本地目录一并移除） */
        hasUpdate: false,
        missingDependencies: Object.keys(manifest.dependencies ?? {}).filter(
          (dep) => !ready.has(dep),
        ),
      })
    }
    return result
  }

  /**
   * 前端运行时使用：返回已启用、且硬依赖都满足的 manifest。
   *
   * 依赖缺失的插件只从清单中剔除（前端菜单/路由/插槽随之消失），
   * 不改动它的 enabled 状态；依赖恢复后自动回来。
   */
  enabledManifests(): PluginManifest[] {
    const { manifests, ready } = this.snapshot()
    return [...manifests.values()].filter(manifest => ready.has(manifest.id))
  }

  detail(id: string): { manifest: PluginManifest; installed: boolean; enabled: boolean } {
    this.assertId(id)
    const manifest = readInstalledManifest(id)
    if (!manifest) throw new NotFoundException(`插件 ${id} 未安装`)
    const entry = readState().plugins[id]
    return { manifest, installed: !!entry, enabled: !!entry?.enabled }
  }

  // ==================== 启停 / 卸载 ====================

  restart(): { pid: number; startedAt: string } {
    if (isRestartScheduled() || readPendingRestore()) {
      throw new ConflictException('已有重启或数据库恢复任务，请等待完成后刷新页面')
    }
    if (!this.installed().some(row => row.restartRequired) &&
        !Object.values(readState().plugins).some(entry => entry.pendingRemoval)) {
      throw new BadRequestException('当前没有待加载的插件，请刷新页面')
    }
    if (process.argv[1]?.endsWith('.ts')) {
      throw new BadRequestException('当前启动方式不支持自动重启，请手动重启服务')
    }
    scheduleSelfRestart({ log: message => this.logger.log(message) })
    return { pid: process.pid, startedAt: processStartedAt() }
  }

  /**
   * 启用插件。
   *
   * 不因依赖缺失而拦截：缺硬依赖时插件会被 `enabledManifests()` 隐藏，
   * 装好/启用依赖后自动出现在菜单里。
   */
  enable(id: string): { id: string; enabled: true; restartRequired: true; missing: string[] } {
    this.assertInstalled(id)
    const { state, manifests, ready } = this.snapshot()
    const manifest = manifests.get(id)
    if (!manifest) throw new BadRequestException(`插件 ${id} 文件不完整，请从插件市场重新安装`)
    const missing = Object.keys(manifest.dependencies ?? {}).filter(
      (dep) => !ready.has(dep),
    )
    setEntry(id, { ...state.plugins[id], enabled: true, version: manifest.version })
    return { id, enabled: true, restartRequired: true, missing }
  }

  /**
   * 停用插件。
   *
   * 只停用它自己，不拦截、不牵连依赖它的插件：
   * - 依赖它的插件若真需要它的代码，会被 `enabledManifests()` 自动隐藏
   * - 只是共享数据的插件（如报表读票据表）继续正常工作
   */
  disable(id: string): { id: string; enabled: false; restartRequired: true } {
    this.assertInstalled(id)
    const state = readState()
    setEntry(id, { ...state.plugins[id], enabled: false })
    return { id, enabled: false, restartRequired: true }
  }

  async uninstall(
    id: string,
    keepData: boolean,
  ): Promise<{ id: string; keepData: boolean; restartRequired: true }> {
    this.assertInstalled(id)

    if (!keepData) {
      await this.dropPluginTables(id)
    }

    const dir = path.join(pluginsRootDir(), id)
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'ENOTEMPTY'].includes(code ?? '')) throw error
      // 原生 DLL 在进程退出前不能删除。此时数据操作已结束，启动时只清理代码。
      setEntry(id, { ...readState().plugins[id], enabled: false, pendingRemoval: true })
      this.logger.warn(`插件 ${id} 文件被占用，重启时完成卸载`)
      return { id, keepData, restartRequired: true }
    }
    removeEntry(id)
    this.logger.log(`已卸载插件 ${id}（${keepData ? '保留数据' : '删除数据'}）`)
    return { id, keepData, restartRequired: true }
  }

  // ==================== 内部 ====================

  private assertId(id: string): void {
    if (!PLUGIN_ID_RE.test(id)) throw new BadRequestException('非法插件 ID')
  }

  private assertInstalled(id: string): void {
    this.assertId(id)
    if (!readState().plugins[id]) throw new NotFoundException(`插件 ${id} 未安装`)
  }

  /** 卸载且删除数据：按实体元数据找到表名并 DROP */
  private async dropPluginTables(id: string): Promise<void> {
    const dir = path.join(pluginsRootDir(), id)
    const manifest = readInstalledManifest(id)
    const tables = new Set<string>(manifest?.tables ?? [])
    try {
      const relative = manifest?.contributes?.server || 'server/index.js'
      const entryPath = path.join(dir, relative)
      // 只读取本进程已加载的实体，避免卸载时重新载入并锁住原生 DLL。
      const entry = require.cache[entryPath]?.exports
      if (entry) {
        const storage = getMetadataArgsStorage()
        for (const entity of (entry.default ?? entry).entities ?? []) {
          const table = storage.tables.find((t) => t.target === entity)
          if (table?.name) tables.add(table.name)
        }
      }
    } catch (err) {
      this.logger.warn(`读取插件 ${id} 实体失败，按 manifest.tables 清理：${(err as Error).message}`)
    }

    for (const table of tables) {
      if (!/^[A-Za-z0-9_]+$/.test(table)) continue
      try {
        await this.dataSource.query(`DROP TABLE IF EXISTS "${table}"`)
        this.logger.log(`已删除插件表 ${table}`)
      } catch (err) {
        this.logger.warn(`删除插件表 ${table} 失败：${(err as Error).message}`)
      }
    }
  }
}
