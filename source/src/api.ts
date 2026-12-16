export const CLIENT_ID = import.meta.env.VITE_CLIENT_ID ?? 'gostevskiy'
const TOKEN_KEY = 'token'

export type User = { id: number; email: string; name: string }

export type BoardObject = {
  id: number
  type: 'text' | 'image' | 'rect' | 'circle' | 'line'
  x: number
  y: number
  width: number
  height: number
  rotation: number
  color: string
  text: string
  src: string
  focused_by?: User | null
}

export type Board = {
  id: number
  title: string
  owner: User
  is_public: boolean
  hash: string | null
  likes: number
  liked: boolean
  can_edit: boolean
  created_at: string
  objects?: BoardObject[]
  editors?: User[]
}

export type FieldErrors = Record<string, string[]>

export class ApiError extends Error {
  status: number
  errors: FieldErrors

  constructor(status: number, message: string, errors: FieldErrors = {}) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const setToken = (token: string | null) =>
  token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY)

export async function api<T>(path: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const headers: Record<string, string> = { ClientId: CLIENT_ID, Accept: 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  let body: BodyInit | undefined
  if (options.body instanceof FormData) {
    body = options.body
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }
  const response = await fetch(`/api/${path}`, { method: options.method ?? 'GET', headers, body })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new ApiError(response.status, data.message ?? 'Ошибка сервера', data.errors ?? {})
  }
  return data as T
}

export function socketUrl(path: string) {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
  const token = getToken()
  const query = new URLSearchParams({ client_id: CLIENT_ID, ...(token ? { token } : {}) })
  return `${protocol}://${location.host}/ws/${path}/?${query}`
}
