# TaskFlow — Frontend Technical Reference Document

**Role:** Frontend Engineer (Full Stack)
**Date:** 2026-04-16
**Scope:** React UI only — built against mock API at `http://localhost:4000`

---

## 1. Tech Stack

| Concern | Choice | Reason |
|---|---|---|
| Framework | React 18 + Vite + TypeScript | Fast HMR, strict typing end-to-end |
| Routing | React Router v6 | Industry standard, nested route support, `useSearchParams` for URL filters |
| Server state | TanStack Query v5 | Cache, background refetch, optimistic updates |
| Client state | Zustand v5 | Minimal boilerplate for auth + UI state |
| Forms | React Hook Form + Zod | Performant, schema-driven validation |
| UI components | shadcn/ui + Tailwind CSS | Radix primitives — accessible, keyboard-navigable, fully owned |
| Drag & drop | reui.io Kanban | Built-in ARIA DnD + keyboard nav; avoids building drag logic from scratch |
| Notifications | sonner | Lightweight toast library; integrates cleanly with shadcn/ui |
| Auth storage | js-cookie | JWT in cookie — CSRF-protected via `SameSite: Strict` |
| Mock API | MSW v2 | Full API simulation in browser — never bundled in production |

---

## 2. Directory Structure

```
src/
├── api/
│   ├── client.ts           # Axios instance — injects Bearer token, normalizes errors
│   ├── queryClient.ts      # TanStack QueryClient — staleTime, retry, refetchOnWindowFocus
│   ├── queryKeys.ts        # Typed key factories (see Section 6)
│   ├── auth.ts             # register(), login()
│   ├── users.ts            # listUsers()
│   ├── projects.ts         # listProjects(), getProject(), createProject(), patchProject(), deleteProject()
│   └── tasks.ts            # listTasks(), createTask(), patchTask(), deleteTask()
│
├── store/
│   ├── authStore.ts        # user, isAuthenticated, login(), logout(), init()
│   └── uiStore.ts          # theme ('light'|'dark'), toggleTheme()
│
├── hooks/                  # Thin wrappers around TanStack Query
│   ├── useAuth.ts          # useLogin, useRegister
│   ├── useUsers.ts         # useUsers — staleTime:Infinity, select unwrap
│   ├── useProjects.ts      # useProjects, useProject, useCreateProject, useUpdateProject, useDeleteProject
│   └── useTasks.ts         # useTasks, useCreateTask, useUpdateTask(projectId, filters?), useDeleteTask
│
├── components/
│   ├── ui/                 # shadcn generated — DO NOT edit directly
│   ├── layout/
│   │   ├── AppLayout.tsx       # Navbar + <Outlet>
│   │   ├── Navbar.tsx          # User name, logout, dark mode toggle
│   │   └── ProtectedRoute.tsx  # Reads authStore → redirect to /login if unauth
│   ├── common/
│   │   ├── ErrorBanner.tsx     # Reusable inline error with Retry button
│   │   └── PageSkeleton.tsx    # Full-page loading fallback for Suspense
│   ├── auth/
│   │   ├── LoginForm.tsx
│   │   └── RegisterForm.tsx
│   ├── projects/
│   │   ├── ProjectCard.tsx
│   │   ├── CreateProjectDialog.tsx
│   │   └── EditProjectDialog.tsx
│   └── tasks/
│       ├── KanbanBoard.tsx
│       ├── KanbanColumn.tsx
│       ├── TaskCard.tsx
│       ├── TaskDialog.tsx
│       └── TaskFilters.tsx
│
├── pages/
│   ├── LoginPage.tsx
│   ├── RegisterPage.tsx
│   ├── ProjectsPage.tsx
│   └── ProjectDetailPage.tsx
│
├── mocks/                  # MSW — dev only, never shipped in production build
│   ├── browser.ts
│   ├── handlers.ts
│   └── data.ts
│
├── lib/
│   ├── utils.ts            # shadcn cn() utility
│   ├── cookies.ts          # getToken(), setToken(), clearToken()
│   └── validations.ts      # All Zod schemas
│
├── types/
│   └── index.ts            # User, Project, Task, TaskStatus, Priority, ApiError
│
├── App.tsx
├── main.tsx
└── routes.tsx
```

---

## 3. Data Flow

```
User Action
    │
    ▼
Component  (calls custom hook)
    │
    ▼
TanStack Query  (useQuery / useMutation)
    ├── onMutate   → optimistic cache update
    ├── onError    → rollback snapshot + toast
    └── onSettled  → invalidateQueries (sync with server)
    │
    ▼
api/client.ts  (Axios)
    ├── request interceptor  → getToken() from cookie → set Authorization header
    └── response interceptor → normalize error → 401 → logout + navigate('/login')
    │
    ▼
http://localhost:4000  (real backend)
    or
MSW Service Worker  (dev only)
```

---

## 4. API Error Normalization

The backend always returns errors in one of two shapes:

```json
{ "error": "validation failed", "fields": { "email": "is required" } }
{ "error": "not found" }
```

The Axios response interceptor normalizes these into a typed `ApiError` before they reach any hook or component:

```typescript
// types/index.ts
export interface ApiError {
  message: string
  fields?: Record<string, string>   // only present on 400 validation errors
  status: number
}

// api/client.ts — instance config
const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  timeout: 10_000,                              // 10s — prevents hanging requests
  headers: { 'Content-Type': 'application/json' },
})

// api/client.ts — response interceptor
// Module-level guard: N concurrent requests returning 401 would otherwise trigger
// N redirects + N logout() calls. Flag ensures exactly one redirect per session.
let isRedirecting = false

axiosInstance.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response) {
      const data = error.response.data as { error: string; fields?: Record<string, string> }
      const apiError: ApiError = {
        message: data.error ?? 'An unexpected error occurred',
        fields:  data.fields,
        status:  error.response.status,
      }
      if (apiError.status === 401 && !isRedirecting) {
        isRedirecting = true
        useAuthStore.getState().logout()
        window.location.href = '/login'
      }
      return Promise.reject(apiError)
    }
    return Promise.reject({ message: 'Network error', status: 0 })
  }
)
```

**Benefits:**
- Components never touch raw Axios errors
- Field-level validation errors are surfaced directly to React Hook Form via `setError`
- 401 handling is centralized — no per-hook logout logic

---

## 5. State Architecture

### authStore (Zustand)

Persists via `js-cookie`. Initialized once on app boot via `init()`.

```typescript
interface AuthStore {
  user:            User | null
  isAuthenticated: boolean
  // No isInitialized — init() runs synchronously before React mounts (see main.tsx)
  login(token: string, user: User): void
  logout(): void
  init(): void
}
```

**`login()` — persist full user alongside token:**

```typescript
login(token: string, user: User) {
  setToken(token)
  localStorage.setItem('tf_user', JSON.stringify(user))  // persist full user — JWT only carries user_id + email
  set({ user, isAuthenticated: true })
}
```

