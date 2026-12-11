import { Navigate, Route, Routes } from 'react-router'
import { hasPermission, homeFor, useAuth } from './auth.jsx'
import Shell from './components/Shell.jsx'
import AdminAds from './pages/AdminAds.jsx'
import AdminAccounts from './pages/AdminAccounts.jsx'
import LoginPage from './pages/LoginPage.jsx'
import AdminDashboard from './pages/AdminDashboard.jsx'
import AdminMenu from './pages/AdminMenu.jsx'
import AdminOrderDetail from './pages/AdminOrderDetail.jsx'
import AdminOrderHistory from './pages/AdminOrderHistory.jsx'
import AdminOrders from './pages/AdminOrders.jsx'
import SalesDashboard from './pages/SalesDashboard.jsx'
import ContactPage from './pages/ContactPage.jsx'
import MenuPage from './pages/MenuPage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import MyOrders from './pages/MyOrders.jsx'
import UserHome from './pages/UserHome.jsx'

const ADMIN_LINKS = [
  { to: '/admin/orders', label: 'Orders', permissions: ['ORDERS', 'PAYMENTS'] },
  { to: '/admin/orders/history', label: 'Order history', permissions: ['ORDER_HISTORY'] },
  { to: '/admin/menu', label: 'Menu', permissions: ['MENU'] },
  { to: '/admin/advertisements', label: 'Ads', permissions: ['MENU'] },
  { to: '/admin', label: 'Customers', end: true, permissions: ['CUSTOMER_ACCOUNTS'] },
  { to: '/admin/sales', label: 'Sales report', superAdminOnly: true },
  { to: '/admin/admins', label: 'Admins', superAdminOnly: true },
]

const USER_LINKS = [
  { to: '/', label: 'Menu', end: true },
  { to: '/profile', label: 'Profile' },
  { to: '/contact', label: 'Contact' },
]

function RequireAdmin({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="center-screen"><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN') return <Navigate to={homeFor(user)} replace />
  return children
}

function RequirePermission({ permissions, children }) {
  const { user } = useAuth()
  if (permissions.some((permission) => hasPermission(user, permission))) return children
  return <Navigate to={homeFor(user)} replace />
}

function RequireSuperAdmin({ children }) {
  const { user } = useAuth()
  if (user?.role === 'SUPER_ADMIN') return children
  return <Navigate to={homeFor(user)} replace />
}

function AdminShell() {
  const { user } = useAuth()
  const links = ADMIN_LINKS.filter((link) => link.superAdminOnly
    ? user.role === 'SUPER_ADMIN'
    : link.permissions.some((permission) => hasPermission(user, permission)))
  return <Shell title="QR Food Admin" links={links} />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/admin" element={<RequireAdmin><AdminShell /></RequireAdmin>}>
        <Route index element={<RequirePermission permissions={['CUSTOMER_ACCOUNTS']}><AdminDashboard /></RequirePermission>} />
        <Route path="admins" element={<RequireSuperAdmin><AdminAccounts /></RequireSuperAdmin>} />
        <Route path="menu" element={<RequirePermission permissions={['MENU']}><AdminMenu /></RequirePermission>} />
        <Route path="advertisements" element={<RequirePermission permissions={['MENU']}><AdminAds /></RequirePermission>} />
        <Route path="sales" element={<RequireSuperAdmin><SalesDashboard /></RequireSuperAdmin>} />
        <Route path="orders" element={<RequirePermission permissions={['ORDERS', 'PAYMENTS']}><AdminOrders /></RequirePermission>} />
        <Route path="orders/history" element={<RequirePermission permissions={['ORDER_HISTORY']}><AdminOrderHistory /></RequirePermission>} />
        <Route path="orders/:id" element={<RequirePermission permissions={['ORDERS', 'PAYMENTS', 'ORDER_HISTORY']}><AdminOrderDetail /></RequirePermission>} />
      </Route>
      <Route path="/" element={<RequireCustomer><Shell title="QR Food" links={USER_LINKS} showCart showMenuSearch /></RequireCustomer>}>
        <Route index element={<MenuPage />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="orders" element={<MyOrders />} />
        <Route path="profile" element={<UserHome />} />
        <Route path="contact" element={<ContactPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function RequireCustomer({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <div className="center-screen"><div className="spinner" /></div>
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== 'USER') return <Navigate to={homeFor(user)} replace />
  return children
}
