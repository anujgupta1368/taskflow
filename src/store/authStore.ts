import { create } from 'zustand'
import { jwtDecode } from 'jwt-decode'
import type { User } from '@/types'
import { clearToken, getToken, setToken } from '@/lib/cookies'
import { queryClient } from '@/api/queryClient'

const USER_KEY = 'tf_user'

interface AuthStore {
  user: User | null
  isAuthenticated: boolean
  login: (token: string, user: User) => void
  logout: () => void
  init: () => void
}

export const useAuthStore = create<AuthStore>((set) => ({
  user: null,
  isAuthenticated: false,

  login: (token, user) => {
    setToken(token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
    set({ user, isAuthenticated: true })
  },

  logout: () => {
    clearToken()
    localStorage.removeItem(USER_KEY)
    set({ user: null, isAuthenticated: false })
    queryClient.clear()
  },

  init: () => {
    try {
      const token = getToken()
      if (!token) return

      const decoded = jwtDecode<{ user_id: string; email: string; exp: number }>(token)

      if (decoded.exp * 1000 < Date.now()) {
        clearToken()
        localStorage.removeItem(USER_KEY)
        return
      }

      const stored = localStorage.getItem(USER_KEY)
      const user: User = stored
        ? JSON.parse(stored)
        : { id: decoded.user_id, email: decoded.email, name: '', created_at: '' }

      set({ user, isAuthenticated: true })
    } catch {
      clearToken()
      localStorage.removeItem(USER_KEY)
    }
  },
}))
