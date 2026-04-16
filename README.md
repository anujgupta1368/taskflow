# TaskFlow — Frontend

A small but real task management system: projects with Kanban boards, drag-and-drop, optimistic updates, URL-based filters, and JWT auth. Frontend-only build against a mocked API.

## 1. Overview

| | |
|---|---|
| Framework | React 18 + Vite 6 + TypeScript (strict) |
| Routing | React Router v6 |
| Server state | TanStack Query v5 (cache, optimistic updates, prefix invalidation) |
| Client state | Zustand v5 (auth + theme only) |
| Forms | React Hook Form + Zod |
| UI | shadcn/ui primitives on Radix + Tailwind |
| Drag & drop | @dnd-kit (MouseSensor + TouchSensor + KeyboardSensor) |
| Toasts | sonner |
| Auth storage | JWT in cookie via `js-cookie` (`SameSite: Strict`) |
| Mock API | MSW v2 (dev-only, never bundled in production) |
| Container | Docker multi-stage build (Node 22 → nginx) |

Full architectural rationale lives in [`FRONTEND_TRD.md`](./FRONTEND_TRD.md).

## 2. Architecture Decisions

**Component library.** shadcn/ui primitives, generated in-repo rather than as a dependency. Full control over markup, full accessibility from Radix. No runtime CSS-in-JS — Tailwind only.

**Server vs client state.** TanStack Query owns everything that came from the API. Zustand owns only auth + theme. No duplicated state. Filters live in the URL, not in a store — shareable, refresh-safe.

**Cache keys.** A single typed factory in `frontend/src/api/queryKeys.ts`. Task mutations invalidate with a prefix match (`['tasks', 'project', projectId]`) so every filter variant is invalidated at once. The `useProject` detail query is also invalidated on task mutations because it embeds `tasks[]` inline.

**Kanban data flow.** `useTasks(projectId, filters)` drives the board. `useProject(id)` is used for project metadata and seeds `useTasks` via `placeholderData` on first mount — no duplicate network request when no filters are active.

**Auth boot.** `init()` runs synchronously in `frontend/src/main.tsx` before React mounts. It reads the cookie + localStorage, verifies the JWT's `exp` claim, and hydrates the store. Because it's synchronous, `ProtectedRoute` is a pure gate — no loading flicker, no `isInitialized` flag.

**Axios interceptor.** Centralizes error normalization (into an `ApiError` type) and handles 401s in one place — logout + redirect, guarded against redirect storms from concurrent 401s.

**Optimistic updates.** Drag-to-change-status and all task edits take an `onMutate` snapshot, write the optimistic update into the raw `TasksResponse` cache (not the select-transformed shape), and roll back on error. Prefix-invalidate on `onSettled` to sync with the server.

**Dark mode.** A blocking inline script in `<head>` reads the Zustand persist payload before any CSS paints. The store toggles `document.documentElement.classList` directly — no ThemeProvider component, no flash.

**Responsive form containers.** Task and project forms use a side Sheet (slide-in panel) on desktop for a less disruptive editing experience, and a centered Dialog on mobile for maximum screen utilization. Both are built on the same Radix Dialog primitive — the form content is shared with zero duplication.

**Docker.** Multi-stage Dockerfile: Node 22 Alpine builds the Vite bundle, nginx Alpine serves it. SPA routing handled via `try_files` in nginx. Single `docker compose up` with no prerequisites beyond Docker.

**What I left out.** A stats endpoint, pagination, WebSocket updates, task reordering within a column (no `position` field in the schema), refresh tokens, and a dedicated task-creator identity (the data model has none, so task-delete is gated on project ownership only). See §7 for detail.

## 3. Running Locally

### Docker (recommended — zero prerequisites beyond Docker)

```bash
git clone https://github.com/your-name/taskflow
cd taskflow
cp .env.example .env
docker compose up
# App available at http://localhost:3000
```

MSW starts automatically inside the container (`VITE_ENABLE_MOCKS=true` is the default). All API calls are intercepted by the service worker — no backend required.

