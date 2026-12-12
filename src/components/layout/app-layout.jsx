import { Outlet } from 'react-router-dom';
import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

export default function AppLayout({ title }) {
  return (
    <SidebarProvider defaultOpen={true}>
      <AppSidebar />
      <SidebarInset id="main-content" tabIndex={-1}>
        <Header title={title} />
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  );
}