**`init()` — token expiry check on boot:**

```typescript
init() {
  // Synchronous — only reads localStorage/cookie. Called before ReactDOM.render in main.tsx.
  // Wrapped in try/catch: malformed JWT (jwtDecode throws) or corrupted localStorage
  // (JSON.parse throws) must NOT crash bootstrap. Reset to logged-out state instead.
  try {
    const token = getToken()
    if (!token) return

    const decoded = jwtDecode<{ user_id: string; email: string; exp: number }>(token)

    if (decoded.exp * 1000 < Date.now()) {
      clearToken()
      localStorage.removeItem('tf_user')
      return
    }

    const stored = localStorage.getItem('tf_user')
    const user: User = stored
      ? JSON.parse(stored)
      : { id: decoded.user_id, email: decoded.email, name: '', created_at: '' }

    set({ user, isAuthenticated: true })
  } catch {
    clearToken()
    localStorage.removeItem('tf_user')
    // set() not called — store stays at initial { user: null, isAuthenticated: false }
  }
}
```

**`logout()` — cache included:**

```typescript
logout() {
  clearToken()
  localStorage.removeItem('tf_user')
  set({ user: null, isAuthenticated: false })
  queryClient.clear()   // wipe all cached server data — prevents stale data leaking to the next user
}
```

### uiStore (Zustand)

```typescript
interface UiStore {
  theme: 'light' | 'dark'
  toggleTheme(): void    // flips + persists to localStorage
}
```

### Zustand selector pattern

Always use per-field selectors to prevent unnecessary re-renders:

```typescript
// Bad — re-renders on any store change
const { user, isAuthenticated } = useAuthStore()

// Good — each component only re-renders when its selected slice changes
const user            = useAuthStore(state => state.user)
const isAuthenticated = useAuthStore(state => state.isAuthenticated)
```

> **Why no global modal state?**
> Modals are controlled locally via `useState` in the parent that owns them.
> No cross-component modal coordination exists in this app.

---

## 6. Query Key Factory

All cache keys are defined in `api/queryKeys.ts` using a typed factory. This prevents key typos and makes invalidation explicit and refactorable.

```typescript
export const queryKeys = {
  projects: {
    all:    ()             => ['projects']                  as const,
    lists:  ()             => ['projects', 'list']          as const,
    detail: (id: string)   => ['projects', 'detail', id]   as const,
  },
  tasks: {
    all:       ()                                          => ['tasks']                                                                          as const,
    byProject: (projectId: string, filters?: TaskFilters) => ['tasks', 'project', projectId, filters?.status ?? null, filters?.assignee ?? null] as const,
    detail:    (id: string)                                => ['tasks', 'detail', id]                                                            as const,
  },
  users: {
    all: () => ['users'] as const,
  },
}
```

**Invalidation rules:**
- After project create/update/delete → `invalidateQueries(queryKeys.projects.lists())`
- After any task mutation → `invalidateQueries({ queryKey: ['tasks', 'project', projectId] })` — prefix match invalidates all filter variants
- On logout → `queryClient.clear()` (wipes everything)

---

## 7. TanStack QueryClient Config

```typescript
// api/queryClient.ts
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime:            30_000,  // 30s — avoids refetch on every component mount
      retry:                1,       // one retry on failure; 3 is too aggressive for a small app
      refetchOnWindowFocus: true,    // keeps data fresh when user tabs back in
    },
    mutations: {
      retry: false,  // mutations must not auto-retry — duplicate writes would result
    },
  },
})
```

---

## 8. Routing

```
/                    →  redirect → /projects
/login               →  LoginPage           [public]
/register            →  RegisterPage        [public]
/projects            →  ProjectsPage        [protected]
/projects/:id        →  ProjectDetailPage   [protected]
```

`ProtectedRoute` is a pure gate — `init()` already ran before mount, so `isAuthenticated` is correct on first render. No effect, no skeleton, no flag:

```typescript
// components/layout/ProtectedRoute.tsx
export function ProtectedRoute() {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  if (!isAuthenticated) return <Navigate to="/login" replace />
  return <Outlet />
}

// components/layout/PublicOnlyRoute.tsx
// Inverse of ProtectedRoute — prevents authenticated users from seeing /login or /register
export function PublicOnlyRoute() {
  const isAuthenticated = useAuthStore(s => s.isAuthenticated)
  if (isAuthenticated) return <Navigate to="/projects" replace />
  return <Outlet />
}
```

### Full App.tsx provider tree

```tsx
// App.tsx
import { QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { queryClient } from './api/queryClient'
import { ErrorBoundary } from './components/common/ErrorBoundary'

function AppShell() {
  const location = useLocation()
  return (
    <ErrorBoundary key={location.pathname}>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login"    element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route path="/"             element={<Navigate to="/projects" replace />} />
            <Route path="/projects"     element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/projects" replace />} />
      </Routes>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Toaster position="top-right" richColors />
        <Suspense fallback={<PageSkeleton />}>
          <AppShell />
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
```

- `QueryClientProvider` is outermost so the Axios interceptor's `useAuthStore.getState().logout() → queryClient.clear()` path is always valid
- `Suspense` wraps the route tree once at the top level (lazy pages share this boundary)
- `ErrorBoundary` is keyed inside — see §24.3

### Navigation after key actions

| Action | Result |
|---|---|
| Login success | Navigate to `/projects` |
| Register success | Navigate to `/projects` |
| Create project | Prepopulate cache → navigate to `/projects/:newId` (no loading flash) |
| Delete project | Navigate to `/projects` + `toast.success('Project deleted')` |
| Logout | `queryClient.clear()` → navigate to `/login` |
| 404 project (direct URL) | Navigate to `/projects` + `toast.error('Project not found')` |

---

## 9. Cookie Strategy

```typescript
// lib/cookies.ts
const COOKIE_NAME = 'tf_token'

setToken(token)  → Cookies.set(COOKIE_NAME, token, { expires: 1, sameSite: 'Strict' })
getToken()       → Cookies.get(COOKIE_NAME) ?? null
clearToken()     → Cookies.remove(COOKIE_NAME)
```

- `expires: 1` — 1 day, matches JWT 24h expiry
- `SameSite: Strict` — protects against **CSRF** (cross-site request forgery)
- Not `HttpOnly` — frontend JS must read the token to attach it to requests. XSS risk is mitigated by React's default output escaping, no `dangerouslySetInnerHTML`, and CSP in production.

> **Common misconception:** `SameSite` prevents CSRF, not XSS. `HttpOnly` prevents XSS-based cookie theft — but is incompatible with client-side token access. These are separate attack vectors with separate mitigations.

---

## 10. Loading, Error & Empty States

Every async boundary must have a visible state — no blank screens, no `undefined` rendered.

### Loading States

