import nodemailer from 'nodemailer'
import { env } from '../config/env'

export type Mail = { to: string[]; subject: string; text: string; attachments?: Array<{ filename: string; content: Buffer; contentType: string }> }
type Sender = (m: Mail) => Promise<void>

let transport: nodemailer.Transporter | null = null
const smtp: Sender = async (m) => {
  transport ??= nodemailer.createTransport(env.SMTP_URL)
  await transport.sendMail({ from: env.MAIL_FROM, to: m.to.join(', '), subject: m.subject, text: m.text, attachments: m.attachments })
}
let sender: Sender | null = null

/** Configured = SMTP_URL set (or a test sender installed). */
export const mailReady = () => Boolean(sender || env.SMTP_URL)
export async function sendMail(m: Mail) {
  if (sender) return sender(m)
  if (!env.SMTP_URL) throw new Error('Email is not set up on the server (SMTP_URL)')
  return smtp(m)
}
/** Tests: capture mail instead of sending. */
export const setMailSender = (s: Sender | null) => { sender = s }
