import { axiosInstance } from './client'
import type { AuthResponse, LoginInput, RegisterInput } from '@/types'

export async function login(input: LoginInput): Promise<AuthResponse> {
  const { data } = await axiosInstance.post<AuthResponse>('/auth/login', input)
  return data
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const { data } = await axiosInstance.post<AuthResponse>('/auth/register', input)
  return data
}
