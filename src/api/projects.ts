import { axiosInstance } from './client'
import type {
  CreateProjectInput,
  Project,
  ProjectDetailResponse,
  ProjectsResponse,
  UpdateProjectInput,
} from '@/types'

export async function listProjects(): Promise<ProjectsResponse> {
  const { data } = await axiosInstance.get<ProjectsResponse>('/projects')
  return data
}

export async function getProject(id: string): Promise<ProjectDetailResponse> {
  const { data } = await axiosInstance.get<ProjectDetailResponse>(`/projects/${id}`)
  return data
}

export async function createProject(input: CreateProjectInput): Promise<Project> {
  const { data } = await axiosInstance.post<Project>('/projects', input)
  return data
}

export async function patchProject(id: string, input: UpdateProjectInput): Promise<Project> {
  const { data } = await axiosInstance.patch<Project>(`/projects/${id}`, input)
  return data
}

export async function deleteProject(id: string): Promise<void> {
  await axiosInstance.delete(`/projects/${id}`)
}
