import { useMutation } from '@tanstack/react-query'
import type { ApiError, AuthResponse, LoginInput, RegisterInput } from '@/types'
import { login, register } from '@/api/auth'
import { useAuthStore } from '@/store/authStore'

export function useLogin() {
  return useMutation<AuthResponse, ApiError, LoginInput>({
    mutationFn: login,
    onSuccess: ({ token, user }) => {
      useAuthStore.getState().login(token, user)
    },
  })
}

export function useRegister() {
  return useMutation<AuthResponse, ApiError, RegisterInput>({
    mutationFn: register,
    onSuccess: ({ token, user }) => {
      useAuthStore.getState().login(token, user)
    },
  })
}
