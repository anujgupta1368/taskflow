import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import type {
  ApiError,
  CreateTaskInput,
  ProjectDetailResponse,
  Task,
  TaskFilters,
  TasksResponse,
  UpdateTaskInput,
} from '@/types'
import { createTask, deleteTask, listTasks, patchTask } from '@/api/tasks'
import { queryClient } from '@/api/queryClient'
import { queryKeys } from '@/api/queryKeys'

export function useTasks(projectId: string, filters?: TaskFilters) {
  const hasFilters = Boolean(filters?.status || filters?.assignee)
  return useQuery<TasksResponse, ApiError, Task[]>({
    queryKey: queryKeys.tasks.byProject(projectId, filters),
    queryFn: () => listTasks(projectId, filters),
    select: (data) => data.tasks,
    placeholderData: hasFilters
      ? undefined
      : () => {
          const project = queryClient.getQueryData<ProjectDetailResponse>(
            queryKeys.projects.detail(projectId),
          )
          return project ? { tasks: project.tasks } : undefined
        },
  })
}

function invalidateTaskCaches(projectId: string) {
  queryClient.invalidateQueries({ queryKey: ['tasks', 'project', projectId] })
  queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) })
}

export function useCreateTask(projectId: string) {
  return useMutation<Task, ApiError, CreateTaskInput>({
    mutationFn: (input) => createTask(projectId, input),
    onSettled: () => invalidateTaskCaches(projectId),
  })
}

export function useUpdateTask(projectId: string, filters?: TaskFilters) {
  return useMutation<
    Task,
    ApiError,
    { id: string } & UpdateTaskInput,
    { snapshot?: TasksResponse }
  >({
    mutationFn: ({ id, ...rest }) => patchTask(id, rest),
    onMutate: async (vars) => {
      const key = queryKeys.tasks.byProject(projectId, filters)
      await queryClient.cancelQueries({ queryKey: key })
      const snapshot = queryClient.getQueryData<TasksResponse>(key)
      if (snapshot) {
        queryClient.setQueryData<TasksResponse>(key, {
          tasks: snapshot.tasks.map((t) =>
            t.id === vars.id
              ? {
                  ...t,
                  ...('status' in vars && vars.status !== undefined ? { status: vars.status } : {}),
                  ...('title' in vars && vars.title !== undefined ? { title: vars.title } : {}),
                  ...('priority' in vars && vars.priority !== undefined ? { priority: vars.priority } : {}),
                  ...('assignee_id' in vars ? { assignee_id: vars.assignee_id as string | null } : {}),
                  ...('due_date' in vars ? { due_date: vars.due_date as string | null } : {}),
                }
              : t,
          ),
        })
      }
      return { snapshot }
    },
    onError: (_err, _vars, context) => {
      if (context?.snapshot !== undefined) {
        queryClient.setQueryData<TasksResponse>(
          queryKeys.tasks.byProject(projectId, filters),
          context.snapshot,
        )
      }
      toast.error('Failed to update task — reverted')
    },
    onSettled: () => invalidateTaskCaches(projectId),
  })
}

export function useDeleteTask(projectId: string) {
  return useMutation<void, ApiError, string>({
    mutationFn: deleteTask,
    onSettled: () => invalidateTaskCaches(projectId),
  })
}