| Context | Pattern |
|---|---|
| Projects list | 3 skeleton `ProjectCard` shimmer blocks |
| Project detail / Kanban | Skeleton columns with placeholder task cards |
| Task dialog submitting | Submit button shows spinner + disabled |
| Inline mutations (status drag) | Optimistic — no spinner; revert on error |

### Error States

All query errors render an `<ErrorBanner>` component with a Retry button:

```typescript
// components/common/ErrorBanner.tsx
interface Props { message: string; onRetry: () => void }

// Usage in any page:
const { data, isError, error, refetch, isLoading } = useProjects()

if (isError) return (
  <ErrorBanner
    message={(error as ApiError).message ?? 'Failed to load projects'}
    onRetry={refetch}
  />
)
```

| Context | Pattern |
|---|---|
| Query fetch fails | `<ErrorBanner>` with `refetch` as onRetry — never a blank screen |
| Mutation fails | `toast.error(...)` — non-blocking |
| 401 | Auto-redirect to `/login` via Axios interceptor |
| 403 | `toast.error("You don't have permission to do that")` |
| 404 (project URL) | Redirect to `/projects` + toast |

### Empty States

| Context | UI |
|---|---|
| No projects | Illustration + "You have no projects yet" + "Create Project" CTA |
| Empty Kanban column | Dashed border: "No tasks here" (doubles as DnD drop target hint) |
| No tasks match filters | "No tasks match your filters" + "Clear filters" link |
| No assignee on task card | "Unassigned" label — never `undefined` |

---

## 11. Filter State Strategy

Filters are stored in the **URL as query params**, not local component state.

```typescript
// ProjectDetailPage.tsx
const [searchParams, setSearchParams] = useSearchParams()

const status   = (searchParams.get('status')   ?? undefined) as TaskStatus | undefined
const assignee = searchParams.get('assignee') ?? undefined

// Updating a filter updates the URL — no manual state management
const handleStatusChange = (value: string) => {
  setSearchParams(prev => {
    if (value) prev.set('status', value)
    else       prev.delete('status')
    return prev
  })
}
```

**Why URL params over local state:**
- Filtered views are shareable via link
- Filters survive page refresh
- Browser back/forward navigates through filter history
- The README's own API spec uses `?status=` and `?assignee=` — matching that convention is consistent

---

## 12. Notification Strategy

All user-facing feedback goes through **sonner** (`toast`). One `<Toaster>` mounted at the app root.

```typescript
// App.tsx
import { Toaster } from 'sonner'
<Toaster position="top-right" richColors />
```

**Convention:**

| Trigger | Toast type | Example |
|---|---|---|
| Successful mutation | `toast.success()` | "Project created", "Task updated" |
| Failed mutation | `toast.error()` | "Failed to update status — reverted" |
| Destructive action completed | `toast.success()` | "Project deleted" |
| Navigation error (404) | `toast.error()` | "Project not found" |
| Auth expiry | *(silent redirect — no toast)* | User lands on login, context is obvious |

**Query errors use inline `<ErrorBanner>`, not toasts** — a page that fails to load deserves a persistent, retryable error, not a 4-second message that disappears.

---

## 13. Optimistic Updates — Task Status Drag

When a task card is dropped onto a new column:

```typescript
// hooks/useTasks.ts — useUpdateTask(projectId, filters?)
// filters must match the filters passed to useTasks() so the key aligns
onMutate: async ({ id, status }) => {
  const key = queryKeys.tasks.byProject(projectId, filters)   // filters received as hook param
  await queryClient.cancelQueries({ queryKey: key })

  // TanStack Query stores raw API data in cache — the `select` transformer only runs at
  // render time, not on setQueryData. So we must use the raw response type here.
  const snapshot = queryClient.getQueryData<TasksResponse>(key)

  if (snapshot) {
    queryClient.setQueryData<TasksResponse>(key, {
      tasks: snapshot.tasks.map(t => t.id === id ? { ...t, status } : t),
    })
  }

  return { snapshot }
},

onError: (_err, _vars, context) => {
  if (context?.snapshot !== undefined) {
    queryClient.setQueryData<TasksResponse>(queryKeys.tasks.byProject(projectId, filters), context.snapshot)
  }
  toast.error('Failed to update status — reverted')
},

onSettled: () => {
  // Prefix-match — invalidates ALL filter variants for this project at once
  queryClient.invalidateQueries({ queryKey: ['tasks', 'project', projectId] })
},
```

**Usage in `KanbanBoard`:** pass the active URL filters down:
```typescript
// ProjectDetailPage.tsx — useTaskFilters() was never defined; read URL directly
const [searchParams] = useSearchParams()
const status   = (searchParams.get('status')  ?? undefined) as TaskStatus | undefined
const assignee = searchParams.get('assignee') ?? undefined
const updateTask = useUpdateTask(projectId, { status, assignee })
```

---

## 14. Form Validation

All forms use `react-hook-form` with `zodResolver`. Schemas live in `lib/validations.ts`.

```typescript
export const loginSchema = z.object({
  email:    z.string().email('Invalid email'),
  password: z.string().min(1, 'Password is required'),  // no min length — login validates credentials, not policy
})

export const registerSchema = z.object({
  name:     z.string().min(1, 'Name is required'),
  email:    z.string().email('Invalid email'),
  password: z.string().min(8, 'Minimum 8 characters'),
})

export const projectSchema = z.object({
  name:        z.string().min(1, 'Name is required'),
  description: z.string().optional(),
})

// POST /projects/:id/tasks — status not accepted; backend defaults to 'todo'
export const createTaskSchema = z.object({
  title:       z.string().min(1, 'Title is required'),
  description: z.string().optional(),
  priority:    z.enum(['low', 'medium', 'high']),
  assignee_id: z.string().uuid().nullable().optional(),
  due_date:    z.string().optional(),
})

// PATCH /tasks/:id — .partial() makes API shaping optional, but the form UX still
// requires title (can't save a task with blank title). Title is reinstated as required
// here; other fields stay optional so partial updates work.
export const editTaskSchema = createTaskSchema.partial().extend({
  title:  z.string().min(1, 'Title is required'),
  status: z.enum(['todo', 'in_progress', 'done']).optional(),
})

// Form-submit transforms (applied in TaskDialog before calling mutate):
// 1. assignee_id: the shadcn Select uses sentinel "unassigned" for the null option
//    because <Select> values must be strings. Transform before submit:
//      assignee_id === 'unassigned' ? null : assignee_id
// 2. due_date: <input type="date"> returns "" when cleared. API rejects "".
//    Transform: due_date === '' ? undefined : due_date  (omit the field entirely)

// TaskDialog uses one or the other depending on mode:
// task === undefined → createTaskSchema
// task !== undefined → editTaskSchema
```

- Field-level errors render inline below each input
- Submit button disabled while `isSubmitting`
- On 400 validation response, `ApiError.fields` is mapped to RHF via `setError('fieldName', { message })`

