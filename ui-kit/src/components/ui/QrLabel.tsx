import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { ShieldCheck } from 'lucide-react'

/**
 * Printable checkpoint label. The QR holds ONLY an opaque token (e.g. "JGP1.k7Qx…"):
 * no names, no site or guard data. The server maps token -> checkpoint; a replaced label
 * gets a new token and the old one is revoked (history kept).
 */
export function QrLabel({ token, name, code, site, agency = 'Shield Force Security', size = 150 }: { token: string; name: string; code: string; site: string; agency?: string; size?: number }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(token, { errorCorrectionLevel: 'M', margin: 1, width: size * 2, color: { dark: '#16233F', light: '#FFFFFF' } }).then(setSrc)
  }, [token, size])
  return (
    <div className="flex w-[230px] flex-col items-center rounded-2xl border-2 border-navy bg-white p-3 text-center">
      <div className="mb-2 flex w-full items-center justify-between">
        <span className="flex items-center gap-1 text-[10px] font-extrabold text-navy"><ShieldCheck size={13} className="text-amber-600" /> JENIX GUARD PATROL</span>
        <span className="rounded bg-navy px-1.5 py-0.5 text-[10px] font-bold text-white">{code}</span>
      </div>
      {src ? <img alt={`QR ${code}`} height={size} src={src} width={size} /> : <div style={{ width: size, height: size }} />}
      <div className="mt-2 text-sm font-extrabold leading-tight text-navy">{name}</div>
      <div className="text-[10.5px] text-slate-500">{site}</div>
      <div className="mt-2 w-full border-t border-dashed border-slate-300 pt-1.5 text-[9.5px] text-slate-500">{agency} · Scan with the Guard Patrol app only</div>
    </div>
  )
}
