import { useQuery } from '@tanstack/react-query'
import type { ApiError, User } from '@/types'
import { listUsers } from '@/api/users'
import { queryKeys } from '@/api/queryKeys'

export function useUsers() {
  return useQuery<{ users: User[] }, ApiError, User[]>({
    queryKey: queryKeys.users.all(),
    queryFn: listUsers,
    select: (data) => data.users,
    staleTime: Infinity,
  })
}
