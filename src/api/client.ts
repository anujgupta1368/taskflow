import axios, { AxiosError } from 'axios'
import type { ApiError } from '@/types'
import { getToken } from '@/lib/cookies'
import { useAuthStore } from '@/store/authStore'

export const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
})

axiosInstance.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers = config.headers ?? {}
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let isRedirecting = false

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response) {
      const data = error.response.data as { error?: string; fields?: Record<string, string> } | undefined
      const apiError: ApiError = {
        message: data?.error ?? 'An unexpected error occurred',
        fields: data?.fields,
        status: error.response.status,
      }
      if (apiError.status === 401 && !isRedirecting) {
        isRedirecting = true
        useAuthStore.getState().logout()
        window.location.href = '/login'
      }
      return Promise.reject(apiError)
    }
    return Promise.reject<ApiError>({
      message: 'Network error',
      status: 0,
    })
  },
)
