import type { TaskFilters } from '@/types'

export const queryKeys = {
  projects: {
    all: () => ['projects'] as const,
    lists: () => ['projects', 'list'] as const,
    detail: (id: string) => ['projects', 'detail', id] as const,
  },
  tasks: {
    all: () => ['tasks'] as const,
    byProject: (projectId: string, filters?: TaskFilters) =>
      [
        'tasks',
        'project',
        projectId,
        filters?.status ?? null,
        filters?.assignee ?? null,
      ] as const,
    detail: (id: string) => ['tasks', 'detail', id] as const,
  },
  users: {
    all: () => ['users'] as const,
  },
}
