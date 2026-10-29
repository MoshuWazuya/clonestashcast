import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { v4 as uuid } from 'uuid';

const initialColumns = {
  backlog: [],
  inProgress: [],
  done: []
};

export const useTaskStore = create(
  persist(
    (set) => ({
      columns: initialColumns,

      setColumns: (columns) => set({ columns }),

      addTask: (title, description, priority = 'medium') =>
        set((state) => ({
          columns: {
            ...state.columns,
            backlog: [
              {
                id: uuid(),
                title,
                description,
                priority,
                dueDate: new Date().toISOString().split('T')[0]
              },
              ...(state.columns.backlog ?? [])
            ]
          }
        })),

      deleteTask: (taskId) =>
        set((state) => {
          const nextCols = {};
          for (const [colKey, tasks] of Object.entries(state.columns)) {
            nextCols[colKey] = (tasks || []).filter((t) => t.id !== taskId);
          }
          return { columns: nextCols };
        }),

      clearAllTasks: () => set({ columns: initialColumns })
    }),
    {
      name: 'stashcast_kanban_board_v1'
    }
  )
);
