/** Demo data only — one agency, three clients, Jaipur sites. Names are fictitious. */
import type { DutyStatus, IncidentStatus, PatrolStatus, SosStatus, SubscriptionState } from '../lib/status'

export const AGENCY = { name: 'Shield Force Security Services', city: 'Jaipur', plan: 'Per guard / month', guardsLimit: 60 }

/** Emergency numbers differ by state/city in India, so the agency admin enters them per site.
 *  `onSos` = shown as a one-tap call button on the guard's SOS screen. */
export type EmergencyContact = { label: string; number: string; onSos: boolean }
export const SITE_EMERGENCY: EmergencyContact[] = [
  { label: 'Supervisor · Naresh', number: '98290 00002', onSos: true },
  { label: 'Police control room', number: '100', onSos: true },
  { label: 'Fire station', number: '101', onSos: true },
  { label: 'Ambulance', number: '108', onSos: false },
  { label: 'Site manager · Mr. Agarwal', number: '98290 00001', onSos: false },
]

export type Site = { id: string; name: string; client: string; lat: number; lng: number; radius: number; guards: number; checkpoints: number; compliance: number; shift: string }
export const SITES: Site[] = [
  { id: 'S1', name: 'Kota Textiles — Unit 2', client: 'Kota Textiles Pvt Ltd', lat: 26.7792, lng: 75.8343, radius: 150, guards: 8, checkpoints: 8, compliance: 96, shift: '06:00–14:00 · 14:00–22:00 · 22:00–06:00' },
  { id: 'S2', name: 'Green Valley Society', client: 'Green Valley RWA', lat: 26.8467, lng: 75.7636, radius: 220, guards: 6, checkpoints: 12, compliance: 88, shift: '08:00–20:00 · 20:00–08:00' },
  { id: 'S3', name: 'City Care Hospital', client: 'City Care Hospitals', lat: 26.9124, lng: 75.7873, radius: 120, guards: 10, checkpoints: 15, compliance: 92, shift: '07:00–15:00 · 15:00–23:00 · 23:00–07:00' },
  { id: 'S4', name: 'Sunrise Solar Plant', client: 'Sunrise Renewables', lat: 26.6421, lng: 75.9512, radius: 600, guards: 4, checkpoints: 9, compliance: 79, shift: '18:00–06:00' },
]

export type Checkpoint = { id: string; code: string; name: string; dLat: number; dLng: number; radius: number; critical?: boolean; indoor?: boolean; scanned?: string; status: 'done' | 'next' | 'pending' | 'missed' }
// offsets in degrees from the site centre (S1) so the map shows a realistic layout
export const CHECKPOINTS: Checkpoint[] = [
  { id: 'C1', code: 'KT2-01', name: 'Main Gate', dLat: -0.0009, dLng: -0.0011, radius: 25, status: 'done', scanned: '22:04' },
  { id: 'C2', code: 'KT2-02', name: 'Raw Material Store', dLat: -0.0004, dLng: -0.0003, radius: 20, status: 'done', scanned: '22:09' },
  { id: 'C3', code: 'KT2-03', name: 'Boiler House', dLat: 0.0002, dLng: 0.0006, radius: 20, critical: true, status: 'done', scanned: '22:15' },
  { id: 'C4', code: 'KT2-04', name: 'DG Set Room', dLat: 0.0007, dLng: 0.0010, radius: 20, status: 'next' },
  { id: 'C5', code: 'KT2-05', name: 'Finished Goods Warehouse', dLat: 0.0010, dLng: 0.0001, radius: 30, status: 'pending' },
  { id: 'C6', code: 'KT2-06', name: 'Basement Electrical Room', dLat: 0.0005, dLng: -0.0008, radius: 40, indoor: true, critical: true, status: 'pending' },
  { id: 'C7', code: 'KT2-07', name: 'Rear Gate', dLat: 0.0012, dLng: -0.0012, radius: 25, status: 'pending' },
  { id: 'C8', code: 'KT2-08', name: 'Water Tank', dLat: -0.0002, dLng: -0.0014, radius: 25, status: 'pending' },
]

