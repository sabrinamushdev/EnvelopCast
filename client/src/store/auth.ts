import { useState, useCallback } from 'react'
import { api } from '../lib/api'

export interface AuthState {
  token: string | null
  userId: string | null
}

export function useAuthStore() {
  const [state, setState] = useState<AuthState>(() => ({
    token: localStorage.getItem('token'),
    userId: localStorage.getItem('userId'),
  }))

  const login = useCallback(async (email: string, password: string) => {
    const { token, userId } = await api.auth.login(email, password)
    localStorage.setItem('token', token)
    localStorage.setItem('userId', userId)
    setState({ token, userId })
  }, [])

  const register = useCallback(async (email: string, password: string) => {
    const { token, userId } = await api.auth.register(email, password)
    localStorage.setItem('token', token)
    localStorage.setItem('userId', userId)
    setState({ token, userId })
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('token')
    localStorage.removeItem('userId')
    setState({ token: null, userId: null })
  }, [])

  return { ...state, isAuthenticated: Boolean(state.token), login, register, logout }
}
