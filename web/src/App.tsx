import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { LoginPage } from './pages/LoginPage'
import { SignupPage } from './pages/SignupPage'
import { ChangePasswordPage } from './pages/ChangePasswordPage'
import { Shell } from './pages/Shell'
import { ForgotPasswordPage, ResetPasswordPage } from './pages/ForgotPasswordPage'

export function App() {
  const { me, ready } = useAuth()
  const { pathname } = useLocation()
  // Reset link and "send a new link" work even when someone is logged in on this browser.
  if (pathname === '/reset') return <ResetPasswordPage />
  if (pathname === '/forgot') return <ForgotPasswordPage />
  if (!ready) return <div className="grid h-screen place-items-center text-sm text-slate-500">Loading…</div>
  if (!me) {
    return (
      <Routes>
        <Route element={<LoginPage />} path="/login" />
        <Route element={<SignupPage />} path="/signup" />
        <Route element={<Navigate replace to="/login" />} path="*" />
      </Routes>
    )
  }
  if (me.mustChangePassword) return <ChangePasswordPage forced />
  return <Shell />
}
