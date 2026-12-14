import { Loader2 } from 'lucide-react'
import { useApp } from './lib/app'
import { LoginScreen } from './screens/LoginScreen'
import { HomeScreen } from './screens/HomeScreen'
import { HistoryScreen } from './screens/HistoryScreen'
import { MenuScreen } from './screens/MenuScreen'
import { BusyOverlay, ResultScreen } from './screens/Overlays'
import { RoundScreen, ScanResultScreen } from './screens/PatrolScreens'
import { IncidentScreen } from './screens/IncidentScreen'
import { usePatrol } from './lib/patrol'

export function App() {
  const { phase, view, result } = useApp()
  const { answer } = usePatrol()
  if (phase === 'starting') return <div className="grid min-h-screen place-items-center bg-navy"><Loader2 className="animate-spin text-amber" size={40} /></div>
  return (
    <>
      {phase === 'login' ? <LoginScreen /> : result ? <ResultScreen /> : answer ? <ScanResultScreen /> : view === 'round' ? <RoundScreen /> : view === 'incident' ? <IncidentScreen /> : view === 'history' ? <HistoryScreen /> : view === 'menu' ? <MenuScreen /> : <HomeScreen />}
      <BusyOverlay />
    </>
  )
}
