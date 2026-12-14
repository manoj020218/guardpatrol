import { createApp } from './app'
import { connectDb, disconnectDb } from './config/db'
import { env } from './config/env'
import { logger } from './config/logger'
import { startUsageReporter } from './services/usageReporter'
import { startPatrolJob } from './services/patrol.service'
import { startSosJob } from './services/sos.service'
import { startPhoneJob } from './services/dutyWatch.service'
import { startScheduleJob } from './reports/schedule'

async function main(): Promise<void> {
  await connectDb()
  const server = createApp().listen(env.PORT, env.HOST, () => logger.info({ host: env.HOST, port: env.PORT }, 'Guard Patrol API listening'))
  const stopReporter = startUsageReporter()
  const stopPatrol = startPatrolJob()
  const stopSos = startSosJob()
  const stopPhones = startPhoneJob()
  const stopSchedules = startScheduleJob()
  const shutdown = (sig: string) => {
    logger.info({ sig }, 'shutting down')
    stopReporter()
    stopPatrol()
    stopSos()
    stopPhones()
    stopSchedules()
    server.close(() => void disconnectDb().finally(() => process.exit(0)))
    setTimeout(() => process.exit(1), 10_000).unref()
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

main().catch((err) => {
  logger.fatal({ err }, 'startup failed')
  process.exit(1)
})
