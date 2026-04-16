import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import type { ApiError, Project } from '@/types'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { projectSchema, type ProjectFormValues } from '@/lib/validations'
import { useCreateProject, useUpdateProject } from '@/hooks/useProjects'
import { useIsMobile } from '@/hooks/useIsMobile'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project
}

export function ProjectFormDialog({ open, onOpenChange, project }: Props) {
  const navigate = useNavigate()
  const createProject = useCreateProject()
  const updateProject = useUpdateProject()
  const isEdit = Boolean(project)
  const isMobile = useIsMobile()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: { name: '', description: '' },
  })

  useEffect(() => {
    if (open) {
      reset({ name: project?.name ?? '', description: project?.description ?? '' })
    }
  }, [open, project, reset])

  const onSubmit = (values: ProjectFormValues) => {
    const payload = {
      name: values.name.trim(),
      description: values.description?.trim() ? values.description.trim() : undefined,
    }

    if (isEdit && project) {
      updateProject.mutate(
        { id: project.id, ...payload },
        {
          onSuccess: () => {
            toast.success('Project updated')
            onOpenChange(false)
          },
          onError: (err) => handleError(err),
        },
      )
    } else {
      createProject.mutate(payload, {
        onSuccess: (newProject) => {
          toast.success('Project created')
          onOpenChange(false)
          navigate(`/projects/${newProject.id}`)
        },
        onError: (err) => handleError(err),
      })
    }
  }

  const handleError = (err: ApiError) => {
    if (err.fields) {
      Object.entries(err.fields).forEach(([k, v]) =>
        setError(k as keyof ProjectFormValues, { message: v }),
      )
    } else {
      setError('root', { message: err.message })
      toast.error(err.message)
    }
  }

  const pending = createProject.isPending || updateProject.isPending

  const header = (
    <DialogHeader>
      <DialogTitle>{isEdit ? 'Edit project' : 'Create project'}</DialogTitle>
      <DialogDescription>
        {isEdit ? 'Update project details.' : 'Add a new project to organize your tasks.'}
      </DialogDescription>
    </DialogHeader>
  )

  const fields = (
    <>
      <div className="space-y-2">
        <Label htmlFor="project-name">Name</Label>
        <Input id="project-name" {...register('name')} aria-invalid={!!errors.name} />
        {errors.name && <p className="text-xs text-destructive">{errors.name.message}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="project-description">Description</Label>
        <Textarea
          id="project-description"
          rows={3}
          {...register('description')}
          aria-invalid={!!errors.description}
        />
        {errors.description && (
          <p className="text-xs text-destructive">{errors.description.message}</p>
        )}
      </div>
      {errors.root && <p className="text-sm text-destructive">{errors.root.message}</p>}
    </>
  )

  const footer = (
    <div className="flex items-center justify-end gap-2">
      <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
        Cancel
      </Button>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        {isEdit ? 'Save changes' : 'Create'}
      </Button>
    </div>
  )

  if (isMobile) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          {header}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            {fields}
            <DialogFooter>{footer}</DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        {header}
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-1 flex-col min-h-0" noValidate>
          <div className="flex-1 overflow-y-auto space-y-4 py-4">
            {fields}
          </div>
          <div className="border-t pt-4">
            {footer}
          </div>
        </form>
      </SheetContent>
    </Sheet>
  )
}
