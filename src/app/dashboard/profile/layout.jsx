import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

export default function ProfileDashboardLayout({ children }) {
  return (
    <SidebarProvider defaultOpen={true}>
      <AppSidebar />
      <SidebarInset id='main-content' tabIndex={-1}>
        <Header title='Profile' />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}

