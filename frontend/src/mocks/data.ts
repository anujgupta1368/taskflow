import type { Project, Task, User } from '@/types'

const now = new Date().toISOString()

export const users: User[] = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    name: 'Test User',
    email: 'test@example.com',
    password: 'password123',
    created_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    name: 'Alex Chen',
    email: 'alex@example.com',
    password: 'password123',
    created_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000003',
    name: 'Priya Sharma',
    email: 'priya@example.com',
    password: 'password123',
    created_at: now,
  },
]

export const projects: Project[] = [
  {
    id: '00000000-0000-0000-0000-000000000010',
    name: 'Website Redesign',
    description: 'Rebuild the marketing site with a fresh design system.',
    owner_id: '00000000-0000-0000-0000-000000000001',
    created_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000011',
    name: 'Mobile App v2',
    description: 'Ship the next major version of the mobile app.',
    owner_id: '00000000-0000-0000-0000-000000000001',
    created_at: now,
  },
]

export const tasks: Task[] = [
  {
    id: '00000000-0000-0000-0000-000000000100',
    title: 'Set up CI pipeline',
    description: 'GitHub Actions with lint + test + build gates.',
    status: 'todo',
    priority: 'high',
    project_id: '00000000-0000-0000-0000-000000000010',
    assignee_id: '00000000-0000-0000-0000-000000000001',
    due_date: '2026-04-22',
    created_at: now,
    updated_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000101',
    title: 'Design dashboard UI',
    description: 'Figma mockups for the main dashboard and empty states.',
    status: 'in_progress',
    priority: 'medium',
    project_id: '00000000-0000-0000-0000-000000000010',
    assignee_id: '00000000-0000-0000-0000-000000000002',
    due_date: null,
    created_at: now,
    updated_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000102',
    title: 'Write data model docs',
    description: null,
    status: 'done',
    priority: 'low',
    project_id: '00000000-0000-0000-0000-000000000010',
    assignee_id: '00000000-0000-0000-0000-000000000003',
    due_date: null,
    created_at: now,
    updated_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000103',
    title: 'Audit accessibility',
    description: 'Keyboard nav, screen reader labels, color contrast.',
    status: 'todo',
    priority: 'medium',
    project_id: '00000000-0000-0000-0000-000000000010',
    assignee_id: null,
    due_date: '2026-04-30',
    created_at: now,
    updated_at: now,
  },
  {
    id: '00000000-0000-0000-0000-000000000200',
    title: 'Define API contract',
    description: null,
    status: 'in_progress',
    priority: 'high',
    project_id: '00000000-0000-0000-0000-000000000011',
    assignee_id: '00000000-0000-0000-0000-000000000001',
    due_date: '2026-05-01',
    created_at: now,
    updated_at: now,
  },
]

export function makeJwt(user: User): string {
  const header = btoa(JSON.stringify({ alg: 'none', typ: 'JWT' }))
  const exp = Math.floor(Date.now() / 1000) + 60 * 60 * 24
  const payload = btoa(
    JSON.stringify({ user_id: user.id, email: user.email, exp }),
  )
  return `${header}.${payload}.mock-signature`
}
