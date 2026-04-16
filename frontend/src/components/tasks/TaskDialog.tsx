import { useEffect, useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type { ApiError, CreateTaskInput, Priority, Task, TaskStatus, UpdateTaskInput, User } from '@/types'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  createTaskSchema,
  editTaskSchema,
  type EditTaskFormValues,
} from '@/lib/validations'
import { useCreateTask, useDeleteTask, useUpdateTask } from '@/hooks/useTasks'
import { useAuthStore } from '@/store/authStore'
import { ConfirmDeleteDialog } from '@/components/projects/ConfirmDeleteDialog'
import { useIsMobile } from '@/hooks/useIsMobile'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  projectOwnerId: string | undefined
  members: User[]
  task?: Task
}

const UNASSIGNED = 'unassigned'

export function TaskDialog({ open, onOpenChange, projectId, projectOwnerId, members, task }: Props) {
  const isEdit = Boolean(task)
  const currentUser = useAuthStore((s) => s.user)
  const isOwner = currentUser?.id === projectOwnerId
  const isMobile = useIsMobile()

  const createTask = useCreateTask(projectId)
  const updateTask = useUpdateTask(projectId)
  const deleteTask = useDeleteTask(projectId)

  const [confirmDelete, setConfirmDelete] = useState(false)

  type Values = EditTaskFormValues & { status?: TaskStatus }

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(isEdit ? editTaskSchema : createTaskSchema) as never,
    defaultValues: {
      title: '',
      description: '',
      priority: 'medium' as Priority,
      assignee_id: UNASSIGNED,
      due_date: '',
      status: 'todo' as TaskStatus,
    },
  })

  useEffect(() => {
    if (!open) return
    if (task) {
      reset({
        title: task.title,
        description: task.description ?? '',
        priority: task.priority,
        assignee_id: task.assignee_id ?? UNASSIGNED,
        due_date: task.due_date ?? '',
        status: task.status,
      })
    } else {
      reset({
        title: '',
        description: '',
        priority: 'medium',
        assignee_id: UNASSIGNED,
        due_date: '',
        status: 'todo',
      })
    }
  }, [open, task, reset])

  const handleError = (err: ApiError) => {
    if (err.fields) {
      Object.entries(err.fields).forEach(([k, v]) =>
        setError(k as keyof Values, { message: v }),
      )
    } else {
      setError('root', { message: err.message })
      toast.error(err.message)
    }
  }

  const onSubmit = (values: Values) => {
    const assignee_id =
      !values.assignee_id || values.assignee_id === UNASSIGNED ? null : values.assignee_id
    const due_date = values.due_date && values.due_date !== '' ? values.due_date : undefined

    if (isEdit && task) {
      const payload: UpdateTaskInput = {
        title: values.title,
        description: values.description?.trim() ? values.description.trim() : null,
        priority: values.priority,
        status: values.status,
        assignee_id,
        due_date: due_date ?? null,
      }
      updateTask.mutate(
        { id: task.id, ...payload },
        {
          onSuccess: () => {
            toast.success('Task updated')
            onOpenChange(false)
          },
          onError: handleError,
        },
      )
    } else {
      const payload: CreateTaskInput = {
        title: values.title ?? '',
        description: values.description?.trim() ? values.description.trim() : undefined,
        priority: values.priority ?? 'medium',
        assignee_id: assignee_id ?? undefined,
        due_date,
      }
      createTask.mutate(payload, {
        onSuccess: () => {
          toast.success('Task created')
          onOpenChange(false)
        },
        onError: handleError,
      })
    }
  }

  const pending = createTask.isPending || updateTask.isPending

  const handleDelete = () => {
    if (!task) return
    deleteTask.mutate(task.id, {
      onSuccess: () => {
        toast.success('Task deleted')
        setConfirmDelete(false)
        onOpenChange(false)
      },
      onError: (err) => toast.error((err as ApiError).message),
    })
  }

  const header = (
    <DialogHeader>
      <DialogTitle>{isEdit ? 'Edit task' : 'Create task'}</DialogTitle>
      <DialogDescription>
        {isEdit
          ? 'Update this task or change its status.'
          : 'New tasks start in the Todo column.'}
      </DialogDescription>
    </DialogHeader>
  )

  const fields = (
    <>
      <div className="space-y-2">
        <Label htmlFor="task-title">Title</Label>
        <Input id="task-title" {...register('title')} aria-invalid={!!errors.title} />
        {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
      </div>

      <div className="space-y-2">
        <Label htmlFor="task-description">Description</Label>
        <Textarea id="task-description" rows={3} {...register('description')} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Priority</Label>
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </div>

        {isEdit && (
          <div className="space-y-2">
            <Label>Status</Label>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todo">Todo</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="done">Done</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>Assignee</Label>
          <Controller
            control={control}
            name="assignee_id"
            render={({ field }) => (
              <Select value={field.value ?? UNASSIGNED} onValueChange={field.onChange}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
                  {members.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name || m.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="task-due">Due date</Label>
          <Input id="task-due" type="date" {...register('due_date')} />
        </div>
      </div>

      {errors.root && <p className="text-sm text-destructive">{errors.root.message}</p>}
    </>
  )

  const footer = (
    <div className="flex items-center justify-between gap-2">
      <div>
        {isEdit && isOwner && (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete
          </Button>
        )}
      </div>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" />}
          {isEdit ? 'Save changes' : 'Create'}
        </Button>
      </div>
    </div>
  )

  return (
    <>
      {isMobile ? (
        <Dialog open={open} onOpenChange={onOpenChange}>
          <DialogContent className="sm:max-w-lg">
            {header}
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              {fields}
              <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
                {footer}
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : (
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
      )}

      <ConfirmDeleteDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete task?"
        description={task ? `Delete "${task.title}"? This cannot be undone.` : ''}
        pending={deleteTask.isPending}
        onConfirm={handleDelete}
      />
    </>
  )
}
