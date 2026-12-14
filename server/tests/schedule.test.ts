import { afterEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { instantOf } from '@jgp/shared'
import { duePeriod, scheduleTick } from '../src/reports/schedule'
import { setMailSender, type Mail } from '../src/services/mail.service'
import { app, newAgency, useDb } from './helpers'

useDb()
afterEach(() => setMailSender(null))

// 2026-12-14 is a Monday
const MON_9 = instantOf('2026-12-14', '09:00', 'Asia/Kolkata')

describe('scheduled report email (F3)', () => {
  it('weekly period = the 7 days before the send day; monthly = last month; not before the hour', () => {
    expect(duePeriod({ frequency: 'weekly', weekday: 1, hour: 8 }, MON_9)).toEqual({ from: '2026-12-07', to: '2026-12-13', key: '2026-12-14' })
    expect(duePeriod({ frequency: 'weekly', weekday: 1, hour: 10 }, MON_9)).toBeNull()
    expect(duePeriod({ frequency: 'weekly', weekday: 1, hour: 8, lastPeriod: '2026-12-14' }, MON_9)).toBeNull()
    expect(duePeriod({ frequency: 'monthly', weekday: 1, hour: 8 }, MON_9)).toEqual({ from: '2026-11-01', to: '2026-11-30', key: '2026-11' })
  })
  it('Monday 09:00 → one email with the PDF attached, once; send-now works; no SMTP → reason shown', async () => {
    const a = await newAgency()
    const site = (await request(app).post('/api/sites').set(a.auth).send({ name: 'Kota Textiles Unit 2', lat: 26.9, lng: 75.8, radiusM: 150 })).body.site
    const sent: Mail[] = []
    setMailSender(async (m) => { sent.push(m) })
    expect((await request(app).post('/api/report-schedules').set(a.auth).send({ reportKey: 'daily_attendance', recipients: ['ops@client.test'], frequency: 'weekly' })).status).toBe(400)
    const s = (await request(app).post('/api/report-schedules').set(a.auth).send({ reportKey: 'site_patrol', siteId: site.id, recipients: ['Ops@Client.test', 'gm@client.test'], frequency: 'weekly', weekday: 1, hour: 8 })).body.schedule
    expect(s).toMatchObject({ reportKey: 'site_patrol', recipients: ['ops@client.test', 'gm@client.test'], active: true })
    expect(await scheduleTick(MON_9)).toBe(1)
    expect(await scheduleTick(new Date(MON_9.getTime() + 3_600_000))).toBe(0) // once per week
    expect(sent).toHaveLength(1)
    expect(sent[0]!.to).toEqual(['ops@client.test', 'gm@client.test'])
    expect(sent[0]!.subject).toContain('Site-wise patrol · Kota Textiles Unit 2')
    expect(sent[0]!.attachments![0]!.contentType).toBe('application/pdf')
    expect(sent[0]!.attachments![0]!.content.subarray(0, 5).toString()).toBe('%PDF-')
    expect((await request(app).post(`/api/report-schedules/${s.id}/send`).set(a.auth)).status).toBe(200)
    expect(sent).toHaveLength(2)
    setMailSender(null) // no SMTP_URL in tests
    expect((await request(app).post(`/api/report-schedules/${s.id}/send`).set(a.auth)).body.code).toBe('MAIL_FAILED')
    const list = (await request(app).get('/api/report-schedules').set(a.auth)).body
    expect(list.mailReady).toBe(false)
    expect(list.schedules[0].lastError).toContain('not set up')
    expect((await request(app).delete(`/api/report-schedules/${s.id}`).set(a.auth)).status).toBe(200)
  })
})
