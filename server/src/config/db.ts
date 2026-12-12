import mongoose from 'mongoose'
import { env } from './env'
import { logger } from './logger'

mongoose.set('strictQuery', true)

export async function connectDb(uri: string = env.MONGO_URI): Promise<void> {
  await mongoose.connect(uri, { autoIndex: env.NODE_ENV !== 'production' })
  logger.info('MongoDB connected')
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect()
}