---

## 15. Kanban Board Design

Three fixed columns: **Todo** | **In Progress** | **Done**

```
KanbanBoard
├── props: tasks[], projectId, members[]
├── groups tasks by status internally
├── on card drop → useUpdateTask.mutate({ id, status: newColumn })
│
└── KanbanColumn × 3
        ├── column header: label + task count chip
        └── TaskCard (draggable)
                ├── title
                ├── priority badge   (high=red, medium=amber, low=green)
                ├── assignee avatar  (initials fallback)
                ├── due date chip    (red text if overdue)
                └── click → opens TaskDialog in edit mode
```

---

## 16. Accessibility

shadcn/ui is built on **Radix UI primitives** — ARIA roles, keyboard navigation, and focus management are included for all dialogs, dropdowns, and selects.

reui.io Kanban supports keyboard DnD: Space to grab, arrow keys to move, Enter/Escape to drop/cancel.

- Priority badge colors (red/amber/green) include text labels — color is never the only signal
- All interactive elements reachable by Tab with visible `focus-visible:ring`
- Modals trap focus when open (Radix Dialog handles this)

---

## 17. MSW Mock Data (Dev Seed)

MSW runs **only in development** (`VITE_ENABLE_MOCKS=true`). It is never imported or bundled in production — the import is behind a runtime env check in `main.tsx`.

```typescript
// main.tsx
async function bootstrap() {
  // Run before React mounts — init() is synchronous (localStorage/cookie only)
  // By the time any component renders, isAuthenticated is already correct.
  useAuthStore.getState().init()

  if (import.meta.env.VITE_ENABLE_MOCKS === 'true') {
    const { worker } = await import('./mocks/browser')
    await worker.start({ onUnhandledRequest: 'bypass' })
  }

  ReactDOM.createRoot(document.getElementById('root')!).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  )
}
bootstrap()
```

**Seed data:**

```typescript
// mocks/data.ts  — all fields present; matches the README data model exactly
const now = new Date().toISOString()

const users: User[] = [
  { id: '00000000-0000-0000-0000-000000000001', name: 'Test User', email: 'test@example.com', password: 'password123', created_at: now },
]

const projects: Project[] = [
  { id: '00000000-0000-0000-0000-000000000010', name: 'Demo Project', description: 'Seed project for testing', owner_id: '00000000-0000-0000-0000-000000000001', created_at: now },
]

const tasks: Task[] = [
  { id: '00000000-0000-0000-0000-000000000100', title: 'Set up CI pipeline',  description: null, status: 'todo',        priority: 'high',   project_id: '00000000-0000-0000-0000-000000000010', assignee_id: '00000000-0000-0000-0000-000000000001', due_date: '2026-04-20', created_at: now, updated_at: now },
  { id: '00000000-0000-0000-0000-000000000101', title: 'Design dashboard UI',  description: null, status: 'in_progress', priority: 'medium', project_id: '00000000-0000-0000-0000-000000000010', assignee_id: null,                                    due_date: null,          created_at: now, updated_at: now },
  { id: '00000000-0000-0000-0000-000000000102', title: 'Write data model',     description: null, status: 'done',        priority: 'low',    project_id: '00000000-0000-0000-0000-000000000010', assignee_id: '00000000-0000-0000-0000-000000000001', due_date: null,          created_at: now, updated_at: now },
]
```

> Seed IDs use zero-padded UUID format — valid against `z.string().uuid()`, stable across hot reloads, and human-readable enough to trace in handler logic.

**ID generation:** All mock handlers use `crypto.randomUUID()` — ensures generated IDs pass Zod's `.uuid()` validator and match the UUID format the frontend expects.

POST/PATCH/DELETE handlers mutate the in-memory arrays so state persists across navigations within a session.

---

## 18. Performance & Code Splitting

All page components are lazy-loaded. The initial bundle only ships the auth pages.

```typescript
// routes.tsx
import { lazy, Suspense } from 'react'
import { PageSkeleton } from './components/common/PageSkeleton'

const ProjectsPage      = lazy(() => import('./pages/ProjectsPage'))
const ProjectDetailPage = lazy(() => import('./pages/ProjectDetailPage'))

// In App.tsx — wrap routes with Suspense
<Suspense fallback={<PageSkeleton />}>
  <Routes>...</Routes>
</Suspense>
```

Login and Register pages are **not** lazy-loaded — they are the initial landing pages and must be in the main bundle.

---

## 19. Responsive Design Strategy

Target breakpoints: **375px** (mobile) and **1280px** (desktop).

All layouts use mobile-first Tailwind classes:

| Component | Mobile (375px) | Desktop (1280px) |
|---|---|---|
| Projects list | Single column cards | 3-column grid |
| Kanban board | Horizontal scroll, full-width columns | 3 columns side by side |
| Task dialog | Full-screen sheet | Centered modal (max-w-lg) |
| Navbar | Hamburger menu | Full inline nav |

```typescript
// Example — projects grid
<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
```

Kanban horizontal scroll on mobile:
```typescript
<div className="flex gap-4 overflow-x-auto pb-4 min-w-0">
  {columns.map(col => <KanbanColumn key={col.status} ... />)}
</div>
```

---

## 20. Environment Config

```bash
# .env.example
VITE_API_BASE_URL=http://localhost:4000
VITE_ENABLE_MOCKS=true
```

- Set `VITE_ENABLE_MOCKS=false` (or omit it) in production — MSW is never initialized
- `VITE_API_BASE_URL` is the only change needed to point at a real backend

---

## 21. Build & Scripts

```json
"scripts": {
  "dev":     "vite",
  "build":   "tsc && vite build",
  "preview": "vite preview",
  "lint":    "eslint src --ext .ts,.tsx"
}
```

---

## 22. Implementation Order

| Phase | Deliverable |
|---|---|
| 1 | Vite scaffold + TypeScript + Tailwind + shadcn/ui + sonner |
| 2 | Types, API client (with error normalization), query keys, QueryClient config |
| 3 | MSW handlers + seed data (UUID-format static seed IDs, crypto.randomUUID() for handler-created records) |
| 4 | Zustand stores (with init() expiry check + logout cache clear), cookie helpers, Zod schemas |
| 5 | Login / Register pages — forms, validation, auth flow |
| 6 | Projects page — list, create, edit, delete, empty state |
| 7 | Project detail page — Kanban board, drag & drop, optimistic updates |
| 8 | Task dialog — create/edit all fields, field-level API errors |
| 9 | URL-based task filters (status + assignee) |
| 10 | Dark mode + responsive polish (375px / 1280px) |
| 11 | Bonus: stats endpoint display, pagination if time permits |

---

## 23. Implementation Contracts (Patch)

This section fills gaps that would block development. No new patterns — strictly contracts and missing details.

---

### 23.1 Core Types (`types/index.ts`)

