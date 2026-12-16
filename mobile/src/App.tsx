import { Loader2 } from 'lucide-react'
import { useApp } from './lib/app'
import { LoginScreen } from './screens/LoginScreen'
import { HomeScreen } from './screens/HomeScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { MenuScreen } from './screens/MenuScreen'
import { BusyOverlay, PostingNoticeScreen, ResultScreen } from './screens/Overlays'
import { RoundScreen, ScanResultScreen } from './screens/PatrolScreens'
import { IncidentScreen } from './screens/IncidentScreen'
import { SosScreen } from './screens/SosScreen'
import { HandoverScreen } from './screens/HandoverScreen'
import { SupervisorApp } from './screens/SupervisorScreens'
import { usePatrol } from './lib/patrol'

export function App() {
  const { phase, view, result, staff } = useApp()
  const { answer } = usePatrol()
  if (phase === 'starting') return <div className="grid min-h-screen place-items-center bg-navy"><Loader2 className="animate-spin text-amber" size={40} /></div>
  return (
    <>
      {phase === 'login' ? <LoginScreen /> : staff ? <SupervisorApp /> : view === 'sos' ? <SosScreen /> : result ? <ResultScreen /> : answer ? <ScanResultScreen /> : view === 'round' ? <RoundScreen /> : view === 'incident' ? <IncidentScreen /> : view === 'handover' ? <HandoverScreen /> : view === 'history' ? <HistoryScreen /> : view === 'menu' ? <MenuScreen /> : <HomeScreen />}
      {phase === 'ready' && !staff ? <PostingNoticeScreen /> : null}
      <BusyOverlay />
    </>
  )
}
