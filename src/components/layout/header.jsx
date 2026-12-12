import React from 'react';
import { useLocation } from 'react-router-dom';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';

export default function Header({ title }) {
  const { pathname } = useLocation();

  const getPageTitle = () => {
    if (title) return title;
    if (pathname?.includes('/profile')) return 'Profile';
    if (pathname?.includes('/upload-records')) return 'Upload Records';
    if (pathname?.includes('/Product')) return 'Product';
    if (pathname?.includes('/Kanban')) return 'Kanban';
    if (pathname?.includes('/Markup-rules')) return 'Markup Rules';
    if (pathname?.includes('/forecasting')) return 'Forecasting';
    return 'Homepage';
  };

  return (
    <header className='bg-background/60 sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-2 border-b border-border backdrop-blur-md md:h-14 px-4'>
      <div className='flex items-center gap-2'>
        <SidebarTrigger className='-ml-1' />
        <Separator orientation='vertical' className='mr-2 h-4' />
        <span className='text-sm font-semibold'>{getPageTitle()}</span>
      </div>
    </header>
  );
}
