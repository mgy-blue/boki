import { BadRequestException, ConflictException, type Logger } from '@nestjs/common'
import { readPendingRestore } from '../../vault/pending-restore'
import { isRestartScheduled, processStartedAt, scheduleSelfRestart } from '../../vault/self-restart'

/** 用户菜单和插件入口共用。数据库恢复由恢复流程自行安排重启。 */
export function requestServiceRestart(logger: Logger): { pid: number; startedAt: string } {
  if (isRestartScheduled() || readPendingRestore()) {
    throw new ConflictException('已有重启或数据库恢复任务，请等待完成后刷新页面')
  }
  if (process.argv[1]?.endsWith('.ts')) {
    throw new BadRequestException('当前启动方式不支持自动重启，请手动重启服务')
  }
  scheduleSelfRestart({ log: message => logger.log(message) })
  return { pid: process.pid, startedAt: processStartedAt() }
}
