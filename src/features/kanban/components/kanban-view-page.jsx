'use client';

import PageContainer from '@/components/layout/page-container';
import { KanbanBoard } from './kanban-board';
import NewTaskDialog from './new-task-dialog';

export default function KanbanViewPage() {
  return (
    <PageContainer>
      <div className='flex flex-1 flex-col gap-6'>
        {/* Kanban Header */}
        <div className='flex items-center justify-between'>
          <div>
            <h1 className='text-2xl font-bold tracking-tight text-foreground'>
              Kanban
            </h1>
            <p className='text-xs text-muted-foreground mt-0.5'>
              Manage tasks with drag and drop
            </p>
          </div>
          <NewTaskDialog />
        </div>

        {/* Kanban Board Canvas */}
        <KanbanBoard />
      </div>
    </PageContainer>
  );
}
