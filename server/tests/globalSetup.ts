import { MongoMemoryServer } from 'mongodb-memory-server'
import type { GlobalSetupContext } from 'vitest/node'

let mongo: MongoMemoryServer | undefined

export async function setup({ provide }: GlobalSetupContext): Promise<void> {
  mongo = await MongoMemoryServer.create({ binary: { version: process.env.MONGOMS_VERSION ?? '7.0.24' }, instance: { launchTimeout: 90_000 } })
  provide('mongoUri', mongo.getUri())
}

export async function teardown(): Promise<void> {
  await mongo?.stop()
}

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string
  }
}
