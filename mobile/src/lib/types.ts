export type SiteInfo = { id: string; name: string; lat: number; lng: number; radiusM: number; minAccuracyM: number; timezone: string; sos: Array<{ label: string; number: string }>; supervisors?: Array<{ name: string; phone: string }> }
export type Punch = { at: string; method: 'face' | 'manual'; faceScore: number | null; distanceM: number | null; acc: number | null; offline: boolean; flags: string[]; manualByName: string | null }
export type Duty = { id: string; siteId: string; shiftDate: string; status: 'on_duty' | 'completed'; in: Punch | null; out: Punch | null; workedMin: number | null }
export type Boot = {
  me: { id: string; name: string; empId: string | null; phone: string | null }
  agency: { name: string; faceThreshold: number; randomFaceRate: number; offlineLoginHours: number }
  sites: SiteInfo[]
  face: { state: 'none' | 'pending' | 'approved' | 'rejected'; rejectReason: string | null }
  duty: Duty | null
  serverTime: string
  /** Admin changed this guard's site / shift and the guard has not tapped OK yet. */
  notice?: PostingNotice | null
}
export type PostingNotice = { at: string; sites: { from: string[]; to: string[] } | null; shift: { from: string | null; to: string | null } | null }
