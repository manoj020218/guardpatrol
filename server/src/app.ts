import { dashboardRouter } from './routes/dashboard.routes'
import { reportsRouter, schedulesRouter } from './routes/reports.routes'
import { reviewsRouter } from './routes/review.routes'
import { dutyWatchRouter } from './routes/dutyWatch.routes'
import { setupRouter } from './routes/setup.routes'
import { handoversRouter, sosRouter } from './routes/sos.routes'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { env } from './config/env'
import { authRouter } from './routes/auth.routes'
import { bridgeRouter } from './routes/bridge.routes'
import { subscriptionRouter } from './routes/subscription.routes'
import { usersRouter } from './routes/users.routes'
import { sitesRouter } from './routes/sites.routes'
import { tenantRouter, brandRouter } from './routes/tenant.routes'
import { mobileRouter } from './routes/mobile.routes'
import { attendanceRouter } from './routes/attendance.routes'
import { correctionsRouter } from './routes/corrections.routes'
import { holidaysRouter, shiftsRouter } from './routes/shifts.routes'
import { alertsRouter, checkpointsRouter, roundsRouter, routesRouter } from './routes/patrol.routes'
import { incidentsRouter } from './routes/incidents.routes'
import { errorHandler, notFound } from './middleware/errorHandler'

export function createApp() {
  const app = express()
  app.set('trust proxy', 1)
  app.disable('x-powered-by')
  app.use(helmet())
  const origins = env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  app.use(cors({ origin: origins.length ? origins : false }))
  // Guard import uploads an Excel file as base64: bigger body for that one path only.
  app.use('/api/users/import', express.json({ limit: '6mb' }))
  // Incident photo / voice note (base64, ≤ 900 kB each).
  app.use('/api/mobile/incidents', express.json({ limit: '2mb' }))
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'guardpatrol-api', time: new Date().toISOString() }))
  app.use('/api/auth', authRouter)
  app.use('/api/bridge', bridgeRouter)
  app.use('/api/subscription', subscriptionRouter)
  app.use('/api/users', usersRouter)
  app.use('/api/sites', sitesRouter)
  app.use('/api/tenant', tenantRouter)
  app.use('/api/shifts', shiftsRouter)
  app.use('/api/holidays', holidaysRouter)
  app.use('/api/checkpoints', checkpointsRouter)
  app.use('/api/routes', routesRouter)
  app.use('/api/rounds', roundsRouter)
  app.use('/api/alerts', alertsRouter)
  app.use('/api/incidents', incidentsRouter)
  app.use('/api/sos', sosRouter)
  app.use('/api/duty-watch', dutyWatchRouter)
  app.use('/api/reviews', reviewsRouter)
  app.use('/api/reports', reportsRouter)
  app.use('/api/brand', brandRouter)
  app.use('/api/dashboard', dashboardRouter)
  app.use('/api/setup', setupRouter)
  app.use('/api/report-schedules', schedulesRouter)
  app.use('/api/handovers', handoversRouter)
  // Duty paths: never behind the subscription gate.
  app.use('/api/mobile', mobileRouter)
  app.use('/api/attendance', attendanceRouter)
  app.use('/api/corrections', correctionsRouter)

  app.use('/api', notFound)
  app.use(errorHandler)
  return app
}
