import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import { env } from './config/env'
import { authRouter } from './routes/auth.routes'
import { bridgeRouter } from './routes/bridge.routes'
import { subscriptionRouter } from './routes/subscription.routes'
import { usersRouter } from './routes/users.routes'
import { errorHandler, notFound } from './middleware/errorHandler'

export function createApp() {
  const app = express()
  app.set('trust proxy', 1)
  app.disable('x-powered-by')
  app.use(helmet())
  const origins = env.CORS_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean)
  app.use(cors({ origin: origins.length ? origins : false }))
  app.use(express.json({ limit: '1mb' }))

  app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'guardpatrol-api', time: new Date().toISOString() }))
  app.use('/api/auth', authRouter)
  app.use('/api/bridge', bridgeRouter)
  app.use('/api/subscription', subscriptionRouter)
  app.use('/api/users', usersRouter)

  app.use('/api', notFound)
  app.use(errorHandler)
  return app
}
