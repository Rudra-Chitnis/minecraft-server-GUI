import type { ServerData } from '../types/server'

const API_BASE_URL = 'http://localhost:8787/api'

export interface LoginResponse {
  userId: string
  userName: string
  token: string
}

export interface StartSessionResponse {
  sessionId: string
}

export interface ServerEndpoint {
  host: string
  port: number
}

interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
}

async function request<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {})
    }
  })

  const body = (await response.json()) as ApiResponse<T>

  if (!response.ok || !body.success) {
    throw new Error(body.error ?? `Request failed with status ${response.status}`)
  }

  if (body.data === undefined) {
    return undefined as T
  }

  return body.data
}

export async function getHealth(): Promise<boolean> {
  try {
    await request<{ status: string }>('/health')
    return true
  } catch {
    return false
  }
}

export async function getStatus(): Promise<ServerData> {
  return request<ServerData>('/status')
}

export async function startSession(): Promise<StartSessionResponse> {
  return request<StartSessionResponse>('/sessions/start', {
    method: 'POST'
  })
}

export async function stopSession(sessionId: string): Promise<void> {
  await request<void>(`/sessions/${sessionId}/stop`, {
    method: 'POST'
  })
}

export async function recoverSession(sessionId: string): Promise<void> {
  await request<void>(`/sessions/${sessionId}/recover`, {
    method: 'POST'
  })
}

export async function getServerEndpoint(): Promise<ServerEndpoint> {
  return request<ServerEndpoint>('/server/endpoint')
}