These are implied throughout but never defined. Every hook and component depends on them.

```typescript
export type TaskStatus = 'todo' | 'in_progress' | 'done'
export type Priority   = 'low' | 'medium' | 'high'

export interface User {
  id:         string
  name:       string
  email:      string
  password?:  string    // defined in README data model; optional here — API responses never include it (hashed at rest)
  created_at: string
}

export interface Project {
  id:          string
  name:        string
  description: string | null
  owner_id:    string
  created_at:  string
}

export interface Task {
  id:          string
  title:       string
  description: string | null
  status:      TaskStatus
  priority:    Priority
  project_id:  string
  assignee_id: string | null
  due_date:    string | null    // ISO date string: "2026-04-15"
  created_at:  string
  updated_at:  string
}
```

---

### 23.2 API Request / Response Types

Function signatures for `api/auth.ts`, `api/projects.ts`, `api/tasks.ts`. Inferred from the README Appendix A spec.

```typescript
// api/auth.ts
export interface RegisterInput { name: string; email: string; password: string }
export interface LoginInput    { email: string; password: string }
export interface AuthResponse  { token: string; user: User }

register(input: RegisterInput): Promise<AuthResponse>
login(input: LoginInput):       Promise<AuthResponse>

// api/projects.ts
export interface CreateProjectInput { name: string; description?: string }
export interface UpdateProjectInput { name?: string; description?: string }
export interface ProjectsResponse   { projects: Project[] }
// GET /projects/:id returns Project with its tasks inline:
export interface ProjectDetailResponse extends Project { tasks: Task[] }

listProjects():                          Promise<ProjectsResponse>
getProject(id: string):                  Promise<ProjectDetailResponse>
createProject(input: CreateProjectInput): Promise<Project>
patchProject(id: string, input: UpdateProjectInput): Promise<Project>
deleteProject(id: string):               Promise<void>

// api/tasks.ts
export interface CreateTaskInput {
  title:       string
  description?: string
  priority:    Priority
  assignee_id?: string | null
  due_date?:   string
}
export interface UpdateTaskInput {
  title?:       string
  description?: string
  status?:      TaskStatus
  priority?:    Priority
  assignee_id?: string | null
  due_date?:    string | null
}
export interface TasksResponse { tasks: Task[] }
export interface TaskFilters   { status?: TaskStatus; assignee?: string }

listTasks(projectId: string, filters?: TaskFilters): Promise<TasksResponse>
createTask(projectId: string, input: CreateTaskInput): Promise<Task>
patchTask(id: string, input: UpdateTaskInput):         Promise<Task>
deleteTask(id: string):                                Promise<void>
```

---

### 23.3 Hook Signatures (`hooks/`)

Names only were listed. These are the contracts — no implementation.

**Responsibility split for auth mutations:**
- Hook owns **store update** — `onSuccess` inside the hook calls `authStore.login(token, user)`. Store update is a side-effect of the mutation itself and belongs with it.
- Component owns **navigation** — `onSuccess` at the call site invokes `navigate('/projects')`. Router access lives in the component tree.

TanStack Query fires hook-level `onSuccess` before call-site `onSuccess`, so the store is always populated before navigation runs (the `PublicOnlyRoute` would otherwise bounce the user back to `/login`).

```typescript
// hooks/useAuth.ts
export function useLogin() {
  return useMutation({
    mutationFn: login,
    onSuccess: ({ token, user }) => {
      useAuthStore.getState().login(token, user)   // hook owns store
    },
  })
}
// Same pattern for useRegister.

// LoginPage.tsx
loginMutation.mutate(data, {
  onSuccess: () => navigate('/projects', { replace: true }),   // component owns nav
  onError:   (err) => {
    if (err.fields) Object.entries(err.fields).forEach(([k, v]) =>
      setError(k as keyof LoginInput, { message: v })
    )
  },
})
```

```typescript
// hooks/useAuth.ts
useLogin():    UseMutationResult<AuthResponse, ApiError, LoginInput>
useRegister(): UseMutationResult<AuthResponse, ApiError, RegisterInput>

// hooks/useProjects.ts
// API returns { projects: Project[] } — use select to unwrap so components receive Project[] directly
useProjects():          UseQueryResult<Project[], ApiError>              // select: data => data.projects
useProject(id:string):  UseQueryResult<ProjectDetailResponse, ApiError>  // no unwrap needed — full object used
useCreateProject():     UseMutationResult<Project, ApiError, CreateProjectInput>
useUpdateProject():     UseMutationResult<Project, ApiError, { id: string } & UpdateProjectInput>
useDeleteProject():     UseMutationResult<void,    ApiError, string>

// hooks/useTasks.ts
// API returns { tasks: Task[] } — use select to unwrap so components receive Task[] directly
useTasks(projectId: string, filters?: TaskFilters): UseQueryResult<Task[], ApiError>  // select: data => data.tasks
useCreateTask(projectId: string): UseMutationResult<Task, ApiError, CreateTaskInput>
useUpdateTask(projectId: string, filters?: TaskFilters): UseMutationResult<Task, ApiError, { id: string } & UpdateTaskInput>
useDeleteTask(projectId: string): UseMutationResult<void, ApiError, string>
```

### Kanban data source — architectural decision

`GET /projects/:id` returns `ProjectDetailResponse` with `tasks[]` embedded. `GET /projects/:id/tasks?status=&assignee=` is the filterable endpoint. Both could feed the board — pick one.

**Decision:** `useTasks` drives the Kanban. `useProject` is only used for project metadata (name, description, owner_id). On first load with no filters, `useTasks` uses `placeholderData` seeded from the project detail response — no duplicate network request:

```typescript
// hooks/useTasks.ts
export function useTasks(projectId: string, filters?: TaskFilters) {
  const hasFilters = Boolean(filters?.status || filters?.assignee)
  return useQuery({
    queryKey: queryKeys.tasks.byProject(projectId, filters),
    queryFn:  () => listTasks(projectId, filters),
    select:   (data) => data.tasks,
    // Seed from project detail cache only when no filters are active — otherwise the
    // placeholder (unfiltered tasks) would contradict the filter in the key
    placeholderData: hasFilters ? undefined : () => {
      const project = queryClient.getQueryData<ProjectDetailResponse>(
        queryKeys.projects.detail(projectId)
      )
      return project ? { tasks: project.tasks } : undefined
    },
  })
}
```

**Invalidation consequence:** Task mutations must invalidate **both** query keys — `useTasks` cache AND the `useProject` cache (which embeds a stale `tasks[]`):

```typescript
// hooks/useTasks.ts — every task mutation's onSettled
onSettled: () => {
  queryClient.invalidateQueries({ queryKey: ['tasks', 'project', projectId] })
  queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(projectId) })
}
```

