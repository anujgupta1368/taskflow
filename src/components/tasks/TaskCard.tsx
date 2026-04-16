import { forwardRef } from 'react'
import { Calendar } from 'lucide-react'
import type { Task, User } from '@/types'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { cn, formatDate, initials, isOverdue } from '@/lib/utils'

interface TaskCardProps {
  task: Task
  assignee: User | null
  onClick?: () => void
  isDragging?: boolean
}

const priorityLabel: Record<Task['priority'], string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
}

export const TaskCard = forwardRef<HTMLButtonElement, TaskCardProps>(
  ({ task, assignee, onClick, isDragging }, ref) => {
    const overdue = isOverdue(task.due_date)
    return (
      <button
        ref={ref}
        type="button"
        onClick={onClick}
        className={cn(
          'group w-full rounded-md border bg-card p-3 text-left text-sm shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          isDragging && 'opacity-50',
        )}
      >
        <p className="line-clamp-2 font-medium">{task.title}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <Badge variant={task.priority} className="capitalize">
            {priorityLabel[task.priority]}
          </Badge>
          <div className="flex items-center gap-2">
            {task.due_date && (
              <span
                className={cn(
                  'inline-flex items-center gap-1 text-xs',
                  overdue ? 'text-destructive' : 'text-muted-foreground',
                )}
              >
                <Calendar className="h-3 w-3" />
                {formatDate(task.due_date)}
              </span>
            )}
            <Avatar className="h-6 w-6">
              <AvatarFallback className="text-[10px]">
                {assignee ? initials(assignee.name, assignee.email) : '—'}
              </AvatarFallback>
            </Avatar>
          </div>
        </div>
        <p className="sr-only">
          {assignee ? `Assigned to ${assignee.name || assignee.email}` : 'Unassigned'}
        </p>
      </button>
    )
  },
)
TaskCard.displayName = 'TaskCard'