export type Guard = { id: string; empId: string; name: string; site: string; shift: string; duty: DutyStatus; checkIn?: string; lastScan?: string; patrolPct: number; phone: string; face: 'enrolled' | 'pending_approval' | 'not_enrolled'; device: string }
export const GUARDS: Guard[] = [
  { id: 'G1', empId: 'SF-1042', name: 'Ramesh Kumar', site: 'Kota Textiles — Unit 2', shift: 'Night 22:00–06:00', duty: 'on_duty', checkIn: '21:52', lastScan: '22:15 · Boiler House', patrolPct: 38, phone: '98290 11042', face: 'enrolled', device: 'Redmi 12C' },
  { id: 'G2', empId: 'SF-1077', name: 'Suresh Meena', site: 'Kota Textiles — Unit 2', shift: 'Night 22:00–06:00', duty: 'on_duty', checkIn: '21:58', lastScan: '22:11 · Rear Gate', patrolPct: 50, phone: '98290 11077', face: 'enrolled', device: 'Samsung A14' },
  { id: 'G3', empId: 'SF-1103', name: 'Mohd. Irfan', site: 'Green Valley Society', shift: 'Night 20:00–08:00', duty: 'late', checkIn: '20:31', lastScan: '21:40 · Club House', patrolPct: 72, phone: '98290 11103', face: 'enrolled', device: 'Realme C53' },
  { id: 'G4', empId: 'SF-1121', name: 'Vikram Singh Shekhawat', site: 'City Care Hospital', shift: 'Evening 15:00–23:00', duty: 'on_duty', checkIn: '14:55', lastScan: '22:02 · ICU Corridor', patrolPct: 91, phone: '98290 11121', face: 'enrolled', device: 'Vivo Y17s' },
  { id: 'G5', empId: 'SF-1134', name: 'Pooja Sharma', site: 'City Care Hospital', shift: 'Evening 15:00–23:00', duty: 'on_duty', checkIn: '14:49', lastScan: '21:58 · Pharmacy Store', patrolPct: 86, phone: '98290 11134', face: 'enrolled', device: 'Redmi 13C' },
  { id: 'G6', empId: 'SF-1150', name: 'Dinesh Gurjar', site: 'Sunrise Solar Plant', shift: 'Night 18:00–06:00', duty: 'absent', patrolPct: 0, phone: '98290 11150', face: 'enrolled', device: 'Samsung M14' },
  { id: 'G7', empId: 'SF-1162', name: 'Arjun Yadav', site: 'Green Valley Society', shift: 'Day 08:00–20:00', duty: 'off_duty', patrolPct: 100, phone: '98290 11162', face: 'pending_approval', device: 'Redmi 12C' },
  { id: 'G8', empId: 'SF-1170', name: 'Kailash Saini', site: 'Sunrise Solar Plant', shift: 'Night 18:00–06:00', duty: 'on_leave', patrolPct: 0, phone: '98290 11170', face: 'not_enrolled', device: '—' },
]

export type Patrol = { id: string; route: string; site: string; guard: string; window: string; status: PatrolStatus; done: number; total: number; flags?: number }
export const PATROLS: Patrol[] = [
  { id: 'P-2207', route: 'Night Round A', site: 'Kota Textiles — Unit 2', guard: 'Ramesh Kumar', window: '22:00–22:45', status: 'in_progress', done: 3, total: 8 },
  { id: 'P-2206', route: 'Perimeter', site: 'Kota Textiles — Unit 2', guard: 'Suresh Meena', window: '22:00–22:30', status: 'in_progress', done: 4, total: 6 },
  { id: 'P-2198', route: 'Tower Round', site: 'Green Valley Society', guard: 'Mohd. Irfan', window: '21:00–21:40', status: 'late', done: 12, total: 12 },
  { id: 'P-2194', route: 'Ward Round 2', site: 'City Care Hospital', guard: 'Vikram Singh Shekhawat', window: '21:30–22:10', status: 'completed', done: 15, total: 15 },
  { id: 'P-2190', route: 'Panel Rows', site: 'Sunrise Solar Plant', guard: 'Dinesh Gurjar', window: '20:00–21:30', status: 'missed', done: 0, total: 9 },
  { id: 'P-2188', route: 'Ward Round 1', site: 'City Care Hospital', guard: 'Pooja Sharma', window: '21:00–21:40', status: 'partial', done: 13, total: 15, flags: 1 },
  { id: 'P-2185', route: 'Night Round A', site: 'Kota Textiles — Unit 2', guard: 'Ramesh Kumar', window: '21:00–21:45', status: 'under_verification', done: 8, total: 8, flags: 2 },
  { id: 'P-2210', route: 'Night Round A', site: 'Kota Textiles — Unit 2', guard: 'Ramesh Kumar', window: '23:00–23:45', status: 'scheduled', done: 0, total: 8 },
]

