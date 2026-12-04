import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { hydrateSession, useAuthStore } from './store/authStore.js';
import { hydrateTheme } from './store/themeStore.js';

const LoginPage = lazy(() => import('./pages/Login/index.js'));
const DashboardPage = lazy(() => import('./pages/Dashboard/index.js').then((module) => ({ default: module.DashboardPage })));
const ServicesPage = lazy(() => import('./pages/Services/index.js'));
const CreateServicePage = lazy(() => import('./pages/CreateService/index.js'));
const ServiceDetailPage = lazy(() => import('./pages/ServiceDetail/index.js'));
const CostDashboardPage = lazy(() => import('./pages/CostDashboard/index.js'));
const HistoryPage = lazy(() => import('./pages/History/index.js'));
const SetupGuidePage = lazy(() => import('./pages/SetupGuide/index.js'));
const SettingsPage = lazy(() => import('./pages/Settings/index.js'));

function RouteLoading() {
  return (
    <div className="min-h-screen grid place-items-center bg-bg p-6" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-5 py-4 shadow-sm">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-primary/20 border-t-primary" />
        <span className="text-sm font-medium text-text-secondary">Loading page…</span>
      </div>
    </div>
  );
}

function AuthIndexRedirect() {
  const { isAuthenticated, isHydrating } = useAuthStore();

  if (isHydrating) {
    return <RouteLoading />;
  }

  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
}

function App() {
  useEffect(() => {
    hydrateTheme();
    void hydrateSession();
  }, []);

  return (
    <Suspense fallback={<RouteLoading />}>
      <Routes>
        <Route path="/" element={<AuthIndexRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/services/new" element={<CreateServicePage />} />
        <Route path="/services/:id" element={<ServiceDetailPage />} />
        <Route path="/services/:id/costs" element={<CostDashboardPage />} />
        <Route path="/costs" element={<CostDashboardPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/setup" element={<SetupGuidePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/profile" element={<Navigate to="/settings" replace />} />
        <Route path="*" element={<AuthIndexRedirect />} />
      </Routes>
    </Suspense>
  );
}

export default App;
