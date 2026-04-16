import { axiosInstance } from './client'
import type { CreateTaskInput, Task, TaskFilters, TasksResponse, UpdateTaskInput } from '@/types'

export async function listTasks(projectId: string, filters?: TaskFilters): Promise<TasksResponse> {
  const params: Record<string, string> = {}
  if (filters?.status) params.status = filters.status
  if (filters?.assignee) params.assignee = filters.assignee
  const { data } = await axiosInstance.get<TasksResponse>(`/projects/${projectId}/tasks`, { params })
  return data
}

export async function createTask(projectId: string, input: CreateTaskInput): Promise<Task> {
  const { data } = await axiosInstance.post<Task>(`/projects/${projectId}/tasks`, input)
  return data
}

export async function patchTask(id: string, input: UpdateTaskInput): Promise<Task> {
  const { data } = await axiosInstance.patch<Task>(`/tasks/${id}`, input)
  return data
}

export async function deleteTask(id: string): Promise<void> {
  await axiosInstance.delete(`/tasks/${id}`)
}
