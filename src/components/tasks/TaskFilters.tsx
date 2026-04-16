import { useSearchParams } from 'react-router-dom'
import { X } from 'lucide-react'
import type { TaskStatus, User } from '@/types'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'

interface Props {
  members: User[]
}

const ALL = 'all'

export function TaskFilters({ members }: Props) {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ALL
  const assignee = params.get('assignee') ?? ALL

  const update = (key: 'status' | 'assignee', value: string) => {
    const next = new URLSearchParams(params)
    if (value === ALL) next.delete(key)
    else next.set(key, value)
    setParams(next, { replace: true })
  }

  const clear = () => setParams(new URLSearchParams(), { replace: true })
  const hasFilter = status !== ALL || assignee !== ALL

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={status} onValueChange={(v) => update('status', v)}>
        <SelectTrigger className="w-[150px]">
          <SelectValue placeholder="Status" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Status</SelectItem>
          <SelectItem value={'todo' satisfies TaskStatus}>Todo</SelectItem>
          <SelectItem value={'in_progress' satisfies TaskStatus}>In Progress</SelectItem>
          <SelectItem value={'done' satisfies TaskStatus}>Done</SelectItem>
        </SelectContent>
      </Select>

      <Select value={assignee} onValueChange={(v) => update('assignee', v)}>
        <SelectTrigger className="w-[180px]">
          <SelectValue placeholder="Assignee" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Assignee</SelectItem>
          {members.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.name || m.email}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {hasFilter && (
        <Button variant="ghost" size="sm" onClick={clear}>
          <X className="h-4 w-4" />
          Clear
        </Button>
      )}
    </div>
  )
}
