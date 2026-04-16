import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ApiError, Task, TaskFilters, TaskStatus } from '@/types'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorBanner } from '@/components/common/ErrorBanner'
import { KanbanBoard } from '@/components/tasks/KanbanBoard'
import { TaskDialog } from '@/components/tasks/TaskDialog'
import { TaskFilters as TaskFiltersBar } from '@/components/tasks/TaskFilters'
import { ProjectFormDialog } from '@/components/projects/ProjectFormDialog'
import { ConfirmDeleteDialog } from '@/components/projects/ConfirmDeleteDialog'
import { useDeleteProject, useProject } from '@/hooks/useProjects'
import { useTasks } from '@/hooks/useTasks'
import { useUsers } from '@/hooks/useUsers'
import { useAuthStore } from '@/store/authStore'

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>()
  const projectId = id!
  const navigate = useNavigate()
  const currentUser = useAuthStore((s) => s.user)

  const [searchParams] = useSearchParams()
  const status = (searchParams.get('status') ?? undefined) as TaskStatus | undefined
  const assignee = searchParams.get('assignee') ?? undefined
  const filters: TaskFilters | undefined =
    status || assignee ? { status, assignee } : undefined

  const projectQuery = useProject(projectId)
  const tasksQuery = useTasks(projectId, filters)
  const usersQuery = useUsers()
  const deleteProject = useDeleteProject()

  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false)
  const [editProjectOpen, setEditProjectOpen] = useState(false)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  useEffect(() => {
    if (projectQuery.isError && (projectQuery.error as ApiError).status === 404) {
      toast.error('Project not found')
      navigate('/projects', { replace: true })
    }
  }, [projectQuery.isError, projectQuery.error, navigate])

  const project = projectQuery.data
  const isOwner = !!currentUser && !!project && project.owner_id === currentUser.id

  const members = useMemo(() => {
    const all = usersQuery.data ?? []
    if (all.length > 0) return all
    return currentUser ? [currentUser] : []
  }, [usersQuery.data, currentUser])

  const openCreateTask = () => {
    setEditingTask(undefined)
    setTaskDialogOpen(true)
  }

  const openEditTask = (task: Task) => {
    setEditingTask(task)
    setTaskDialogOpen(true)
  }

  const confirmDelete = () => {
    deleteProject.mutate(projectId, {
      onSuccess: () => {
        toast.success('Project deleted')
        navigate('/projects', { replace: true })
      },
      onError: (err) => toast.error((err as ApiError).message),
    })
  }

  const tasks = tasksQuery.data ?? []
  const projectLoading = projectQuery.isLoading && !projectQuery.data
  const tasksLoading = tasksQuery.isLoading && !tasksQuery.data

  return (
    <div className="container py-6">
      <div className="mb-4">
        <Button asChild variant="ghost" size="sm" className="gap-1">
          <Link to="/projects">
            <ChevronLeft className="h-4 w-4" />
            Back to projects
          </Link>
        </Button>
      </div>

      {projectLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-96" />
        </div>
      ) : projectQuery.isError && (projectQuery.error as ApiError).status !== 404 ? (
        <ErrorBanner
          message={(projectQuery.error as ApiError).message ?? 'Failed to load project'}
          onRetry={() => projectQuery.refetch()}
        />
      ) : project ? (
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{project.name}</h1>
            {project.description && (
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                {project.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={openCreateTask} size="sm">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">New task</span>
            </Button>
            {isOwner && (
              <>
                <Button variant="outline" size="sm" onClick={() => setEditProjectOpen(true)}>
                  <Pencil className="h-4 w-4" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="hidden sm:inline">Delete</span>
                </Button>
              </>
            )}
          </div>
        </div>
      ) : null}

      {project && (
        <>
          <div className="mb-4">
            <TaskFiltersBar members={members} />
          </div>

          {tasksQuery.isError ? (
            <ErrorBanner
              message={(tasksQuery.error as ApiError).message ?? 'Failed to load tasks'}
              onRetry={() => tasksQuery.refetch()}
            />
          ) : tasksLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Skeleton className="h-64" />
              <Skeleton className="h-64" />
              <Skeleton className="h-64" />
            </div>
          ) : (
            <KanbanBoard
              tasks={tasks}
              projectId={projectId}
              members={members}
              filters={filters}
              onCardClick={openEditTask}
            />
          )}

          <TaskDialog
            open={taskDialogOpen}
            onOpenChange={setTaskDialogOpen}
            projectId={projectId}
            projectOwnerId={project.owner_id}
            members={members}
            task={editingTask}
          />
          <ProjectFormDialog
            open={editProjectOpen}
            onOpenChange={setEditProjectOpen}
            project={project}
          />
          <ConfirmDeleteDialog
            open={confirmDeleteOpen}
            onOpenChange={setConfirmDeleteOpen}
            title="Delete project?"
            description={`This will permanently delete "${project.name}" and all of its tasks.`}
            pending={deleteProject.isPending}
            onConfirm={confirmDelete}
          />
        </>
      )}
    </div>
  )
}
