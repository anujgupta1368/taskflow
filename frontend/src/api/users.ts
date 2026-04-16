import { axiosInstance } from './client'
import type { UsersResponse } from '@/types'

export async function listUsers(): Promise<UsersResponse> {
  const { data } = await axiosInstance.get<UsersResponse>('/users')
  return data
}