export type Incident = { id: string; title: string; category: string; site: string; guard: string; time: string; severity: 'low' | 'medium' | 'high' | 'critical'; status: IncidentStatus; photos: number }
export const INCIDENTS: Incident[] = [
  { id: 'IN-318', title: 'Rear gate lock found open', category: 'Open door', site: 'Kota Textiles — Unit 2', guard: 'Suresh Meena', time: '22:11', severity: 'medium', status: 'open', photos: 2 },
  { id: 'IN-317', title: 'Water leaking near pump room', category: 'Water leakage', site: 'Green Valley Society', guard: 'Mohd. Irfan', time: '21:36', severity: 'low', status: 'acknowledged', photos: 1 },
  { id: 'IN-316', title: 'Unknown person near panel row 14', category: 'Suspicious activity', site: 'Sunrise Solar Plant', guard: 'Kailash Saini', time: 'Yesterday 02:14', severity: 'high', status: 'investigating', photos: 3 },
  { id: 'IN-315', title: 'Sparking in DB panel, MCB tripped', category: 'Electrical fault', site: 'City Care Hospital', guard: 'Pooja Sharma', time: 'Yesterday 19:20', severity: 'critical', status: 'resolved', photos: 2 },
  { id: 'IN-312', title: 'Visitor without pass at gate', category: 'Unauthorized entry', site: 'City Care Hospital', guard: 'Vikram Singh Shekhawat', time: '10 Dec 16:02', severity: 'low', status: 'closed', photos: 0 },
]

export type Suspicious = { id: string; guard: string; site: string; time: string; codes: string[]; detail: string; gpsAcc: number; distance: number }
export const SUSPICIOUS: Suspicious[] = [
  { id: 'SA-91', guard: 'Ramesh Kumar', site: 'Kota Textiles — Unit 2', time: '21:31', codes: ['FAST_SCAN', 'GPS_OUT_OF_RANGE'], detail: 'Warehouse → Rear Gate in 38 s (usual 3–4 min); scanned 64 m from Rear Gate', gpsAcc: 9, distance: 64 },
  { id: 'SA-90', guard: 'Pooja Sharma', site: 'City Care Hospital', time: '21:22', codes: ['GPS_WEAK'], detail: 'Basement store: accuracy ±85 m. Indoor exception not set for this checkpoint', gpsAcc: 85, distance: 40 },
  { id: 'SA-88', guard: 'Mohd. Irfan', site: 'Green Valley Society', time: '20:44', codes: ['NEW_DEVICE'], detail: 'Logged in on Realme C53 (previous: Redmi 9A). Device binding is ON', gpsAcc: 6, distance: 3 },
]

export type Sos = { id: string; guard: string; site: string; time: string; status: SosStatus; ackBy?: string; location: string }
export const SOS_LIST: Sos[] = [
  { id: 'SOS-12', guard: 'Kailash Saini', site: 'Sunrise Solar Plant', time: '02:13', status: 'acknowledged', ackBy: 'Supervisor Naresh (40 s)', location: '26.6424, 75.9507 ±7 m' },
]