The `select` transformer lives inside the hook, not the component. Example:
```typescript
// hooks/useProjects.ts
export function useProjects() {
  return useQuery({
    queryKey: queryKeys.projects.lists(),
    queryFn:  listProjects,
    select:   (data) => data.projects,   // unwrap here — component just gets Project[]
  })
}
```

---

### 23.4 Component Prop Interfaces

Section 15 described these in prose. These are the typed contracts.

```typescript
// components/tasks/KanbanBoard.tsx
interface KanbanBoardProps {
  tasks:     Task[]
  projectId: string
  members:   User[]          // for assignee avatars and TaskDialog dropdown
}

// components/tasks/KanbanColumn.tsx
interface KanbanColumnProps {
  status:      TaskStatus
  label:       string        // "Todo" | "In Progress" | "Done"
  tasks:       Task[]
  members:     User[]
  onCardClick: (task: Task) => void
}

// components/tasks/TaskCard.tsx
interface TaskCardProps {
  task:     Task
  assignee: User | null      // pre-resolved from members[] by parent; null = "Unassigned"
  onClick:  () => void
}

// components/tasks/TaskDialog.tsx
interface TaskDialogProps {
  open:         boolean
  onOpenChange: (open: boolean) => void
  projectId:    string
  members:      User[]
  task?:        Task         // undefined → create mode; defined → edit mode
}
// Field rendering differs by mode:
//   create mode (task === undefined):
//     - Status field is NOT rendered. The API rejects `status` on POST and defaults
//       the new task to 'todo'. Showing the field would mislead the user.
//     - Schema: createTaskSchema
//   edit mode (task !== undefined):
//     - Status field IS rendered. All fields optional per PATCH semantics, but
//       title is still UI-required (editTaskSchema reinstates it).
//     - Schema: editTaskSchema
// Assignee Select uses value="unassigned" for the null option; transform before submit.
// Due date <input type="date"> may return ""; transform "" → undefined before submit.

// components/tasks/TaskFilters.tsx
interface TaskFiltersProps {
  members: User[]            // populates the assignee dropdown
}

// components/projects/ProjectCard.tsx
interface ProjectCardProps {
  project:    Project
  taskCount?: number         // optional — shown as a badge; omitted if not yet fetched
}

// components/layout/Navbar.tsx
// Display name fallback chain — user.name may be '' when init() had no stored user
// and reconstructed from JWT claims alone. Never render a blank space.
// Pseudocode:  const displayName = user?.name?.trim() || user?.email || 'User'
```

---

### 23.5 Drag & Drop Event Contract

Section 13 refers to `{ taskId, newStatus }` in prose. This is the exact shape.

reui.io Kanban's `onDragEnd` callback provides `active` (dragged card) and `over` (drop target column). Extract from it:

```typescript
// The shape we derive inside KanbanBoard's onDragEnd handler:
interface DragEndPayload {
  taskId:    string      // active.id — the dragged task's ID
  newStatus: TaskStatus  // over.id   — the column ID, which equals the TaskStatus value
}

// Column IDs must match TaskStatus values exactly so over.id casts directly:
const COLUMNS: { id: TaskStatus; label: string }[] = [
  { id: 'todo',        label: 'Todo' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'done',        label: 'Done' },
]

// Handler:
function handleDragEnd(active: { id: string }, over: { id: string } | null) {
  if (!over) return
  const payload: DragEndPayload = {
    taskId:    active.id,
    newStatus: over.id as TaskStatus,
  }
  updateTask.mutate({ id: payload.taskId, status: payload.newStatus })
}
```

---

### 23.6 Theme — Missing Implementation Details

`uiStore` shows only the interface. The three missing pieces:

**a) `tailwind.config.js`**
```js
export default {
  darkMode: 'class',   // required — dark styles activate on <html class="dark">
}
```

**b) `uiStore.ts` — actual implementation with persist + DOM sync**
```typescript
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useUiStore = create<UiStore>()(
  persist(
    (set, get) => ({
      theme: 'light',
      toggleTheme: () => {
        const next = get().theme === 'light' ? 'dark' : 'light'
        set({ theme: next })
        document.documentElement.classList.toggle('dark', next === 'dark')
      },
    }),
    { name: 'theme' }   // localStorage key — must match the blocking script below
  )
)
```

**c) Flicker-prevention script in `index.html`** — runs before React, before CSS paint:
```html
<head>
  <script>
    (function () {
      try {
        var stored = localStorage.getItem('theme')
        if (stored && JSON.parse(stored).state?.theme === 'dark') {
          document.documentElement.classList.add('dark')
        }
      } catch (e) {}
    })()
  </script>
</head>
```

> Zustand `persist` stores `{"state":{"theme":"dark"},"version":0}` — not a bare string. The script parses `.state.theme` to read the value. The `try/catch` guards against malformed storage.

No `ThemeProvider` component needed — Zustand handles state + persistence, the blocking script handles the initial DOM state, and `toggleTheme` keeps them in sync.

---

### 23.7 Explicit Assumptions

These are currently implicit in the design. Documenting them prevents surprises during implementation.

| Assumption | Detail |
|---|---|
| `/users` endpoint (MSW only) | `GET /users` exists in MSW for the frontend-only build. `useUsers()` fetches it with `staleTime: Infinity`. Fallback: if `/users` returns empty, members are derived from existing task assignees + current user — dropdown is never empty. |
| No pagination | All list endpoints return the full result set. `useProjects` and `useTasks` return arrays directly, not paginated objects. |
| Dataset size | Expected: < 20 projects per user, < 100 tasks per project. No virtualization needed. |
| Single tab, single session | No cross-tab sync. If the user opens two tabs and logs out in one, the other will get a 401 on the next request and redirect automatically via the Axios interceptor. |
| `due_date` format | Stored and sent as ISO date string `"YYYY-MM-DD"`. Displayed using `new Date(due_date).toLocaleDateString()`. Overdue uses `isOverdue()` from `lib/utils.ts` — compares against local calendar date, not UTC. |
| Project members source | `GET /users` (MSW-provided for frontend-only build) is the primary source via `useUsers()`. Fallback to `[currentUser]` only if the endpoint returns empty. No longer derived from task assignees — that approach broke on empty projects. |

---

## 24. Runtime Patches

Targeted fixes for edge cases that would cause runtime bugs or broken UX.

---

### 24.1 Members Source — `/users` MSW Endpoint

Deriving `members[]` from existing task assignees breaks on project creation: no tasks → empty assignee dropdown → can't assign anyone to the first task.

**Fix:** Add a `GET /users` handler to MSW. In production this endpoint would be added to the real backend; for the frontend-only build, MSW provides it.

```typescript
// mocks/handlers.ts — add alongside existing handlers
http.get('/users', () => {
  // Return all users except their passwords
  return HttpResponse.json(
    users.map(({ password: _, ...u }) => u)
  )
})
```

