import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Task, User } from '@/types'
import { TaskCard } from './TaskCard'

interface Props {
  task: Task
  assignee: User | null
  onClick: () => void
}

export function SortableTaskCard({ task, assignee, onClick }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    data: { status: task.status },
  })

  const style = {
    transform: CSS.Translate.toString(transform),
    transition,
  }

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <TaskCard task={task} assignee={assignee} onClick={onClick} isDragging={isDragging} />
    </div>
  )
}
