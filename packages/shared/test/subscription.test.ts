import { describe, expect, it } from 'vitest'
import { computeSubscription, isManagementBlocked } from '../src'

const d = (s: string) => new Date(s)

describe('computeSubscription', () => {
  const trial = { status: 'trial' as const, trialEndsAt: '2027-03-12T00:00:00Z', graceDays: 15 }
  it('trial with days left', () => {
    const v = computeSubscription(trial, d('2027-03-02T00:00:00Z'))
    expect(v.state).toBe('trial'); expect(v.daysLeft).toBe(10)
  })
  it('grace after trial end', () => {
    const v = computeSubscription(trial, d('2027-03-13T00:00:00Z'))
    expect(v.state).toBe('grace'); expect(v.daysLeft).toBe(14)
  })
  it('expired after grace', () => {
    expect(computeSubscription(trial, d('2027-03-28T00:00:01Z')).state).toBe('expired')
  })
  it('active without end never expires', () => {
    expect(computeSubscription({ status: 'active' }, d('2030-01-01')).state).toBe('active')
  })
  it('active period goes to grace then expired', () => {
    const a = { status: 'active' as const, periodEndsAt: '2027-01-31T00:00:00Z' }
    expect(computeSubscription(a, d('2027-02-05')).state).toBe('grace')
    expect(computeSubscription(a, d('2027-02-20')).state).toBe('expired')
  })
  it('suspended overrides dates', () => {
    expect(computeSubscription({ status: 'suspended', trialEndsAt: '2099-01-01' }).state).toBe('suspended')
  })
  it('only expired and suspended block management', () => {
    expect(isManagementBlocked('grace')).toBe(false)
    expect(isManagementBlocked('expired')).toBe(true)
    expect(isManagementBlocked('suspended')).toBe(true)
  })
})
