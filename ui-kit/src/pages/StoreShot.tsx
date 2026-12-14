import { makeT } from '@jgp/shared'
import { PhoneFrame } from '@jgp/ui'
import { GUARD_SCREENS, type GuardScreen } from '../screens/guard/GuardScreens'

/** Play Store screenshot (1080 × 1920 when captured at 540 × 960, scale 2): caption + one real app screen. */
export const STORE_SHOTS: Array<{ key: GuardScreen; head: string; sub: string }> = [
  { key: 'home', head: 'Every round on one screen', sub: 'Big buttons, Hindi + English, works offline' },
  { key: 'checkedin', head: 'Face + GPS duty check-in', sub: 'No buddy punching, on any Android phone' },
  { key: 'round', head: 'QR checkpoints in order', sub: 'Print your own labels — no hardware to buy' },
  { key: 'scan_ok', head: 'Proof of every checkpoint', sub: 'QR + GPS distance + time, verified' },
  { key: 'incident', head: 'Report incidents in seconds', sub: 'Photos, voice note and location' },
  { key: 'sos', head: 'SOS that reaches someone', sub: 'Supervisor phone rings, escalates if unanswered' },
]

export function StoreShot({ shot }: { shot: string }) {
  const s = STORE_SHOTS.find((x) => x.key === shot) ?? STORE_SHOTS[0]!
  const t = makeT('en')
  const screen = GUARD_SCREENS.find((g) => g.key === s.key)!
  return (
    <div className="flex h-[960px] w-[540px] flex-col items-center overflow-hidden bg-navy" style={{ backgroundImage: 'radial-gradient(circle at 50% 0%, rgba(245,166,35,.18), transparent 55%)' }}>
      <div className="px-8 pt-12 text-center">
        <div className="text-[34px] font-extrabold leading-tight text-white">{s.head}</div>
        <div className="mt-2 text-[17px] font-semibold text-amber">{s.sub}</div>
      </div>
      <div className="mt-8 origin-top scale-[1.04]">
        <PhoneFrame>{screen.render({ t, go: () => undefined, dark: false })}</PhoneFrame>
      </div>
    </div>
  )
}