### Development (requires Node 18+)

```bash
nvm use           # if you have nvm — pinned to 22.22.1
cp .env.example .env
cd frontend
npm install
npm run dev
# App at http://localhost:3000
```

### Production build

```bash
nvm use           # if you have nvm — pinned to 22.22.1
cd frontend
npm run build     # tsc -b && vite build
npm run preview   # preview production build locally
```

## 4. Running Migrations

Not applicable. This is a frontend-only submission — there is no database. All data is mocked in-browser via MSW v2 (`frontend/src/mocks/handlers.ts`). Mock data is seeded on service worker start and resets on page refresh.

## 5. Test Credentials

The seeded user in `frontend/src/mocks/data.ts`:

```
Email:    test@example.com
Password: password123
```

Two additional seeded users (`alex@example.com`, `priya@example.com`, same password) exist so assignee dropdowns aren't single-option. Register via the UI to create more.

## 6. API Reference

The frontend talks to the spec defined in the original assignment's Appendix A. All MSW handlers live in [`frontend/src/mocks/handlers.ts`](./frontend/src/mocks/handlers.ts) and implement that spec exactly.

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/auth/register` | no | 400 with `fields.email: "already taken"` on duplicate |
| POST | `/auth/login` | no | 401 on bad credentials |
| GET | `/users` | yes | Returns all users, passwords stripped (dev-only endpoint for the assignee dropdown) |
| GET | `/projects` | yes | Projects the user owns or has tasks in |
| POST | `/projects` | yes | `owner_id` set to current user |
| GET | `/projects/:id` | yes | JOINs tasks inline |
| PATCH | `/projects/:id` | owner | 403 for non-owner |
| DELETE | `/projects/:id` | owner | Cascade-deletes tasks |
| GET | `/projects/:id/tasks` | yes | `?status=` and `?assignee=` filters |
| POST | `/projects/:id/tasks` | yes | `status` is forced to `todo` (ignored if sent) |
| PATCH | `/tasks/:id` | yes | All fields optional; `updated_at` is always refreshed |
| DELETE | `/tasks/:id` | project owner | 403 otherwise |

Errors are normalized in the Axios interceptor into `{ message, fields?, status }`.

## 7. What I'd Do With More Time

- **Refresh token.** Only an access token (24-hour JWT) is issued. There is no refresh token. When the access token expires, the user is forced to log out and re-authenticate. A real app would issue a long-lived refresh token alongside the access token, and use it to silently request new access tokens via a `/auth/refresh` endpoint — keeping the user logged in without interruption.
- **Auto-refresh / real-time updates.** Without WebSocket or SSE support from the backend, the UI has no way to push live updates. Data only refreshes on user-initiated actions, `staleTime` expiry, or window refocus. A second user's changes won't appear until the first user triggers a refetch. Adding WebSocket support would enable live board updates across sessions.
- **Task reordering inside a column.** Requires a `position` field on `Task` and a backend that respects it. The current API schema has no ordering field, so within-column drag is a no-op.
- **Integration tests.** Would add Vitest + MSW-node-based tests for the core flows (login, create project, drag-to-update, filter). Currently covered by manual smoke-testing only.
- **Stats endpoint.** `GET /projects/:id/stats` with task counts by status / assignee, rendered as a small summary strip on the project page.
- **Task creator identity.** The data model has no `creator_id`, so task-delete is currently gated on project ownership only (not "project owner or task creator"). Adding this would need a backend schema change.
- **Virtualization.** `react-virtual` on the Kanban columns if real-world projects scale past a few hundred tasks. Not needed at current dataset size.
- **Form-level "discard unsaved changes" confirmation.** Closing the task dialog with dirty fields silently drops them. A `formState.isDirty` check + confirm would be a small, high-value polish.
- **Pagination.** List endpoints return all results. At scale, would add cursor-based or offset pagination with infinite scroll.
- **Profile editing.** The data model includes user metadata, but there's no endpoint to update it. Out of scope.
