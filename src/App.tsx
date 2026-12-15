import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { ToastProvider } from './lib/toast';
import { PageLoading } from './components/ui';
import { PublicLayout } from './marketing/PublicLayout';

// 路由级代码分割：首屏只加载营销首页所需代码，报告、向导、法务等按需加载
const LandingPage = lazy(() => import('./marketing/LandingPage').then((m) => ({ default: m.LandingPage })));
const LibraryPage = lazy(() => import('./marketing/LibraryPage').then((m) => ({ default: m.LibraryPage })));
const LibraryDetailPage = lazy(() =>
  import('./marketing/LibraryDetailPage').then((m) => ({ default: m.LibraryDetailPage })),
);
const PricingPage = lazy(() => import('./marketing/PricingPage').then((m) => ({ default: m.PricingPage })));
const LegalPage = lazy(() => import('./marketing/LegalPage').then((m) => ({ default: m.LegalPage })));
const NotFoundPage = lazy(() => import('./marketing/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));
const AuthPage = lazy(() => import('./app/AuthPage').then((m) => ({ default: m.AuthPage })));
const AppLayout = lazy(() => import('./app/AppLayout').then((m) => ({ default: m.AppLayout })));
const Dashboard = lazy(() => import('./app/Dashboard').then((m) => ({ default: m.Dashboard })));
const NewReviewWizard = lazy(() =>
  import('./app/NewReviewWizard').then((m) => ({ default: m.NewReviewWizard })),
);
const SettingsPage = lazy(() => import('./app/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const ReportPage = lazy(() => import('./report/ReportPage').then((m) => ({ default: m.ReportPage })));
const SharePage = lazy(() => import('./report/SharePage').then((m) => ({ default: m.SharePage })));
const PrintPage = lazy(() => import('./report/PrintPage').then((m) => ({ default: m.PrintPage })));

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) return;
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname, hash]);
  return null;
}

function RouteFallback({ label = '正在加载页面…' }: { label?: string }) {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center' }}>
      <PageLoading label={label} />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}>
        <PageLoading label="正在确认登录状态…" />
      </div>
    );
  }
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}

function PublicShell() {
  return (
    <PublicLayout>
      <Outlet />
    </PublicLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ScrollToTop />
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              <Route element={<PublicShell />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/library/:slug" element={<LibraryDetailPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/legal/:doc" element={<LegalPage />} />
              </Route>

              <Route path="/login" element={<AuthPage />} />
              <Route path="/s/:token" element={<SharePage />} />
              <Route path="/print/review/:id" element={<PrintPage />} />

              <Route
                path="/app"
                element={
                  <RequireAuth>
                    <AppLayout />
                  </RequireAuth>
                }
              >
                <Route index element={<Dashboard />} />
                <Route path="new" element={<NewReviewWizard />} />
                <Route path="reviews/:id" element={<ReportPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
