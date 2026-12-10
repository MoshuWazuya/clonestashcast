'use client';

import { Badge } from '@/components/ui/badge';
import { KanbanItem } from '@/components/ui/kanban';
import { Icons } from '@/components/general/icons';
import { useTaskStore } from '../utils/store';

export function TaskCard({ task, ...props }) {
  const deleteTask = useTaskStore((state) => state.deleteTask);

  return (
    <KanbanItem
      key={task.id}
      value={task.id}
      {...props}
      render={<div className='bg-card group relative rounded-md border p-3 shadow-xs transition-shadow hover:shadow-sm' />}
    >
      <div className='flex flex-col gap-2'>
        <div className='flex items-center justify-between gap-2'>
          <span className='line-clamp-1 text-sm font-medium'>{task.title}</span>
          <div className='flex items-center gap-1.5'>
            <Badge
              variant={
                task.priority === 'high'
                  ? 'destructive'
                  : task.priority === 'medium'
                    ? 'default'
                    : 'secondary'
              }
              className='pointer-events-none h-5 rounded-sm px-1.5 text-[11px] capitalize'
            >
              {task.priority}
            </Badge>
            <button
              type='button'
              onClick={(e) => {
                e.stopPropagation();
                deleteTask(task.id);
              }}
              className='opacity-0 group-hover:opacity-100 transition-opacity p-0.5 rounded text-muted-foreground hover:text-destructive hover:bg-muted cursor-pointer'
              title='Delete task'
            >
              <Icons.trash className='h-3.5 w-3.5' />
            </button>
          </div>
        </div>
        {(task.assignee || task.dueDate || task.description) && (
          <div className='text-muted-foreground flex items-center justify-between text-xs'>
            {task.assignee ? (
              <div className='flex items-center gap-1'>
                <div className='bg-primary/20 size-2 rounded-full' />
                <span className='line-clamp-1'>{task.assignee}</span>
              </div>
            ) : (
              <span className='line-clamp-1 text-[11px] text-muted-foreground/70'>{task.description || ''}</span>
            )}
            {task.dueDate && <time className='text-[10px] tabular-nums'>{task.dueDate}</time>}
          </div>
        )}
      </div>
    </KanbanItem>
  );
}
