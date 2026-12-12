import { inject } from 'vitest'

// Test-only values (not secrets). Must be set before src/config/env is imported.
process.env.NODE_ENV = 'test'
process.env.MONGO_URI = inject('mongoUri')
process.env.JWT_SECRET = 'test-jwt-secret-0123456789-abcdefghijklmnop'
process.env.BRIDGE_SECRET = 'test-bridge-secret-0123456789abcdef'
process.env.FACE_KEY = Buffer.alloc(32, 7).toString('base64')
process.env.BILLING_BASE = 'https://billing.example.test'
process.env.APP_LOGIN_URL = 'https://guardpatrol.example.test/app'
process.env.USAGE_REPORT_HOURS = '0'
