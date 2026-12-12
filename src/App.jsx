import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AIChatBubble from '@/components/general/ai-chat-bubble';
import AppLayout from '@/components/layout/app-layout';
import LandingPage from '@/pages/LandingPage';
import LoginPage from '@/pages/LoginPage';
import SignupPage from '@/pages/SignupPage';
import DashboardPage from '@/pages/dashboard/page';
import Homepage from '@/pages/Homepage/page';
import ProductPage from '@/pages/Product/page';
import KanbanPage from '@/pages/Kanban/page';
import ForecastingPage from '@/pages/forecasting/page';
import ProfilePage from '@/pages/profile/page';
import UploadRecordsPage from '@/pages/upload-records/page';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/landing-page1" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />

        <Route element={<AppLayout />}>
          <Route path="/Homepage" element={<Homepage />} />
          <Route path="/Product" element={<ProductPage />} />
          <Route path="/Kanban" element={<KanbanPage />} />
          <Route path="/forecasting" element={<ForecastingPage />} />
          <Route path="/upload-records" element={<UploadRecordsPage />} />
        </Route>

        <Route element={<AppLayout title="Profile" />}>
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/dashboard/profile" element={<ProfilePage />} />
        </Route>

        <Route path="/dashboard/kanban" element={<Navigate to="/Kanban" replace />} />
      </Routes>
      <AIChatBubble />
    </BrowserRouter>
  );
}
