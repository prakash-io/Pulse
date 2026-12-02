import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

export interface User {
  id: string
  email: string
  username: string
  displayName: string
  avatarUrl?: string
  timezone: string
  createdAt: string
  onboarded: boolean
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string, username: string) => Promise<void>
  logout: () => void
  updateUser: (updates: Partial<User>) => void
}

const AuthContext = createContext<AuthContextType | null>(null)

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

const STORAGE_KEY = 'pulse_user'

function generateId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      try {
        setUser(JSON.parse(stored))
      } catch {
        localStorage.removeItem(STORAGE_KEY)
      }
    }
    setLoading(false)
  }, [])

  const persistUser = (u: User) => {
    setUser(u)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(u))
  }

  const login = async (email: string, _password: string) => {
    // Check if user exists in local storage users list
    const usersRaw = localStorage.getItem('pulse_users') || '[]'
    const users: User[] = JSON.parse(usersRaw)
    const found = users.find(u => u.email === email)
    if (found) {
      persistUser(found)
    } else {
      throw new Error('Invalid email or password')
    }
  }

  const signup = async (email: string, _password: string, username: string) => {
    const usersRaw = localStorage.getItem('pulse_users') || '[]'
    const users: User[] = JSON.parse(usersRaw)
    if (users.find(u => u.email === email)) {
      throw new Error('Email already registered')
    }
    if (users.find(u => u.username === username)) {
      throw new Error('Username already taken')
    }

    const newUser: User = {
      id: generateId(),
      email,
      username,
      displayName: username,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      createdAt: new Date().toISOString(),
      onboarded: false,
    }
    users.push(newUser)
    localStorage.setItem('pulse_users', JSON.stringify(users))
    persistUser(newUser)
  }

  const logout = () => {
    setUser(null)
    localStorage.removeItem(STORAGE_KEY)
  }

  const updateUser = (updates: Partial<User>) => {
    if (!user) return
    const updated = { ...user, ...updates }
    persistUser(updated)
    // Also update in users list
    const usersRaw = localStorage.getItem('pulse_users') || '[]'
    const users: User[] = JSON.parse(usersRaw)
    const idx = users.findIndex(u => u.id === user.id)
    if (idx >= 0) {
      users[idx] = updated
      localStorage.setItem('pulse_users', JSON.stringify(users))
    }
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  )
}