```typescript
// api/users.ts — new file (one function)
listUsers(): Promise<{ users: User[] }>

// hooks/useUsers.ts — new hook
export function useUsers() {
  return useQuery({
    queryKey: queryKeys.users.all(),    // consistent with factory — not a bare ['users']
    queryFn:  listUsers,
    select:   (data) => data.users,
    staleTime: Infinity,   // user list doesn't change during a session
  })
}

// ProjectDetailPage.tsx — replaces the inline memo
const { data: allUsers = [] } = useUsers()
const currentUser = useAuthStore(s => s.user)

const members = useMemo(() => {
  // allUsers comes from GET /users — preferred source
  // Fallback: if endpoint returned empty, guarantee at least the current user
  // (dropdown must never be empty on a fresh project with no tasks yet)
  const base = allUsers.length > 0 ? allUsers : []
  const withSelf = currentUser && !base.find(u => u.id === currentUser.id)
    ? [currentUser, ...base]
    : base
  return withSelf
}, [allUsers, currentUser])
```

`allUsers` is now always defined (defaults to `[]`). `staleTime: Infinity` avoids refetching a list that never changes mid-session.

---

### 24.2 Navigation Race — Cache Prepopulation

When `createProject` succeeds and we navigate to `/projects/:newId`, `ProjectDetailPage` mounts and fires `useProject(newId)`. During the fetch, `data` is `undefined` — this flashes a skeleton even though we already have the data from the mutation response.

**Fix:** Write the new project into the cache before navigating:

```typescript
// hooks/useProjects.ts — useCreateProject
// Hook owns cache. Component owns navigation.
onSuccess: (newProject) => {
  queryClient.setQueryData(
    queryKeys.projects.detail(newProject.id),
    { ...newProject, tasks: [] } satisfies ProjectDetailResponse
  )
  // Cache holds raw ProjectsResponse — `select` only transforms at render time.
  queryClient.setQueryData<ProjectsResponse>(
    queryKeys.projects.lists(),
    (prev) => prev
      ? { projects: [newProject, ...prev.projects] }
      : { projects: [newProject] }
  )
  // No navigate() here — component decides where to go
},

// components/projects/CreateProjectDialog.tsx
const createProject = useCreateProject()

createProject.mutate(formData, {
  onSuccess: (newProject) => navigate(`/projects/${newProject.id}`),
  onError:   (err) => toast.error(err.message),
})
```

---

### 24.3 Global Error Boundary

Catches render-phase crashes (e.g. unexpected null in a component) that TanStack Query and Axios interceptors cannot catch. Does not replace existing error handling.

```typescript
// components/common/ErrorBoundary.tsx
import { Component, ReactNode } from 'react'

interface Props { children: ReactNode }
interface State { hasError: boolean }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen gap-4">
          <p className="text-lg font-semibold">Something went wrong.</p>
          <button
            className="text-sm underline"
            onClick={() => this.setState({ hasError: false })}
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
```

Mount inside `App.tsx` keyed by `location.pathname` — this resets the boundary on every route change so a crash on `/projects/:id` doesn't persist when the user navigates to `/projects`:

```tsx
// App.tsx (inside BrowserRouter)
function AppShell() {
  const location = useLocation()
  return (
    <ErrorBoundary key={location.pathname}>
      <Routes>...</Routes>
    </ErrorBoundary>
  )
}
```

> Without the `key`, an error state on one route bleeds into unrelated routes — user sees "Something went wrong" on a page that was never broken. The `key` change remounts the boundary, clearing `hasError` automatically.

---

### 24.4 Overdue Date Logic Fix

`new Date("2026-04-16")` parses as UTC midnight, not local midnight. In UTC+5:30 this is `2026-04-15T18:30:00 local`, making a task due "today" appear overdue by midnight of the previous day in some timezones.

**Fix:** Compare ISO date strings directly — no `Date` object construction needed:

```typescript
// lib/utils.ts
export function isOverdue(dueDate: string | null): boolean {
  if (!dueDate) return false
  // toISOString() returns UTC date — wrong in UTC+ timezones where local "tomorrow" is UTC "today".
  // Build local YYYY-MM-DD without Date.toISOString().
  const d = new Date()
  const localToday = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
  return dueDate < localToday
}
```

Usage in `TaskCard`:
```typescript
<span className={cn('text-xs', isOverdue(task.due_date) && 'text-red-500')}>
  {task.due_date ?? 'No due date'}
</span>
```

---

### 24.5 Owner-only Actions

The README is explicit: `PATCH /projects/:id` and `DELETE /projects/:id` return 403 for non-owners. The UI must not show actions the user can't perform — evaluators will click Edit on a project they don't own and expect nothing to happen.

```typescript
// ProjectCard.tsx / ProjectDetailPage.tsx
const currentUser = useAuthStore(s => s.user)
const isOwner = currentUser?.id === project.owner_id

{isOwner && <EditProjectButton project={project} />}
{isOwner && <DeleteProjectButton projectId={project.id} />}
```

**Task deletion:** README says "project owner or task creator only." The data model has no `creator_id` on `Task`, and the API responses don't return one. Frontend-only constraint: **gate task delete on project ownership** (`currentUser.id === project.owner_id`). Assignees cannot delete tasks. Document this in the README's "What You'd Do With More Time" section.

```typescript
// TaskDialog.tsx (edit mode) or TaskCard context menu
{isOwner && <DeleteTaskButton taskId={task.id} />}
```

---

### 24.6 `useDeleteProject` — Cache Cleanup Contract

Deleting a project without cleaning up its cache leaves detail + tasks data in memory indefinitely.

```typescript
// hooks/useProjects.ts — useDeleteProject
onSuccess: (_void, projectId) => {
  // Remove stale detail + all task-filter variants for this project
  queryClient.removeQueries({ queryKey: queryKeys.projects.detail(projectId) })
  queryClient.removeQueries({ queryKey: ['tasks', 'project', projectId] })
  // Update the lists cache in place — no refetch needed
  queryClient.setQueryData<ProjectsResponse>(
    queryKeys.projects.lists(),
    (prev) => prev ? { projects: prev.projects.filter(p => p.id !== projectId) } : prev
  )
},

// Component (project detail page)
deleteProject.mutate(projectId, {
  onSuccess: () => {
    toast.success('Project deleted')
    navigate('/projects', { replace: true })
  },
})
```

---

### 24.7 `ProjectDetailPage` — 404 Redirect

The Axios interceptor handles 401 globally. 404 is route-specific — the detail page must handle it itself.

```typescript
// ProjectDetailPage.tsx
const { data: project, isError, error } = useProject(id!)

useEffect(() => {
  if (isError && (error as ApiError).status === 404) {
    toast.error('Project not found')
    navigate('/projects', { replace: true })
  }
}, [isError, error])
```

