import { useState } from 'react'
import { FolderPlus, Plus } from 'lucide-react'
import { toast } from 'sonner'
import type { ApiError, Project } from '@/types'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorBanner } from '@/components/common/ErrorBanner'
import { ProjectCard } from '@/components/projects/ProjectCard'
import { ProjectFormDialog } from '@/components/projects/ProjectFormDialog'
import { ConfirmDeleteDialog } from '@/components/projects/ConfirmDeleteDialog'
import { useDeleteProject, useProjects } from '@/hooks/useProjects'
import { useAuthStore } from '@/store/authStore'

export default function ProjectsPage() {
  const currentUser = useAuthStore((s) => s.user)
  const { data: projects, isLoading, isError, error, refetch } = useProjects()
  const deleteProject = useDeleteProject()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Project | undefined>(undefined)
  const [deleting, setDeleting] = useState<Project | null>(null)

  const openCreate = () => {
    setEditing(undefined)
    setFormOpen(true)
  }

  const openEdit = (project: Project) => {
    setEditing(project)
    setFormOpen(true)
  }

  const confirmDelete = () => {
    if (!deleting) return
    deleteProject.mutate(deleting.id, {
      onSuccess: () => {
        toast.success('Project deleted')
        setDeleting(null)
      },
      onError: (err) => toast.error((err as ApiError).message),
    })
  }

  return (
    <div className="container py-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-muted-foreground">
            Projects you own or where you have tasks assigned.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          New project
        </Button>
      </div>

      {isLoading && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      )}

      {isError && (
        <ErrorBanner
          message={(error as ApiError).message ?? 'Failed to load projects'}
          onRetry={() => refetch()}
        />
      )}

      {!isLoading && !isError && projects && projects.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-center">
          <FolderPlus className="h-10 w-10 text-muted-foreground" />
          <h2 className="mt-4 text-lg font-medium">You have no projects yet</h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            Create your first project to start organizing tasks.
          </p>
          <Button onClick={openCreate} className="mt-4">
            <Plus className="h-4 w-4" />
            Create project
          </Button>
        </div>
      )}

      {!isLoading && !isError && projects && projects.length > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              isOwner={currentUser?.id === project.owner_id}
              onEdit={openEdit}
              onDelete={setDeleting}
            />
          ))}
        </div>
      )}

      <ProjectFormDialog open={formOpen} onOpenChange={setFormOpen} project={editing} />
      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete project?"
        description={
          deleting
            ? `This will permanently delete "${deleting.name}" and all of its tasks. This cannot be undone.`
            : ''
        }
        pending={deleteProject.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
