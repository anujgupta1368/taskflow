import { useMutation, useQuery } from '@tanstack/react-query'
import type {
  ApiError,
  CreateProjectInput,
  Project,
  ProjectDetailResponse,
  ProjectsResponse,
  UpdateProjectInput,
} from '@/types'
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  patchProject,
} from '@/api/projects'
import { queryClient } from '@/api/queryClient'
import { queryKeys } from '@/api/queryKeys'

export function useProjects() {
  return useQuery<ProjectsResponse, ApiError, Project[]>({
    queryKey: queryKeys.projects.lists(),
    queryFn: listProjects,
    select: (data) => data.projects,
  })
}

export function useProject(id: string) {
  return useQuery<ProjectDetailResponse, ApiError>({
    queryKey: queryKeys.projects.detail(id),
    queryFn: () => getProject(id),
    placeholderData: () => {
      const list = queryClient.getQueryData<ProjectsResponse>(queryKeys.projects.lists())
      const found = list?.projects.find((p) => p.id === id)
      return found ? { ...found, tasks: [] } : undefined
    },
  })
}

export function useCreateProject() {
  return useMutation<Project, ApiError, CreateProjectInput>({
    mutationFn: createProject,
    onSuccess: (newProject) => {
      queryClient.setQueryData<ProjectDetailResponse>(
        queryKeys.projects.detail(newProject.id),
        { ...newProject, tasks: [] },
      )
      queryClient.setQueryData<ProjectsResponse>(
        queryKeys.projects.lists(),
        (prev) =>
          prev
            ? { projects: [newProject, ...prev.projects] }
            : { projects: [newProject] },
      )
    },
  })
}

export function useUpdateProject() {
  return useMutation<Project, ApiError, { id: string } & UpdateProjectInput>({
    mutationFn: ({ id, ...rest }) => patchProject(id, rest),
    onSuccess: (updated) => {
      queryClient.setQueryData<ProjectsResponse>(
        queryKeys.projects.lists(),
        (prev) =>
          prev
            ? { projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)) }
            : prev,
      )
      queryClient.setQueryData<ProjectDetailResponse>(
        queryKeys.projects.detail(updated.id),
        (prev) => (prev ? { ...prev, ...updated } : prev),
      )
    },
  })
}

export function useDeleteProject() {
  return useMutation<void, ApiError, string>({
    mutationFn: deleteProject,
    onSuccess: (_void, projectId) => {
      queryClient.removeQueries({ queryKey: queryKeys.projects.detail(projectId) })
      queryClient.removeQueries({ queryKey: ['tasks', 'project', projectId] })
      queryClient.setQueryData<ProjectsResponse>(
        queryKeys.projects.lists(),
        (prev) =>
          prev
            ? { projects: prev.projects.filter((p) => p.id !== projectId) }
            : prev,
      )
    },
  })
}
