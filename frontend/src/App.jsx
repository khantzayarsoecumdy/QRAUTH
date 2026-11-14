import { Navigate, Route, Routes } from 'react-router'
import { homeFor, useAuth } from './auth.jsx'
import Shell from './components/Shell.jsx'
import LoginPage from './pages/LoginPage.jsx'
import AdminDashboard from './pages/AdminDashboard.jsx'
import AdminMenu from './pages/AdminMenu.jsx'
import AdminOrders from './pages/AdminOrders.jsx'
import MenuPage from './pages/MenuPage.jsx'
import MyOrders from './pages/MyOrders.jsx'
import UserHome from './pages/UserHome.jsx'

const ADMIN_LINKS = [
  { to: '/admin/orders', label: 'Orders' },
  { to: '/admin/menu', label: 'Menu' },
  { to: '/admin', label: 'QR accounts', end: true },
]

const USER_LINKS = [
  { to: '/', label: 'Menu', end: true },
  { to: '/orders', label: 'My orders' },
  { to: '/profile', label: 'Profile' },
]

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
      <Route path="/admin" element={<RequireRole role="SUPER_ADMIN"><Shell title="QR Food Admin" links={ADMIN_LINKS} /></RequireRole>}>
        <Route index element={<AdminDashboard />} />
        <Route path="menu" element={<AdminMenu />} />
        <Route path="orders" element={<AdminOrders />} />
      </Route>
      <Route path="/" element={<RequireRole role="USER"><Shell title="QR Food" links={USER_LINKS} /></RequireRole>}>
        <Route index element={<MenuPage />} />
        <Route path="orders" element={<MyOrders />} />
        <Route path="profile" element={<UserHome />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
