import { lazy } from 'react';
import { createBrowserRouter, RouterProvider, useParams } from 'react-router';
import { MotionConfig } from 'motion/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import axios from 'axios';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { RouteError } from './components/RouteError';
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

/** A fresh form per listing: going from "edit A" to "new" or to "edit B" must not keep A's fields. */
function PropertyFormRoute() {
  const { id } = useParams();
  return <PropertyForm key={id ?? 'new'} />;
}

// After a new deploy, an open tab may ask for a page chunk that no longer exists: reload once.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (e) => {
    if (sessionStorage.getItem('nq_reloaded') === '1') return;
    sessionStorage.setItem('nq_reloaded', '1');
    e.preventDefault();
    window.location.reload();
  });
  window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('nq_reloaded'), 10_000));
}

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
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Home /> },
      { path: '/properties', element: <Properties /> },
      { path: '/properties/new', element: <ProtectedRoute><PropertyFormRoute /></ProtectedRoute> },
      { path: '/sell', element: <ProtectedRoute><PropertyFormRoute /></ProtectedRoute> },
      { path: '/properties/:id/edit', element: <ProtectedRoute><PropertyFormRoute /></ProtectedRoute> },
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
        {/* Respect the OS "reduce motion" setting for every JS animation too. */}
        <MotionConfig reducedMotion="user">
          <RouterProvider router={router} />
        </MotionConfig>
        <Toaster position="top-center" richColors closeButton toastOptions={{ className: 'font-sans' }} />
      </AuthProvider>
    </QueryClientProvider>
  );
}