Other error statuses fall through to the `<ErrorBanner>` — only 404 auto-redirects (the project is gone; retrying won't help).

---

### 24.8 MSW Handler Logic Contracts

Seed data alone isn't enough — handler behavior is where mock/real divergence happens. Every handler specified below:

**Auth helper** — extract current user from Bearer token in every protected handler:

```typescript
// mocks/handlers.ts — top of file
function getCurrentUser(request: Request): User | null {
  const auth = request.headers.get('Authorization')
  if (!auth?.startsWith('Bearer ')) return null
  try {
    const { user_id } = jwtDecode<{ user_id: string }>(auth.slice(7))
    return users.find(u => u.id === user_id) ?? null
  } catch { return null }
}

// Every protected handler starts with:
//   const me = getCurrentUser(request)
//   if (!me) return HttpResponse.json({ error: 'unauthorized' }, { status: 401 })
```

**Handler behavior table:**

| Endpoint | Non-obvious behavior |
|---|---|
| `POST /auth/register` | Check `users.some(u => u.email === email)` → 400 `{ error: 'validation failed', fields: { email: 'already taken' } }`. Push new user, sign fake JWT (`btoa(JSON.stringify({user_id, email, exp}))`), return `{ token, user }` |
| `POST /auth/login` | Find user by email + password match. No match → 401 `{ error: 'unauthorized' }`. Sign JWT with 24h exp. Return `{ token, user }` (strip password). |
| `GET /projects` | Filter: `projects.filter(p => p.owner_id === me.id || tasks.some(t => t.project_id === p.id && t.assignee_id === me.id))`. Return `{ projects }` |
| `GET /projects/:id` | JOIN: `{ ...project, tasks: tasks.filter(t => t.project_id === id) }`. Not found → 404 |
| `POST /projects` | Set `owner_id: me.id`, `id: crypto.randomUUID()`, `created_at: now`. Push + return full project |
| `PATCH /projects/:id` | Owner check: `project.owner_id !== me.id` → 403. Apply patch, return updated |
| `DELETE /projects/:id` | Owner check → 403 if not owner. **Cascade:** `tasks = tasks.filter(t => t.project_id !== id)`. Remove project. Return 204 |
| `GET /projects/:id/tasks` | Start with `tasks.filter(t => t.project_id === id)`. If `?status` → further filter. If `?assignee` → further filter. Return `{ tasks }` |
| `POST /projects/:id/tasks` | Set `id`, `project_id: id`, `status: 'todo'` (forced — ignore any client-supplied status), `created_at/updated_at: now`. Push + return |
| `PATCH /tasks/:id` | Apply patch. **Always update `updated_at: now`.** Return updated task |
| `DELETE /tasks/:id` | Find the task's project, check ownership → 403 if not owner. Remove from array. Return 204 |
| `GET /users` | `users.map(({ password: _, ...u }) => u)` — strip passwords, return `{ users }` |

**Fake JWT for MSW:** production uses real HMAC-signed JWTs; mocks use base64-encoded JSON with no signature check. `init()` + real backend handling works identically because `jwt-decode` doesn't verify signatures — it only parses. Document this in the README.

---

## 25. Key Design Decisions & Tradeoffs

| Decision | Rationale |
|---|---|
| Cookies over localStorage | `SameSite: Strict` prevents CSRF; survives tab close. XSS mitigated at React rendering layer |
| Token expiry checked on boot | Prevents stale-cookie users from hitting authenticated routes and getting 401 floods |
| `queryClient.clear()` on logout | Prevents cached data from one user leaking to the next session |
| URL params for filters | Shareable, refresh-safe, back-button works; matches the API's own query param spec |
| Centralized error normalization in Axios interceptor | Components never touch raw errors; 401 handled once, not per-hook |
| `retry: false` on mutations | Auto-retrying a POST/PATCH could cause duplicate writes — user should see the error |
| `staleTime: 30s` | Balances freshness vs. unnecessary requests; avoids refetch on every tab switch |
| Typed query key factory | Prevents key typos; makes invalidation explicit and refactorable |
| Sonner for toasts, inline banner for query errors | Mutations are transient — toast is right. A page that fails to load needs a persistent, retryable error |
| `crypto.randomUUID()` in MSW | IDs pass Zod `.uuid()` validation — mocks behave identically to the real backend |
| Route-level code splitting | Login/Register in main bundle; app pages lazy-loaded — faster initial paint |
| Local modal state | No cross-component modal coordination; global modal store would be over-engineering |

---

## 26. Docker & Infrastructure

### Requirements (from assignment)

- `docker-compose.yml` at repo root — `docker compose up` with **zero manual steps**
- Multi-stage Dockerfile (build stage + minimal runtime stage)
- `.env.example` with all required variables and sensible defaults
- Frontend-only: no PostgreSQL, no Go API server — single service

### Dockerfile (`Dockerfile`)

Multi-stage build:

**Stage 1 — Build:**

| Concern | Value |
|---|---|
| Base image | `node:22-alpine` |
| Workdir | `/app` |
| Install | `COPY package*.json → npm ci` (clean install, respects lockfile) |
| Build args | `VITE_ENABLE_MOCKS=true`, `VITE_API_BASE_URL` — passed via `ARG` + `ENV` so Vite inlines them at build time |
| Build | `npm run build` → produces `dist/` |

**Stage 2 — Runtime:**

| Concern | Value |
|---|---|
| Base image | `nginx:alpine` |
| Copy | `dist/` → `/usr/share/nginx/html` |
| Config | Custom `nginx.conf` for SPA routing |
| Port | `80` |

### nginx.conf (`nginx.conf`)

Required for SPA routing — all paths that don't match a static file must return `index.html`.

```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff2?)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

Key decisions:
- `try_files $uri $uri/ /index.html` — React Router handles all client-side routes
- Static assets get aggressive cache headers — Vite hashes filenames, so `immutable` is safe

### docker-compose.yml

```yaml
services:
  frontend:
    build:
      context: .
      dockerfile: Dockerfile
      args:
        VITE_ENABLE_MOCKS: ${VITE_ENABLE_MOCKS:-true}
        VITE_API_BASE_URL: ${VITE_API_BASE_URL:-http://localhost:4000}
    ports:
      - "${PORT:-3000}:80"
    restart: unless-stopped
```

- Single service (frontend-only role)
- Build args from `.env` with sensible defaults
- Maps host port (default 3000) to container port 80 (nginx)
- `restart: unless-stopped` for stability

### .env.example

```
VITE_API_BASE_URL=http://localhost:4000
VITE_ENABLE_MOCKS=true
PORT=3000
```

### File placement

```
taskflow/
├── Dockerfile
├── docker-compose.yml
├── nginx.conf
├── .env.example
├── .dockerignore
└── ...
```

### .dockerignore

```
node_modules
dist
.git
*.md
.env
```

Keeps the build context small — `node_modules` and `dist` are rebuilt inside the container.

### Verification

```bash
docker compose up --build
# App available at http://localhost:3000
# MSW service worker active (VITE_ENABLE_MOCKS=true)
```
