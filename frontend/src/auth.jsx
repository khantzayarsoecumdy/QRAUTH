import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, setUnauthorizedHandler, tokenStore } from './api.js'

const AuthContext = createContext(null)

export function homeFor(user) {
  return user?.role === 'SUPER_ADMIN' ? '/admin' : '/'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  // If a token is stored we must ask the server who it belongs to before rendering routes.
  const [loading, setLoading] = useState(() => Boolean(tokenStore.get()))

  const logout = useCallback(() => {
    tokenStore.clear()
    setUser(null)
  }, [])

  const completeLogin = useCallback(({ token, user }) => {
    tokenStore.set(token)
    setUser(user)
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(logout)
  }, [logout])

  useEffect(() => {
    if (!tokenStore.get()) return
    api('/auth/me')
      .then(setUser)
      .catch(logout)
      .finally(() => setLoading(false))
  }, [logout])

  const value = useMemo(
    () => ({ user, loading, completeLogin, logout }),
    [user, loading, completeLogin, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
