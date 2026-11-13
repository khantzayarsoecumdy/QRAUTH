import { Navigate, Route, Routes } from 'react-router'
import { homeFor, useAuth } from './auth.jsx'
import LoginPage from './pages/LoginPage.jsx'
import AdminDashboard from './pages/AdminDashboard.jsx'
import UserHome from './pages/UserHome.jsx'

function RequireRole({ role, children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="center-screen"><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />
  return children
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/admin" element={<RequireRole role="SUPER_ADMIN"><AdminDashboard /></RequireRole>} />
      <Route path="/" element={<RequireRole role="USER"><UserHome /></RequireRole>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