export type Alert = { id: string; kind: string; text: string; site: string; time: string; tone: 'bad' | 'warn' | 'review' | 'info' }
export const ALERTS: Alert[] = [
  { id: 'A1', kind: 'Missed patrol', text: 'Panel Rows (20:00) not started — Dinesh Gurjar absent', site: 'Sunrise Solar Plant', time: '21:30', tone: 'bad' },
  { id: 'A2', kind: 'Suspicious', text: 'Fast scan + 64 m from Rear Gate (Ramesh Kumar)', site: 'Kota Textiles — Unit 2', time: '21:31', tone: 'review' },
  { id: 'A3', kind: 'Incident', text: 'Rear gate lock found open', site: 'Kota Textiles — Unit 2', time: '22:11', tone: 'warn' },
  { id: 'A4', kind: 'Late check-in', text: 'Mohd. Irfan checked in 31 min late', site: 'Green Valley Society', time: '20:31', tone: 'warn' },
  { id: 'A5', kind: 'Device offline', text: 'Kailash Saini phone offline 2 h (4 scans waiting)', site: 'Sunrise Solar Plant', time: '20:05', tone: 'info' },
]

export type Plan = { id: string; name: string; model: string; price: string; limits: string; features: string[] }
export const PLANS: Plan[] = [
  { id: 'trial', name: 'Free trial', model: '90 days (3 months)', price: '₹0', limits: 'Up to 10 guards · 2 sites', features: ['All features', 'Jenix branding'] },
  { id: 'std', name: 'Standard', model: 'Per guard / month', price: '₹— set by admin', limits: 'Guards as subscribed', features: ['Face + QR + GPS', 'Reports PDF/Excel', 'Client dashboard'] },
  { id: 'site', name: 'Per site', model: 'Per site / month', price: '₹— set by admin', limits: 'Unlimited guards per site', features: ['Same as Standard', 'Best for societies'] },
  { id: 'ent', name: 'Enterprise', model: 'Fixed yearly', price: 'Custom', limits: 'Custom limits', features: ['White-label', 'Priority support', 'Payroll export'] },
]

export type AgencyRow = { name: string; city: string; plan: string; state: SubscriptionState; guards: string; sites: number; renews: string; salesman: string }
export const AGENCIES: AgencyRow[] = [
  { name: 'Shield Force Security Services', city: 'Jaipur', plan: 'Standard', state: 'active', guards: '41 / 60', sites: 4, renews: '31 Jan 2027', salesman: 'Rahul' },
  { name: 'Rajputana Guarding Co.', city: 'Jodhpur', plan: 'Free trial', state: 'trial', guards: '7 / 10', sites: 2, renews: 'Trial ends 28 Dec', salesman: 'Self signup' },
  { name: 'Eagle Eye Facility Services', city: 'Udaipur', plan: 'Per site', state: 'grace', guards: '22', sites: 5, renews: 'Due 5 Dec · 8 days grace left', salesman: 'Amit' },
  { name: 'Metro Secure Pvt Ltd', city: 'Ajmer', plan: 'Standard', state: 'expired', guards: '15 / 20', sites: 3, renews: 'Expired 20 Nov', salesman: 'Rahul' },
  { name: 'Aravali Security', city: 'Alwar', plan: 'Enterprise', state: 'active', guards: '180 / 200', sites: 14, renews: '30 Jun 2027', salesman: 'Direct' },
]

// attendance grid: 1 guard row x 14 days
export const ATT_DAYS = Array.from({ length: 14 }, (_, i) => i + 1)
// P present · L late · A absent · W weekly off · V leave · H half day (14 days)
export const ATT_ROWS: Array<{ name: string; marks: string[] }> = [
  { name: 'Ramesh Kumar', marks: 'PPPPLPWPPPPPWP'.split('') },
  { name: 'Suresh Meena', marks: 'PPPAPPWPPPLPWP'.split('') },
  { name: 'Mohd. Irfan', marks: 'PLPPPPWPPLPPWL'.split('') },
  { name: 'Vikram Singh Shekhawat', marks: 'PPPPPPWPPPPHWP'.split('') },
  { name: 'Pooja Sharma', marks: 'PPLPPPWVVPPPWP'.split('') },
  { name: 'Dinesh Gurjar', marks: 'PPPAAPWPPPPPWA'.split('') },
]
