import { Geist, Geist_Mono } from 'next/font/google';
import AppSidebar from '@/components/layout/app-sidebar';
import Header from '@/components/layout/header';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-geist-sans'
});

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono'
});

export default function UploadRecordsLayout({ children }) {
  return (
    <SidebarProvider defaultOpen={true}>
      <AppSidebar />
      <SidebarInset
        id='main-content'
        tabIndex={-1}
        className={`${geistSans.className} ${geistSans.variable} ${geistMono.variable} font-sans`}
      >
        <Header />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
