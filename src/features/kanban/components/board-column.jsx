'use client';

import { Icons } from '@/components/general/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { KanbanColumn, KanbanColumnHandle } from '@/components/ui/kanban';
import { TaskCard } from './task-card';

const COLUMN_TITLES = {
  backlog: 'Backlog',
  inProgress: 'In Progress',
  review: 'Review',
  done: 'Done'
};

export function TaskColumn({ value, tasks = [], ...props }) {
  return (
    <KanbanColumn value={value} className='w-full shrink-0 md:w-[320px]' {...props}>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-2'>
          <span className='text-sm font-semibold'>{COLUMN_TITLES[value] ?? value}</span>
          <Badge variant='secondary' className='pointer-events-none rounded-sm'>
            {tasks.length}
          </Badge>
        </div>
        <KanbanColumnHandle render={<Button variant='ghost' size='icon' className='h-8 w-8' />}>
          <Icons.gripVertical className='h-4 w-4' />
        </KanbanColumnHandle>
      </div>
      <div className='flex flex-col gap-2 p-0.5 min-h-[120px]'>
        {tasks.map((task) => (
          <TaskCard key={task.id} task={task} asHandle />
        ))}
        {tasks.length === 0 && (
          <div className='flex flex-1 items-center justify-center rounded-lg border border-dashed border-border/50 py-8 text-xs text-muted-foreground/50 select-none'>
            No tasks
          </div>
        )}
      </div>
    </KanbanColumn>
  );
}
