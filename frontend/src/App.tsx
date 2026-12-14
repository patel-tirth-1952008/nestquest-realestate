import { lazy } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import axios from 'axios';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AI_HUB_ENABLED } from './lib/api';

// Every page is code-split: the first load only downloads what the landing page needs.
const Home = lazy(() => import('./pages/Home'));
const Properties = lazy(() => import('./pages/Properties'));
const PropertyDetail = lazy(() => import('./pages/PropertyDetail'));
const PropertyForm = lazy(() => import('./pages/PropertyForm'));
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const GuestAppointment = lazy(() => import('./pages/GuestAppointment'));
const AiHub = lazy(() => import('./pages/AiHub'));
const NotFound = lazy(() => import('./pages/NotFound'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      // Don't retry client errors (404, 403...), only flaky network / 5xx, at most twice.
      retry: (count, err) => count < 2 && !(axios.isAxiosError(err) && err.response && err.response.status < 500),
    },
  },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/properties', element: <Properties /> },
      { path: '/properties/new', element: <ProtectedRoute><PropertyForm /></ProtectedRoute> },
      { path: '/sell', element: <ProtectedRoute><PropertyForm /></ProtectedRoute> },
      { path: '/properties/:id/edit', element: <ProtectedRoute><PropertyForm /></ProtectedRoute> },
      { path: '/properties/:slug', element: <PropertyDetail /> },
      { path: '/login', element: <Login /> },
      { path: '/register', element: <Register /> },
      { path: '/forgot-password', element: <ForgotPassword /> },
      { path: '/reset-password', element: <ResetPassword /> },
      { path: '/dashboard', element: <ProtectedRoute><Dashboard /></ProtectedRoute> },
      { path: '/appointments/:id/cancel', element: <GuestAppointment /> },
      ...(AI_HUB_ENABLED ? [{ path: '/ai-hub', element: <ProtectedRoute><AiHub /></ProtectedRoute> }] : []),
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RouterProvider router={router} />
        <Toaster position="top-center" richColors closeButton toastOptions={{ className: 'font-sans' }} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
