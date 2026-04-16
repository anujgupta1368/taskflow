import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import type { Task, TaskStatus, User } from '@/types'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { SortableTaskCard } from './SortableTaskCard'

interface KanbanColumnProps {
  status: TaskStatus
  label: string
  tasks: Task[]
  members: User[]
  onCardClick: (task: Task) => void
}

export function KanbanColumn({ status, label, tasks, members, onCardClick }: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status })

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex w-full flex-col rounded-lg border bg-muted/30 p-3 transition-colors',
        isOver && 'border-primary/50 bg-muted/60',
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">{label}</h3>
        <Badge variant="secondary">{tasks.length}</Badge>
      </div>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex flex-col gap-2">
          {tasks.length === 0 && (
            <div className="rounded-md border border-dashed py-8 text-center text-xs text-muted-foreground">
              No tasks here
            </div>
          )}
          {tasks.map((task) => {
            const assignee = task.assignee_id
              ? members.find((m) => m.id === task.assignee_id) ?? null
              : null
            return (
              <SortableTaskCard
                key={task.id}
                task={task}
                assignee={assignee}
                onClick={() => onCardClick(task)}
              />
            )
          })}
        </div>
      </SortableContext>
    </div>
  )
}
