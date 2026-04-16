import { http, HttpResponse, delay } from 'msw'
import { jwtDecode } from 'jwt-decode'
import type {
  AuthResponse,
  CreateProjectInput,
  CreateTaskInput,
  LoginInput,
  Project,
  ProjectDetailResponse,
  RegisterInput,
  Task,
  UpdateProjectInput,
  UpdateTaskInput,
  User,
} from '@/types'
import { makeJwt, projects, tasks, users } from './data'

const BASE = import.meta.env.VITE_API_BASE_URL

function getCurrentUser(request: Request): User | null {
  const auth = request.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return null
  try {
    const { user_id } = jwtDecode<{ user_id: string }>(auth.slice(7))
    return users.find((u) => u.id === user_id) ?? null
  } catch {
    return null
  }
}

function stripPassword(user: User): User {
  const { password: _p, ...rest } = user
  return rest as User
}

function unauthorized() {
  return HttpResponse.json({ error: 'unauthorized' }, { status: 401 })
}

function forbidden() {
  return HttpResponse.json({ error: 'forbidden' }, { status: 403 })
}

function notFound() {
  return HttpResponse.json({ error: 'not found' }, { status: 404 })
}

function validation(fields: Record<string, string>) {
  return HttpResponse.json({ error: 'validation failed', fields }, { status: 400 })
}

const url = (path: string) => `${BASE}${path}`

export const handlers = [
  http.post(url('/auth/register'), async ({ request }) => {
    await delay(250)
    const body = (await request.json()) as RegisterInput
    const errors: Record<string, string> = {}
    if (!body.name?.trim()) errors.name = 'Name is required'
    if (!body.email?.trim()) errors.email = 'Email is required'
    if (!body.password || body.password.length < 8) errors.password = 'Minimum 8 characters'
    if (Object.keys(errors).length) return validation(errors)
    if (users.some((u) => u.email.toLowerCase() === body.email.toLowerCase()))
      return validation({ email: 'already taken' })

    const user: User = {
      id: crypto.randomUUID(),
      name: body.name.trim(),
      email: body.email.trim().toLowerCase(),
      password: body.password,
      created_at: new Date().toISOString(),
    }
    users.push(user)
    const response: AuthResponse = { token: makeJwt(user), user: stripPassword(user) }
    return HttpResponse.json(response, { status: 201 })
  }),

  http.post(url('/auth/login'), async ({ request }) => {
    await delay(250)
    const body = (await request.json()) as LoginInput
    const user = users.find(
      (u) => u.email.toLowerCase() === body.email?.toLowerCase() && u.password === body.password,
    )
    if (!user) return HttpResponse.json({ error: 'unauthorized' }, { status: 401 })
    const response: AuthResponse = { token: makeJwt(user), user: stripPassword(user) }
    return HttpResponse.json(response)
  }),

  http.get(url('/users'), ({ request }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    return HttpResponse.json({ users: users.map(stripPassword) })
  }),

  http.get(url('/projects'), async ({ request }) => {
    await delay(200)
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const visible = projects.filter(
      (p) =>
        p.owner_id === me.id ||
        tasks.some((t) => t.project_id === p.id && t.assignee_id === me.id),
    )
    return HttpResponse.json({ projects: visible })
  }),

  http.post(url('/projects'), async ({ request }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const body = (await request.json()) as CreateProjectInput
    if (!body.name?.trim()) return validation({ name: 'Name is required' })
    const project: Project = {
      id: crypto.randomUUID(),
      name: body.name.trim(),
      description: body.description?.trim() || null,
      owner_id: me.id,
      created_at: new Date().toISOString(),
    }
    projects.unshift(project)
    return HttpResponse.json(project, { status: 201 })
  }),

  http.get(url('/projects/:id'), ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const project = projects.find((p) => p.id === params.id)
    if (!project) return notFound()
    const detail: ProjectDetailResponse = {
      ...project,
      tasks: tasks.filter((t) => t.project_id === project.id),
    }
    return HttpResponse.json(detail)
  }),

  http.patch(url('/projects/:id'), async ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const project = projects.find((p) => p.id === params.id)
    if (!project) return notFound()
    if (project.owner_id !== me.id) return forbidden()
    const body = (await request.json()) as UpdateProjectInput
    if (body.name !== undefined) project.name = body.name.trim()
    if (body.description !== undefined) project.description = body.description.trim() || null
    return HttpResponse.json(project)
  }),

  http.delete(url('/projects/:id'), ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const idx = projects.findIndex((p) => p.id === params.id)
    if (idx === -1) return notFound()
    if (projects[idx].owner_id !== me.id) return forbidden()
    projects.splice(idx, 1)
    for (let i = tasks.length - 1; i >= 0; i--) {
      if (tasks[i].project_id === params.id) tasks.splice(i, 1)
    }
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(url('/projects/:id/tasks'), ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const project = projects.find((p) => p.id === params.id)
    if (!project) return notFound()
    const u = new URL(request.url)
    const status = u.searchParams.get('status')
    const assignee = u.searchParams.get('assignee')
    let list = tasks.filter((t) => t.project_id === project.id)
    if (status) list = list.filter((t) => t.status === status)
    if (assignee) list = list.filter((t) => t.assignee_id === assignee)
    return HttpResponse.json({ tasks: list })
  }),

  http.post(url('/projects/:id/tasks'), async ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const project = projects.find((p) => p.id === params.id)
    if (!project) return notFound()
    const body = (await request.json()) as CreateTaskInput
    if (!body.title?.trim()) return validation({ title: 'Title is required' })
    const now = new Date().toISOString()
    const task: Task = {
      id: crypto.randomUUID(),
      title: body.title.trim(),
      description: body.description?.trim() || null,
      status: 'todo',
      priority: body.priority ?? 'medium',
      project_id: project.id,
      assignee_id: body.assignee_id ?? null,
      due_date: body.due_date ?? null,
      created_at: now,
      updated_at: now,
    }
    tasks.push(task)
    return HttpResponse.json(task, { status: 201 })
  }),

  http.patch(url('/tasks/:id'), async ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const task = tasks.find((t) => t.id === params.id)
    if (!task) return notFound()
    const body = (await request.json()) as UpdateTaskInput
    if (body.title !== undefined) {
      if (!body.title.trim()) return validation({ title: 'Title is required' })
      task.title = body.title.trim()
    }
    if (body.description !== undefined) task.description = body.description?.trim() || null
    if (body.status !== undefined) task.status = body.status
    if (body.priority !== undefined) task.priority = body.priority
    if (body.assignee_id !== undefined) task.assignee_id = body.assignee_id
    if (body.due_date !== undefined) task.due_date = body.due_date
    task.updated_at = new Date().toISOString()
    return HttpResponse.json(task)
  }),

  http.delete(url('/tasks/:id'), ({ request, params }) => {
    const me = getCurrentUser(request)
    if (!me) return unauthorized()
    const idx = tasks.findIndex((t) => t.id === params.id)
    if (idx === -1) return notFound()
    const project = projects.find((p) => p.id === tasks[idx].project_id)
    if (project && project.owner_id !== me.id) return forbidden()
    tasks.splice(idx, 1)
    return new HttpResponse(null, { status: 204 })
  }),
]
