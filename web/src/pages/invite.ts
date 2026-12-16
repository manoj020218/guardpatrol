/** WhatsApp messages the admin sends a guard from the Guards page (wa.me link, admin presses Send in WhatsApp). */
export const PLAY_URL = 'https://play.google.com/store/apps/details?id=in.iotsoft.guardpatrol'

/** 10-digit Indian mobile → wa.me link with the message filled in. */
export const waLink = (phone: string | null | undefined, text: string): string => {
  const d = (phone ?? '').replace(/\D/g, '')
  const to = d.length === 10 ? `91${d}` : d
  return `https://wa.me/${to}?text=${encodeURIComponent(text)}`
}

export function guardInviteText(o: { agency: string; name: string; phone: string | null; pin?: string; siteName?: string | null }): string {
  const pinHi = o.pin ? `PIN: ${o.pin}` : 'PIN: अपने सुपरवाइज़र से पूछें'
  const pinEn = o.pin ? `PIN ${o.pin}` : 'PIN: ask your supervisor'
  return [
    `नमस्ते ${o.name} जी 🙏`,
    `${o.agency} ने आपको Guard Patrol ऐप में जोड़ा है${o.siteName ? ` (साइट: ${o.siteName})` : ''}।`,
    '',
    `1️⃣ ऐप इंस्टॉल करें: ${PLAY_URL}`,
    '   (ऐप पहले से है तो सीधे खोलें)',
    `2️⃣ लॉगिन — मोबाइल: ${o.phone ?? ''}   ${pinHi}`,
    '3️⃣ पहली बार: अपना चेहरा (face) रजिस्टर करें। मंज़ूरी के बाद ड्यूटी शुरू कर सकते हैं।',
    '',
    `Hello ${o.name}, ${o.agency} has added you to Guard Patrol. Install: ${PLAY_URL} · Login: mobile ${o.phone ?? ''}, ${pinEn}. First time: register your face.`,
    '',
    'PIN किसी को न बताएं। / Do not share your PIN.',
  ].join('\n')
}

export function postingChangeText(o: { agency: string; name: string; siteName?: string | null; shiftName?: string | null }): string {
  const hi = [o.siteName ? `नई साइट: *${o.siteName}*` : null, o.shiftName ? `नई शिफ्ट: *${o.shiftName}*` : null].filter(Boolean).join('\n')
  const en = [o.siteName ? `new site: ${o.siteName}` : null, o.shiftName ? `new shift: ${o.shiftName}` : null].filter(Boolean).join(', ')
  return [
    `नमस्ते ${o.name} जी,`,
    `${o.agency}: आपकी ड्यूटी बदल गई है।`,
    hi,
    'Guard Patrol ऐप खोलें और "ठीक है" दबाएँ।',
    '',
    `Hello ${o.name}, your duty has changed — ${en}. Open the Guard Patrol app and tap OK.`,
  ].join('\n')
}
