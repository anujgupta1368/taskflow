export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type Priority = 'low' | 'medium' | 'high'

export interface User {
  id: string
  name: string
  email: string
  password?: string
  created_at: string
}

export interface Project {
  id: string
  name: string
  description: string | null
  owner_id: string
  created_at: string
}

export interface Task {
  id: string
  title: string
  description: string | null
  status: TaskStatus
  priority: Priority
  project_id: string
  assignee_id: string | null
  due_date: string | null
  created_at: string
  updated_at: string
}

export interface ApiError {
  message: string
  fields?: Record<string, string>
  status: number
}

export interface RegisterInput {
  name: string
  email: string
  password: string
}

export interface LoginInput {
  email: string
  password: string
}

export interface AuthResponse {
  token: string
  user: User
}

export interface CreateProjectInput {
  name: string
  description?: string
}

export interface UpdateProjectInput {
  name?: string
  description?: string
}

export interface ProjectsResponse {
  projects: Project[]
}

export interface ProjectDetailResponse extends Project {
  tasks: Task[]
}

export interface CreateTaskInput {
  title: string
  description?: string
  priority: Priority
  assignee_id?: string | null
  due_date?: string
}

export interface UpdateTaskInput {
  title?: string
  description?: string | null
  status?: TaskStatus
  priority?: Priority
  assignee_id?: string | null
  due_date?: string | null
}

export interface TasksResponse {
  tasks: Task[]
}

export interface TaskFilters {
  status?: TaskStatus
  assignee?: string
}

export interface UsersResponse {
  users: User[]
}
